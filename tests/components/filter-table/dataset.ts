// The FilterTable datasets. The React reference route and the catalog page
// both import this file, so each side renders exactly the same input.
//
// `demo` holds the rows and the column header upstream's FilterTable ships as
// its defaults (components/primitives/FilterTable.tsx at d89776f). The other
// data is made up for the scenarios. All of it is synthetic.

export interface FilterTableRow {
	readonly task: string;
	readonly date: string;
	readonly status: 'todo' | 'progress' | 'done';
	readonly owner: string;
}

/** The labels the datasets change. Upstream takes the column headers only. */
export interface FilterTableColumnLabels {
	readonly taskColumn?: string;
	readonly dateColumn?: string;
	readonly statusColumn?: string;
	readonly ownerColumn?: string;
}

export interface FilterTableDataset {
	readonly rows: readonly FilterTableRow[];
	readonly labels: FilterTableColumnLabels;
}

/** Upstream's header for the owner. The port's default is "Owner". */
const labels: FilterTableColumnLabels = { ownerColumn: 'Advisor' };

export const demo: FilterTableDataset = {
	rows: [
		{ task: 'Restock mango sorbet', date: 'Dec 03', status: 'todo', owner: 'Mango Moon Gelato' },
		{ task: 'Churn black sesame', date: 'Sep 22', status: 'progress', owner: 'Kumo Creamery' },
		{ task: 'Print summer menu', date: 'Jan 02', status: 'todo', owner: 'Coral Coast Sorbet' },
		{ task: 'Taste-test batch 42', date: 'Nov 08', status: 'progress', owner: 'Maple Orbit' },
		{ task: 'Order waffle cones', date: 'Apr 14', status: 'done', owner: 'Aurora Scoops' },
	],
	labels,
};

/** Seven rows: one to do, four in progress and two completed. Upstream's fixed counts fit none of them. */
export const distribution: FilterTableDataset = {
	rows: [
		{ task: 'Label the tubs', date: 'Feb 01', status: 'progress', owner: 'Kumo Creamery' },
		{ task: 'Clean the churn', date: 'Feb 02', status: 'done', owner: 'Maple Orbit' },
		{ task: 'Roast pistachios', date: 'Feb 03', status: 'progress', owner: 'Aurora Scoops' },
		{ task: 'Count the spoons', date: 'Feb 04', status: 'todo', owner: 'Kumo Creamery' },
		{ task: 'Chill the display', date: 'Feb 05', status: 'progress', owner: 'Maple Orbit' },
		{ task: 'Fold the boxes', date: 'Feb 06', status: 'done', owner: 'Aurora Scoops' },
		{ task: 'Whip the cream', date: 'Feb 07', status: 'progress', owner: 'Kumo Creamery' },
	],
	labels,
};

/** Two rows of one task, a row with blank texts, and a task and an owner too long for their cells. */
export const unusual: FilterTableDataset = {
	rows: [
		{ task: 'Weekly check', date: 'Mar 01', status: 'todo', owner: 'Kumo Creamery' },
		{ task: 'Weekly check', date: 'Mar 08', status: 'done', owner: 'Maple Orbit' },
		{ task: '', date: '', status: 'progress', owner: '' },
		{
			task: 'Compare the summer recipes with the notes of last year',
			date: 'Mar 09',
			status: 'todo',
			owner: 'The Very Long Name Ice Cream Company',
		},
	],
	labels,
};

export const filterTableDatasets = { demo, distribution, unusual } as const;

export type FilterTableDatasetName = keyof typeof filterTableDatasets;

export const filterTableDatasetNames = ['demo', 'distribution', 'unusual'] as const satisfies readonly FilterTableDatasetName[];
