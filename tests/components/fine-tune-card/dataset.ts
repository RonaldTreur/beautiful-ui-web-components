// The FineTuneCard datasets. The React reference route and the catalog page
// both import this file, so each side renders exactly the same input.
//
// `demo` holds the title, the fields and the options upstream's FineTuneCard
// ships as its defaults (components/primitives/FineTuneCard.tsx at d89776f).
// The other data is made up for the scenarios. All of it is synthetic.

export interface Field {
	readonly key: string;
	readonly label: string;
	readonly value: number;
	readonly min: number;
	readonly max: number;
	readonly step?: number;
	readonly suffix?: string;
}

export interface Option {
	readonly key: string;
	readonly label: string;
}

export interface FineTuneCardDataset {
	readonly heading: string;
	readonly fields: readonly Field[];
	readonly options: readonly Option[];
}

export const demo: FineTuneCardDataset = {
	heading: 'Flavor card',
	fields: [
		{ key: 'width', label: 'W', value: 324, min: 40, max: 999 },
		{ key: 'height', label: 'H', value: 96, min: 24, max: 999 },
		{ key: 'radius', label: 'Radius', value: 28, min: 0, max: 64 },
		{ key: 'opacity', label: 'Opacity', value: 100, min: 0, max: 100, suffix: '%' },
	],
	options: [
		{ key: 'seasonal', label: 'Seasonal' },
		{ key: 'classic', label: 'Classic' },
		{ key: 'limited', label: 'Limited' },
	],
};

/** An odd number of fields, a value below zero, a step above 1, and text that looks like HTML. */
export const mixed: FineTuneCardDataset = {
	heading: 'Cone &amp; <b>cup</b>',
	fields: [
		{ key: 'shift', label: 'Shift', value: -5, min: -40, max: 40, suffix: 'px' },
		{ key: 'turn', label: 'Turn', value: 90, min: 0, max: 360, step: 15, suffix: '°' },
		{ key: 'scoops', label: '<i>N</i>', value: 2, min: 1, max: 3 },
	],
	options: [
		{ key: 'one', label: '<b>One</b>' },
		{ key: 'two', label: 'Two' },
	],
};

export const fineTuneCardDatasets = { demo, mixed } as const;

export type FineTuneCardDatasetName = keyof typeof fineTuneCardDatasets;

export const fineTuneCardDatasetNames = ['demo', 'mixed'] as const satisfies readonly FineTuneCardDatasetName[];
