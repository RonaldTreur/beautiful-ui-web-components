// The prototype's input, checked where it enters.
//
// Identity rules: a column is identified by its `key`, a row by its `id`. Both
// must be unique. Cells are plain text, looked up by column key.

export interface PrototypeColumn {
	readonly key: string;
	readonly label: string;
	/** Starting width in CSS pixels. */
	readonly width: number;
	/** The narrowest width a drag can reach, in CSS pixels. */
	readonly minWidth: number;
	/** Whether the header opens the column menu. */
	readonly menu: boolean;
	/** Whether the header has a draggable edge. */
	readonly resizable: boolean;
}

export interface PrototypeRow {
	readonly id: string;
	readonly cells: Readonly<Record<string, string>>;
}

export interface PrototypeData {
	/** Accessible name of the scrolling region. */
	readonly label: string;
	readonly columns: readonly PrototypeColumn[];
	readonly rows: readonly PrototypeRow[];
}

/**
 * Returns a frozen copy of `data`, so later changes by the caller do not reach
 * the table. Throws a TypeError naming the first problem.
 */
export function parsePrototypeData(data: PrototypeData): PrototypeData {
	if (typeof data.label !== 'string' || data.label === '') {
		throw new TypeError('setData: `label` must be a non-empty string.');
	}
	const keys = new Set<string>();
	const columns = data.columns.map((column): PrototypeColumn => {
		const { key, label, width, minWidth, menu, resizable } = column;
		if (typeof key !== 'string' || key === '' || keys.has(key)) {
			throw new TypeError(`setData: column key "${String(key)}" must be a unique non-empty string.`);
		}
		keys.add(key);
		if (!(Number.isFinite(minWidth) && minWidth > 0 && Number.isFinite(width) && width >= minWidth)) {
			throw new TypeError(`setData: column "${key}" needs a positive minWidth and a width no smaller than it.`);
		}
		return Object.freeze({ key, label: String(label), width, minWidth, menu: menu === true, resizable: resizable === true });
	});
	const ids = new Set<string>();
	const rows = data.rows.map((row): PrototypeRow => {
		if (typeof row.id !== 'string' || row.id === '' || ids.has(row.id)) {
			throw new TypeError(`setData: row id "${String(row.id)}" must be a unique non-empty string.`);
		}
		ids.add(row.id);
		// Own properties for every column, so a key such as `__proto__` is plain data.
		const cells = Object.fromEntries([...keys].map((key) => [key, Object.hasOwn(row.cells, key) ? String(row.cells[key]) : '']));
		return Object.freeze({ id: row.id, cells: Object.freeze(cells) });
	});
	return Object.freeze({ label: data.label, columns: Object.freeze(columns), rows: Object.freeze(rows) });
}
