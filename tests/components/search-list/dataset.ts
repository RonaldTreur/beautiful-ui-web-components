// The SearchList datasets. The React reference route and the catalog page both
// import this file, so each side renders exactly the same input.
//
// The seven items and the labels are the demo values upstream's SearchList
// ships as its defaults (components/primitives/SearchList.tsx at d89776f). The
// other items are made up for the scenarios. All are synthetic. Items are plain
// strings and can repeat.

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

const labels: SearchListLabels = {
	placeholder: 'Search flavors…',
	ariaLabel: 'Search flavors',
	emptyTitle: 'No results found',
	emptyHint: 'Adjust your search to try again',
};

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
	labels,
};

/** No items at all. */
export const emptyItems: SearchListDataset = { items: [], labels };

/** The same string twice, with another item between the copies. */
export const repeatedItems: SearchListDataset = {
	items: [
		'Audit sugar costs',
		'Check cold-chain status',
		'Audit sugar costs',
		'Retire low sellers',
	],
	labels,
};

/** The datasets a fixture URL can name with ?dataset=. The first is the default. */
export const searchListDatasets = {
	seven: sevenItems,
	empty: emptyItems,
	repeated: repeatedItems,
} as const satisfies Record<string, SearchListDataset>;

export type SearchListDatasetName = keyof typeof searchListDatasets;

export const searchListDatasetNames: readonly SearchListDatasetName[] = ['seven', 'empty', 'repeated'];

/** Items a host supplies in place of the dataset's while the user is busy. */
export const replacementItems = {
	/** SEARCH-03: two items contain "Draft flavor", one of them the item already chosen. */
	draftFlavor: [
		'Draft flavor survey',
		'Order waffle cones',
		'Draft flavor launch plan',
	],
	/** SEARCH-04: keeps "Compare seasonal flavors" and moves it to the front. */
	keepsCompare: [
		'Compare seasonal flavors',
		'Forecast summer demand',
		'Plan freezer space',
		'Find waffle cone suppliers',
		'Order waffle cones',
		'Audit sugar costs',
	],
	/** SEARCH-04: drops "Compare seasonal flavors". */
	dropsCompare: [
		'Forecast summer demand',
		'Plan freezer space',
		'Find waffle cone suppliers',
		'Order waffle cones',
	],
	/** SEARCH-05: three items contain "flavor". */
	moreFlavors: [
		'Rate flavor feedback',
		'Compare seasonal flavors',
		'Plan freezer space',
		'Name the autumn flavor',
	],
	/** Repeated items: keeps both copies, with a new item between them. */
	repeatedKept: [
		'Audit sugar costs',
		'Plan freezer space',
		'Audit sugar costs',
	],
	/** Repeated items: keeps one copy. */
	repeatedOnce: [
		'Plan freezer space',
		'Audit sugar costs',
	],
} as const satisfies Record<string, readonly string[]>;

/** Port only: items for cases the reference has no counterpart for, mostly ones a text field or a button cannot show as given. */
export const unusualItems = {
	/**
	 * A line break; an item that reads the same once line breaks are dropped;
	 * and a line break padded with spaces and a tab.
	 */
	multiline: ['Plan\nfreezer space', 'Planfreezer space check', 'Audit \n\t sugar costs'],
	/** Empty, spaces only, a zero-width space, and a soft hyphen with a word joiner. */
	blank: ['', '  ', '\u200B', '\u00AD\u2060', 'Order waffle cones'],
	/** Holes are not strings. */
	sparseLength: 2,
	/** A live-search host's records: one name inside another. */
	liveSearch: ['Alpha', 'Beta', 'Other Beta'],
	/** One item: a word, a long run of spaces with no line break, and another word. */
	padded: { before: 'Plan', spaces: 65_536, after: 'launch' },
} as const;

/**
 * Port only: with a result of `before` focused, the host replaces the items with
 * `replacement`, and from the focus event this causes, with `fromFocusEvent`.
 */
export const focusEventReplacement = {
	before: ['Forecast summer demand', 'Audit sugar costs'],
	focused: 'Forecast summer demand',
	replacement: ['Order waffle cones'],
	fromFocusEvent: ['Retire low sellers'],
} as const;
