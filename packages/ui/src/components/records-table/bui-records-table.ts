// <bui-records-table>: a grid of records with a first column that stays in
// view, row selection, sorting, resizable columns and a summary row.
// Ported from Beautiful UI at d89776f, components/primitives/RecordsTable.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0038-records-table.md.

import { AttributeType, BaseComponentElement, bind, bindAttribute, customElement } from '../../base/base-component.js';
import { orderChildren } from '../../internal/keyed-list.js';
import { isBlank, setText } from '../../internal/text.js';
import {
	type ParsedCell,
	type ParsedColumn,
	type ParsedRow,
	type RecordsTableColumn,
	type RecordsTableRow,
	type RecordsTableSortDirection,
	type RecordsTableSummary,
	cellOf,
	parseColumns,
	parseIds,
	parseRows,
	parseSummaries,
	parseWidths,
	sortRows,
} from './data.js';
import { type RecordsTableLabels, defaultRecordsTableLabels, fill, parseLabels } from './labels.js';
import {
	type HeaderView,
	type RecordView,
	type RowView,
	type TagsView,
	Templates,
	canHoldFocus,
	createCell,
	createHeader,
	createRow,
	fitTags,
	measureTags,
	part,
	setAttribute,
	updateCell,
	updateHeader,
	updateSummary,
} from './views.js';
import template from './bui-records-table.html?raw';
import style from './bui-records-table.css?inline';

export type {
	RecordsTableCell,
	RecordsTableColumn,
	RecordsTableColumnIcon,
	RecordsTableColumnKind,
	RecordsTableLinkCell,
	RecordsTablePrimaryCell,
	RecordsTableRow,
	RecordsTableSortDirection,
	RecordsTableStatusCell,
	RecordsTableSummary,
	RecordsTableTag,
	RecordsTableTagColor,
	RecordsTableTagsCell,
	RecordsTableTextCell,
	RecordsTableTone,
} from './data.js';
export { type RecordsTableLabels, defaultRecordsTableLabels } from './labels.js';

/** Detail of `sort-changed`: the column that sorts now, and which way. */
export interface RecordsTableSortChangedDetail {
	key: string;
	direction: RecordsTableSortDirection;
}

/** Detail of `selection-changed`: the ids of the selected rows, in the order shown. */
export interface RecordsTableSelectionChangedDetail {
	ids: string[];
}

/** Detail of `columns-resized`: the width of every column in CSS pixels, by key. */
export interface RecordsTableColumnsResizedDetail {
	widths: Record<string, number>;
}

/** Detail of `summary-requested`: the column whose "Add calculation" button was pressed. */
export interface RecordsTableSummaryRequestedDetail {
	key: string;
}

/** The events the element dispatches. Each bubbles, crosses shadow roots and cannot be canceled. */
export interface RecordsTableEventMap {
	'sort-changed': CustomEvent<RecordsTableSortChangedDetail>;
	'selection-changed': CustomEvent<RecordsTableSelectionChangedDetail>;
	'columns-resized': CustomEvent<RecordsTableColumnsResizedDetail>;
	'summary-requested': CustomEvent<RecordsTableSummaryRequestedDetail>;
}

const defaultLabel = 'Records';

/** The width of the empty last column, in CSS pixels. */
const endWidth = 100;

/** How far an arrow key moves the edge of a column, in CSS pixels, without and with Shift. */
const keyStep = 10;
const bigKeyStep = 50;

/** A press on a handle that has not ended. */
interface Drag {
	readonly pointerId: number;
	readonly key: string;
	readonly handle: HTMLElement;
	readonly startX: number;
	readonly startWidth: number;
}

