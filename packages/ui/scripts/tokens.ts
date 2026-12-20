// Reads the design tokens and checks every stylesheet that uses them.
//
// The rules (src/styles/README.md explains them for authors):
// - global.css sets only --global-bui-* tokens on :root, all raw values.
// - theme.css sets only --theme-bui-* tokens, in a [data-theme='light'] and a
//   [data-theme='dark'] rule with a matching color-scheme. Every value is built
//   from global tokens.
// - Other stylesheets never set a global or theme token, and never set a
//   component token on the host, nesting and at-rules included. Every var() that reads a global or theme token
//   carries the default this module computes for it, and every var() that reads
//   a component token carries a fallback.
// - No stylesheet uses px.
// - Outside those defaults, foundation and component stylesheets hold no raw
//   design value: no nonzero length or time and no color literal. A comment
//   containing "bui-raw:" and a reason, just before a declaration, exempts it.
// - Global and theme tokens are set in top-level rules only.
// - inventory.md has a row for every token that agrees with the token files and
//   names its consumers.
//
// PostCSS reads the stylesheets, postcss-value-parser the values and at-rule
// conditions (through css-value.ts, which splits its words into CSS tokens with
// @csstools/css-tokenizer), and postcss-selector-parser the selectors. A
// stylesheet they cannot read is a problem, never skipped.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { AtRule, type ChildNode, CssSyntaxError, type Declaration as CssDeclaration, type Root, Rule, parse } from 'postcss';
import selectorParser from 'postcss-selector-parser';
import valueParser from 'postcss-value-parser';
import { type ValueNode, delimiterProblem, isCall, isIdentifier, layersOf, parseValue, partText, varParts } from './css-value.ts';

export const modes = ['light', 'dark'] as const;
export type Mode = typeof modes[number];

export interface TokenSet {
	/** Global token name → raw value. */
	globals: Map<string, string>;
	/** Theme token name → value per mode, as written (with var() references). */
	themes: Record<Mode, Map<string, string>>;
}

export interface Declaration {
	property: string;
	value: string;
	/** The prelude of the innermost enclosing block, such as `:host` or `@layer bui-base`. */
	selector: string;
	/** Every enclosing prelude, outermost first. */
	preludes: string[];
	/**
	 * The selector the declaration applies to, with nesting resolved and at-rules
	 * skipped: `:host { @media (…) { .a { … } } }` gives `:host .a`. Empty
	 * outside any style rule, as in `@font-face`.
	 */
	rule: string;
	/** The text of the comments written just before the declaration. */
	note: string;
	line: number;
}

export interface CheckedFile {
	/** Path shown in problems. */
	path: string;
	source: string;
}

