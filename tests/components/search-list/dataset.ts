// The SearchList dataset. The React reference route and the catalog page both
// import this file, so each side renders exactly the same input.
//
// The items and labels are the demo values upstream's SearchList ships as its
// defaults (components/primitives/SearchList.tsx at d89776f). They are
// synthetic. Items are plain strings and can repeat.

export interface SearchListLabels {
	readonly placeholder: string;
	readonly ariaLabel: string;
	readonly emptyTitle: string;
	readonly emptyHint: string;
}

export interface SearchListDataset {
	readonly items: readonly string[];
	readonly labels: SearchListLabels;
}

export const sevenItems: SearchListDataset = {
	items: [
		'Forecast summer demand',
		'Find waffle cone suppliers',
		'Compare seasonal flavors',
		'Draft flavor launch plan',
		'Check cold-chain status',
		'Audit sugar costs',
		'Retire low sellers',
	],
	labels: {
		placeholder: 'Search flavors…',
		ariaLabel: 'Search flavors',
		emptyTitle: 'No results found',
		emptyHint: 'Adjust your search to try again',
	},
};
