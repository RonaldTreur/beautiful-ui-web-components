// The StreamingText datasets. The React reference route and the catalog page
// both import this file, so each side renders exactly the same input.
//
// `demo` is the content upstream's StreamingText ships as its defaults
// (components/primitives/StreamingText.tsx at d89776f): its tokens, its three
// sources with their inline SVG images, and its two follow-ups. The other data
// is made up for the scenarios, with domains under the reserved `.example`
// top-level domain. All of it is synthetic.
//
// Tokens keep upstream's shape, `{ text, cite? }`, plus the port's `source`:
// the index of the source a `cite` token cites. Upstream has no `source` and
// ignores it.

export interface StreamingToken {
	readonly text: string;
	readonly cite?: boolean;
	readonly source?: number;
}

export interface StreamingSource {
	readonly name: string;
	readonly domain: string;
	readonly href: string;
	readonly image: string;
}

/** The labels upstream's `labels` prop takes. */
export interface StreamingLabels {
	readonly sources: string;
	readonly followUps: string;
}

export interface StreamingTextDataset {
	readonly tokens: readonly StreamingToken[];
	readonly sources: readonly StreamingSource[];
	readonly followUps: readonly string[];
	readonly labels: StreamingLabels;
}

/** One token per word, as upstream splits its demo text. */
export function words(text: string): StreamingToken[] {
	return text.split(' ').map((word) => ({ text: word }));
}

/** Upstream's three source images, unchanged. */
export const sourceImages = {
	scoop:
		'data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 64 64\'%3E%3Crect width=\'64\' height=\'64\' rx=\'16\' fill=\'%231f7a5f\'/%3E%3Cpath d=\'M20 36c0 7 5.4 12 12 12s12-5 12-12H20Z\' fill=\'%23fff\'/%3E%3Ccircle cx=\'32\' cy=\'25\' r=\'11\' fill=\'%23bff3dd\'/%3E%3Cpath d=\'M24 24c4-7 13-7 17 0\' fill=\'none\' stroke=\'%231f7a5f\' stroke-width=\'4\' stroke-linecap=\'round\'/%3E%3C/svg%3E',
	trends:
		'data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 64 64\'%3E%3Crect width=\'64\' height=\'64\' rx=\'16\' fill=\'%232f6fec\'/%3E%3Cpath d=\'M15 43 27 31l8 7 14-18\' fill=\'none\' stroke=\'%23fff\' stroke-width=\'7\' stroke-linecap=\'round\' stroke-linejoin=\'round\'/%3E%3Ccircle cx=\'49\' cy=\'20\' r=\'5\' fill=\'%23bfe0ff\'/%3E%3C/svg%3E',
	market:
		'data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 64 64\'%3E%3Crect width=\'64\' height=\'64\' rx=\'16\' fill=\'%23e56d24\'/%3E%3Cpath d=\'M17 45V25h8v20h-8Zm11 0V16h8v29h-8Zm11 0V30h8v15h-8Z\' fill=\'%23fff\'/%3E%3Cpath d=\'M16 49h32\' stroke=\'%23ffd6b8\' stroke-width=\'4\' stroke-linecap=\'round\'/%3E%3C/svg%3E',
} as const;

/** Upstream's demo: 19 words, a citation of the first source, then 8 words. 28 tokens. */
export const demo: StreamingTextDataset = {
	tokens: [
		...words('Pistachio is your fastest-growing flavor — sales are up 23% this month and margins beat vanilla by 8 points.'),
		{ text: '', cite: true },
		...words('Stone-fruit flavors are trending in the same range.'),
	],
	sources: [
		{ name: 'Scoop Data', domain: 'scoopdata.io', href: 'https://scoopdata.io/', image: sourceImages.scoop },
		{ name: 'Trends Index', domain: 'trends.google.com', href: 'https://trends.google.com/trends/', image: sourceImages.trends },
		{ name: 'Market Basket', domain: 'marketbasket.io', href: 'https://marketbasket.io/', image: sourceImages.market },
	],
	followUps: ['Which flavors sell best in winter', 'Compare gelato and soft serve margins'],
	// Upstream's default sources label is the fixed text "10 sources". Both
	// sides are given the true count, as a host of upstream's component would
	// have to; the port's own default states it (decision 0010).
	labels: { sources: '3 sources', followUps: 'Follow-ups' },
};