const tokenName = /^--(global|theme|component)-bui-[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isGlobalOrThemeToken(name: string): boolean {
	return name.startsWith('--global-bui-') || name.startsWith('--theme-bui-');
}

/** The line a stylesheet node starts on, plus the line breaks in `before`, the text between its start and a point inside it. */
function lineIn(node: CssDeclaration | AtRule | Rule, before = ''): number {
	return (node.source?.start?.line ?? 1) + before.split('\n').length - 1;
}

function unreadable(path: string, line: number, reason: string): string {
	return `${path}:${line}: the CSS cannot be parsed (${reason}). Fix it so the token checks can read it.`;
}

/** Collapses the whitespace of each selector in a list, which `rule` and preludes show in messages. */
function tidySelectors(list: selectorParser.Root): string[] {
	const descendants: selectorParser.Combinator[] = [];
	list.walk((node) => {
		if (node.type === 'combinator' && node.value.trim() === '') {
			descendants.push(node);
		}
		node.spaces.before = node.spaces.before === '' ? '' : ' ';
		node.spaces.after = node.spaces.after === '' ? '' : ' ';
	});
	for (const combinator of descendants) {
		combinator.replaceWith(selectorParser.combinator({ value: ' ' }));
	}
	return list.nodes.map((selector) => selector.toString().trim());
}

/**
 * The selectors a rule applies to, with nesting resolved against its parent
 * rule's selectors. Each `&` is replaced by the parent, so `&([open])` under
 * `:host` gives `:host([open])`. A selector without `&` is a descendant.
 */
function nestSelectors(parents: string[], selector: string): string[] {
	const children = selectorParser().astSync(selector);
	if (parents.length === 0) {
		return tidySelectors(children);
	}
	return parents.flatMap((parent) => children.nodes.map((child) => {
		const resolved = selectorParser.root({ value: '' });
		resolved.append(child.clone());
		let nested = false;
		resolved.walkNesting((nesting) => {
			nested = true;
			nesting.replaceWith(selectorParser.string({ value: `${parent}${nesting.value.slice(1)}` }));
		});
		const [resolvedText] = tidySelectors(resolved);
		return nested ? resolvedText : `${parent} ${resolvedText}`;
	}));
}

/** The blocks around a node, outermost first: style rules and at-rules. */
function blocksAround(node: ChildNode): (Rule | AtRule)[] {
	const blocks: (Rule | AtRule)[] = [];
	for (let parent: unknown = node.parent; parent instanceof Rule || parent instanceof AtRule; parent = parent.parent) {
		blocks.unshift(parent);
	}
	return blocks;
}

function innermostRule(blocks: (Rule | AtRule)[]): Rule | undefined {
	return blocks.findLast((block): block is Rule => block instanceof Rule);
}

/** The prelude of a block as messages show it, such as `.a, .b` or `@media (min-width: 40rem)`. */
function preludeOf(block: Rule | AtRule): string {
	if (block.type === 'atrule') {
		return block.params === '' ? `@${block.name}` : `@${block.name} ${normalizeValue(block.params)}`;
	}
	try {
		return tidySelectors(selectorParser().astSync(block.selector)).join(', ');
	} catch {
		return block.selector.trim();
	}
}

/** The text of the comments written just before a declaration, in order. */
function noteOf(declaration: CssDeclaration): string {
	const notes: string[] = [];
	let previous = declaration.prev();
	while (previous?.type === 'comment') {
		notes.unshift(previous.text);
		previous = previous.prev();
	}
	return notes.join(' ');
}

interface Stylesheet {
	/** Null when PostCSS cannot parse the stylesheet. */
	root: Root | null;
	declarations: Declaration[];
	/** Every part of the stylesheet that cannot be read, with its line. */
	problems: string[];
}

/** Parses a stylesheet and lists its declarations, with every part it cannot read as a problem. */
function readStylesheet({ path, source }: CheckedFile): Stylesheet {
	let root: Root;
	try {
		root = parse(source);
	} catch (error) {
		if (error instanceof CssSyntaxError) {
			return { root: null, declarations: [], problems: [unreadable(path, error.line ?? 1, error.reason)] };
		}
		throw error;
	}
	const problems: string[] = [];
	const resolved = new Map<Rule, string[] | null>();
	/** A rule's selectors with nesting resolved, or null when it or a rule around it cannot be read. */
	const selectorsOf = (rule: Rule): string[] | null => {
		const known = resolved.get(rule);
		if (known !== undefined) {
			return known;
		}
		const parent = innermostRule(blocksAround(rule));
		const parents = parent === undefined ? [] : selectorsOf(parent);
		let selectors: string[] | null = null;
		if (parents !== null) {
			try {
				selectors = nestSelectors(parents, rule.selector);
				selectorParser().astSync(selectors.join(', '));
			} catch (error) {
				selectors = null;
				problems.push(unreadable(path, lineIn(rule), `selector "${rule.selector}": ${error instanceof Error ? error.message : String(error)}`));
			}
		}
		resolved.set(rule, selectors);
		return selectors;
	};

	for (const { text, lineAt } of valueTexts(root)) {
		const problem = delimiterProblem(text);
		if (problem !== null) {
			problems.push(unreadable(path, lineAt(problem.offset), problem.reason));
		}
	}
	// Every selector is read, so one in a rule without declarations is still reported.
	root.walkRules((rule) => {
		selectorsOf(rule);
	});
	const declarations: Declaration[] = [];
	root.walkDecls((declaration) => {
		const blocks = blocksAround(declaration);
		if (blocks.length === 0) {
			problems.push(unreadable(path, lineIn(declaration), `${declaration.prop} is outside any rule`));
			return;
		}
		const rule = innermostRule(blocks);
		const preludes = blocks.map(preludeOf);
		// PostCSS takes !important off the value. It goes back after a space, so
		// `1rem!important` still reads as the length 1rem.
		const important = declaration.important ? ` ${(declaration.raws.important ?? '!important').trim()}` : '';
		declarations.push({
			property: declaration.prop,
			value: `${declaration.value.trim()}${important}`,
			selector: preludes[preludes.length - 1],
			preludes,
			rule: rule === undefined ? '' : selectorsOf(rule)?.join(', ') ?? '',
			note: noteOf(declaration),
			line: lineIn(declaration),
		});
	});
	return { root, declarations, problems };
}

/**
 * Every declaration in a stylesheet with its enclosing preludes, the rule it
 * applies to and the comment before it, and every part that cannot be read.
 */
export function readDeclarations(file: CheckedFile): { declarations: Declaration[]; problems: string[] } {
	const { declarations, problems } = readStylesheet(file);
	return { declarations, problems };
}

function varCallsIn(nodes: ValueNode[]): VarCall[] {
	return nodes.flatMap((node): VarCall[] => {
		if (node.type !== 'function' || isCall(node, 'url')) {
			return [];
		}
		if (!isCall(node, 'var')) {
			return varCallsIn(node.nodes);
		}
		const { name, fallback } = varParts(node);
		return [
			{ name, fallback: fallback === null ? null : partText(fallback) },
			...(fallback === null ? [] : varCallsIn(fallback)),
		];
	});
}

export interface VarCall {
	name: string;
	/** The fallback as written: null when the call has no comma, empty when nothing follows it. */
	fallback: string | null;
}

/**
 * Every var() call in a value, nested ones included, outer calls first. The
 * function name is read in any case, as CSS reads it, and never inside a quoted
 * string or a url(). The custom property name keeps its case, since CSS
 * compares it exactly.
 */
export function findVarCalls(value: string): VarCall[] {
	return varCallsIn(parseValue(value).nodes);
}

function collapse(space: string): string {
	return space === '' ? '' : ' ';
}

/**
 * Value nodes with their whitespace, comments included, in one spelling: a
 * single space between tokens, none at the edges of a list or a function's
 * arguments, none beside a slash or a comma but the one after the comma.
 */
function normalizeNodes(nodes: ValueNode[]): ValueNode[] {
	const merged = nodes.filter((node, index) => node.type !== 'space' || nodes[index - 1]?.type !== 'space');
	return merged
		.map((node, index): ValueNode => {
			if (node.type !== 'div') {
				return node;
			}
			// A slash is spaced on a side when its own whitespace or a space node, such as a comment, sits there.
			const before = node.before + (merged[index - 1]?.type === 'space' ? ' ' : '');
			const after = node.after + (merged[index + 1]?.type === 'space' ? ' ' : '');
			return { ...node, before: node.value === ',' ? '' : collapse(before), after: node.value === ',' ? ' ' : collapse(after) };
		})
		.filter((node, index) => node.type !== 'space'
			|| (index > 0 && index < merged.length - 1 && merged[index - 1].type !== 'div' && merged[index + 1].type !== 'div'))
		.map((node): ValueNode => {
			if (node.type === 'space') {
				return { ...node, value: ' ' };
			}
			if (node.type === 'function') {
				return { ...node, before: '', after: '', nodes: isCall(node, 'url') ? node.nodes : normalizeNodes(node.nodes) };
			}
			return node;
		});
}

/** Collapses whitespace and comments so two spellings of one value compare equal. Quoted strings keep theirs. */
export function normalizeValue(value: string): string {
	return valueParser.stringify(normalizeNodes(parseValue(value).nodes)).trim();
}

/** Where a value reads a global, outermost reads only, with the global's value. */
function globalReads(nodes: ValueNode[], globals: Map<string, string>): { start: number; end: number; global: string }[] {
	return nodes.flatMap((node) => {
		if (node.type !== 'function' || isCall(node, 'url')) {
			return [];
		}
		if (!isCall(node, 'var')) {
			return globalReads(node.nodes, globals);
		}
		const global = globals.get(varParts(node).name);
		return global === undefined ? [] : [{ start: node.sourceIndex, end: node.sourceEndIndex, global }];
	});
}

/**
 * Replaces each read of a global with the global's value, however the var()
 * is spelled: `VAR(--global-bui-a)` and `var( --global-bui-a )` included.
 * Reads of anything else stay as written.
 */
export function resolveGlobals(value: string, globals: Map<string, string>): string {
	let result = '';
	let index = 0;
	for (const { start, end, global } of globalReads(parseValue(value).nodes, globals)) {
		result += value.slice(index, start) + global;
		index = end;
	}
	return result + value.slice(index);
}

/** Converts each pixel length to rem at a 16px root. */
export function pxToRem(value: string): string {
	const parsed = parseValue(value);
	parsed.walk((node) => {
		if (node.type === 'function' && isCall(node, 'url')) {
			return false;
		}
		const number = node.type === 'word' && valueParser.unit(node.value);
		if (number && number.unit === 'px') {
			node.value = `${Number((Number(number.number) / 16).toFixed(6))}rem`;
		}
		return undefined;
	});
	return parsed.toString();
}

function isSingleColor(value: string): boolean {
	const layers = layersOf(value);
	return layers.length === 1 && layers[0].length === 1;
}

function shadowLayer(layer: ValueNode[][]): { geometry: string; color: string } {
	const parts = layer.map(partText);
	return { geometry: parts.slice(0, -1).join(' '), color: parts[parts.length - 1] };
}

/**
 * One shadow list that renders the light list under a light color-scheme and
 * the dark list under a dark one. Leading layers with the same geometry in both
 * lists share one layer whose color switches, such as a hairline ring. The rest
 * of the light list follows, transparent under dark, then the rest of the dark
 * list, transparent under light. A transparent layer paints nothing, so each
 * mode shows exactly its own layers in their own order. The color must be the
 * last part of every layer.
 */
export function shadowForBothModes(light: string, dark: string): string {
	const lightLayers = layersOf(light).map(shadowLayer);
	const darkLayers = layersOf(dark).map(shadowLayer);
	let shared = 0;
	while (shared < Math.min(lightLayers.length, darkLayers.length)
		&& lightLayers[shared].geometry === darkLayers[shared].geometry) {
		shared++;
	}
	return [
		...lightLayers.slice(0, shared).map(({ geometry, color }, i) => {
			const darkColor = darkLayers[i].color;
			return `${geometry} ${color === darkColor ? color : `light-dark(${color}, ${darkColor})`}`;
		}),
		...lightLayers.slice(shared).map(({ geometry, color }) => `${geometry} light-dark(${color}, transparent)`),
		...darkLayers.slice(shared).map(({ geometry, color }) => `${geometry} light-dark(transparent, ${color})`),
	].join(', ');
}

/** A theme token's value in one mode, with every global replaced by its raw value. */
export function resolvedTheme(tokens: TokenSet, name: string, mode: Mode): string | null {
	const value = tokens.themes[mode].get(name);
	return value === undefined ? null : normalizeValue(resolveGlobals(value, tokens.globals));
}

/**
 * The default a stylesheet writes where it reads a token:
 * `var(<name>, <default>)`. For a global it is the raw value. For a color theme
 * token it is `light-dark(<light>, <dark>)`, for a shadow theme token a list
 * that renders the right layers in each mode. Null for an unknown token.
 */
export function pointOfUseDefault(tokens: TokenSet, name: string): string | null {
	const global = tokens.globals.get(name);
	if (global !== undefined) {
		return normalizeValue(global);
	}
	const light = resolvedTheme(tokens, name, 'light');
	const dark = resolvedTheme(tokens, name, 'dark');
	if (light === null || dark === null) {
		return null;
	}
	if (isSingleColor(light) && isSingleColor(dark)) {
		return light === dark ? light : `light-dark(${light}, ${dark})`;
	}
	return shadowForBothModes(light, dark);
}

interface ValueText {
	/** A declaration value or an at-rule condition as written, comments included. */
	text: string;
	/** The line of the stylesheet an offset into `text` falls on. */
	lineAt: (offset: number) => number;
}

/** Every declaration value and at-rule condition of a stylesheet. */
function valueTexts(root: Root): ValueText[] {
	const texts: ValueText[] = [];
	root.walk((node) => {
		if (node.type === 'decl') {
			const text = node.raws.value?.raw ?? node.value;
			const before = `${node.prop}${node.raws.between ?? ''}`;
			texts.push({ text, lineAt: (offset) => lineIn(node, `${before}${text.slice(0, offset)}`) });
		} else if (node.type === 'atrule') {
			const text = node.raws.params?.raw ?? node.params;
			const before = `@${node.name}${node.raws.afterName ?? ''}`;
			texts.push({ text, lineAt: (offset) => lineIn(node, `${before}${text.slice(0, offset)}`) });
		}
	});
	return texts;
}

/**
 * Where a value holds a pixel dimension, in any case, as offsets into it.
 * Quoted strings, url() arguments and comments hold no values, and an
 * identifier such as `icon-24px` is not a dimension.
 */
function pxOffsets(value: string): number[] {
	const offsets: number[] = [];
	parseValue(value).walk((node) => {
		if (node.type === 'function' && isCall(node, 'url')) {
			return false;
		}
		const number = node.type === 'word' && valueParser.unit(node.value);
		if (number && number.unit.toLowerCase() === 'px') {
			offsets.push(node.sourceIndex);
		}
		return undefined;
	});
	return offsets;
}

/** Reports each line that holds a pixel dimension, in declaration values and at-rule conditions. */
function checkNoPx(path: string, root: Root | null): string[] {
	const lines = new Set<number>();
	for (const { text, lineAt } of root === null ? [] : valueTexts(root)) {
		for (const offset of pxOffsets(text)) {
			lines.add(lineAt(offset));
		}
	}
	return [...lines]
		.sort((a, b) => a - b)
		.map((line) => `${path}:${line}: uses px. Write rem or em; global.css records the pixel value in inventory.md.`);
}

/** Reads global.css and theme.css, and reports every way they break the token rules. */
export function readTokens(globalFile: CheckedFile, themeFile: CheckedFile): { tokens: TokenSet; problems: string[] } {
	const globalSheet = readStylesheet(globalFile);
	const themeSheet = readStylesheet(themeFile);
	const problems = [
		...globalSheet.problems,
		...checkNoPx(globalFile.path, globalSheet.root),
		...themeSheet.problems,
		...checkNoPx(themeFile.path, themeSheet.root),
	];
	const tokens: TokenSet = { globals: new Map(), themes: { light: new Map(), dark: new Map() } };

	for (const { property, value, preludes, line } of globalSheet.declarations) {
		const where = `${globalFile.path}:${line}`;
		if (preludes.join(' ') !== ':root') {
			problems.push(`${where}: global tokens are set in a top-level :root rule only, not in "${preludes.join(' ')}".`);
		} else if (!property.startsWith('--global-bui-') || !tokenName.test(property)) {
			problems.push(`${where}: ${property} is not a global token. Names look like --global-bui-color-white.`);
		} else if (findVarCalls(value).length > 0) {
			problems.push(`${where}: ${property} refers to another token. Global tokens hold raw values only.`);
		} else if (tokens.globals.has(property)) {
			problems.push(`${where}: ${property} is set twice.`);
		} else {
			tokens.globals.set(property, value);
		}
	}

	const modeSelectors = new Map<string, Mode>(modes.map((mode) => [`[data-theme='${mode}']`, mode]));
	const colorSchemes = new Map<Mode, string>();
	for (const { property, value, preludes, line } of themeSheet.declarations) {
		const where = `${themeFile.path}:${line}`;
		const mode = preludes.length === 1 ? modeSelectors.get(preludes[0]) : undefined;
		if (!mode) {
			problems.push(`${where}: theme tokens are set in top-level [data-theme='light'] and [data-theme='dark'] rules only, not in "${preludes.join(' ')}".`);
			continue;
		}
		if (property === 'color-scheme') {
			colorSchemes.set(mode, value);
			continue;
		}
		if (!property.startsWith('--theme-bui-') || !tokenName.test(property)) {
			problems.push(`${where}: ${property} is not a theme token. Names look like --theme-bui-surface-card.`);
			continue;
		}
		if (tokens.themes[mode].has(property)) {
			problems.push(`${where}: ${property} is set twice for ${mode}.`);
			continue;
		}
		for (const call of findVarCalls(value)) {
			if (!tokens.globals.has(call.name)) {
				problems.push(`${where}: ${property} refers to ${call.name}, which is not a global token.`);
			} else if (call.fallback !== null) {
				problems.push(`${where}: ${property} gives ${call.name} a fallback. Theme tokens refer to globals without one.`);
			}
		}
		const raw = layersOf(value)
			.flat()
			.map((part) => part.filter((node) => node.type !== 'function' || !isCall(node, 'var')))
			.filter((rest) => rest.length > 0)
			.map(partText)
			.filter((part) => part !== '0' && part !== 'inset');
		if (raw.length > 0) {
			problems.push(`${where}: ${property} contains the raw value ${raw.join(' ')}. Put it in a global token.`);
		}
		tokens.themes[mode].set(property, value);
	}
	if (themeSheet.root !== null) {
		for (const mode of modes) {
			if (colorSchemes.get(mode) !== mode) {
				problems.push(`${themeFile.path}: [data-theme='${mode}'] must set color-scheme: ${mode}.`);
			}
		}
	}
	const [lightNames, darkNames] = modes.map((mode) => [...tokens.themes[mode].keys()]);
	for (const name of lightNames.filter((name) => !darkNames.includes(name))) {
		problems.push(`${themeFile.path}: ${name} is set for light but not for dark.`);
	}
	for (const name of darkNames.filter((name) => !lightNames.includes(name))) {
		problems.push(`${themeFile.path}: ${name} is set for dark but not for light.`);
	}
	return { tokens, problems };
}

/** The last compound selector of a complex selector: what the rule's declarations apply to. */
function subjectOf(selector: selectorParser.Selector): selectorParser.Node[] {
	const lastCombinator = selector.nodes.findLastIndex((node) => node.type === 'combinator');
	return selector.nodes.slice(lastCombinator + 1);
}

const hostPseudoClasses = new Set([':host', ':host-context']);
const selectorListPseudoClasses = new Set([':is', ':where', ':matches', ':-webkit-any']);

function listTargetsHost(selectors: selectorParser.Selector[]): boolean {
	return selectors.some((selector) => {
		const subject = subjectOf(selector);
		if (subject.some((node) => selectorParser.isPseudoElement(node))) {
			return false;
		}
		return subject.some((node) => {
			if (node.type !== 'pseudo') {
				return false;
			}
			const name = node.value.toLowerCase();
			return hostPseudoClasses.has(name) || (selectorListPseudoClasses.has(name) && listTargetsHost(node.nodes));
		});
	});
}

/**
 * True when one of the selectors in a list applies its declarations to the
 * host element itself: its subject compound holds `:host`, `:host(…)` or
 * `:host-context(…)`, in any case, directly or inside `:is()`, `:where()`,
 * `:matches()` or `:-webkit-any()`. A pseudo-element of the host, such as
 * `:host::before`, is another box and passes. Quoted attribute values are
 * never read as selectors.
 */
export function targetsHost(selectorList: string): boolean {
	return listTargetsHost(selectorParser().astSync(selectorList).nodes);
}

const namedColors = new Set(('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown '
	+ 'burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod '
	+ 'darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon '
	+ 'darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray '
	+ 'dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green '
	+ 'greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon '
	+ 'lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon '
	+ 'lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta '
	+ 'maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen '
	+ 'mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab '
	+ 'orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum '
	+ 'powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna '
	+ 'silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet '
	+ 'wheat white whitesmoke yellow yellowgreen').split(' '));

/** Units that measure no design value: angles, grid fractions, resolutions and frequencies. */
const unitsThatPass = new Set(['deg', 'grad', 'rad', 'turn', 'fr', 'dpi', 'dpcm', 'dppx', 'x', 'hz', 'khz']);

const colorFunctions = new Set(['rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color']);

const hexDigits = new Set('0123456789abcdef');

function isHexColor(word: string): boolean {
	const digits = word.slice(1).toLowerCase();
	return [3, 4, 6, 8].includes(digits.length) && [...digits].every((digit) => hexDigits.has(digit));
}

/** The word when it is a raw design value: a hex color, a named color, or a nonzero length or time. */
function rawWord(word: string): string[] {
	if (word.startsWith('#')) {
		return isHexColor(word) ? [word] : [];
	}
	const number = valueParser.unit(word);
	if (number) {
		const unit = number.unit.toLowerCase();
		return unit !== '' && unit !== '%' && !unitsThatPass.has(unit) && Number(number.number) !== 0 ? [word] : [];
	}
	return namedColors.has(word.toLowerCase()) ? [word] : [];
}

/**
 * The raw design values in parsed value nodes. A read of a global or theme
 * token is skipped whole, default included, since checkStylesheet verifies
 * those separately. A read of any other custom property keeps its fallback, so
 * a raw value hidden there counts. Quoted strings and url() hold none, and an
 * identifier in brackets is a grid line name, such as `[red]`, not a color.
 */
function rawValuesIn(nodes: ValueNode[]): string[] {
	let lineNames = 0;
	return nodes.flatMap((node): string[] => {
		if (node.type === 'word') {
			if (node.value === '[' || node.value === ']') {
				lineNames = Math.max(0, lineNames + (node.value === '[' ? 1 : -1));
				return [];
			}
			return lineNames > 0 && isIdentifier(node) ? [] : rawWord(node.value);
		}
		if (node.type !== 'function' || isCall(node, 'url')) {
			return [];
		}
		if (isCall(node, 'var')) {
			const { name, fallback } = varParts(node);
			return isGlobalOrThemeToken(name) || fallback === null ? [] : rawValuesIn(fallback);
		}
		const color = colorFunctions.has(node.value.toLowerCase()) ? [`${node.value}(…)`] : [];
		return [...color, ...rawValuesIn(node.nodes)];
	});
}

/**
 * Raw design values in a declaration value: nonzero lengths and times in any
 * unit, and color literals. Keywords, identifiers such as keyframe names,
 * unitless numbers, percentages, angles and zero pass.
 */
export function rawValues(value: string): string[] {
	return rawValuesIn(parseValue(value).nodes);
}

/** Reports every way a foundation or component stylesheet breaks the token rules. */
export function checkStylesheet(file: CheckedFile, tokens: TokenSet): string[] {
	const { root, declarations, problems } = readStylesheet(file);
	problems.push(...checkNoPx(file.path, root));
	for (const { property, value, rule, note, line } of declarations) {
		const where = `${file.path}:${line}`;
		if (isGlobalOrThemeToken(property)) {
			problems.push(`${where}: sets ${property}. Only global.css and theme.css set global and theme tokens. Read it with a default instead.`);
		} else if (property.startsWith('--component-bui-') && targetsHost(rule)) {
			problems.push(`${where}: sets ${property} on "${rule}". A token set on the host hides the value a host page sets around it. Read it with a fallback instead.`);
		}
		const raw = note.includes('bui-raw:') ? [] : rawValues(value);
		if (raw.length > 0) {
			problems.push(`${where}: ${property} uses the raw value ${raw.join(', ')}. Read a global token with its default, or mark a deliberate exception with a /* bui-raw: reason */ comment before the declaration.`);
		}
		for (const call of findVarCalls(value)) {
			if (isGlobalOrThemeToken(call.name)) {
				const expected = pointOfUseDefault(tokens, call.name);
				if (expected === null) {
					problems.push(`${where}: ${call.name} is not a token in global.css or theme.css.`);
				} else if (call.fallback === null || call.fallback === '') {
					problems.push(`${where}: ${call.name} has no default. Write var(${call.name}, ${expected}).`);
				} else if (normalizeValue(call.fallback) !== expected) {
					problems.push(`${where}: the default for ${call.name} does not match the token files. Write var(${call.name}, ${expected}).`);
				}
			} else if (call.name.startsWith('--component-bui-') && (call.fallback === null || call.fallback === '')) {
				problems.push(`${where}: ${call.name} has no fallback. Component tokens are read with a fallback, usually a global token.`);
			}
		}
	}
	return problems;
}

/** Cells of a Markdown table row. A cell that is one code span loses its backticks. */
function tableCells(line: string): string[] {
	return line
		.trim()
		.replace(/^\||\|$/g, '')
		.split(/(?<!\\)\|/)
		.map((cell) => cell.trim().replace(/\\\|/g, '|'))
		.map((cell) => /^`[^`]*`$/.test(cell) ? cell.slice(1, -1) : cell);
}

export interface InventoryRow {
	line: number;
	name: string;
	/** Set on theme token rows only. */
	mode: string | null;
	/** The upstream declaration cell, as written. */
	upstream: string;
	resolved: string;
	chosen: string;
	/** Where the value is used: foundation files and pilot components. */
	consumers: string;
}

/** The token rows of inventory.md, and the rows it cannot read. */
export function parseInventory(source: string): { rows: InventoryRow[]; unreadable: number[] } {
	const rows: InventoryRow[] = [];
	const unreadable: number[] = [];
	source.split('\n').forEach((text, index) => {
		if (!text.startsWith('| `--')) {
			return;
		}
		const cells = tableCells(text);
		const line = index + 1;
		if (cells.length === 5) {
			const [name, upstream, resolved, chosen, consumers] = cells;
			rows.push({ line, name, mode: null, upstream, resolved, chosen, consumers });
		} else if (cells.length === 6) {
			const [name, mode, upstream, resolved, chosen, consumers] = cells;
			rows.push({ line, name, mode, upstream, resolved, chosen, consumers });
		} else {
			unreadable.push(line);
		}
	});
	return { rows, unreadable };
}

