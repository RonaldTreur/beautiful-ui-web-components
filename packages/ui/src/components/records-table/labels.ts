// The texts <bui-records-table> owns.

import { isBlank } from '../../internal/text.js';

/** Every string the element owns. A name in braces stands for the text it names. */
export interface RecordsTableLabels {
	/** The name of the scrolling region. `{label}` stands for the table's name. */
	region: string;
	/** The name of the checkbox for every row. */
	selectAll: string;
	/** The name of a row's checkbox. `{name}` stands for the row's name. */
	selectRow: string;
	/** The name of a sort button. `{label}` stands for the column's label. */
	sortBy: string;
	/** The name of a column's resize handle. `{label}` stands for the column's label. */
	resizeColumn: string;
	/** The summary of the first column. `{count}` stands for the number of rows. */
	rowCount: string;
	/** The button of a summary cell that waits for a summary. */
	addCalculation: string;
	/** Stands for the name of a row whose name shows nothing. */
	untitled: string;
}

export const defaultRecordsTableLabels: Readonly<RecordsTableLabels> = Object.freeze({
	region: '{label} table. Scroll horizontally and vertically to view all columns and records.',
	selectAll: 'Select all',
	selectRow: 'Select {name}',
	sortBy: 'Sort by {label}',
	resizeColumn: 'Resize {label} column',
	rowCount: '{count} count',
	addCalculation: 'Add calculation',
	untitled: 'Untitled',
});

const labelKeys = Object.keys(defaultRecordsTableLabels);

function isLabelKey(key: string): key is keyof RecordsTableLabels {
	return labelKeys.includes(key);
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
export function parseLabels(labels: unknown): RecordsTableLabels {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: RecordsTableLabels = { ...defaultRecordsTableLabels };
	for (const [key, value] of Object.entries(labels) as Array<[string, unknown]>) {
		if (!isLabelKey(key)) {
			throw new TypeError(`setLabels() does not know the label "${key}". Known labels: ${labelKeys.join(', ')}.`);
		}
		if (typeof value !== 'string' || isBlank(value)) {
			throw new TypeError(`setLabels() expects "${key}" to be a string with visible text.`);
		}
		parsed[key] = value;
	}
	return parsed;
}

/** Puts `value` where `label` has `{name}`. */
export function fill(label: string, name: string, value: string): string {
	// A function, as `$` in a replacement string has a meaning of its own.
	return label.replaceAll(`{${name}}`, () => value);
}
