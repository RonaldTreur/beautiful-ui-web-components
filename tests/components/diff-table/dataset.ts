// The DiffTable datasets. The React reference route and the catalog page both
// import this file, so each side renders the same input.
//
// `demo` holds the rows, the title and the column headers that upstream's
// DiffTable fixes in its source (components/primitives/DiffTable.tsx at
// d89776f), and `stageTimes` the times of its stages. The other data is made
// up for the tests. All of it is synthetic.

export interface Row {
	readonly key: string;
	readonly change?: 'removed' | 'added';
	readonly name: string;
	readonly category: string;
	readonly categoryTone?: 'accent' | 'neutral' | 'warning' | 'success';
	readonly detail: string;
	readonly included?: boolean;
}

export interface DiffTableDataset {
	readonly heading: string;
	readonly labels: { readonly columnName: string; readonly columnCategory: string; readonly columnDetail: string };
	readonly rows: readonly Row[];
}

const heading = 'Proposed menu cleanup';
const labels = { columnName: 'Flavor', columnCategory: 'Category', columnDetail: 'Supplier' };

export const demo: DiffTableDataset = {
	heading,
	labels,
	rows: [
		{ key: 'rocky', change: 'removed', name: 'Rocky Road', category: 'Classic', categoryTone: 'accent', detail: 'aurora-scoops' },
		{ key: 'bubblegum', change: 'removed', name: 'Bubblegum', category: 'Retro', categoryTone: 'neutral', detail: 'kumo-creamery' },
		{ key: 'mint', name: 'Mint Chip', category: 'Classic', categoryTone: 'accent', detail: 'maple-orbit' },
		{ key: 'pistachio', change: 'added', name: 'Pistachio', category: 'Seasonal', categoryTone: 'success', detail: 'maple-orbit' },
	],
};

/** Other keys and another mix: one removed row, two added ones, one of them between unchanged rows, and three unchanged. */
export const mixed: DiffTableDataset = {
	heading,
	labels,
	rows: [
		{ key: 'vanilla', name: 'Vanilla', category: 'Classic', categoryTone: 'accent', detail: 'northern-dairy' },
		{ key: 'fig', change: 'added', name: 'Fig & Honey', category: 'Seasonal', categoryTone: 'warning', detail: 'orchard-lane' },
		{ key: 'lemon', name: 'Lemon', category: 'Sorbet', detail: 'citrus-works' },
		{ key: 'cola', change: 'removed', name: 'Cola Float', category: 'Retro', categoryTone: 'neutral', detail: 'fizz-and-co' },
		{ key: 'mango', name: 'Mango', category: 'Sorbet', detail: 'citrus-works' },
		{ key: 'plum', change: 'added', name: 'Plum', category: 'Seasonal', categoryTone: 'success', detail: 'orchard-lane' },
	],
};

/** Texts too long for their columns, a blank one and text that looks like HTML. The added row is upstream's, which cannot be set there. */
export const long: DiffTableDataset = {
	heading,
	labels,
	rows: [
		{ key: 'rocky', change: 'removed', name: 'Rocky Road with roasted almonds and marshmallow', category: 'Classic', categoryTone: 'accent', detail: 'aurora-scoops-and-toppings-cooperative' },
		{ key: 'bubblegum', change: 'removed', name: '<b>Bubblegum</b> &amp; mint', category: 'Retro', categoryTone: 'neutral', detail: '' },
		{ key: 'mint', name: 'Mint Chip', category: 'Classic', categoryTone: 'accent', detail: 'maple-orbit-wholesale-and-distribution' },
		demo.rows[3],
	],
};

/** When upstream reaches each stage, in milliseconds from its start. */
export const stageTimes = { removals: 180, complete: 440 } as const;

export const diffTableDatasets = { demo, mixed, long } as const;

export type DiffTableDatasetName = keyof typeof diffTableDatasets;

export const diffTableDatasetNames = ['demo', 'mixed', 'long'] as const satisfies readonly DiffTableDatasetName[];
