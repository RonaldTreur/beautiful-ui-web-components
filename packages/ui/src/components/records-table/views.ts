// The nodes of a records table: its headers, rows, cells and summary cells.

import { setText } from '../../internal/text.js';
import { type ParsedCell, type ParsedColumn, type ParsedTag, type RecordsTableColumnKind, textOf } from './data.js';
import { type RecordsTableLabels, fill } from './labels.js';

/** The node inside `root` that matches `selector`. */
export function part<Part extends Element = HTMLElement>(root: ParentNode, selector: string): Part {
	const found = root.querySelector<Part>(selector);
	if (!found) {
		throw new Error(`<bui-records-table> is missing "${selector}" in its template.`);
	}
	return found;
}

/** Makes copies of what the element's own templates hold. */
export class Templates {
	constructor(private readonly root: ParentNode) {}

	copy(name: string): HTMLElement {
		const node = document.importNode(part<HTMLTemplateElement>(this.root, `.${name}-template`).content, true).firstElementChild;
		if (!(node instanceof HTMLElement)) {
			throw new Error(`<bui-records-table> has an empty "${name}" template.`);
		}
		return node;
	}

	icon(name: string): SVGElement {
		const { content } = part<HTMLTemplateElement>(this.root, '.icon-templates');
		return document.importNode(part<SVGElement>(content, `[data-icon="${name}"]`), true);
	}

	/** Shows the glyph `name` in `holder`, or hides `holder` without one. */
	showIcon(holder: HTMLElement, name: string | null): void {
		holder.hidden = name === null;
		if (holder.getAttribute('data-icon') !== name) {
			setAttribute(holder, 'data-icon', name);
			holder.replaceChildren(...name === null ? [] : [this.icon(name)]);
		}
	}
}

export interface HeaderView {
	readonly node: HTMLElement;
	readonly col: HTMLTableColElement;
	/** Holds the icon and the label of a column without a panel. */
	readonly title: HTMLElement;
	/** Holds them while the header opens a panel. */
	readonly trigger: HTMLButtonElement;
	readonly label: HTMLElement;
	readonly sort: HTMLElement;
	readonly handle: HTMLElement;
	/** The checkbox for every row, which only the first header shows. */
	readonly checkbox: HTMLInputElement;
	readonly icon: HTMLElement;
}

/** A header whose button opens `panel`. */
export function createHeader(templates: Templates, panel: HTMLElement): HeaderView {
	const node = templates.copy('header');
	const trigger = part<HTMLButtonElement>(node, '.trigger');
	// As the panel's invoker, a press on it does not count as one outside the panel.
	trigger.popoverTargetElement = panel;
	return {
		node,
		col: document.createElement('col'),
		title: part(node, '.header-title'),
		trigger,
		label: part(node, '.header-label'),
		sort: part(node, '.sort'),
		handle: part(node, '.handle'),
		checkbox: part(node, 'input'),
		icon: part(node, '.header-icon'),
	};
}

/** The tags of a cell, with the sizes that say how many fit. */
export interface TagsView {
	readonly node: HTMLElement;
	readonly more: HTMLElement;
	/** Matched by position. */
	readonly tags: HTMLElement[];
	/** The width of each tag, and last of the chip that counts the rest. Null until they are measured. */
	widths: number[] | null;
}

/** The parts of a row's first cell. */
export interface RecordView {
	readonly number: HTMLElement;
	readonly checkbox: HTMLInputElement;
	readonly mark: HTMLElement;
	readonly name: HTMLElement;
	/** Stands in for the initial and the name while the cell is pending. */
	calculating: HTMLElement | null;
}

export interface CellView {
	readonly node: HTMLElement;
	/** What the cell shows now. Null while it is blank or has text of its own. */
	content: HTMLElement | null;
	kind: RecordsTableColumnKind | 'calculating' | null;
	tags: TagsView | null;
	/** While the cell is the first of its row. */
	record: RecordView | null;
}

export function createCell(): CellView {
	return { node: document.createElement('td'), content: null, kind: null, tags: null, record: null };
}

