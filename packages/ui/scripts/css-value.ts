// Reads CSS values for the token checks. postcss-value-parser finds strings,
// comments, functions, commas and slashes. Its words can still hold several CSS
// tokens: `width>=640px`, `100%*2`, `[start]1rem[end]`, and a function name such
// as `2*var`. @csstools/css-tokenizer, a CSS Syntax Level 3 tokenizer, splits
// each word and each function name into its tokens, and comments become
// whitespace, so every check reads one CSS token per word.

import { type CSSToken, TokenType, tokenize } from '@csstools/css-tokenizer';
import valueParser from 'postcss-value-parser';

export type ValueNode = valueParser.Node;
export type FunctionNode = valueParser.FunctionNode;

/** The words that hold an identifier token, such as `red` or `start`. */
const identifiers = new WeakSet<ValueNode>();

/** The CSS tokens of a word or a function name, without the end-of-file token. */
function tokensOf(text: string): CSSToken[] {
	return tokenize({ css: text }).filter(([type]) => type !== TokenType.EOF);
}

function word([type, text, start]: CSSToken, base: number): valueParser.WordNode {
	const node: valueParser.WordNode = { type: 'word', value: text, sourceIndex: base + start, sourceEndIndex: base + start + text.length };
	if (type === TokenType.Ident) {
		identifiers.add(node);
	}
	return node;
}

/** True when a word is one identifier token, such as a keyword, a name or a grid line name. */
export function isIdentifier(node: ValueNode): boolean {
	return identifiers.has(node);
}

/** True when a function node calls `name`, written in any case, as CSS reads it. */
export function isCall(node: FunctionNode, name: string): boolean {
	return node.value.toLowerCase() === name;
}

/** Rewrites parsed nodes in place so each word is one CSS token and each comment is a space. */
function splitTokens(nodes: ValueNode[]): void {
	for (let index = nodes.length - 1; index >= 0; index--) {
		const node = nodes[index];
		if (node.type === 'comment') {
			nodes[index] = { type: 'space', value: ' ', sourceIndex: node.sourceIndex, sourceEndIndex: node.sourceEndIndex };
		} else if (node.type === 'word') {
			nodes.splice(index, 1, ...tokensOf(node.value).map((token) => word(token, node.sourceIndex)));
		} else if (node.type === 'function') {
			// `2*var(` is the operand 2, the delimiter * and the function var.
			const tokens = tokensOf(node.value);
			const last = tokens.at(-1);
			const name = last?.[0] === TokenType.Ident ? last : undefined;
			const operands = name === undefined ? tokens : tokens.slice(0, -1);
			const start = node.sourceIndex;
			node.sourceIndex = start + (name?.[2] ?? node.value.length);
			node.value = name?.[1] ?? '';
			if (!isCall(node, 'url')) {
				splitTokens(node.nodes);
			}
			nodes.splice(index, 0, ...operands.map((token) => word(token, start)));
		}
	}
}

/**
 * The value with the name of every unquoted url() written in lower case.
 * postcss-value-parser keeps only a lowercase `url(` opaque: it reads `/*` in
 * `URL(./a?b=/*) 1rem` as a comment that swallows the rest of the value. The
 * tokenizer finds each url token in any case, and the text keeps its length,
 * so every offset still points into the original value.
 */
function lowercaseUrlNames(value: string): string {
	let result = value;
	for (const [type, text, start] of tokenize({ css: value })) {
		if (type === TokenType.URL && text.slice(0, 4).toLowerCase() === 'url(') {
			result = `${result.slice(0, start)}url(${result.slice(start + 4)}`;
		}
	}
	return result;
}

/** A value parsed by postcss-value-parser, with one CSS token per word and comments as spaces. */
export function parseValue(value: string): valueParser.ParsedValue {
	const parsed = valueParser(lowercaseUrlNames(value));
	splitTokens(parsed.nodes);
	return parsed;
}

/**
 * The custom property a var() call reads, in its own case, and its fallback:
 * null without a comma, empty after a comma with nothing behind it.
 */
export function varParts(call: FunctionNode): { name: string; fallback: ValueNode[] | null } {
	const comma = call.nodes.findIndex((node) => node.type === 'div' && node.value === ',');
	const name = valueParser.stringify(comma === -1 ? call.nodes : call.nodes.slice(0, comma)).trim();
	return { name, fallback: comma === -1 ? null : call.nodes.slice(comma + 1) };
}

/** The text of value nodes, trimmed. */
export function partText(nodes: ValueNode | ValueNode[]): string {
	return valueParser.stringify(nodes).trim();
}

/**
 * The comma-separated layers of a value, each as its whitespace-separated
 * parts, each part as its nodes. A slash at the top level is a part of its
 * own. Empty layers are dropped.
 */
export function layersOf(value: string): ValueNode[][][] {
	const layers: ValueNode[][][] = [[]];
	let part: ValueNode[] | null = null;
	for (const node of parseValue(value).nodes) {
		const layer = layers[layers.length - 1];
		if (node.type === 'div' && node.value === ',') {
			layers.push([]);
			part = null;
		} else if (node.type === 'space') {
			part = null;
		} else if (node.type === 'div') {
			layer.push([node]);
			part = null;
		} else {
			if (part === null) {
				part = [];
				layer.push(part);
			}
			part.push(node);
		}
	}
	return layers.filter((layer) => layer.length > 0);
}

const closers: Partial<Record<TokenType, string>> = {
	[TokenType.Function]: ')',
	[TokenType.OpenParen]: ')',
	[TokenType.OpenSquare]: ']',
	[TokenType.OpenCurly]: '}',
};

/**
 * The first place @csstools/css-tokenizer finds that a value cannot be read:
 * a bracket that never closes (the outermost one), a closing bracket that
 * matches nothing open, an invalid url() or a string broken by a line end.
 * A url() in any case and a quoted string are single tokens, so brackets in
 * them never count. Null when the value reads cleanly.
 */
export function delimiterProblem(value: string): { offset: number; reason: string } | null {
	const open: { offset: number; opening: string; closer: string }[] = [];
	for (const [type, text, start] of tokenize({ css: value })) {
		const closer = closers[type];
		if (closer !== undefined) {
			open.push({ offset: start, opening: text, closer });
		} else if (type === TokenType.CloseParen || type === TokenType.CloseSquare || type === TokenType.CloseCurly) {
			if (open.at(-1)?.closer !== text) {
				return { offset: start, reason: `"${text}" closes nothing` };
			}
			open.pop();
		} else if (type === TokenType.BadURL) {
			return { offset: start, reason: 'the url() is not valid' };
		} else if (type === TokenType.BadString) {
			return { offset: start, reason: 'a string runs past the end of its line' };
		}
	}
	return open.length === 0 ? null : { offset: open[0].offset, reason: `"${open[0].opening}" is never closed` };
}
