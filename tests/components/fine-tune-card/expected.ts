// Expected outcomes for the FineTuneCard datasets in dataset.ts, written out
// by hand and not derived from the dataset. Where the sides differ, both
// results are kept; docs/decisions/0029-fine-tune-card.md records why.

export type Layout = 'row' | 'col' | 'grid';

/** Detail of `fine-tune-changed`. */
export interface ChangedDetail {
	layout: Layout;
	values: Record<string, number>;
	option: string | null;
}

/** The state of `demo` before anything changes. */
export const start: ChangedDetail = { layout: 'row', values: { width: 324, height: 96, radius: 28, opacity: 100 }, option: null };

/** What the reference reports as the option before one is chosen: the placeholder's text. */
export const referenceNoOption = 'Select type';

/** TUNE-01 · Arrow keys on a field's label, in order, and the field's value after each. */
export const tune01 = [
	{ label: 'W', key: 'width', press: 'ArrowUp', value: 325 },
	{ label: 'W', key: 'width', press: 'ArrowRight', value: 326 },
	{ label: 'W', key: 'width', press: 'Shift+ArrowUp', value: 336 },
	{ label: 'W', key: 'width', press: 'Shift+ArrowRight', value: 346 },
	{ label: 'W', key: 'width', press: 'ArrowDown', value: 345 },
	{ label: 'W', key: 'width', press: 'ArrowLeft', value: 344 },
	{ label: 'W', key: 'width', press: 'Shift+ArrowDown', value: 334 },
	{ label: 'W', key: 'width', press: 'Shift+ArrowLeft', value: 324 },
	// At a limit the value stays: the reference still reports it.
	{ label: 'Opacity', key: 'opacity', press: 'ArrowUp', value: 100, same: true },
	{ label: 'Opacity', key: 'opacity', press: 'Shift+ArrowDown', value: 90 },
	{ label: 'Radius', key: 'radius', press: 'Shift+ArrowDown', value: 18 },
	{ label: 'Radius', key: 'radius', press: 'Shift+ArrowDown', value: 8 },
	{ label: 'Radius', key: 'radius', press: 'Shift+ArrowDown', value: 0 },
] as const;

/**
 * TUNE-03 · Typed over the selected 324 of W, which goes from 40 to 999, and
 * then left with Tab. The reference rounds and limits at every keystroke, so
 * the next digit lands behind the corrected value. `events` are the values
 * each side reports.
 */
export const tune03 = [
	{ name: 'digits within the range', typed: '120', reference: { value: 999, events: [40, 402, 999] }, port: { value: 120, events: [120] } },
	{ name: 'a value above the range', typed: '5000', reference: { value: 999, events: [40, 400, 999, 999] }, port: { value: 999, events: [999] } },
	{ name: 'a value below the range', typed: '7', reference: { value: 40, events: [40] }, port: { value: 40, events: [40] } },
	{ name: 'a decimal', typed: '412.7', reference: { value: 999, events: [40, 401, 999, 999, 999] }, port: { value: 413, events: [413] } },
	{ name: 'text that is not a number', typed: 'abc', reference: { value: 40, events: [40, 40, 40] }, port: { value: 324, events: [] } },
	{ name: 'an emptied field', typed: '', reference: { value: 40, events: [40] }, port: { value: 324, events: [] } },
] as const;
