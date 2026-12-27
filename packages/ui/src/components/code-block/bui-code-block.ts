// <bui-code-block>: a light editor panel with a file name and two views, a
// line-numbered listing with a copy button and a unified diff.
// Ported from Beautiful UI at d89776f, components/primitives/CodeBlock.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0023-code-block.md.

import { BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { resizeChildren } from '../../internal/indexed-list.js';
import { isBlank, setText } from '../../internal/text.js';
import template from './bui-code-block.html?raw';
import style from './bui-code-block.css?inline';

export type CodeBlockVariant = 'code' | 'diff';

/** A run of code within a diff row. `change` highlights it as added or removed. */
export interface CodeBlockPiece {
	text: string;
	change?: 'add' | 'del';
}

/** One row of a unified diff, in upstream's shape. */
export interface CodeBlockDiffRow {
	/** The line's number in the old text, a whole number of 0 or more. Shown on a `del` row. */
	old: number | null;
	/** The line's number in the new text, a whole number of 0 or more. Shown on every other row. */
	cur: number | null;
	/** Context, added or removed. */
	type: 'ctx' | 'add' | 'del';
	pieces: readonly CodeBlockPiece[];
}

/** Every string the element owns. */
export interface CodeBlockLabels {
	/** The copy button's text. */
	copy: string;
	/** The copy button's text and name after a copy, which is also announced. */
	copied: string;
	/** The copy button's accessible name at rest. */
	copyName: string;
	/** Tells assistive technology that a diff row is added. */
	addedLine: string;
	/** Tells assistive technology that a diff row is removed. */
	removedLine: string;
}

export const defaultCodeBlockLabels: Readonly<CodeBlockLabels> = Object.freeze({
	copy: 'Copy',
	copied: 'Copied',
	copyName: 'Copy code',
	addedLine: 'Added',
	removedLine: 'Removed',
});

/** Detail of `code-copied`: the text that was written to the clipboard. */
export interface CodeBlockCodeCopiedDetail {
	text: string;
}

/** The events the element dispatches. Each bubbles, crosses shadow roots and cannot be canceled. */
export interface CodeBlockEventMap {
	'code-copied': CustomEvent<CodeBlockCodeCopiedDetail>;
}

/** How long "Copied" shows after a copy, in milliseconds, as upstream has it. */
const copiedDuration = 1500;

/**
 * Upstream's one expression for its light coloring: strings and numbers, a
 * fixed list of keywords, and a name before a `(`. The groups name the kinds.
 */
const tokenPattern = /(?<literal>"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`]*`|\b\d+(?:\.\d+)?\b)|(?<keyword>\b(?:import|from|export|default|async|function|const|let|var|await|return|if|else|for|while|new|throw|try|catch|null|true|false|undefined)\b)|(?<call>[A-Za-z_$][\w$]*(?=\s*\())/g;

const labelKeys = Object.keys(defaultCodeBlockLabels);

function isLabelKey(key: string): key is keyof CodeBlockLabels {
	return labelKeys.includes(key);
}

function isLineNumber(value: unknown): value is number | null {
	return value === null || (typeof value === 'number' && Number.isInteger(value) && value >= 0);
}

/** Throws a TypeError unless `lines` is an array of strings with no holes. Returns a copy. */
function parseLines(lines: unknown): string[] {
	if (!Array.isArray(lines)) {
		throw new TypeError('setLines() expects an array of lines.');
	}
	// Array.from() visits the holes of a sparse array too.
	return Array.from(lines, (line: unknown, index) => {
		if (typeof line !== 'string') {
			throw new TypeError(`setLines() expects line ${index} to be a string.`);
		}
		return line;
	});
}

function parsePieces(pieces: unknown, row: number): CodeBlockPiece[] {
	if (!Array.isArray(pieces)) {
		throw new TypeError(`setDiff() expects the pieces of row ${row} to be an array.`);
	}
	return Array.from(pieces, (piece: unknown, index) => {
		if (typeof piece !== 'object' || piece === null) {
			throw new TypeError(`setDiff() expects piece ${index} of row ${row} to be an object.`);
		}
		const { text, change } = piece as Record<string, unknown>;
		if (typeof text !== 'string') {
			throw new TypeError(`setDiff() expects the text of piece ${index} of row ${row} to be a string.`);
		}
		if (change !== undefined && change !== 'add' && change !== 'del') {
			throw new TypeError(`setDiff() expects the change of piece ${index} of row ${row}, if any, to be "add" or "del".`);
		}
		return { text, change };
	});
}

/** Throws a TypeError unless `rows` is an array of diff rows with no holes. Returns copies. */
function parseDiff(rows: unknown): CodeBlockDiffRow[] {
	if (!Array.isArray(rows)) {
		throw new TypeError('setDiff() expects an array of rows.');
	}
	return Array.from(rows, (row: unknown, index) => {
		if (typeof row !== 'object' || row === null) {
			throw new TypeError(`setDiff() expects row ${index} to be an object.`);
		}
		const { old, cur, type, pieces } = row as Record<string, unknown>;
		if (!isLineNumber(old) || !isLineNumber(cur)) {
			throw new TypeError(`setDiff() expects the old and cur of row ${index} to be whole numbers of 0 or more, or null.`);
		}
		if (type !== 'ctx' && type !== 'add' && type !== 'del') {
			throw new TypeError(`setDiff() expects the type of row ${index} to be "ctx", "add" or "del".`);
		}
		return { old, cur, type, pieces: parsePieces(pieces, index) };
	});
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): CodeBlockLabels {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: CodeBlockLabels = { ...defaultCodeBlockLabels };
	for (const [key, value] of Object.entries(labels)) {
		if (!isLabelKey(key)) {
			throw new TypeError(`setLabels() does not know the label "${key}". Known labels: ${labelKeys.join(', ')}.`);
		}
		if (typeof value !== 'string') {
			throw new TypeError(`setLabels() expects a string for "${key}".`);
		}
		if (isBlank(value)) {
			throw new TypeError(`setLabels() expects "${key}" to have visible text.`);
		}
		parsed[key] = value;
	}
	return parsed;
}

/** `text` as nodes: each token in a span with its kind as the class, and the rest as plain text. */
function highlight(text: string): Node[] {
	const nodes: Node[] = [];
	let end = 0;
	for (const { 0: token, index, groups } of text.matchAll(tokenPattern)) {
		if (index > end) {
			nodes.push(document.createTextNode(text.slice(end, index)));
		}
		const span = document.createElement('span');
		span.className = groups?.literal !== undefined ? 'literal' : groups?.keyword !== undefined ? 'keyword' : 'call';
		span.textContent = token;
		nodes.push(span);
		end = index + token.length;
	}
	if (end < text.length) {
		nodes.push(document.createTextNode(text.slice(end)));
	}
	return nodes;
}

/** Shows `text` in `element` with its coloring. Text that is there already keeps its nodes, and so a selection in it. */
function setCode(element: Element, text: string): void {
	if (element.textContent !== text) {
		element.replaceChildren(...highlight(text));
	}
}

/** A copy of the one element a template of the element's own holds. */
function instantiate(source: HTMLTemplateElement | null): HTMLElement {
	const node = source?.content.firstElementChild?.cloneNode(true);
	if (!(node instanceof HTMLElement)) {
		throw new Error('<bui-code-block> is missing one of its templates.');
	}
	return node;
}

/** The part of the element's own markup that matches `selector`. */
function part(node: ParentNode, selector: string): HTMLElement {
	const found = node.querySelector<HTMLElement>(selector);
	if (!found) {
		throw new Error(`<bui-code-block> is missing "${selector}" in its template.`);
	}
	return found;
}

/**
 * A light editor panel. Its header shows a file name. Below it is one of two
 * views, which wrap long lines and share one light coloring.
 *
 * Host contract:
 * - The `variant` attribute and property: `code`, the default, shows the
 *   listing and the copy button. `diff` shows the diff and the counts of its
 *   added and removed rows. Any other value shows the listing.
 * - The `filename` attribute and property: the text in the header.
 * - `setLines(lines, copyText?)` supplies the listing, one string per numbered
 *   line, and what Copy writes: the lines joined with `\n` when left out.
 * - `setDiff(rows)` supplies the diff, `{ old, cur, type, pieces }` each. A
 *   `del` row shows the number `old` and every other row `cur`.
 * - `setLabels(labels)` overrides labels, starting from the defaults, so a
 *   label left out reverts.
 * - The three methods throw a TypeError for input of the wrong shape, and for
 *   a label that shows no text, and keep the state they had. They work before
 *   or after the element connects, once it is defined. The element keeps
 *   copies, and shows all text as text.
 * - The element writes to the clipboard itself. `code-copied` fires with
 *   `{ text }`, the text that was written, once per press, after the write
 *   succeeded and the button shows "Copied". The button returns after 1500ms.
 *   A write that fails, or a page without a clipboard, changes and reports
 *   nothing. So does a write that ends after the element left the document.
 *
 * Identity: lines and diff rows are matched by index, and the pieces of a row
 * by index within it. Each keeps its node while the list has an entry at its
 * index. Its content is made again only when its text changes, so a selection
 * in unchanged code survives an update. The two views hold separate data, and
 * changing `variant` keeps the nodes of both.
 */
@customElement('bui-code-block')
export class BuiCodeBlock extends BaseComponentElement<CodeBlockEventMap> {
	/** Which view shows. Reflects the `variant` attribute. */
	@bindAttribute<CodeBlockVariant>('variant')
	accessor variant: CodeBlockVariant = 'code';

	/** The text in the header. Reflects the `filename` attribute. */
	@bindAttribute('filename')
	accessor filename: string = '';

	@bindTemplateElement('.filename')
	private filenameText: HTMLElement | null = null;

	@bindTemplateElement('.copy')
	private copyButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.copy-text')
	private copyButtonText: HTMLElement | null = null;

	@bindTemplateElement('.announcement')
	private announcement: HTMLElement | null = null;

	@bindTemplateElement('.stat')
	private stat: HTMLElement | null = null;

	@bindTemplateElement('.added-count')
	private addedCount: HTMLElement | null = null;

	@bindTemplateElement('.removed-count')
	private removedCount: HTMLElement | null = null;

	@bindTemplateElement('.listing')
	private listing: HTMLElement | null = null;

	@bindTemplateElement('.diff')
	private diff: HTMLElement | null = null;

	@bindTemplateElement('.line-template')
	private lineTemplate: HTMLTemplateElement | null = null;

	@bindTemplateElement('.diff-row-template')
	private diffRowTemplate: HTMLTemplateElement | null = null;

	private lines: readonly string[] = [];

	/** What Copy writes. */
	private copyText = '';

	private rows: readonly CodeBlockDiffRow[] = [];

	private labels: Readonly<CodeBlockLabels> = defaultCodeBlockLabels;

	/** Whether the button shows "Copied". */
	private copied = false;

	/** One timer per copy whose 1500ms have not passed. Like upstream's, a later copy does not stop an earlier one's. */
	private readonly copiedTimers = new Set<number>();

	/** Counts the times the element left the document, so a write from before the last one is told apart. */
	private departures = 0;

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	/** Supplies the listing, and what Copy writes: `copyText`, or the lines joined with `\n`. The element keeps a copy. */
	setLines(lines: readonly string[], copyText?: string): void {
		const parsed = parseLines(lines);
		if (copyText !== undefined && typeof copyText !== 'string') {
			throw new TypeError('setLines() expects the copy text, if any, to be a string.');
		}
		this.lines = parsed;
		this.copyText = copyText ?? parsed.join('\n');
		if (this.live) {
			this.updateLines();
		}
	}

	/** Supplies the rows of the diff. The element keeps a copy. */
	setDiff(rows: readonly CodeBlockDiffRow[]): void {
		this.rows = parseDiff(rows);
		if (this.live) {
			this.updateDiff();
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<CodeBlockLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateCopyButton();
			this.updateDiff();
		}
	}

	/** Runs on connection and whenever an attribute changes while connected. */
	protected render(): void {
		if (!this.live) {
			this.live = true;
			this.updateLines();
			this.updateDiff();
			this.updateCopyButton();
		}
		this.updateHeaderAndView();
	}

	protected onConnected(): void {
		this.copyButton?.addEventListener('click', this.onCopyClick);
	}

	protected onDisconnected(): void {
		this.live = false;
		this.departures++;
		this.copyButton?.removeEventListener('click', this.onCopyClick);
		for (const timer of this.copiedTimers) {
			window.clearTimeout(timer);
		}
		this.copiedTimers.clear();
		this.copied = false;
	}

	@bind
	private async onCopyClick(): Promise<void> {
		const { copyText: text, departures } = this;
		try {
			// A page without a clipboard, such as an insecure one, throws here too.
			await navigator.clipboard.writeText(text);
		} catch {
			return;
		}
		if (departures !== this.departures) {
			return;
		}
		this.copied = true;
		this.updateCopyButton();
		const timer = window.setTimeout(() => {
			this.copiedTimers.delete(timer);
			this.copied = false;
			this.updateCopyButton();
		}, copiedDuration);
		this.copiedTimers.add(timer);
		this.emitEvent('code-copied', { text });
	}

	// DOM updates

	private updateHeaderAndView(): void {
		const { filenameText, copyButton, stat, listing, diff } = this;
		if (!filenameText || !copyButton || !stat || !listing || !diff) {
			return;
		}
		setText(filenameText, this.filename);
		const showsDiff = this.variant === 'diff';
		copyButton.hidden = showsDiff;
		listing.hidden = showsDiff;
		stat.hidden = !showsDiff;
		diff.hidden = !showsDiff;
	}

	private updateCopyButton(): void {
		const { copyButton, copyButtonText, announcement, copied, labels } = this;
		if (!copyButton || !copyButtonText || !announcement) {
			return;
		}
		copyButton.toggleAttribute('data-copied', copied);
		setText(copyButtonText, copied ? labels.copied : labels.copy);
		if (copied) {
			// The button's text is its name.
			copyButton.removeAttribute('aria-label');
		} else {
			copyButton.setAttribute('aria-label', labels.copyName);
		}
		setText(announcement, copied ? labels.copied : '');
	}

	private updateLines(): void {
		if (!this.listing) {
			return;
		}
		const nodes = resizeChildren(this.listing, this.lines.length, () => instantiate(this.lineTemplate));
		for (const [index, node] of nodes.entries()) {
			setText(part(node, '.number'), String(index + 1));
			setCode(part(node, '.code'), this.lines[index]);
		}
	}

	private updateDiff(): void {
		const { diff, addedCount, removedCount, rows, labels } = this;
		if (!diff || !addedCount || !removedCount) {
			return;
		}
		const typeTexts = { ctx: '', add: labels.addedLine, del: labels.removedLine };
		const nodes = resizeChildren(diff, rows.length, () => instantiate(this.diffRowTemplate));
		for (const [index, node] of nodes.entries()) {
			const { old, cur, type, pieces } = rows[index];
			node.dataset.type = type;
			setText(part(node, '.row-type'), typeTexts[type]);
			setText(part(node, '.number'), String((type === 'del' ? old : cur) ?? ''));
			const pieceNodes = resizeChildren(part(node, '.code'), pieces.length, () => document.createElement('span'));
			for (const [at, pieceNode] of pieceNodes.entries()) {
				const { text, change } = pieces[at];
				setCode(pieceNode, text);
				pieceNode.className = change === undefined ? '' : `change ${change}`;
			}
		}
		setText(addedCount, String(rows.filter(({ type }) => type === 'add').length));
		setText(removedCount, String(rows.filter(({ type }) => type === 'del').length));
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-code-block': BuiCodeBlock;
	}
}
