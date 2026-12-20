// Expected outcomes for the SearchList datasets in dataset.ts. They are written
// out by hand, not derived from the dataset, so a fixture that drops or
// reorders items fails. Where the reference behaves differently from the
// approved expectation, the observed reference result sits beside it, and
// docs/decisions/0005-search-list.md records why.

const initialFive = [
	'Forecast summer demand',
	'Find waffle cone suppliers',
	'Compare seasonal flavors',
	'Draft flavor launch plan',
	'Check cold-chain status',
];

export const sevenItemsExpected = {
	// With an empty field the first five items show, in dataset order.
	initialResults: initialFive,
	// The two items after the first five, each reached by a query that matches
	// only that item.
	laterItems: [
		{ query: 'sugar', results: ['Audit sugar costs'] },
		{ query: 'low sellers', results: ['Retire low sellers'] },
	],
	// Upstream's clear button has this fixed name. It is not a result.
	clearButtonName: 'Clear search',
} as const;

/** The name the port gives its list of results by default. Upstream's results have no name. */
export const resultsListName = 'Results';

/** An event as the catalog page logs it: its type and its detail. */
export type LoggedEvent =
	| { type: 'query-changed'; detail: { query: string } }
	| { type: 'result-selected'; detail: { item: string; index: number; query: string } };

const queryChanged = (query: string): LoggedEvent => ({ type: 'query-changed', detail: { query } });
/** A choice: the item as supplied, its index, and the query it put in the field, by default the item itself. */
const resultSelected = (item: string, index: number, query = item): LoggedEvent => ({ type: 'result-selected', detail: { item, index, query } });

/** SEARCH-01 · Seven supplied items, then clear a query. */
export const search01 = {
	initialResults: initialFive,
	query: 'sugar',
	filteredResults: ['Audit sugar costs'],
	resultsAfterClearing: initialFive,
	// Port only. The reference loses focus to the page when its clear button unmounts.
	focusAfterClearing: { port: 'field', reference: 'page' },
	events: [queryChanged('sugar'), queryChanged('')],
} as const;

/** SEARCH-02 · Mixed-case substring, then two and three unmatched characters. */
export const search02 = {
	mixedCaseQuery: 'FlAvOr',
	mixedCaseResults: ['Compare seasonal flavors', 'Draft flavor launch plan'],
	// Typed one character at a time after clearing the field.
	unmatched: 'zqx',
	// After two characters: no results and no message. After the third: the message.
	emptyTitle: 'No results found',
	emptyHint: 'Adjust your search to try again',
} as const;

/** SEARCH-03 · Choose a result, edit the field, then replace the items. */
export const search03 = {
	choose: 'Draft flavor launch plan',
	chosenIndex: 3,
	resultsAfterChoosing: ['Draft flavor launch plan'],
	// Backspace from the end, one key at a time, removes " launch plan".
	backspaces: 12,
	queryAfterEditing: 'Draft flavor',
	resultsAfterEditing: ['Draft flavor launch plan'],
	replacement: 'draftFlavor',
	// The replacement rule: the query stays and filters the new items.
	resultsAfterReplacement: ['Draft flavor survey', 'Draft flavor launch plan'],
	// Choosing fires one event, which carries the new query.
	events: [
		resultSelected('Draft flavor launch plan', 3),
		queryChanged('Draft flavor launch pla'),
		queryChanged('Draft flavor launch pl'),
		queryChanged('Draft flavor launch p'),
		queryChanged('Draft flavor launch '),
		queryChanged('Draft flavor launch'),
		queryChanged('Draft flavor launc'),
		queryChanged('Draft flavor laun'),
		queryChanged('Draft flavor lau'),
		queryChanged('Draft flavor la'),
		queryChanged('Draft flavor l'),
		queryChanged('Draft flavor '),
		queryChanged('Draft flavor'),
		// Replacing the items adds nothing.
	],
	// After the replacement, choosing the surviving row reports its new index.
	eventsForChoosingAgain: [resultSelected('Draft flavor launch plan', 2)],
} as const;

/** SEARCH-04 · Focus a result, replace the items keeping it, then dropping it. */
export const search04 = {
	focus: 'Compare seasonal flavors',
	keeps: 'keepsCompare',
	resultsAfterKeeping: [
		'Compare seasonal flavors',
		'Forecast summer demand',
		'Plan freezer space',
		'Find waffle cone suppliers',
		'Order waffle cones',
	],
	drops: 'dropsCompare',
	resultsAfterDropping: [
		'Forecast summer demand',
		'Plan freezer space',
		'Find waffle cone suppliers',
		'Order waffle cones',
	],
	// The port documents that focus moves to the field. The reference loses it to the page.
	focusAfterDropping: { port: 'field', reference: 'page' },
} as const;

/** SEARCH-05 · Select text in the field, then replace the items from the host. */
export const search05 = {
	query: 'flavor',
	resultsBefore: ['Compare seasonal flavors', 'Draft flavor launch plan'],
	selection: { start: 1, end: 4 },
	replacement: 'moreFlavors',
	resultsAfterReplacement: ['Rate flavor feedback', 'Compare seasonal flavors', 'Name the autumn flavor'],
} as const;

