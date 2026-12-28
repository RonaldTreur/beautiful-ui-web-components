// The shared AgentAsk dataset. Synthetic data only.
//
// Upstream's AgentAsk takes no data: its three asks are fixed in its source
// (components/primitives/AgentAsk.tsx at d89776f). `demo` writes their texts
// out for the port. Upstream draws a product's logo for each. The marks here
// are neutral shapes made for the tests.

export interface EvidenceRow {
	readonly text: string;
	readonly accent?: boolean;
}

export interface Evidence {
	readonly source: string;
	readonly sourcePrefix?: string;
	readonly when: string;
	readonly rows: readonly EvidenceRow[];
	readonly note: string;
}

export interface Ask {
	readonly id: string;
	readonly title: string;
	readonly reason: string;
	readonly action: string;
	readonly workingText: string;
	readonly doneText: string;
	readonly mark?: string;
	readonly evidence?: Evidence;
}

const mark = (shape: string): string => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">${shape}</svg>`)}`;

export const marks = {
	circle: mark('<circle cx="12" cy="12" r="11" fill="#8a63d2"/>'),
	square: mark('<rect x="2" y="2" width="20" height="20" rx="5" fill="#2f8f83"/>'),
	triangle: mark('<path d="M12 2l11 20H1z" fill="#c2703d"/>'),
} as const;

/** An image address that loads nothing, without a request. */
export const brokenMark = 'data:image/png;base64,AAAA';

/** Upstream's three asks. */
const demo: readonly Ask[] = [
	{
		id: 'figma',
		title: 'Let Scoop Ops read your Figma files',
		reason: 'Your team pasted 38 Figma links in #design this month. Scoop Ops can\'t open any of them yet.',
		action: 'Connect Figma',
		workingText: 'Connecting Figma…',
		doneText: 'Figma connected',
		mark: marks.circle,
		evidence: {
			source: 'design',
			sourcePrefix: '#',
			when: 'this month',
			rows: [{ text: 'figma.com/design/pistachio-tub', accent: true }, { text: 'figma.com/design/summer-menu', accent: true }],
			note: '38 links, 6 files',
		},
	},
	{
		id: 'stripe',
		title: 'Let Scoop Ops check shop payouts',
		reason: 'Three scoop shops asked about late payouts in #ops this week. Scoop Ops can\'t see Stripe yet.',
		action: 'Connect Stripe',
		workingText: 'Connecting Stripe…',
		doneText: 'Stripe connected',
		mark: marks.square,
		evidence: {
			source: 'ops',
			sourcePrefix: '#',
			when: 'this week',
			rows: [{ text: 'Mission St: payout still pending?' }, { text: 'Harbor: missing Friday payout' }],
			note: '3 questions',
		},
	},
	{
		id: 'linear',
		title: 'Let Scoop Ops file freezer repairs',
		reason: 'Freezer 4 at the Mission St shop was reported warm twice in #shops. Scoop Ops could open the ticket.',
		action: 'Connect Linear',
		workingText: 'Connecting Linear…',
		doneText: 'Linear connected',
		mark: marks.triangle,
		evidence: {
			source: 'shops',
			sourcePrefix: '#',
			when: 'today',
			rows: [{ text: 'Freezer 4 reading −4°F again' }, { text: 'Pistachio tubs going soft' }],
			note: '2 reports',
		},
	},
];

const calendar: Ask = {
	id: 'calendar',
	title: 'Let Scoop Ops see the shift calendar',
	reason: 'Two shifts were left open last week.',
	action: 'Share the calendar',
	workingText: 'Sharing the calendar…',
	doneText: 'Calendar shared',
};

const suppliers: Ask = {
	id: 'suppliers',
	title: 'Let Scoop Ops email suppliers',
	reason: 'You wrote the same order by hand four times this month.',
	action: 'Allow emails',
	workingText: 'Setting up emails…',
	doneText: 'Emails allowed',
};

/** The datasets a fixture URL of the catalog can name with ?dataset=. The first is the default, and the one upstream shows. */
export const agentAskDatasets = {
	demo,
	one: demo.slice(0, 1),
	two: demo.slice(0, 2),
	/** The last two have no mark and no evidence, and wait unseen. */
	five: [...demo, calendar, suppliers],
	/** No marks and no evidence. */
	plain: [calendar, suppliers],
	/** Every text that has a fallback is blank. */
	blank: [{ ...demo[0], title: ' ', action: '', workingText: '\u200b', doneText: '' }, demo[1]],
	/** Marks that do not load. */
	broken: demo.map((ask) => ({ ...ask, mark: brokenMark })),
	empty: [],
} as const satisfies Record<string, readonly Ask[]>;

export type AgentAskDatasetName = keyof typeof agentAskDatasets;

export const agentAskDatasetNames: readonly AgentAskDatasetName[] = ['demo', 'one', 'two', 'five', 'plain', 'blank', 'broken', 'empty'];

/** Upstream's timing after its primary button is pressed, which the catalog page plays as a host. */
export const demoTiming = {
	workingMs: 1500,
	resultMs: 1200,
} as const;