/** Reports every way inventory.md disagrees with the token files. */
export function checkInventory(file: CheckedFile, tokens: TokenSet): string[] {
	const seen = new Set<string>();
	const { rows, unreadable } = parseInventory(file.source);
	const problems = unreadable.map((line) => `${file.path}:${line}: a token row needs 5 cells (global) or 6 (theme).`);
	for (const { line, name, mode, resolved, chosen, consumers } of rows) {
		const where = `${file.path}:${line}`;
		if (consumers === '') {
			problems.push(`${where}: ${name} names no consumers. Write "None in the pilot" when nothing uses it yet.`);
		}
		const key = mode === null ? name : `${name} ${mode}`;
		if (seen.has(key)) {
			problems.push(`${where}: ${key} has a second row.`);
		}
		seen.add(key);
		if (mode === null) {
			const value = tokens.globals.get(name);
			if (value === undefined) {
				problems.push(`${where}: ${name} is not in global.css.`);
			} else if (normalizeValue(value) !== normalizeValue(chosen)) {
				problems.push(`${where}: the chosen value of ${name} is not the value in global.css (${value}).`);
			} else if (chosen.includes('rem') && normalizeValue(pxToRem(resolved)) !== normalizeValue(chosen)) {
				problems.push(`${where}: the chosen value of ${name} is not its resolved pixel value divided by 16.`);
			}
		} else if (mode !== 'light' && mode !== 'dark') {
			problems.push(`${where}: "${mode}" is not a mode.`);
		} else {
			const value = tokens.themes[mode].get(name);
			const substituted = normalizeValue(resolveGlobals(chosen, tokens.globals));
			if (value === undefined) {
				problems.push(`${where}: ${name} is not set for ${mode} in theme.css.`);
			} else if (normalizeValue(value) !== normalizeValue(chosen)) {
				problems.push(`${where}: the chosen ${mode} value of ${name} is not the value in theme.css (${value}).`);
			} else if (substituted.includes('rem') && normalizeValue(pxToRem(resolved)) !== substituted) {
				problems.push(`${where}: the ${mode} value of ${name} does not resolve to its pixel value divided by 16.`);
			}
		}
	}
	for (const name of tokens.globals.keys()) {
		if (!seen.has(name)) {
			problems.push(`${file.path}: ${name} has no row.`);
		}
	}
	for (const mode of modes) {
		for (const name of tokens.themes[mode].keys()) {
			if (!seen.has(`${name} ${mode}`)) {
				problems.push(`${file.path}: ${name} has no ${mode} row.`);
			}
		}
	}
	return problems;
}

