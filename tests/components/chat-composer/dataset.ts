// The ChatComposer datasets. The React reference route and the catalog page
// both import this file, so each side renders exactly the same input.
//
// `demo` holds the content upstream's ChatComposer ships as its defaults
// (components/primitives/ChatComposer.tsx at d89776f): its two tabs, its
// initial prompt, its two replies and its placeholder. The other data is made
// up for the scenarios. All of it is synthetic.

/** One reply, in upstream's shape. `resolving` is the port's: the reply is still being worked out. */
export interface ChatReply {
	readonly label: string;
	readonly sub: string;
	readonly time: string;
	readonly body: string;
	readonly resolving?: boolean;
}

export interface ChatComposerDataset {
	/** The tabs in the header. */
	readonly suggestions: readonly string[];
	/** The prompt the panel starts with, in the user bubble. */
	readonly prompt: string;
	/** The replies to that prompt, all settled. */
	readonly replies: readonly ChatReply[];
	readonly placeholder: string;
}

/**
 * Upstream's timed reply sequence, in milliseconds: after a send the replies
 * go, the first shows `first` later, the second shows `second` after that,
 * still resolving, and settles `settle` later. Upstream runs it inside the
 * component. The port has no timer: the catalog's fixture is the host that
 * follows it (decision 0016).
 */
export const replySchedule = { first: 500, second: 1400, settle: 1200 } as const;

/** How long the sequence takes from a send to the settled second reply. */
export const replyDuration = replySchedule.first + replySchedule.second + replySchedule.settle;

export const demo: ChatComposerDataset = {
	suggestions: ['Flavors', 'Suppliers'],
	prompt: 'Compare mint chip to last summer',
	replies: [
		{
			label: 'Sales History',
			sub: 'Flavor Data',
			time: '4s',
			body: 'Pulled 3 summers of mint chip sales for comparison.',
		},
		{
			label: 'Comparison',
			sub: 'Trend Detection',
			time: '2s',
			body: 'Mint chip is up 12% with stronger weekend peaks.',
		},
	],
	placeholder: 'Prompt or tag a flavor with @',
};

/** Three tabs, and a prompt and replies long enough to wrap, so the conversation scrolls. */
export const long: ChatComposerDataset = {
	suggestions: ['Flavors', 'Suppliers', 'Orders'],
	prompt: 'Compare mint chip to last summer, week by week, and say which weekends sold out before closing time',
	replies: [
		{
			label: 'Sales History',
			sub: 'Flavor Data',
			time: '14s',
			body: 'Pulled 3 summers of mint chip sales for comparison, with the weekly totals of every shop and the hours each one sold out.',
		},
		{
			label: 'Comparison',
			sub: 'Trend Detection',
			time: '9s',
			body: 'Mint chip is up 12% with stronger weekend peaks. Four weekends sold out before closing time, three of them in July and one at the end of August.',
		},
	],
	placeholder: 'Prompt or tag a flavor with @',
};

export const chatComposerDatasets = {
	demo,
	long,
} as const satisfies Record<string, ChatComposerDataset>;

export type ChatComposerDatasetName = keyof typeof chatComposerDatasets;

/** The datasets a fixture URL can name with ?dataset=. The first is the default. */
export const chatComposerDatasetNames: readonly ChatComposerDatasetName[] = ['demo', 'long'];

/** Port only: data for cases the reference has no counterpart for. */
export const portData = {
	/** More replies than upstream shows, the last still resolving. */
	fourReplies: [
		...demo.replies,
		{ label: 'Forecast', sub: 'Demand Model', time: '6s', body: 'Next summer needs 8% more mint chip on weekends.' },
		{ label: 'Order', sub: 'Supplier Check', time: '1s', body: 'Checking the dairy order against that forecast.', resolving: true },
	],
	/** A reply whose texts show nothing. */
	blankReply: { label: ' ', sub: '', time: '\u200b', body: '' },
} as const satisfies { fourReplies: readonly ChatReply[]; blankReply: ChatReply };