/**
 * A grid of records. The first column holds the row's number, its checkbox, an
 * initial and its name, and stays in view while the others scroll. Rows can be
 * selected and sorted, and columns resized. A summary row stays at the bottom.
 *
 * Host contract:
 * - The `label` attribute names the table: "Records" when it is left out or
 *   blank. With the `fill` attribute the table fills its container and drops
 *   its border, corners and shadow.
 * - `setColumns(columns)`, `setRows(rows)` and `setSummaries(summaries)` supply
 *   the content. A cell that is missing, blank or of the wrong shape shows a
 *   dash, and a blank name the `untitled` label. An address becomes a link only
 *   when it is an absolute http: or https: URL.
 * - The `sort-key` and `sort-direction` attributes and their properties say
 *   which column sorts, and which way. Without `sort-key`, or with one that
 *   names no column, the rows keep the order given. The element sets both when
 *   the person presses a sort button.
 * - `setSelection(ids)` selects rows and ignores an id that no row has. The
 *   `selection` property is a copy of the selected ids, in the order shown.
 * - `setColumnWidths(widths)` sets widths by key, not below a column's
 *   `minWidth`. Until it is called the element shares its own width between
 *   the columns at its first layout, and then keeps every width.
 * - `setLabels(labels)` overrides labels, starting from the defaults, so a
 *   label left out reverts.
 * - Each method throws a TypeError for input it does not take and keeps the
 *   state it had. They work before or after the element connects, once it is
 *   defined. The element keeps copies.
 * - `sort-changed`, `selection-changed`, `columns-resized` and
 *   `summary-requested` report what the person did, after the element shows
 *   it. Nothing the host does fires them. Each detail is a new object.
 *
 * Pointer rules of a drag (decisions 0008 and 0029): only the primary button
 * starts one, and a second pointer does not join it. The handle captures the
 * pointer, so nothing is added to the window or the document. Release,
 * `pointercancel`, lost capture and a move without the primary button end it,
 * and `columns-resized` fires if the width changed. `setColumns()` without the
 * column, `setColumnWidths()` with it, and removing the element end it without
 * an event. Every other update leaves it running.
 *
 * Identity: rows are matched by `id`, columns by `key`, a cell by its column's
 * key within its row, and a tag by its position in its cell. A row or a column
 * keeps its nodes while the data holds it, wherever it moves.
 *
 * Focus: an update never moves or recreates the node that has focus while its
 * row or column stays. When the control that has focus goes, focus moves to
 * the scrolling region.
 *
 * `addEventListener()` knows the detail type of each event.
 */
@customElement('bui-records-table')
export class BuiRecordsTable extends BaseComponentElement<RecordsTableEventMap> {
	/** The table's name. Reflects the `label` attribute. */
	@bindAttribute('label')
	accessor label = defaultLabel;

	/** Whether the table fills its container. Reflects the `fill` attribute, which the stylesheet reads. */
	@bindAttribute('fill', { type: AttributeType.Boolean })
	accessor fill = false;

	/** The key of the column that sorts. Reflects the `sort-key` attribute. Any other value keeps the order given. */
	@bindAttribute('sort-key')
	accessor sortKey = '';

	/** Which way the column sorts. Reflects the `sort-direction` attribute. Any value but `descending` sorts ascending. */
	@bindAttribute<RecordsTableSortDirection>('sort-direction')
	accessor sortDirection: RecordsTableSortDirection = 'ascending';

	private readonly shell = part(this.contentRoot, '.shell');
	private readonly region = part(this.contentRoot, '.region');
	private readonly space = part(this.contentRoot, '.space');
	private readonly table = part(this.contentRoot, '.table');
	private readonly colgroup = part(this.contentRoot, 'colgroup');
	private readonly endCol = part(this.contentRoot, '.end-col');
	private readonly headerRow = part(this.contentRoot, '.headers');
	private readonly endHeader = part(this.contentRoot, '.headers .end');
	private readonly body = part(this.contentRoot, '.rows');
	private readonly summaryRow = part(this.contentRoot, '.summaries');
	private readonly endSummary = part(this.contentRoot, '.summaries .end');
	private readonly fontProbe = part(this.contentRoot, '.font-probe');
	private readonly templates = new Templates(this.contentRoot);