/**
 * Three citations, each of another source, and two sources from one domain.
 * Upstream shows the first source in every chip; the port shows the cited one.
 */
export const citations: StreamingTextDataset = {
	tokens: [
		...words('Vanilla still leads overall sales'),
		{ text: '', cite: true, source: 0 },
		...words('while pistachio grows fastest'),
		{ text: '', cite: true, source: 1 },
		...words('and sorbets peak in July.'),
		{ text: '', cite: true, source: 2 },
	],
	sources: [
		{ name: 'Parlour Ledger', domain: 'parlour.example', href: 'https://parlour.example/sales', image: sourceImages.scoop },
		{ name: 'Parlour Ledger, weekly', domain: 'parlour.example', href: 'https://parlour.example/weekly', image: sourceImages.trends },
		{ name: 'Freezer Aisle Report', domain: 'freezer.example', href: 'https://freezer.example/', image: sourceImages.market },
	],
	followUps: ['Show the weekly numbers', 'Which sorbets sell best'],
	labels: { sources: '3 sources', followUps: 'Follow-ups' },
};

/** The datasets a fixture URL can name with ?dataset=. The first is the default. */
/** One source that replaces the citations dataset's three. */
export const replacementSources: readonly StreamingSource[] = [
	{ name: 'Replacement', domain: 'replacement.example', href: 'https://replacement.example/', image: sourceImages.market },
];

/** The same follow-up twice, and the one prompt that replaces them. */
export const repeatedFollowUps: readonly string[] = ['Compare cones', 'Compare cones'];
export const replacementFollowUps: readonly string[] = ['Compare cups'];

export const streamingTextDatasets = {
	demo,
	citations,
} as const satisfies Record<string, StreamingTextDataset>;

export type StreamingTextDatasetName = keyof typeof streamingTextDatasets;

export const streamingTextDatasetNames: readonly StreamingTextDatasetName[] = ['demo', 'citations'];

/** Port only: data for cases the reference has no counterpart for. */
export const unusualData = {
	/** Links that must not become links: a script URL, another scheme and a relative path. */
	unsafeSources: [
		{ name: 'Script link', domain: 'script.example', href: 'javascript:alert(1)', image: sourceImages.scoop },
		{ name: 'File share', domain: 'files.example', href: 'ftp://files.example/report.csv', image: sourceImages.trends },
		{ name: 'Relative link', domain: 'relative.example', href: '/reports/june', image: sourceImages.market },
		{ name: 'Plain link', domain: 'plain.example', href: 'http://plain.example/', image: sourceImages.market },
	],
	/**
	 * Sources with a blank name and domain, one a link and one text, both shown
	 * under the fallback name. The second's image has a scheme an image may not
	 * use, so it is left out.
	 */
	blankSource: [
		{ name: ' ', domain: '', href: 'https://blank.example/', image: sourceImages.scoop },
		{ name: '', domain: '', href: '/reports/blank', image: 'mailto:avatar@example.test' },
	],
	/** A blank follow-up, and the same text twice: each is its own entry, reported by index. */
	followUps: ['Compare cones', '\u200b', 'Compare cones'],
	/** A single source, so the default label is singular. */
	oneSource: [
		{ name: 'Scoop Data', domain: 'scoopdata.io', href: 'https://scoopdata.io/', image: sourceImages.scoop },
	],
} as const satisfies Record<string, readonly StreamingSource[] | readonly string[]>;