/** Shows `cell` as its column's kind has it, or that it is being calculated. What stays the same keeps its nodes. */
export function updateCell(templates: Templates, view: CellView, kind: RecordsTableColumnKind, cell: ParsedCell, isPending: boolean, labels: RecordsTableLabels): void {
	const isPrimary = kind === 'primary';
	// The first cell of a row keeps the row's number and its checkbox.
	const shown = isPending && !isPrimary ? 'calculating' : kind;
	const isEmpty = shown === 'tags' ? cell.tags.length === 0 : !isPrimary && shown !== 'calculating' && textOf(cell, kind) === '';
	view.node.classList.toggle('primary', isPrimary);
	if (shown === 'text' || isEmpty) {
		if (view.content) {
			view.content.remove();
			view.content = null;
			view.tags = null;
			view.record = null;
		}
		view.kind = null;
		setText(view.node, isEmpty ? '—' : cell.text);
		view.node.toggleAttribute('data-muted', isEmpty || cell.muted);
		return;
	}
	if (view.kind !== shown || !view.content) {
		view.content = templates.copy(shown);
		view.kind = shown;
		view.tags = shown === 'tags' ? { node: view.content, more: part(view.content, '.more'), tags: [], widths: null } : null;
		view.record = isPrimary ? {
			number: part(view.content, '.number'),
			checkbox: part(view.content, 'input'),
			mark: part(view.content, '.mark'),
			name: part(view.content, '.name'),
			calculating: null,
		} : null;
		view.node.replaceChildren(view.content);
		view.node.removeAttribute('data-muted');
	}
	if (view.record) {
		updateRecord(view.record, cell, labels);
		view.record.mark.hidden = isPending;
		view.record.name.hidden = isPending;
		if (isPending) {
			view.record.calculating ??= templates.copy('calculating');
			setText(part(view.record.calculating, '.calculating-text'), labels.calculating);
			view.record.name.after(view.record.calculating);
		} else {
			view.record.calculating?.remove();
		}
	} else if (view.tags) {
		updateTags(view.tags, cell.tags);
	} else if (shown === 'calculating') {
		setText(part(view.content, '.calculating-text'), labels.calculating);
	} else if (shown === 'status') {
		part(view.content, '.dot').dataset.tone = cell.tone ?? 'neutral';
		setText(part(view.content, '.status-text'), cell.text);
	} else {
		updateLink(view.content, cell);
		setText(part(view.content, '.link-label'), cell.text);
	}
}

/** Makes `link` a link to the cell's address, or plain text without one. */
function updateLink(link: HTMLElement, { text, href }: ParsedCell): void {
	setAttribute(link, 'title', text);
	setAttribute(link, 'href', href ?? null);
}

function updateTags(view: TagsView, tags: readonly ParsedTag[]): void {
	while (view.tags.length > tags.length) {
		view.tags.pop()?.remove();
		view.widths = null;
	}
	for (const [index, { text, color }] of tags.entries()) {
		let tag = view.tags.at(index);
		if (!tag) {
			tag = document.createElement('li');
			tag.className = 'tag';
			view.tags.push(tag);
			view.more.before(tag);
		}
		if (tag.textContent !== text) {
			tag.textContent = text;
			view.widths = null;
		}
		setAttribute(tag, 'data-color', color);
	}
	setAttribute(view.node, 'title', tags.map(({ text }) => text).join(', '));
}

/** Upstream's 4px between two tags. */
const tagGap = 4;

/** Measures the tags of every view. All are written before the first is read, so the page lays out once. */
export function measureTags(views: readonly TagsView[]): void {
	for (const { more, tags } of views) {
		// As upstream does, room is kept for the longest text the chip can have.
		setText(more, `+${tags.length}`);
	}
	for (const view of views) {
		view.widths = [...view.tags, view.more].map((node) => node.offsetWidth);
	}
}

/** Shows the tags that fit in `available` pixels, and a chip that counts the rest. */
export function fitTags({ more, tags, widths }: TagsView, available: number): void {
	if (!widths) {
		return;
	}
	const moreWidth = widths[tags.length];
	let used = 0;
	let count = 0;
	for (; count < tags.length; count++) {
		const next = used + (count > 0 ? tagGap : 0) + widths[count];
		const isLast = count === tags.length - 1;
		if (next + (isLast ? 0 : tagGap + moreWidth) > available) {
			break;
		}
		used = next;
	}
	for (const [index, tag] of tags.entries()) {
		tag.toggleAttribute('data-rest', index >= count);
	}
	setText(more, `+${tags.length - count}`);
	more.toggleAttribute('data-rest', count === tags.length);
}