	private columns: readonly ParsedColumn[] = [];

	/** In the order given. */
	private rows: readonly ParsedRow[] = [];

	private summaries: ReadonlyMap<string, ParsedCell> = new Map();

	private selected: ReadonlySet<string> = new Set();

	private labels: Readonly<RecordsTableLabels> = defaultRecordsTableLabels;

	/** The width of each column, by key. Before the columns arrive, what the host set for them. */
	private widths: ReadonlyMap<string, number> = new Map();

	private endWidth = endWidth;

	/** Whether every width is final. Until then the table shares its own width between the columns. */
	private widthsFixed = false;

	private readonly headerViews = new Map<string, HeaderView>();

	private readonly summaryCells = new Map<string, HTMLElement>();

	private readonly rowViews = new Map<string, RowView>();

	/** Watches the space for the table until the widths are fixed, and the font of the tags, while connected. */
	private readonly observer = new ResizeObserver(() => this.onLayout());

	private drag: Drag | null = null;

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	/** A copy of the ids of the selected rows, in the order shown. */
	get selection(): string[] {
		return this.sortedRows().filter(({ id }) => this.selected.has(id)).map(({ id }) => id);
	}

	/** Replaces the columns. A column that stays keeps its width. A new one starts at its own. The element keeps a copy. */
	setColumns(columns: readonly RecordsTableColumn[]): void {
		const next = parseColumns(columns);
		const known = new Set(this.columns.map(({ key }) => key));
		this.widths = new Map(next.map(({ key, width, minWidth }) => {
			// A width the host set before the column came can be too small for it.
			const kept = this.widthsFixed ? this.widths.get(key) : undefined;
			return [key, kept === undefined ? width : known.has(key) ? kept : Math.max(minWidth, kept)];
		}));
		this.columns = next;
		if (this.drag && !this.widths.has(this.drag.key)) {
			this.endDrag();
		}
		this.apply(() => {
			this.updateColumns();
			this.updateRows();
			this.updateSummaries();
		});
	}

	/** Replaces the rows. A row that stays keeps its nodes and its selection. The element keeps a copy. */
	setRows(rows: readonly RecordsTableRow[]): void {
		this.rows = parseRows(rows);
		this.selected = new Set(this.rows.map(({ id }) => id).filter((id) => this.selected.has(id)));
		this.apply(() => {
			this.updateRows();
			this.updateSummaries();
		});
	}

	/** Selects the rows with these ids and no others. Ids that no row has are ignored. */
	setSelection(ids: readonly string[]): void {
		const wanted = parseIds(ids);
		this.selected = new Set(this.rows.map(({ id }) => id).filter((id) => wanted.has(id)));
		this.apply(() => this.updateSelection());
	}

	/** Sets widths by column key, in CSS pixels. A column left out keeps its width. */
	setColumnWidths(widths: Readonly<Record<string, number>>): void {
		const wanted = parseWidths(widths);
		if (this.columns.length === 0) {
			this.widths = new Map([...this.widths, ...wanted]);
		} else {
			this.widths = new Map(this.columns.map(({ key, width, minWidth }) => {
				const value = wanted.get(key);
				return [key, value === undefined ? this.widths.get(key) ?? width : Math.max(minWidth, value)];
			}));
		}
		this.widthsFixed = true;
		this.observer.unobserve(this.space);
		if (this.drag && wanted.has(this.drag.key)) {
			this.endDrag();
		}
		this.apply(() => this.updateWidths());
	}

	/** Replaces the summaries, by column key. The element keeps a copy. */
	setSummaries(summaries: Readonly<Record<string, RecordsTableSummary>>): void {
		this.summaries = parseSummaries(summaries);
		this.apply(() => this.updateSummaries());
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<RecordsTableLabels>): void {
		this.labels = parseLabels(labels);
		this.apply(() => this.updateAll());
	}