/** The empty dataset: no results and no message until three characters match nothing. */
export const emptyDatasetExpected = {
	results: [],
	query: 'abc',
	emptyTitle: 'No results found',
} as const;

/** The repeated dataset: both copies show, and each reports its own index. */
export const repeatedExpected = {
	initialResults: ['Audit sugar costs', 'Check cold-chain status', 'Audit sugar costs', 'Retire low sellers'],
	repeated: 'Audit sugar costs',
	// With both copies kept, the second copy keeps focus and now has index 2 again.
	resultsAfterKeeping: ['Audit sugar costs', 'Plan freezer space', 'Audit sugar costs'],
	// With one copy left, the second copy is gone and focus moves to the field.
	resultsAfterOneCopy: ['Plan freezer space', 'Audit sugar costs'],
	// Port only: choosing the second copy, with both kept.
	eventsForSecondCopy: [resultSelected('Audit sugar costs', 2)],
} as const;

/** Port only: a host's later changes to the array it passed do not show. */
export const copiedItemsExpected = {
	items: ['Plan freezer space', 'Order waffle cones'],
	results: ['Plan freezer space', 'Order waffle cones'],
} as const;

/**
 * Port only: given `keepsCompare` while detached and reconnected twice, typing
 * one character and choosing a result dispatches each event once.
 */
export const reconnectExpected = {
	items: 'keepsCompare',
	results: ['Compare seasonal flavors', 'Forecast summer demand', 'Plan freezer space', 'Find waffle cone suppliers', 'Order waffle cones'],
	type: 'o',
	choose: 'Order waffle cones',
	events: [
		queryChanged('o'),
		resultSelected('Order waffle cones', 4),
	],
} as const;

/** One animation or transition, as tests/support/motion.ts reads it. */
interface ExpectedMotion {
	target: string;
	kind: string;
	duration: number;
	easing: string;
	from?: string;
	to?: string;
}

