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
	/** What a pending cell shows. */
	calculating: string;
	/** The row of a column's panel that opens the picker of types. */
	type: string;
	/** The row that opens the picker of tools. */
	tool: string;
	/** The switch for grounding. */
	grounding: string;
	/** The name of the button that explains grounding. */
	aboutGrounding: string;
	/** What that button shows. */
	groundingHelp: string;
	/** The row that opens the picker of inputs. */
	inputs: string;
	/** Stands in that row while no input is checked. */
	selectInputs: string;
	/** The heading of the picker of types. */
	typePicker: string;
	/** The heading of the picker of tools. */
	toolPicker: string;
	/** The heading of the picker of inputs. */
	inputsPicker: string;
	/** The name of the prompt field. `{label}` stands for the column's label. */
	prompt: string;
	/** Shows in the prompt field while it is empty. */
	promptPlaceholder: string;
	/** The button that asks for a calculation. */
	calculate: string;
	pin: string;
	/** Takes the place of `pin` while the column is pinned. */
	unpin: string;
	/** The button that shows the settings. */
	moreSettings: string;
	/** The heading of the settings. */
	settings: string;
	/** The button that asks to hide the column. */
	hide: string;
	/** The button that opens the menu of types for a new column, and the menu's heading. */
	newColumn: string;
	/** The button that opens the menu of the table, and the menu's heading. */
	tableOptions: string;
	/** The row that goes on to the menu of types. */
	addColumn: string;
	compactColumns: string;
	resetWidths: string;
	clearSelection: string;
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
	calculating: 'Calculating…',
	type: 'Type',
	tool: 'Tool',
	grounding: 'Grounding',
	aboutGrounding: 'About grounding',
	groundingHelp: 'Grounding lets the model verify generated values against connected sources.',
	inputs: 'Inputs',
	selectInputs: 'Select inputs',
	typePicker: 'Property type',
	toolPicker: 'Model',
	inputsPicker: 'Use values from',
	prompt: '{label} calculation prompt',
	promptPlaceholder: 'Set a prompt',
	calculate: 'Go calculate',
	pin: 'Pin',
	unpin: 'Unpin',
	moreSettings: 'More settings',
	settings: 'Behavior',
	hide: 'Hide from view',
	newColumn: 'New property',
	tableOptions: 'Table options',
	addColumn: 'Add property',
	compactColumns: 'Compact columns',
	resetWidths: 'Reset column widths',
	clearSelection: 'Clear selection',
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