	/** Runs on connection and whenever a bound attribute changes while connected. */
	protected render(): void {
		if (!this.live) {
			this.live = true;
			this.apply(() => this.updateAll());
		} else {
			this.updateLabel();
			this.updateOrder();
		}
	}

	protected onConnected(): void {
		this.observer.observe(this.fontProbe);
		this.headerRow.addEventListener('pointerdown', this.onPointerDown);
		this.headerRow.addEventListener('pointermove', this.onPointerMove);
		this.headerRow.addEventListener('pointerup', this.onPointerEnd);
		this.headerRow.addEventListener('pointercancel', this.onPointerEnd);
		this.headerRow.addEventListener('lostpointercapture', this.onPointerEnd);
		this.headerRow.addEventListener('keydown', this.onHeaderKeyDown);
		this.headerRow.addEventListener('click', this.onHeaderClick);
		this.headerRow.addEventListener('change', this.onSelectAll);
		this.body.addEventListener('change', this.onSelectRow);
		this.summaryRow.addEventListener('click', this.onSummaryClick);
	}

	protected onDisconnected(): void {
		this.live = false;
		this.endDrag();
		this.observer.disconnect();
		this.headerRow.removeEventListener('pointerdown', this.onPointerDown);
		this.headerRow.removeEventListener('pointermove', this.onPointerMove);
		this.headerRow.removeEventListener('pointerup', this.onPointerEnd);
		this.headerRow.removeEventListener('pointercancel', this.onPointerEnd);
		this.headerRow.removeEventListener('lostpointercapture', this.onPointerEnd);
		this.headerRow.removeEventListener('keydown', this.onHeaderKeyDown);
		this.headerRow.removeEventListener('click', this.onHeaderClick);
		this.headerRow.removeEventListener('change', this.onSelectAll);
		this.body.removeEventListener('change', this.onSelectRow);
		this.summaryRow.removeEventListener('click', this.onSummaryClick);
	}

	// State

	private column(key: string): ParsedColumn | undefined {
		return this.columns.find((column) => column.key === key);
	}

	private direction(): RecordsTableSortDirection {
		return this.sortDirection === 'descending' ? 'descending' : 'ascending';
	}

	private sortedRows(): readonly ParsedRow[] {
		const column = this.column(this.sortKey);
		return column ? sortRows(this.rows, column, this.direction()) : this.rows;
	}

	/** What the first cell of a row holds. */
	private recordView(id: string): RecordView | null {
		return this.rowViews.get(id)?.cells.get(this.columns.at(0)?.key ?? '')?.record ?? null;
	}

	private isAllSelected(): boolean {
		return this.rows.length > 0 && this.selected.size === this.rows.length;
	}

	/** The column whose header holds the target of an event. */
	private headerAt({ target }: Event): { key: string; view: HeaderView } | null {
		for (const [key, view] of this.headerViews) {
			if (target instanceof Node && view.node.contains(target)) {
				return { key, view };
			}
		}
		return null;
	}

	// Sorting, selecting and the summary button

	@bind
	private onHeaderClick(event: MouseEvent): void {
		const { key, view } = this.headerAt(event) ?? {};
		if (key === undefined || !(event.target instanceof Node && view?.sort.contains(event.target))) {
			return;
		}
		const direction = key === this.sortKey && this.direction() === 'ascending' ? 'descending' : 'ascending';
		// Each write shows at once, so a listener sees a settled element.
		this.sortDirection = direction;
		this.sortKey = key;
		this.emitEvent('sort-changed', { key, direction });
	}

	@bind
	private onSelectAll(): void {
		this.select(this.isAllSelected() ? [] : this.rows.map(({ id }) => id));
	}

	@bind
	private onSelectRow({ target }: Event): void {
		const row = this.rows.find(({ id }) => this.recordView(id)?.checkbox === target);
		if (row) {
			const { id } = row;
			this.select(this.selected.has(id) ? [...this.selected].filter((other) => other !== id) : [...this.selected, id]);
		}
	}