const fadeIn = (target: string, duration: number): ExpectedMotion => ({ target, kind: 'animation', duration, easing: 'ease-out' });
const glide = (kind: 'top' | 'height', from: string, to: string): ExpectedMotion =>
	({ target: 'highlight', kind: `transition ${kind}`, duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', from, to });
const highlightAppears: ExpectedMotion = { target: 'highlight', kind: 'transition opacity', duration: 150, easing: 'ease', from: '0', to: '1' };
const sortedResults = [...sevenItemsExpected.initialResults].sort();

/**
 * Motion and highlight, observed on the reference in Chromium, Firefox and
 * WebKit and the same in all three; the port must show the same. Results are
 * 32px rows with a 1px gap, so the second starts 33px and the fourth 99px
 * below the top of the list. Read from upstream at SearchList.tsx lines 74, 85
 * and 105 and GlideMenu.tsx lines 46–55.
 */
export const motionExpected = {
	/** Loading: each of the first five rows fades in over 200ms. */
	load: sortedResults.map((name) => fadeIn(`result ${name}`, 200)),
	/** Focusing the second result: the highlight grows from the top, and fades in. */
	firstFocus: sevenItemsExpected.initialResults[1],
	firstFocusMotion: [glide('height', '0px', '32px'), highlightAppears, glide('top', '0px', '33px')],
	/** Then focusing the fourth: the highlight glides down. */
	nextFocus: sevenItemsExpected.initialResults[3],
	nextFocusMotion: [glide('top', '33px', '99px')],
	/** Typing "o": the clear button fades in over 150ms, and only rows that were not shown fade in. */
	type: 'o',
	typeMotion: [fadeIn('clear button', 150), fadeIn('result Audit sugar costs', 200), fadeIn('result Retire low sellers', 200)],
	/** Three unmatched characters: the message fades in over 250ms. */
	unmatched: 'zqx',
	unmatchedMotion: [fadeIn('empty message', 250)],
	/** Emptying the field: the first five rows fade in again. */
	clearedMotion: sortedResults.map((name) => fadeIn(`result ${name}`, 200)),
	/** Focusing the fourth result after the message: the highlight starts over from the top. */
	afterMessageFocusMotion: [glide('height', '0px', '32px'), highlightAppears, glide('top', '0px', '99px')],
	/**
	 * Hovering the second result, then replacing the items with the pointer
	 * still: the highlight stays where it was, over the second new row, until
	 * the pointer moves. A quirk of upstream's GlideMenu, kept.
	 */
	staleHover: 1,
	staleReplacement: 'moreFlavors',
	staleHighlighted: [1],
	/**
	 * Tabbing to the third result, then replacing the items so it moves to the
	 * top: it keeps focus, but the highlight stays 66px down, over the third
	 * row, until focus or the pointer moves. The same quirk, kept.
	 */
	keyboardTabs: 3,
	keyboardFocus: 'Compare seasonal flavors',
	keyboardReplacement: 'keepsCompare',
	keyboardResultsAfter: ['Compare seasonal flavors', 'Forecast summer demand', 'Plan freezer space', 'Find waffle cone suppliers', 'Order waffle cones'],
	keyboardHighlightedBefore: [2],
	keyboardHighlightedAfter: [2],
} as const;

/**
 * Port only: a line break in an item, with any spaces around it, reads as one
 * space in the result's name, in the field, in the query and in matching.
 * `result-selected` keeps the item as given.
 */
export const multilineExpected = {
	results: ['Plan freezer space', 'Planfreezer space check', 'Audit sugar costs'],
	choose: 'Plan freezer space',
	field: 'Plan freezer space',
	resultsAfterChoosing: ['Plan freezer space'],
	events: [
		resultSelected('Plan\nfreezer space', 0, 'Plan freezer space'),
	],
	typed: 'planfreezer',
	resultsAfterTyping: ['Planfreezer space check'],
	/** A padded line break: what the row shows is what the field gets, and typing it finds the row. */
	padded: {
		choose: 'Audit sugar costs',
		field: 'Audit sugar costs',
		resultsAfterChoosing: ['Audit sugar costs'],
		events: [
			resultSelected('Audit \n\t sugar costs', 2, 'Audit sugar costs'),
		],
		typed: 'audit sugar',
		resultsAfterTyping: ['Audit sugar costs'],
	},
} as const;

/** Port only: items that show nothing are named by `blankResultLabel`, and report themselves as given. */
export const blankExpected = {
	results: ['Blank item', 'Blank item', 'Blank item', 'Blank item', 'Order waffle cones'],
	renamed: 'Untitled',
	resultsAfterRenaming: ['Untitled', 'Untitled', 'Untitled', 'Untitled', 'Order waffle cones'],
	chosen: 1,
	events: [
		resultSelected('  ', 1),
	],
} as const;

/**
 * Port only: a parent listens for both events and removes the element when a
 * result is chosen, as a picker that closes does. The one event of the choice
 * reaches it, with the query the choice put in the field.
 */
export const teardownExpected = {
	choose: 'Forecast summer demand',
	events: [resultSelected('Forecast summer demand', 0)],
} as const;

/**
 * Port only: a live-search host sets its items again, filtered, from every
 * query it is told, and looks the chosen record up by index in the array it
 * last supplied. Choosing `Beta` from the unfiltered list reports index 1 of
 * that list, and only then does the host filter by the new query.
 */
export const liveSearchExpected = {
	results: ['Alpha', 'Beta', 'Other Beta'],
	choose: 'Beta',
	events: [resultSelected('Beta', 1)],
	record: 'Beta',
	resultsAfterChoosing: ['Beta', 'Other Beta'],
} as const;

/**
 * Port only: a press begins on `press`, the third result. Before release the
 * host replaces the items with `replacement`, which moves `press` to the front
 * and puts `underPointer` where it was. Releasing there chooses nothing. The
 * reference fills its field with whatever ends under the finger. A later
 * press and release on `underPointer`, or the keyboard, chooses it.
 */
export const pressExpected = {
	press: 'Compare seasonal flavors',
	replacement: search04.keeps,
	resultsAfter: search04.resultsAfterKeeping,
	underPointer: 'Plan freezer space',
	/** A press that ends with no click, on another result. */
	abandoned: 'Forecast summer demand',
	eventsForChoosing: [resultSelected('Plan freezer space', 2)],
} as const;

/**
 * Port only: on the empty fixture, a touch begins below the field, where no
 * result is. Before release the host supplies `items`, whose first result
 * appears under the finger. Releasing chooses nothing; a later tap chooses it.
 */
export const arrivingExpected = {
	items: search04.drops,
	// Pixels below the field's bottom edge: inside the first result once it shows.
	belowField: 20,
	first: 'Forecast summer demand',
	eventsForChoosing: [resultSelected('Forecast summer demand', 0)],
} as const;

/**
 * Port only: the catalog's replacement demo, followed as it tells a keyboard
 * reader. Press a button, then Shift+Tab back to the SEARCH-04 result before
 * the replacement runs. Keep leaves focus on that result, Drop moves it to the field.
 */
export const catalogDemoExpected = {
	section: 'Replacing the items',
	keep: 'Keep “Compare seasonal flavors”',
	drop: 'Drop “Compare seasonal flavors”',
	// The most Shift+Tab presses a reader needs from the button back to the result.
	maxShiftTabs: 8,
	focus: search04.focus,
	resultsAfterKeeping: search04.resultsAfterKeeping,
	resultsAfterDropping: search04.resultsAfterDropping,
	focusAfterDropping: search04.focusAfterDropping.port,
	waitMs: 5000,
} as const;

/**
 * Port only: the padded item matches a query of its first word. Matching reads
 * each run of white space once, so replacing the items with it stays well under
 * `withinMs`, where reading the run again from every space took seconds.
 */
export const paddedItemExpected = {
	query: 'plan',
	results: 1,
	withinMs: 250,
} as const;
