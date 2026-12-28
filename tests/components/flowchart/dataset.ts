// The Flowchart datasets. The React reference route and the catalog page both
// import this file, so each side renders the same input.
//
// `demo` is upstream's demo chart: its steps, its edge, and the condition card
// whose rows, options and values are fixed in upstream's source
// (components/primitives/Flowchart.tsx at d89776f). `rows` is made up. All of
// it is synthetic.
//
// Upstream takes `steps` alone. Its one edge goes from "trigger" to "cond" and
// its condition card is always the demo's, so a chart that both sides show has
// those two ids, that edge and those conditions.

export interface Option {
	readonly name: string;
	readonly tag?: string;
}

export interface Field {
	readonly value: string;
	readonly options: readonly Option[];
	readonly menuWidth?: number;
	readonly menuAlign?: 'left' | 'right';
}

export interface Condition {
	readonly id: string;
	readonly lead: string;
	readonly source: string;
	readonly property: Field;
	readonly operator: string;
	readonly value: Field;
	readonly valueBelow?: boolean;
}

export interface Step {
	readonly id: string;
	readonly row: number;
	readonly x: number;
	readonly width: number;
	readonly kind?: string;
	readonly hue?: string;
	readonly title?: string;
	readonly caption?: string;
	readonly conditions?: readonly Condition[];
	readonly dx?: number;
	readonly dy?: number;
}

export interface Edge {
	readonly from: string;
	readonly to: string;
}

export interface Flow {
	readonly steps: readonly Step[];
	readonly edges: readonly Edge[];
}

const purple = '#9a5cff';
const amber = '#f09a2f';

const properties: readonly Option[] = [{ name: 'flavor' }, { name: 'topping' }, { name: 'size' }, { name: 'scoops' }];

export const conditions: readonly Condition[] = [
	{
		id: 'first',
		lead: 'If',
		source: 'order',
		property: { value: 'flavor', options: properties },
		operator: 'is',
		value: {
			value: 'Rocky Road',
			options: [
				{ name: 'Rocky Road', tag: 'Classic' },
				{ name: 'Mint Chip', tag: 'Classic' },
				{ name: 'Pistachio', tag: 'Seasonal' },
				{ name: 'Bubblegum', tag: 'Retro' },
			],
			menuWidth: 176,
			menuAlign: 'right',
		},
	},
	{
		id: 'second',
		lead: 'and',
		source: 'order',
		property: { value: 'topping', options: properties },
		operator: 'is',
		value: {
			value: 'Brown butter bourbon brittle crunch',
			options: [
				{ name: 'Brown butter bourbon brittle crunch' },
				{ name: 'Rainbow sprinkles' },
				{ name: 'Hot fudge' },
				{ name: 'Candied pecans' },
			],
			menuWidth: 256,
		},
		valueBelow: true,
	},
];

const edges: readonly Edge[] = [{ from: 'trigger', to: 'cond' }];

export const demo: Flow = {
	steps: [
		{ id: 'trigger', row: 0, x: 0.5, width: 300, kind: 'Trigger', hue: purple, title: 'New order created', caption: 'Trigger when a new order is created' },
		{ id: 'cond', row: 1, x: 0.5, width: 356, kind: 'If / Else', hue: amber, conditions },
	],
	edges,
};

/** Two cards of different heights in the first row, one without a pill, a gap in the row numbers, and text that looks like HTML. */
export const rows: Flow = {
	steps: [
		{ id: 'trigger', row: 0, x: 0.24, width: 190, hue: purple, title: 'New <b>order</b> with a title that does not fit', caption: 'A caption that is long enough to wrap over several lines in a card this narrow' },
		{ id: 'other', row: 0, x: 0.76, width: 200, kind: 'Schedule', hue: amber, title: 'Every morning', caption: 'At eight' },
		{ id: 'cond', row: 4, x: 0.5, width: 356, kind: 'If / Else', hue: amber, conditions },
	],
	edges,
};

export const flowchartDatasets = { demo, rows } as const;

export type FlowchartDatasetName = keyof typeof flowchartDatasets;

export const flowchartDatasetNames = ['demo', 'rows'] as const satisfies readonly FlowchartDatasetName[];