	/** Selects as the person asked. */
	private select(ids: readonly string[]): void {
		this.selected = new Set(ids);
		this.updateSelection();
		this.emitEvent('selection-changed', { ids: this.selection });
	}

	@bind
	private onSummaryClick({ target }: MouseEvent): void {
		for (const [key, node] of this.summaryCells) {
			if (target instanceof Node && node.querySelector('.action')?.contains(target)) {
				this.emitEvent('summary-requested', { key });
				return;
			}
		}
	}

	// Resizing a column

	/** Sets the width of a column, not below its narrowest. Returns whether it changed. */
	private resize(key: string, wanted: number): boolean {
		const width = Math.max(this.column(key)?.minWidth ?? 0, wanted);
		if (width === this.widths.get(key)) {
			return false;
		}
		this.widths = new Map(this.widths).set(key, width);
		this.updateWidths(key);
		return true;
	}

	private emitWidths(): void {
		// Own properties for every key, so that one such as `__proto__` is plain data.
		this.emitEvent('columns-resized', { widths: Object.fromEntries(this.widths) });
	}

	/** Starts a drag. The handle captures the pointer, so every later event of the gesture reaches the header row. */
	@bind
	private onPointerDown(event: PointerEvent): void {
		const { key, view } = this.headerAt(event) ?? {};
		const startWidth = key === undefined ? undefined : this.widths.get(key);
		if (key === undefined || !view || startWidth === undefined || event.target !== view.handle || event.button !== 0 || this.drag || !this.widthsFixed) {
			return;
		}
		// No text selection starts here, also not when the drag ends before the release (decision 0029).
		event.preventDefault();
		const { handle } = view;
		handle.focus({ preventScroll: true, focusVisible: false });
		handle.setPointerCapture(event.pointerId);
		handle.toggleAttribute('data-active', true);
		this.shell.toggleAttribute('data-resizing', true);
		this.drag = { pointerId: event.pointerId, key, handle, startX: event.clientX, startWidth };
	}

	@bind
	private onPointerMove(event: PointerEvent): void {
		const { drag } = this;
		if (!drag || event.pointerId !== drag.pointerId) {
			return;
		}
		if ((event.buttons & 1) === 0) {
			// The primary button is up while another is down, which sends no pointerup.
			this.finishDrag();
			return;
		}
		this.resize(drag.key, drag.startWidth + event.clientX - drag.startX);
	}

	/** Release, cancel and lost capture all end the drag and keep the width it reached. */
	@bind
	private onPointerEnd(event: PointerEvent): void {
		if (event.pointerId === this.drag?.pointerId) {
			this.finishDrag();
		}
	}

	/** Ends the drag, and reports it when the width is not what it was. */
	private finishDrag(): void {
		const { drag } = this;
		this.endDrag();
		if (drag && this.widths.get(drag.key) !== drag.startWidth) {
			this.emitWidths();
		}
	}

	private endDrag(): void {
		const { drag } = this;
		if (!drag) {
			return;
		}
		this.drag = null;
		if (drag.handle.hasPointerCapture(drag.pointerId)) {
			drag.handle.releasePointerCapture(drag.pointerId);
		}
		drag.handle.removeAttribute('data-active');
		this.shell.removeAttribute('data-resizing');
	}

	@bind
	private onHeaderKeyDown(event: KeyboardEvent): void {
		const { key, view } = this.headerAt(event) ?? {};
		const sign = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
		const width = key === undefined ? undefined : this.widths.get(key);
		// With another modifier the key is the browser's, such as Alt and ArrowLeft to go back.
		if (key === undefined || width === undefined || sign === 0 || event.target !== view?.handle || event.altKey || event.ctrlKey || event.metaKey || !this.widthsFixed) {
			return;
		}
		event.preventDefault();
		this.resize(key, width + sign * (event.shiftKey ? bigKeyStep : keyStep));
		this.emitWidths();
	}

