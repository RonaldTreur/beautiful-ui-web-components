// <bui-filter-table>: a small task table with a row of status chips above it.
// A chip narrows the table to the rows of one status and shows their number.
// Ported from Beautiful UI at d89776f, components/primitives/FilterTable.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0022-filter-table.md.

import { BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { isBlank, setText } from '../../internal/text.js';
import template from './bui-filter-table.html?raw';
import style from './bui-filter-table.css?inline';

export type FilterTableStatus = 'todo' | 'progress' | 'done';

/** What the table shows: every row, or the rows of one status. */
export type FilterTableFilter = 'all' | FilterTableStatus;

/** One row, in upstream's shape. A blank text shows as an empty cell. */
export interface FilterTableRow {
	task: string;
	/** Shown as given. */
	date: string;
	status: FilterTableStatus;
	owner: string;
}

/** Every visible string and accessible name the element owns. */
export interface FilterTableLabels {
	taskColumn: string;
	dateColumn: string;
	statusColumn: string;
	ownerColumn: string;
	/** The chip that shows every row. */
	all: string;
	/** Each status label shows on its chip and on its pills. */
	todo: string;
	progress: string;
	done: string;
	/** Accessible name of the group of chips. */
	filtersLabel: string;
	/** Accessible name of the scrolling region around the table. */
	tableLabel: string;
}

export const defaultFilterTableLabels: Readonly<FilterTableLabels> = Object.freeze({
	taskColumn: 'Task name',
	dateColumn: 'Date',
	statusColumn: 'Status',
	ownerColumn: 'Owner',
	all: 'All',
	todo: 'To do',
	progress: 'In Progress',
	done: 'Completed',
	filtersLabel: 'Filter by status',
	tableLabel: 'Scrollable task table',
});

/** Detail of `filter-selected`: the filter the person chose. */
export interface FilterTableFilterSelectedDetail {
	filter: FilterTableFilter;
}

/** The events the element dispatches. Each bubbles, crosses shadow roots and cannot be canceled. */
export interface FilterTableEventMap {
	'filter-selected': CustomEvent<FilterTableFilterSelectedDetail>;
}

const labelKeys = Object.keys(defaultFilterTableLabels);

function isLabelKey(key: string): key is keyof FilterTableLabels {
	return labelKeys.includes(key);
}

function isStatus(value: unknown): value is FilterTableStatus {
	return value === 'todo' || value === 'progress' || value === 'done';
}

/** The filter a value names: `all` for a value that names none. */
function parseFilter(value: string | undefined): FilterTableFilter {
	return isStatus(value) ? value : 'all';
}

/** Throws a TypeError unless `rows` is an array of rows with no holes. Returns copies. */
function parseRows(rows: unknown): FilterTableRow[] {
	if (!Array.isArray(rows)) {
		throw new TypeError('setRows() expects an array of rows.');
	}
	// Array.from() visits the holes of a sparse array too.
	return Array.from(rows, (row: unknown, index) => {
		if (typeof row !== 'object' || row === null) {
			throw new TypeError(`setRows() expects row ${index} to be an object.`);
		}
		const { task, date, status, owner } = row as Record<string, unknown>;
		if (typeof task !== 'string' || typeof date !== 'string' || typeof owner !== 'string') {
			throw new TypeError(`setRows() expects the task, date and owner of row ${index} to be strings.`);
		}
		if (!isStatus(status)) {
			throw new TypeError(`setRows() expects the status of row ${index} to be "todo", "progress" or "done".`);
		}
		return { task, date, status, owner };
	});
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): FilterTableLabels {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: FilterTableLabels = { ...defaultFilterTableLabels };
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

/** The part of the element's own markup that matches `selector`. */
function part(node: ParentNode, selector: string): HTMLElement {
	const found = node.querySelector<HTMLElement>(selector);
	if (!found) {
		throw new Error(`<bui-filter-table> is missing "${selector}" in its template.`);
	}
	return found;
}

/** One chip's nodes. */
interface ChipView {
	readonly filter: FilterTableFilter;
	readonly button: HTMLElement;
	readonly label: HTMLElement;
	readonly count: HTMLElement;
}

/** One row's nodes. `node` is the box that collapses. */
interface RowView {
	readonly node: HTMLElement;
	readonly task: HTMLElement;
	readonly date: HTMLElement;
	readonly pill: HTMLElement;
	readonly owner: HTMLElement;
}

/**
 * A task table with four columns, and four chips that filter it by status.
 *
 * Host contract:
 * - `setRows(rows)` supplies the rows, `{ task, date, status, owner }` each,
 *   with the status `todo`, `progress` or `done`. Each chip counts its rows.
 * - The `filter` attribute and property: `all`, `todo`, `progress` or `done`.
 *   Left out, or any other value, every row shows.
 * - `setLabels(labels)` overrides labels, starting from the defaults, so a
 *   label left out reverts.
 * - Both methods throw a TypeError for input of the wrong shape, and for a
 *   label that shows no text, and keep the state they had. They work before or
 *   after the element connects, once it is defined. The element keeps copies.
 * - `filter-selected` fires with `{ filter }` when the person presses a chip
 *   that is not the selected one, after the element shows the change. Nothing
 *   the host does fires it.
 *
 * Identity: rows are matched by index. A row keeps its node while the list has
 * a row at its index: a longer list adds rows at the end, and a shorter one
 * removes only those past its end. The chips and the header cells never change
 * place, so replacing the rows keeps the filter, the focus and the scroll
 * position.
 *
 * A row the filter leaves out stays in place, collapsed and `inert`, so
 * assistive technology does not read it.
 */
@customElement('bui-filter-table')
export class BuiFilterTable extends BaseComponentElement<FilterTableEventMap> {
	/** Which rows show. Reflects the `filter` attribute. */
	@bindAttribute<FilterTableFilter>('filter')
	accessor filter: FilterTableFilter = 'all';

	@bindTemplateElement('.filters')
	private filters: HTMLElement | null = null;

	@bindTemplateElement('.region')
	private region: HTMLElement | null = null;

	@bindTemplateElement('.rows')
	private rowList: HTMLElement | null = null;

	@bindTemplateElement('.row-template')
	private rowTemplate: HTMLTemplateElement | null = null;

	private rows: readonly FilterTableRow[] = [];

	private labels: Readonly<FilterTableLabels> = defaultFilterTableLabels;

	private chips: readonly ChipView[] = [];

	private rowViews: RowView[] = [];

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	/** Supplies the rows. A row keeps its node while the list has a row at its index. The element keeps a copy. */
	setRows(rows: readonly FilterTableRow[]): void {
		this.rows = parseRows(rows);
		if (this.live) {
			this.updateRows();
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<FilterTableLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateLabels();
		}
	}

	/** Runs on connection and whenever `filter` changes while connected. */
	protected render(): void {
		if (!this.live) {
			this.live = true;
			if (this.chips.length === 0) {
				this.chips = this.findChips();
			}
			this.updateRows();
			this.updateLabels();
		}
		this.updateFilter();
	}

	protected onConnected(): void {
		this.filters?.addEventListener('click', this.onFiltersClick);
	}

	protected onDisconnected(): void {
		this.live = false;
		this.filters?.removeEventListener('click', this.onFiltersClick);
	}

	@bind
	private onFiltersClick(event: MouseEvent): void {
		const { target } = event;
		const chip = this.chips.find(({ button }) => target instanceof Node && button.contains(target));
		if (!chip || chip.filter === parseFilter(this.filter)) {
			return;
		}
		const { filter } = chip;
		// Renders the new filter at once, so a listener sees a settled element.
		this.filter = filter;
		this.emitEvent('filter-selected', { filter });
	}

	// DOM updates

	private findChips(): ChipView[] {
		return [...this.contentRoot.querySelectorAll<HTMLElement>('.filter')].map((button) => ({
			filter: parseFilter(button.dataset.filter),
			button,
			label: part(button, '.filter-label'),
			count: part(button, '.count'),
		}));
	}

	private createRow(): RowView {
		const node = this.rowTemplate?.content.firstElementChild?.cloneNode(true);
		if (!(node instanceof HTMLElement)) {
			throw new Error('<bui-filter-table> is missing its row template.');
		}
		return {
			node,
			task: part(node, '.task'),
			date: part(node, '.date'),
			pill: part(node, '.pill'),
			owner: part(node, '.owner'),
		};
	}

	private updateRows(): void {
		for (const { node } of this.rowViews.splice(this.rows.length)) {
			node.remove();
		}
		for (const [index, row] of this.rows.entries()) {
			const kept = this.rowViews[index];
			const view = kept ?? this.createRow();
			setText(view.task, row.task);
			setText(view.date, row.date);
			setText(view.pill, this.labels[row.status]);
			setText(view.owner, row.owner);
			view.pill.dataset.status = row.status;
			this.updateRowShown(view, row);
			if (!kept) {
				// Added in its final state, so nothing of it animates.
				this.rowViews.push(view);
				this.rowList?.append(view.node);
			}
		}
		for (const { filter, count } of this.chips) {
			setText(count, String(this.rows.filter(({ status }) => filter === 'all' || status === filter).length));
		}
	}

	private updateLabels(): void {
		const { labels } = this;
		this.filters?.setAttribute('aria-label', labels.filtersLabel);
		this.region?.setAttribute('aria-label', labels.tableLabel);
		for (const { filter, label } of this.chips) {
			setText(label, labels[filter]);
		}
		for (const column of this.contentRoot.querySelectorAll<HTMLElement>('.column')) {
			const key = column.dataset.label ?? '';
			if (isLabelKey(key)) {
				setText(column, labels[key]);
			}
		}
		for (const [index, { pill }] of this.rowViews.entries()) {
			setText(pill, labels[this.rows[index].status]);
		}
	}

	private updateFilter(): void {
		const selected = parseFilter(this.filter);
		for (const { filter, button } of this.chips) {
			button.setAttribute('aria-pressed', String(filter === selected));
		}
		for (const [index, view] of this.rowViews.entries()) {
			this.updateRowShown(view, this.rows[index]);
		}
	}

	/** Opens or collapses a row. The stylesheet draws an inert row collapsed. */
	private updateRowShown({ node }: RowView, { status }: FilterTableRow): void {
		const selected = parseFilter(this.filter);
		node.inert = selected !== 'all' && status !== selected;
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-filter-table': BuiFilterTable;
	}
}