/** A family name without its quotes: one string, or identifiers joined by spaces. */
function familyName(parts: ValueNode[][]): string {
	const [first] = parts;
	return parts.length === 1 && first.length === 1 && first[0].type === 'string' ? first[0].value : parts.map(partText).join(' ');
}

/** The first family of a font-family stack. */
function firstFamily(value: string): string | undefined {
	const [first] = layersOf(value);
	return first === undefined ? undefined : familyName(first);
}

/** The family an @font-face rule declares. Undefined unless the descriptor names exactly one, with no comma, as browsers require. */
function faceFamily(value: string): string | undefined {
	const comma = parseValue(value).nodes.some((node) => node.type === 'div' && node.value === ',');
	return comma ? undefined : firstFamily(value);
}

/** Reports font families the font stylesheet and the font tokens disagree on. */
export function checkFonts(file: CheckedFile, tokens: TokenSet): string[] {
	const { root, declarations, problems } = readStylesheet(file);
	problems.push(...checkNoPx(file.path, root));
	if (root === null) {
		return problems;
	}
	const declared = new Set(declarations
		.filter(({ selector, property }) => selector === '@font-face' && property === 'font-family')
		.map(({ value }) => faceFamily(value)));
	for (const [name, value] of tokens.globals) {
		if (!name.startsWith('--global-bui-font-family-')) {
			continue;
		}
		const first = firstFamily(value);
		if (!first || !declared.has(first)) {
			problems.push(`${file.path}: ${name} starts with "${first}", which has no @font-face.`);
		}
	}
	return problems;
}