	// Layout

	/** Runs before the first paint after the element connects, and when the space or the font of the tags changes. */
	private onLayout(): void {
		if (!this.widthsFixed && this.columns.length > 0 && this.space.clientWidth > 0) {
			this.fixWidths();
		}
		measureTags(this.tagsViews().map(({ view }) => view));
		this.fitTags();
	}

	/** Takes the widths the browser gave the columns, which share the width of the region when it is wider than they are. */
	private fixWidths(): void {
		// A computed width, unlike a box, is not scaled by a transform around the element.
		const widthOf = (node: Element): number => Number.parseFloat(getComputedStyle(node).width);
		const widths = this.columns.map(({ key, width }) => {
			const view = this.headerViews.get(key);
			return [key, view ? widthOf(view.node) : width] as const;
		});
		this.endWidth = widthOf(this.endHeader);
		this.widths = new Map(widths);
		this.widthsFixed = true;
		this.observer.unobserve(this.space);
		this.updateWidths();
	}

	private tagsViews(): Array<{ key: string; view: TagsView }> {
		return [...this.rowViews.values()].flatMap(({ cells }) => [...cells].flatMap(([key, { tags }]) => tags ? [{ key, view: tags }] : []));
	}

	/** Shows as many tags as each cell has room for, in one column or in all. */
	private fitTags(only?: string): void {
		const shown = this.tagsViews().filter(({ key }) => only === undefined || key === only);
		measureTags(shown.map(({ view }) => view).filter(({ widths }) => widths === null));
		// Every cell of a column has the same room. All of it is read before anything is written.
		const room = new Map<string, number>();
		for (const { key, view } of shown) {
			if (!room.has(key)) {
				room.set(key, view.node.clientWidth);
			}
		}
		for (const { key, view } of shown) {
			fitTags(view, room.get(key) ?? 0);
		}
	}

	// DOM updates

	/** Runs a DOM update while the element shows its state. Focus goes to the region when the control that had it goes. */
	private apply(change: () => void): void {
		if (!this.live) {
			return;
		}
		const focused = this.contentRoot.activeElement;
		change();
		if (focused && !canHoldFocus(focused)) {
			this.region.focus({ preventScroll: true });
		}
	}

	private updateAll(): void {
		this.updateLabel();
		this.updateColumns();
		this.updateRows();
		this.updateSummaries();
	}

	private updateLabel(): void {
		const label = isBlank(this.label) ? defaultLabel : this.label;
		setAttribute(this.region, 'aria-label', fill(this.labels.region, 'label', label));
		setAttribute(this.table, 'aria-label', label);
	}

	/** The headers, the `<col>` elements and the widths. */
	private updateColumns(): void {
		for (const [key, { node, col }] of this.headerViews) {
			if (!this.column(key)) {
				node.remove();
				col.remove();
				this.headerViews.delete(key);
			}
		}
		const views = this.columns.map((column) => {
			const view = this.headerViews.get(column.key) ?? createHeader(this.templates);
			this.headerViews.set(column.key, view);
			updateHeader(this.templates, view, column, this.labels);
			return view;
		});
		orderChildren(this.colgroup, [...views.map(({ col }) => col), this.endCol], null, null);
		// The handle that is dragged has the pointer capture, which a move would end.
		orderChildren(this.headerRow, [...views.map(({ node }) => node), this.endHeader], null, this.drag?.handle ?? this.contentRoot.activeElement);
		if (!this.widthsFixed) {
			// It reports at least once after each call, also when the space is what it was.
			this.observer.observe(this.space);
		}
		this.updateWidths();
	}

