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

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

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

const tokenName = /^--(global|theme|component)-bui-[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Replaces comments with spaces, keeping line breaks so line numbers stay
 * right. A `/*` inside a quoted string is text, not a comment.
 */
function stripComments(css: string): string {
	let result = '';
	let index = 0;
	while (index < css.length) {
		const char = css[index];
		if (char === '"' || char === '\'') {
			const end = skipString(css, index);
			result += css.slice(index, end);
			index = end;
		} else if (char === '/' && css[index + 1] === '*') {
			const close = css.indexOf('*/', index + 2);
			const end = close === -1 ? css.length : close + 2;
			result += css.slice(index, end).replace(/[^\n]/g, ' ');
			index = end;
		} else {
			result += char;
			index++;
		}
	}
	return result;
}

/**
 * The index just past the string that opens at `start`, which holds a quote.
 * A backslash escapes the next character, so `"a\"b"` is one string.
 */
function skipString(value: string, start: number): number {
	const quote = value[start];
	let index = start + 1;
	while (index < value.length && value[index] !== quote) {
		index += value[index] === '\\' ? 2 : 1;
	}
	return Math.min(index + 1, value.length);
}

function lineAt(css: string, index: number): number {
	let line = 1;
	for (let i = 0; i < index; i++) {
		if (css[i] === '\n') {
			line++;
		}
	}
	return line;
}

/** The selector a chain of preludes applies to, with CSS nesting resolved and at-rules skipped. */
function resolveRule(preludes: string[]): string {
	let selectors: string[] = [];
	for (const prelude of preludes.filter((text) => !text.startsWith('@'))) {
		const parts = splitTopLevel(prelude, 'comma');
		selectors = selectors.length === 0
			? parts
			: selectors.flatMap((parent) => parts.map((part) => part.includes('&') ? part.replaceAll('&', parent) : `${parent} ${part}`));
	}
	return selectors.join(', ');
}

/**
 * Every declaration in a stylesheet with its innermost enclosing prelude.
 * Enough for the plain CSS this package writes: rules, at-rules and nesting.
 * Quoted strings, escaped quotes included, are opaque.
 */
export function parseDeclarations(source: string): Declaration[] {
	const css = stripComments(source);
	const declarations: Declaration[] = [];
	const preludes: string[] = [];
	let start = 0;
	let parens = 0;
	for (let i = 0; i < css.length; i++) {
		const char = css[i];
		if (char === '"' || char === '\'') {
			i = skipString(css, i) - 1;
		} else if (char === '(') {
			parens++;
		} else if (char === ')') {
			parens--;
		} else if (parens === 0 && (char === '{' || char === '}' || char === ';')) {
			const text = css.slice(start, i);
			if (char === '{') {
				preludes.push(text.trim().replace(/\s+/g, ' '));
			} else {
				const colon = text.indexOf(':');
				if (preludes.length > 0 && colon > 0 && text.trim() !== '') {
					const leading = text.length - text.trimStart().length;
					const comments = source.slice(start, start + leading).match(/\/\*[\s\S]*?\*\//g) ?? [];
					declarations.push({
						property: text.slice(0, colon).trim(),
						value: text.slice(colon + 1).trim(),
						selector: preludes[preludes.length - 1],
						preludes: [...preludes],
						rule: resolveRule(preludes),
						note: comments.map((comment) => comment.slice(2, -2).trim()).join(' '),
						line: lineAt(css, start + leading),
					});
				}
				if (char === '}') {
					preludes.pop();
				}
			}
			start = i + 1;
		}
	}
	return declarations;
}

/** Splits at top-level separators, ignoring those inside parentheses or quoted strings. */
export function splitTopLevel(value: string, separator: 'comma' | 'space'): string[] {
	const parts: string[] = [];
	let depth = 0;
	let current = '';
	for (let index = 0; index < value.length; index++) {
		const char = value[index];
		if (char === '"' || char === '\'') {
			const end = skipString(value, index);
			current += value.slice(index, end);
			index = end - 1;
			continue;
		}
		if (char === '(') {
			depth++;
		} else if (char === ')') {
			depth--;
		}
		const splits = depth === 0 && (separator === 'comma' ? char === ',' : /\s/.test(char));
		if (splits) {
			if (current.trim() !== '') {
				parts.push(current.trim());
			}
			current = '';
		} else {
			current += char;
		}
	}
	if (current.trim() !== '') {
		parts.push(current.trim());
	}
	return parts;
}

export interface VarCall {
	name: string;
	/** The fallback as written, or null when the call has none. */
	fallback: string | null;
}

/** A var() call and where it sits in the value: `start` at its name, `end` after its ")". */
interface VarSpan extends VarCall {
	start: number;
	end: number;
}

/**
 * The outermost var() calls in a value, as CSS reads them: the function name
 * in any case, as a whole identifier, and never inside a quoted string. The
 * custom property name keeps its case, since CSS compares it exactly.
 */
function varSpans(value: string): VarSpan[] {
	const spans: VarSpan[] = [];
	let index = 0;
	while (index < value.length) {
		const char = value[index];
		if (char === '"' || char === '\'') {
			index = skipString(value, index);
			continue;
		}
		if (!/var\(/iy.test(value.slice(index, index + 4)) || /[\w-]/.test(value[index - 1] ?? '')) {
			index++;
			continue;
		}
		const open = index + 4;
		let depth = 1;
		let close = open;
		while (close < value.length && depth > 0) {
			if (value[close] === '"' || value[close] === '\'') {
				close = skipString(value, close);
				continue;
			}
			depth += value[close] === '(' ? 1 : value[close] === ')' ? -1 : 0;
			close++;
		}
		const inner = value.slice(open, close - 1);
		const comma = splitTopLevel(inner, 'comma').length > 1 ? inner.indexOf(',') : -1;
		spans.push(comma === -1
			? { start: index, end: close, name: inner.trim(), fallback: null }
			: { start: index, end: close, name: inner.slice(0, comma).trim(), fallback: inner.slice(comma + 1).trim() });
		index = close;
	}
	return spans;
}

/** Every var() call in a value, nested ones included, outer calls first. */
export function findVarCalls(value: string): VarCall[] {
	return varSpans(value).flatMap(({ name, fallback }) => [
		{ name, fallback },
		...(fallback === null ? [] : findVarCalls(fallback)),
	]);
}

/** Collapses whitespace so two spellings of one value compare equal. */
export function normalizeValue(value: string): string {
	return value
		.replace(/\s+/g, ' ')
		.replace(/\s*,\s*/g, ', ')
		.replace(/\(\s+/g, '(')
		.replace(/\s+\)/g, ')')
		.trim();
}

/**
 * Replaces each read of a global with the global's value, however the var()
 * is spelled: `VAR(--global-bui-a)` and `var( --global-bui-a )` included.
 * Reads of anything else stay as written.
 */
export function resolveGlobals(value: string, globals: Map<string, string>): string {
	let result = '';
	let index = 0;
	for (const call of varSpans(value)) {
		const global = globals.get(call.name);
		if (global !== undefined) {
			result += value.slice(index, call.start) + global;
			index = call.end;
		}
	}
	return result + value.slice(index);
}

/** A value with every var() call, fallback included, replaced by a space. */
function withoutVarCalls(value: string): string {
	let result = '';
	let index = 0;
	for (const call of varSpans(value)) {
		result += `${value.slice(index, call.start)} `;
		index = call.end;
	}
	return result + value.slice(index);
}

/** Converts each pixel length to rem at a 16px root. */
export function pxToRem(value: string): string {
	return value.replace(/(-?\d*\.?\d+)px\b/g, (_match, number: string) => `${Number((Number(number) / 16).toFixed(6))}rem`);
}

function isSingleColor(value: string): boolean {
	return splitTopLevel(value, 'comma').length === 1 && splitTopLevel(value, 'space').length === 1;
}

function shadowLayer(layer: string): { geometry: string; color: string } {
	const parts = splitTopLevel(layer, 'space');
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
	const lightLayers = splitTopLevel(light, 'comma').map(shadowLayer);
	const darkLayers = splitTopLevel(dark, 'comma').map(shadowLayer);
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

export interface CheckedFile {
	/** Path shown in problems. */
	path: string;
	source: string;
}

/**
 * CSS with every quoted string and every url() argument blanked to spaces,
 * line breaks kept. Their text is never a CSS value: `content: "24px"` and
 * `url(./marker-24px.svg)` hold no length.
 */
export function blankOpaqueText(css: string): string {
	const blank = (text: string): string => text.replace(/[^\n]/g, ' ');
	let result = '';
	let index = 0;
	while (index < css.length) {
		const char = css[index];
		if (char === '"' || char === '\'') {
			const end = skipString(css, index);
			result += blank(css.slice(index, end));
			index = end;
		} else if (/url\(/iy.test(css.slice(index, index + 4)) && !/[\w-]/.test(css[index - 1] ?? '')) {
			let end = index + 4;
			while (end < css.length && css[end] !== ')') {
				end = css[end] === '"' || css[end] === '\'' ? skipString(css, end) : end + (css[end] === '\\' ? 2 : 1);
			}
			end = Math.min(end + 1, css.length);
			result += blank(css.slice(index, end));
			index = end;
		} else {
			result += char;
			index++;
		}
	}
	return result;
}

/** A pixel dimension token, in any case, that is not part of an identifier such as `icon-24px`. */
const px = /(?<![\w.-])-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?px(?![\w-])/i;

/** Reports each line that holds a pixel dimension, at-rule conditions included. */
function checkNoPx({ path, source }: CheckedFile): string[] {
	const css = blankOpaqueText(stripComments(source));
	return css.split('\n').flatMap((text, index) => px.test(text)
		? [`${path}:${index + 1}: uses px. Write rem or em; global.css records the pixel value in inventory.md.`]
		: []);
}

/** Reads global.css and theme.css, and reports every way they break the token rules. */
export function readTokens(globalFile: CheckedFile, themeFile: CheckedFile): { tokens: TokenSet; problems: string[] } {
	const problems = [...checkNoPx(globalFile), ...checkNoPx(themeFile)];
	const tokens: TokenSet = { globals: new Map(), themes: { light: new Map(), dark: new Map() } };

	for (const { property, value, preludes, line } of parseDeclarations(globalFile.source)) {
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
	for (const { property, value, preludes, line } of parseDeclarations(themeFile.source)) {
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
		const rest = splitTopLevel(withoutVarCalls(value).replace(/,/g, ' '), 'space');
		const raw = rest.filter((part) => part !== '0' && part !== 'inset');
		if (raw.length > 0) {
			problems.push(`${where}: ${property} contains the raw value ${raw.join(' ')}. Put it in a global token.`);
		}
		tokens.themes[mode].set(property, value);
	}
	for (const mode of modes) {
		if (colorSchemes.get(mode) !== mode) {
			problems.push(`${themeFile.path}: [data-theme='${mode}'] must set color-scheme: ${mode}.`);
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

/**
 * Calls `visit` for each character of a selector that sits outside quoted
 * strings, with the bracket depth before it. Attribute values stay opaque.
 */
function walkSelector(selector: string, visit: (char: string, index: number, depth: number) => void): void {
	let depth = 0;
	let index = 0;
	while (index < selector.length) {
		const char = selector[index];
		if (char === '"' || char === '\'') {
			index = skipString(selector, index);
			continue;
		}
		visit(char, index, depth);
		depth += char === '(' || char === '[' ? 1 : char === ')' || char === ']' ? -1 : 0;
		index++;
	}
}

/** The last compound selector of a complex selector: what the rule's declarations apply to. */
function subjectCompound(selector: string): string {
	let start = 0;
	walkSelector(selector, (char, index, depth) => {
		if (depth === 0 && /[\s>+~]/.test(char)) {
			start = index + 1;
		}
	});
	return selector.slice(start);
}

/** The simple selectors of a compound, such as `:is(:host)` and `.a` in `:is(:host).a`. */
function simpleSelectors(compound: string): string[] {
	const starts: number[] = [];
	walkSelector(compound, (char, index, depth) => {
		if (depth === 0 && /[.:#[]/.test(char) && compound[index - 1] !== ':') {
			starts.push(index);
		}
	});
	if (starts[0] !== 0) {
		starts.unshift(0);
	}
	return starts.map((start, i) => compound.slice(start, starts[i + 1])).filter((simple) => simple !== '');
}

/** CSS 2 pseudo-elements, which also take a single colon. */
const legacyPseudoElements = /^:(?:before|after|first-line|first-letter)$/i;

/**
 * True when one of the selectors in a list applies its declarations to the
 * host element itself: its subject compound holds `:host`, `:host(…)` or
 * `:host-context(…)`, in any case, directly or inside `:is()`, `:where()`,
 * `:matches()` or `:-webkit-any()`. A pseudo-element of the host, such as
 * `:host::before`, is another box and passes. Quoted attribute values are
 * never read as selectors.
 */
export function targetsHost(selectorList: string): boolean {
	return splitTopLevel(selectorList, 'comma').some((selector) => {
		const simples = simpleSelectors(subjectCompound(selector.trim()));
		if (simples.some((simple) => simple.startsWith('::') || legacyPseudoElements.test(simple))) {
			return false;
		}
		return simples.some((simple) => {
			if (/^:host(?:-context)?(?:\(.*\))?$/is.test(simple)) {
				return true;
			}
			const wrapper = /^:(?:is|where|matches|-webkit-any)\((.*)\)$/is.exec(simple);
			return wrapper !== null && targetsHost(wrapper[1]);
		});
	});
}

/**
 * A value with every read of a global or theme token removed, defaults
 * included, since checkStylesheet verifies those separately. A read of any
 * other custom property keeps its fallback, so a raw value hidden there counts.
 */
function withoutTokenReads(value: string): string {
	let result = '';
	let index = 0;
	for (const call of varSpans(value)) {
		result += value.slice(index, call.start);
		result += !/^--(global|theme)-bui-/.test(call.name) && call.fallback !== null ? ` ${withoutTokenReads(call.fallback)} ` : ' ';
		index = call.end;
	}
	return result + value.slice(index);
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

/**
 * The CSS value tokens of a value, scanned left to right as CSS reads them: a
 * hash, a number with its unit, or an identifier with a "(" when it opens a
 * function. Whitespace, commas, operators and brackets separate them.
 */
const valueToken = /#[\w-]+|[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?:%|[a-z]+)?|-{0,2}[a-z_][\w-]*\(?/gi;

/**
 * Raw design values in a declaration value: nonzero lengths and times in any
 * unit, and color literals. Keywords, identifiers such as keyframe names,
 * unitless numbers, percentages, angles and zero pass.
 */
export function rawValues(value: string): string[] {
	const text = blankOpaqueText(withoutTokenReads(value));
	const found: string[] = [];
	for (const [token] of text.matchAll(valueToken)) {
		if (token.startsWith('#')) {
			if (/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(token)) {
				found.push(token);
			}
			continue;
		}
		const number = /^[+-]?(\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(%|[a-z]+)?$/i.exec(token);
		if (number) {
			const unit = number[2]?.toLowerCase();
			if (unit && unit !== '%' && !unitsThatPass.has(unit) && Number.parseFloat(token) !== 0) {
				found.push(token);
			}
			continue;
		}
		const name = token.replace(/\($/, '').toLowerCase();
		if (token.endsWith('(') ? colorFunctions.has(name) : namedColors.has(name)) {
			found.push(token.endsWith('(') ? `${token}…)` : token);
		}
	}
	return found;
}

/** Reports every way a foundation or component stylesheet breaks the token rules. */
export function checkStylesheet(file: CheckedFile, tokens: TokenSet): string[] {
	const problems = checkNoPx(file);
	for (const { property, value, rule, note, line } of parseDeclarations(file.source)) {
		const where = `${file.path}:${line}`;
		if (/^--(global|theme)-bui-/.test(property)) {
			problems.push(`${where}: sets ${property}. Only global.css and theme.css set global and theme tokens. Read it with a default instead.`);
		} else if (property.startsWith('--component-bui-') && targetsHost(rule)) {
			problems.push(`${where}: sets ${property} on "${rule}". A token set on the host hides the value a host page sets around it. Read it with a fallback instead.`);
		}
		const raw = note.includes('bui-raw:') ? [] : rawValues(value);
		if (raw.length > 0) {
			problems.push(`${where}: ${property} uses the raw value ${raw.join(', ')}. Read a global token with its default, or mark a deliberate exception with a /* bui-raw: reason */ comment before the declaration.`);
		}
		for (const call of findVarCalls(value)) {
			if (/^--(global|theme)-bui-/.test(call.name)) {
				const expected = pointOfUseDefault(tokens, call.name);
				if (expected === null) {
					problems.push(`${where}: ${call.name} is not a token in global.css or theme.css.`);
				} else if (call.fallback === null) {
					problems.push(`${where}: ${call.name} has no default. Write var(${call.name}, ${expected}).`);
				} else if (normalizeValue(call.fallback) !== expected) {
					problems.push(`${where}: the default for ${call.name} does not match the token files. Write var(${call.name}, ${expected}).`);
				}
			} else if (call.name.startsWith('--component-bui-') && call.fallback === null) {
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

/** Reports font families the font stylesheet and the font tokens disagree on. */
export function checkFonts(file: CheckedFile, tokens: TokenSet): string[] {
	const declared = new Set(parseDeclarations(file.source)
		.filter(({ selector, property }) => selector === '@font-face' && property === 'font-family')
		.map(({ value }) => value.replace(/^["']|["']$/g, '')));
	const problems = checkNoPx(file);
	for (const [name, value] of tokens.globals) {
		if (!name.startsWith('--global-bui-font-family-')) {
			continue;
		}
		const first = splitTopLevel(value, 'comma')[0]?.replace(/^["']|["']$/g, '');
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