function cssFiles(folder: string): string[] {
	if (!existsSync(folder)) {
		return [];
	}
	return readdirSync(folder, { withFileTypes: true, recursive: true })
		.filter((entry) => entry.isFile() && entry.name.endsWith('.css'))
		.map((entry) => join(entry.parentPath, entry.name))
		.sort();
}

/** Every stylesheet of the package that must follow the token rules, apart from the token files. */
export function stylesheetPaths(packageDir: string): string[] {
	return [
		...cssFiles(join(packageDir, 'src', 'styles', 'foundation')),
		...cssFiles(join(packageDir, 'src', 'components')),
	];
}

/** Loads the package's token files. Throws with the problems if they break the rules. */
export function loadTokens(packageDir: string): TokenSet {
	const read = (path: string): CheckedFile => ({ path: relative(packageDir, path), source: readFileSync(path, 'utf8') });
	const tokensDir = join(packageDir, 'src', 'styles', 'tokens');
	const { tokens, problems } = readTokens(read(join(tokensDir, 'global.css')), read(join(tokensDir, 'theme.css')));
	if (problems.length > 0) {
		throw new Error(problems.join('\n'));
	}
	return tokens;
}

/** Runs every token check on the package in `packageDir`. Empty when all pass. */
export function checkPackageTokens(packageDir: string, extraStylesheets: string[] = []): string[] {
	const read = (path: string): CheckedFile => ({ path: relative(packageDir, path), source: readFileSync(path, 'utf8') });
	const tokensDir = join(packageDir, 'src', 'styles', 'tokens');
	const { tokens, problems } = readTokens(read(join(tokensDir, 'global.css')), read(join(tokensDir, 'theme.css')));
	problems.push(...checkInventory(read(join(tokensDir, 'inventory.md')), tokens));
	problems.push(...checkFonts(read(join(packageDir, 'src', 'fonts', 'fonts.css')), tokens));
	for (const path of [...stylesheetPaths(packageDir), ...extraStylesheets]) {
		problems.push(...checkStylesheet(read(path), tokens));
	}
	return problems;
}
