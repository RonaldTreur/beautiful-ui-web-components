// The columns, rows, summaries and widths a host gives <bui-records-table>:
// their types, the check of what each method receives, and the order of rows.

import { linkHref } from '../../internal/link.js';
import { isBlank } from '../../internal/text.js';

const columnKinds = ['primary', 'text', 'tags', 'status', 'link'] as const;
export type RecordsTableColumnKind = typeof columnKinds[number];

const columnIcons = ['text', 'file', 'collection', 'single-select', 'multi-select', 'url', 'reference', 'json', 'file-splitter', 'date'] as const;
export type RecordsTableColumnIcon = typeof columnIcons[number];

const tagColors = ['amber', 'lime', 'yellow', 'purple', 'orange', 'cyan', 'red', 'magenta', 'green', 'pink'] as const;
export type RecordsTableTagColor = typeof tagColors[number];

const tones = ['positive', 'warning', 'danger', 'neutral'] as const;
export type RecordsTableTone = typeof tones[number];

export type RecordsTableSortDirection = 'ascending' | 'descending';

export interface RecordsTableColumn {
	/** Identifies the column. Used once. */
	readonly key: string;
	readonly label: string;
	/** What the cells hold. The first column, and only the first, is `primary`. */
	readonly kind: RecordsTableColumnKind;
	/** A glyph before the label. The primary header shows none. */
	readonly icon?: RecordsTableColumnIcon;
	/** The width it starts with, in CSS pixels. 200 when left out. */
	readonly width?: number;
	/** The narrowest width it can get, in CSS pixels. 120 when left out. */
	readonly minWidth?: number;
	/** Whether the header has a sort button. */
	readonly sortable?: boolean;
	/** Whether the summary cell has a button while there is no summary. */
	readonly summaryAction?: boolean;
}

export interface RecordsTableTag {
	readonly text: string;
	/** Any other value shows the neutral look. */
	readonly color?: RecordsTableTagColor;
}

interface Sortable {
	/** What the row is sorted by in place of the cell's text. */
	readonly sortValue?: string | number;
}

export interface RecordsTablePrimaryCell extends Sortable {
	readonly text: string;
	/** Opens in the same tab. */
	readonly href?: string;
}

export interface RecordsTableTextCell extends Sortable {
	readonly text: string;
	readonly muted?: boolean;
}

export interface RecordsTableTagsCell extends Sortable {
	readonly tags: readonly RecordsTableTag[];
}

export interface RecordsTableStatusCell extends Sortable {
	readonly text: string;
	/** Any other value shows the neutral look. */
	readonly tone?: RecordsTableTone;
}

export interface RecordsTableLinkCell extends Sortable {
	readonly text: string;
	/** Opens in a new tab. */
	readonly href: string;
}

export type RecordsTableCell = RecordsTablePrimaryCell | RecordsTableTextCell | RecordsTableTagsCell | RecordsTableStatusCell | RecordsTableLinkCell;

export interface RecordsTableRow {
	/** Identifies the row. Used once. */
	readonly id: string;
	/** The row's cells, by column key. */
	readonly cells: Readonly<Record<string, RecordsTableCell>>;
}

export interface RecordsTableSummary {
	readonly text: string;
	/** Puts a dot of this tone before the text. */
	readonly tone?: RecordsTableTone;
	readonly muted?: boolean;
}

export type ParsedColumn = Required<Omit<RecordsTableColumn, 'icon'>> & Pick<RecordsTableColumn, 'icon'>;

export interface ParsedTag {
	readonly text: string;
	/** Null for the neutral look. */
	readonly color: RecordsTableTagColor | null;
}

/** What a cell holds for any kind of column. The column's kind says which parts show. */
export interface ParsedCell {
	/** Empty when the cell has no text that shows. */
	readonly text: string;
	/** Null when the address is not safe, and left out when the host gave none. */
	readonly href?: string | null;
	readonly muted: boolean;
	/** Without the blank ones. */
	readonly tags: readonly ParsedTag[];
	/** Null when the host gave no tone it could know. */
	readonly tone: RecordsTableTone | null;
	readonly sortValue: string | number | null;
}

export interface ParsedRow {
	readonly id: string;
	/** A map, so that a key such as `__proto__` is plain data. */
	readonly cells: ReadonlyMap<string, ParsedCell>;
}

const blankCell: ParsedCell = Object.freeze({ text: '', muted: false, tags: Object.freeze([]), tone: null, sortValue: null });

/** The cell of a row in one column. A cell the host left out is blank. */
export function cellOf(row: ParsedRow, key: string): ParsedCell {
	return row.cells.get(key) ?? blankCell;
}