export interface RowView {
	readonly node: HTMLElement;
	/** The empty cell under the last header. */
	readonly end: HTMLElement;
	/** By column key. */
	readonly cells: Map<string, CellView>;
}

export function createRow(templates: Templates): RowView {
	const node = templates.copy('row');
	return {
		node,
		end: part(node, '.end'),
		cells: new Map(),
	};
}

/** Shows the first cell of a row. */
function updateRecord({ checkbox, mark, name }: RecordView, cell: ParsedCell, labels: RecordsTableLabels): void {
	const text = cell.text || labels.untitled;
	setText(name, text);
	updateLink(name, { ...cell, text });
	// By code point, so that a letter outside the basic plane stays whole.
	setText(mark, ([...text.trim()].at(0) ?? '').toUpperCase());
	updateCheckbox(checkbox, fill(labels.selectRow, 'name', text));
}

function updateCheckbox(checkbox: HTMLInputElement, name: string): void {
	setAttribute(checkbox, 'aria-label', name);
	setAttribute(checkbox.closest('label') ?? checkbox, 'title', name);
}

/** What a summary cell shows: a summary, the number of rows, a button or a dash. */
export type SummaryContent = { readonly summary: ParsedCell } | { readonly count: number } | 'action' | 'blank';

/** Shows a summary cell. A button that stays keeps its node. */
export function updateSummary(templates: Templates, node: HTMLElement, content: SummaryContent, labels: RecordsTableLabels): void {
	if (content === 'action') {
		let button = node.querySelector<HTMLElement>('.action');
		if (!button) {
			button = templates.copy('action');
			node.replaceChildren(button);
		}
		setText(part(button, '.action-text'), labels.addCalculation);
		return;
	}
	const value = document.createElement('span');
	value.className = 'summary';
	if (content === 'blank') {
		value.textContent = '—';
		value.toggleAttribute('data-muted', true);
	} else if ('summary' in content) {
		const { text, tone, muted } = content.summary;
		if (tone) {
			const dot = document.createElement('span');
			dot.className = 'dot';
			dot.dataset.tone = tone;
			value.append(dot);
		}
		value.append(text);
		value.toggleAttribute('data-muted', muted);
	} else {
		const [before, ...after] = labels.rowCount.split('{count}');
		value.append(before);
		for (const text of after) {
			const number = document.createElement('span');
			number.className = 'count';
			number.textContent = String(content.count);
			value.append(number, text);
		}
	}
	// Nothing in a summary takes focus, so the whole of it can be replaced.
	if (!node.firstElementChild?.isEqualNode(value)) {
		node.replaceChildren(value);
	}
}

export function updateHeader(templates: Templates, view: HeaderView, column: ParsedColumn, labels: RecordsTableLabels): void {
	const { node, title, trigger, label, sort, handle, checkbox, icon } = view;
	const isPrimary = column.kind === 'primary';
	node.classList.toggle('primary', isPrimary);
	// The name of the column alone, without those of its controls.
	setAttribute(node, 'aria-label', column.label);
	setText(label, column.label);
	sort.hidden = !column.sortable;
	setAttribute(sort, 'aria-label', fill(labels.sortBy, 'label', column.label));
	setAttribute(handle, 'aria-label', fill(labels.resizeColumn, 'label', column.label));
	setAttribute(handle, 'aria-valuemin', String(column.minWidth));
	part(node, '.checkbox').hidden = !isPrimary;
	updateCheckbox(checkbox, labels.selectAll);
	templates.showIcon(icon, isPrimary ? null : column.icon ?? null);
	// The label is the button's content while there is a panel to open.
	const holder = column.config ? trigger : title;
	if (label.parentElement !== holder) {
		holder.append(icon, label);
	}
	title.hidden = column.config !== null;
	trigger.hidden = column.config === null;
}

/** Writes an attribute only when it differs. Null removes it. */
export function setAttribute(node: Element, name: string, value: string | null): void {
	if (value === null) {
		node.removeAttribute(name);
	} else if (node.getAttribute(name) !== value) {
		node.setAttribute(name, value);
	}
}

/** Whether `node` can still have focus after an update. */
export function canHoldFocus(node: Element): boolean {
	return node.isConnected && !node.closest('[hidden]') && !(node instanceof HTMLAnchorElement && !node.hasAttribute('href'));
}

