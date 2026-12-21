// Expected outcomes for the StreamingText datasets in dataset.ts. They are
// written out by hand, not derived from the dataset, so a fixture that drops,
// repeats or reorders tokens fails. Where the reference behaves differently
// from the approved expectation, the observed reference result sits beside it
// as `reference`, and docs/decisions/0010-streaming-text.md records why.
//
// Both fixtures log events in the same shape: the catalog page logs the
// element's events, and the reference route logs upstream's onDone and
// onFollowUp callbacks as those events. Upstream's actions have no callbacks,
// so only the port logs `action-selected`.

/** An event as either fixture logs it: its type and its detail. */
export type LoggedEvent =
	| { type: 'stream-finished'; detail: null }
	| { type: 'follow-up-selected'; detail: { text: string; index: number } }
	| { type: 'action-selected'; detail: { action: string } };

export const streamFinished: LoggedEvent = { type: 'stream-finished', detail: null };
export const followUpSelected = (text: string, index: number): LoggedEvent => ({ type: 'follow-up-selected', detail: { text, index } });
export const actionSelected = (action: string): LoggedEvent => ({ type: 'action-selected', detail: { action } });

/** Where a fixture's focus is, in terms a scenario can compare across sides. */
export type FocusPlace = 'page' | 'response' | `button ${string}` | `link ${string}` | 'elsewhere';

/** The demo's text once every token shows, as a reader sees it: the chip shows its domain. */
export const demoText = 'Pistachio is your fastest-growing flavor — sales are up 23% this month and margins beat vanilla by 8 points. '
	+ 'scoopdata.io Stone-fruit flavors are trending in the same range.';

/** The demo's text after the first five tokens. */
export const demoFirstFive = 'Pistachio is your fastest-growing flavor';

/** How many tokens the demo has: 19 words, a citation and 8 words. */
export const demoTokenCount = 28;

export const demoFollowUps = ['Which flavors sell best in winter', 'Compare gelato and soft serve margins'] as const;

export const demoSources = [
	{ name: 'Scoop Data', domain: 'scoopdata.io', href: 'https://scoopdata.io/' },
	{ name: 'Trends Index', domain: 'trends.google.com', href: 'https://trends.google.com/trends/' },
	{ name: 'Market Basket', domain: 'marketbasket.io', href: 'https://marketbasket.io/' },
] as const;

/** The port's names for the four actions, in order. Upstream names each "Action". */
export const actionNames = {
	port: ['Copy', 'Retry', 'Like', 'Dislike'],
	reference: ['Action', 'Action', 'Action', 'Action'],
} as const;

/** STREAM-01 · One token every 55ms, then the stream finishes once. */
export const stream01 = {
	afterFive: demoFirstFive,
	full: demoText,
	events: [streamFinished],
} as const;

/**
 * STREAM-02 · The host starts with 10 tokens and appends the other 18 in two
 * chunks while the first ones reveal, faster than they show. The port's host
 * ends `streaming` before the last token shows; the reference has no such
 * state. Either way every token shows once, in order, and the stream finishes
 * once, as the last token shows.
 */
export const stream02 = {
	first: 10,
	chunks: [10, 20],
	afterFour: 'Pistachio is your fastest-growing',
	afterTen: 'Pistachio is your fastest-growing flavor — sales are up 23%',
	full: demoText,
	events: [streamFinished],
} as const;

/** STREAM-03 · The host calls setContent() again while the first stream reveals: one stream, one finish. */
export const stream03 = {
	firstWords: 'Vanilla leads in spring',
	replacement: 'Pistachio leads in summer',
	afterTwo: 'Vanilla leads',
	events: [streamFinished],
} as const;

/**
 * STREAM-04 · Choosing the second follow-up once the stream is finished. Then
 * the host gives the same follow-up twice, the user chooses the second, and the
 * host replaces both with one. Upstream keys its follow-ups by text, so the
 * second "Compare cones" button is never removed: a stale button stays.
 */
export const stream04 = {
	followUp: demoFollowUps[1],
	events: [streamFinished, followUpSelected(demoFollowUps[1], 1)],
	repeated: 'Compare cones',
	repeatedEvent: followUpSelected('Compare cones', 1),
	replaced: {
		port: ['Compare cups'],
		reference: ['Compare cones', 'Compare cups'],
	},
} as const;

/**
 * STREAM-05 · Each citation shows the source it cites. Two sources share the
 * domain parlour.example, so the chips are told apart by where they link.
 * Replacing the sources updates the list and the chips.
 */
export const stream05 = {
	text: {
		port: 'Vanilla still leads overall sales parlour.example while pistachio grows fastest parlour.example and sorbets peak in July. freezer.example',
		reference: 'Vanilla still leads overall sales parlour.example while pistachio grows fastest parlour.example and sorbets peak in July. parlour.example',
	},
	chipLinks: {
		port: ['https://parlour.example/sales', 'https://parlour.example/weekly', 'https://freezer.example/'],
		reference: ['https://parlour.example/sales', 'https://parlour.example/sales', 'https://parlour.example/sales'],
	},
	// Both sources from one domain are listed, each with its own name.
	sourceNames: ['Parlour Ledger', 'Parlour Ledger, weekly', 'Freezer Aisle Report'],
	// Then the host replaces the three sources with one. Upstream keys its rows by
	// domain, so the second parlour.example row is never removed: a stale row stays.
	// The port's chips citing sources 1 and 2 show nothing while those are missing.
	replaced: {
		port: {
			listed: ['Replacementreplacement.example'],
			text: 'Vanilla still leads overall sales replacement.example while pistachio grows fastest and sorbets peak in July.',
		},
		reference: {
			listed: ['Parlour Ledgerparlour.example', 'Replacementreplacement.example'],
			text: 'Vanilla still leads overall sales replacement.example while pistachio grows fastest replacement.example and sorbets peak in July. replacement.example',
		},
	},
} as const;

/** STREAM-06 · The sources toggle opens the list once the stream is finished. */
export const stream06 = {
	sourceNames: demoSources.map(({ name }) => name),
	// The toggle without a sources label: the port states the count, upstream a fixed text.
	defaultLabel: { port: '3 sources', reference: '10 sources' },
} as const;

/** Reference only: upstream's loop, which the port drops (decision 0010). */
export const loopRestart = {
	holdMs: 3400,
	// After the hold, the text starts again from its first token.
	afterRestart: 'Pistachio',
} as const;