/** The text a cell shows in a column of this kind. Empty for a link without an address, which is not a link cell. */
export function textOf({ text, href }: ParsedCell, kind: RecordsTableColumnKind): string {
	return kind === 'link' && href === undefined ? '' : text;
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function oneOf<Value extends string>(values: readonly Value[], value: unknown): Value | undefined {
	return values.find((candidate) => candidate === value);
}

/** A text that shows something, or an empty one. */
function parseText(value: unknown): string {
	return typeof value === 'string' && !isBlank(value) ? value : '';
}

/** The entries of `list` as objects. Throws a TypeError for anything else. */
function readList(method: string, list: unknown): Array<Readonly<Record<string, unknown>>> {
	if (!Array.isArray(list)) {
		throw new TypeError(`${method} expects an array.`);
	}
	// Array.from() visits the holes of a sparse array too.
	return Array.from(list, (entry: unknown, index) => {
		if (!isObject(entry)) {
			throw new TypeError(`${method} expects entry ${index} to be an object.`);
		}
		return entry;
	});
}

/** An identity: a string that is not empty and not in `used` yet, which it joins. */
function readIdentity(method: string, name: string, value: unknown, used: Set<string>): string {
	if (typeof value !== 'string' || value === '' || used.has(value)) {
		throw new TypeError(`${method} expects each ${name} to be a string that is not empty and is used once. Got ${JSON.stringify(value)}.`);
	}
	used.add(value);
	return value;
}

function isWidth(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/** Copies of the columns. Throws a TypeError for columns the element cannot show. */
export function parseColumns(columns: unknown): readonly ParsedColumn[] {
	const method = 'setColumns()';
	const keys = new Set<string>();
	const parsed = readList(method, columns).map((column, index): ParsedColumn => {
		const key = readIdentity(method, 'key', column.key, keys);
		const { label, icon, width = 200, minWidth = 120 } = column;
		const refuse = (expected: string): never => {
			throw new TypeError(`${method} expects column "${key}" to have ${expected}.`);
		};
		if (typeof label !== 'string' || isBlank(label)) {
			return refuse('a label with visible text');
		}
		const kind = oneOf(columnKinds, column.kind) ?? refuse(`one of the kinds ${columnKinds.join(', ')}`);
		if ((kind === 'primary') !== (index === 0)) {
			return refuse(index === 0 ? 'the kind primary, as it is the first' : 'another kind than primary, as it is not the first');
		}
		const known = oneOf(columnIcons, icon);
		if (icon !== undefined && known === undefined) {
			return refuse(`one of the icons ${columnIcons.join(', ')}`);
		}
		if (!isWidth(width) || !isWidth(minWidth) || width < minWidth) {
			return refuse('a minWidth above 0 and a width no smaller than it');
		}
		return Object.freeze({ key, label, kind, icon: known, width, minWidth, sortable: column.sortable === true, summaryAction: column.summaryAction === true });
	});
	if (parsed.length === 0) {
		throw new TypeError(`${method} expects a first column of the kind primary.`);
	}
	return Object.freeze(parsed);
}

function parseCell(cell: unknown): ParsedCell {
	if (!isObject(cell)) {
		return blankCell;
	}
	const { sortValue } = cell;
	return Object.freeze({
		text: parseText(cell.text),
		href: typeof cell.href === 'string' ? linkHref(cell.href) : undefined,
		muted: cell.muted === true,
		tags: Object.freeze((Array.isArray(cell.tags) ? Array.from(cell.tags as unknown[]) : []).flatMap((tag) => {
			const text = isObject(tag) ? parseText(tag.text) : '';
			return isObject(tag) && text !== '' ? [Object.freeze({ text, color: oneOf(tagColors, tag.color) ?? null })] : [];
		})),
		tone: oneOf(tones, cell.tone) ?? null,
		sortValue: typeof sortValue === 'string' || (typeof sortValue === 'number' && !Number.isNaN(sortValue)) ? sortValue : null,
	});
}

/** Copies of the rows. Throws a TypeError for a row without an identity of its own. A cell of the wrong shape is blank. */
export function parseRows(rows: unknown): readonly ParsedRow[] {
	const ids = new Set<string>();
	return Object.freeze(readList('setRows()', rows).map((row): ParsedRow => {
		const id = readIdentity('setRows()', 'id', row.id, ids);
		const cells = isObject(row.cells) ? Object.entries(row.cells) : [];
		return Object.freeze({ id, cells: new Map(cells.map(([key, cell]) => [key, parseCell(cell)])) });
	}));
}

/** Copies of the summaries, by column key. A summary that shows no text is left out. */
export function parseSummaries(summaries: unknown): ReadonlyMap<string, ParsedCell> {
	if (!isObject(summaries)) {
		throw new TypeError('setSummaries() expects an object.');
	}
	return new Map(Object.entries(summaries).map(([key, summary]) => [key, parseCell(summary)] as const).filter(([, { text }]) => text !== ''));
}

/** A copy of the widths, by column key. Throws a TypeError for a width that is not a number above 0. */
export function parseWidths(widths: unknown): ReadonlyMap<string, number> {
	if (!isObject(widths)) {
		throw new TypeError('setColumnWidths() expects an object.');
	}
	return new Map(Object.entries(widths).map(([key, width]) => {
		if (!isWidth(width)) {
			throw new TypeError(`setColumnWidths() expects the width of "${key}" to be a number above 0.`);
		}
		return [key, width];
	}));
}

/** Copies of the ids. Throws a TypeError unless `ids` is an array. */
export function parseIds(ids: unknown): ReadonlySet<unknown> {
	if (!Array.isArray(ids)) {
		throw new TypeError('setSelection() expects an array of ids.');
	}
	return new Set<unknown>(ids);
}

/** Numbers by value, strings as people read them, and numbers before strings. */
function compareValues(a: string | number, b: string | number): number {
	if (typeof a === 'number' && typeof b === 'number') {
		return a < b ? -1 : Number(a > b);
	}
	if (typeof a === 'string' && typeof b === 'string') {
		return a.localeCompare(b);
	}
	return typeof a === 'number' ? -1 : 1;
}

/** The rows in the order of one column. Rows that compare equal keep the order given, in both directions. */
export function sortRows(rows: readonly ParsedRow[], { key, kind }: ParsedColumn, direction: RecordsTableSortDirection): readonly ParsedRow[] {
	const sign = direction === 'descending' ? -1 : 1;
	return rows
		.map((row) => {
			const cell = cellOf(row, key);
			return { row, value: cell.sortValue ?? (kind === 'tags' ? cell.tags.map(({ text }) => text).join(', ') : textOf(cell, kind)) };
		})
		.sort((a, b) => sign * compareValues(a.value, b.value))
		.map(({ row }) => row);
}
