// Expected outcomes for the FilterTable datasets in dataset.ts, written out by
// hand and not derived from the dataset. Where the reference behaves
// differently from the approved expectation, its observed result sits beside
// it as `reference`, and docs/decisions/0022-filter-table.md records why.

export const columns = ['Task name', 'Date', 'Status', 'Advisor'] as const;

/** FILTER-01 · `demo`: what each chip shows. Upstream's fixed counts are right for these rows. */
export const filter01 = {
	rows: [
		['Restock mango sorbet', 'Dec 03', 'To do', 'Mango Moon Gelato'],
		['Churn black sesame', 'Sep 22', 'In Progress', 'Kumo Creamery'],
		['Print summer menu', 'Jan 02', 'To do', 'Coral Coast Sorbet'],
		['Taste-test batch 42', 'Nov 08', 'In Progress', 'Maple Orbit'],
		['Order waffle cones', 'Apr 14', 'Completed', 'Aurora Scoops'],
	],
	all: ['Restock mango sorbet', 'Churn black sesame', 'Print summer menu', 'Taste-test batch 42', 'Order waffle cones'],
	steps: [
		{ press: 'To do', tasks: ['Restock mango sorbet', 'Print summer menu'] },
		{ press: 'In Progress', tasks: ['Churn black sesame', 'Taste-test batch 42'] },
		{ press: 'Completed', tasks: ['Order waffle cones'] },
	],
	counts: [5, 2, 2, 1],
} as const;

/** FILTER-02 · `distribution`: the counts of other rows, and the rows each chip shows. */
export const filter02 = {
	counts: { port: [7, 1, 4, 2], reference: [5, 2, 2, 1] },
	steps: [
		{ press: 'To do', tasks: ['Count the spoons'] },
		{ press: 'In Progress', tasks: ['Label the tubs', 'Roast pistachios', 'Chill the display', 'Whip the cream'] },
		{ press: 'Completed', tasks: ['Clean the churn', 'Fold the boxes'] },
		{ press: 'All', tasks: ['Label the tubs', 'Clean the churn', 'Roast pistachios', 'Count the spoons', 'Chill the display', 'Fold the boxes', 'Whip the cream'] },
	],
} as const;

/** FILTER-04 · `unusual`: every row shows, blank texts as empty cells. */
export const filter04 = {
	rows: [
		['Weekly check', 'Mar 01', 'To do', 'Kumo Creamery'],
		['Weekly check', 'Mar 08', 'Completed', 'Maple Orbit'],
		['', '', 'In Progress', ''],
		['Compare the summer recipes with the notes of last year', 'Mar 09', 'To do', 'The Very Long Name Ice Cream Company'],
	],
} as const;

/** A row's collapse: upstream's 300ms and its curve. */
export const collapse = { duration: 300, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' } as const;