	/** Writes the widths, or before they are fixed the least the columns ask for. */
	private updateWidths(only?: string): void {
		let total = this.endWidth;
		for (const [key, width] of this.widths) {
			total += width;
			const view = this.headerViews.get(key);
			if (view) {
				view.col.style.width = `${width}px`;
				setAttribute(view.handle, 'aria-valuenow', String(Math.round(width)));
				setAttribute(view.handle, 'aria-valuetext', `${Math.round(width)} px`);
			}
		}
		// Keeps what takes focus from scrolling to a place behind the first column.
		this.table.style.setProperty('--primary-width', `${this.widths.get(this.columns.at(0)?.key ?? '') ?? 0}px`);
		this.endCol.style.width = `${this.endWidth}px`;
		this.table.style.minWidth = `${total}px`;
		this.table.style.width = this.widthsFixed ? `${total}px` : '100%';
		this.fitTags(only);
	}

	/** The rows and their cells. */
	private updateRows(): void {
		const ids = new Set(this.rows.map(({ id }) => id));
		for (const [id, { node }] of this.rowViews) {
			if (!ids.has(id)) {
				node.remove();
				this.rowViews.delete(id);
			}
		}
		const focused = this.contentRoot.activeElement;
		for (const row of this.rows) {
			const view = this.rowViews.get(row.id) ?? createRow(this.templates);
			this.rowViews.set(row.id, view);
			for (const [key, { node }] of view.cells) {
				if (!this.column(key)) {
					node.remove();
					view.cells.delete(key);
				}
			}
			const cells = this.columns.map(({ key, kind }) => {
				const cell = view.cells.get(key) ?? createCell();
				view.cells.set(key, cell);
				updateCell(this.templates, cell, kind, cellOf(row, key), this.labels);
				return cell.node;
			});
			orderChildren(view.node, [...cells, view.end], null, view.node.contains(focused) ? focused : null);
		}
		this.updateOrder();
		this.fitTags();
	}

	/** The order of the rows, their numbers and what the headers say of it. The row that has focus stays where it is, and the others move around it. */
	private updateOrder(): void {
		for (const [key, { node, sort }] of this.headerViews) {
			setAttribute(node, 'aria-sort', key === this.sortKey ? this.direction() : null);
			sort.toggleAttribute('data-sorted', key === this.sortKey);
		}
		const rows = this.sortedRows();
		orderChildren(this.body, rows.flatMap(({ id }) => this.rowViews.get(id)?.node ?? []), null, this.contentRoot.activeElement);
		for (const [index, { id }] of rows.entries()) {
			const record = this.recordView(id);
			if (record) {
				setText(record.number, String(index + 1));
			}
		}
		this.updateSelection();
	}

	private updateSelection(): void {
		for (const [id, { node }] of this.rowViews) {
			const isSelected = this.selected.has(id);
			const record = this.recordView(id);
			if (record) {
				record.checkbox.checked = isSelected;
			}
			node.toggleAttribute('data-selected', isSelected);
		}
		for (const { checkbox } of this.headerViews.values()) {
			checkbox.checked = this.isAllSelected();
			checkbox.indeterminate = !checkbox.checked && this.selected.size > 0;
		}
	}

	private updateSummaries(): void {
		for (const [key, node] of this.summaryCells) {
			if (!this.column(key)) {
				node.remove();
				this.summaryCells.delete(key);
			}
		}
		const cells = this.columns.map(({ key, kind, summaryAction }) => {
			const node = this.summaryCells.get(key) ?? document.createElement('td');
			this.summaryCells.set(key, node);
			const summary = this.summaries.get(key);
			const isPrimary = kind === 'primary';
			node.classList.toggle('primary', isPrimary);
			updateSummary(this.templates, node, summary ? { summary } : summaryAction ? 'action' : isPrimary ? { count: this.rows.length } : 'blank', this.labels);
			return node;
		});
		orderChildren(this.summaryRow, [...cells, this.endSummary], null, this.contentRoot.activeElement);
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-records-table': BuiRecordsTable;
	}
}
