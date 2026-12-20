// Expected outcomes for the SearchList dataset in dataset.ts. They are written
// out by hand, not derived from the dataset, so a fixture that drops or
// reorders items fails.

export const sevenItemsExpected = {
	// With an empty field the first five items show, in dataset order.
	initialResults: [
		'Forecast summer demand',
		'Find waffle cone suppliers',
		'Compare seasonal flavors',
		'Draft flavor launch plan',
		'Check cold-chain status',
	],
	// The two items after the first five, each reached by a query that matches
	// only that item.
	laterItems: [
		{ query: 'sugar', results: ['Audit sugar costs'] },
		{ query: 'low sellers', results: ['Retire low sellers'] },
	],
	// Upstream's clear button has this fixed name. It is not a result.
	clearButtonName: 'Clear search',
} as const;
