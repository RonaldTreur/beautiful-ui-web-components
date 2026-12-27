// The ContextCards datasets. The React reference route and the catalog page
// both import this file, so each side renders exactly the same input.
//
// `demo` holds the content upstream's ContextCards ships as its defaults
// (components/primitives/ContextCards.tsx at d89776f): its two chunks and its
// two labels. The other data is made up for the scenarios. All of it is
// synthetic.

export type ChunkTone = 'red' | 'green' | 'orange' | 'accent';

/** A chunk, in the port's shape. The reference route maps `tone` to upstream's class name. */
export interface Chunk {
	readonly title: string;
	readonly chars: string;
	readonly body: string;
	readonly source: string;
	readonly badge: string;
	readonly tone?: ChunkTone;
}

export interface ContextCardsDataset {
	readonly heading: string;
	/** The text beside the heading. Both sides show it unless `?count=none` leaves it out. */
	readonly count: string;
	readonly chunks: readonly Chunk[];
}

export const demo: ContextCardsDataset = {
	heading: 'All chunks',
	count: '32',
	chunks: [
		{
			title: 'Vendor onboarding rule',
			chars: '290 characters',
			body: 'Cold-chain certification must be verified before a new dairy can be added to the reorder workflow.',
			source: 'Dairy Onboarding SOP.pdf',
			badge: 'PDF',
			tone: 'red',
		},
		{
			title: 'Seasonal demand row',
			chars: '1,250 characters',
			body: 'Q4 velocity table: pistachio +18%, vanilla +6%, rocky road -11%; retire flavors below 40 scoops weekly.',
			source: 'Sales Velocity Export.csv',
			badge: 'CSV',
			tone: 'green',
		},
	],
};

/** Every tone, a chunk without one, text that looks like HTML and blank texts. */
export const tones: ContextCardsDataset = {
	heading: 'Matches',
	count: '6',
	chunks: [
		{ title: 'Supplier terms', chars: '180 characters', body: 'Payment is due 30 days after delivery.', source: 'Terms.pdf', badge: 'PDF', tone: 'red' },
		{ title: 'Stock count', chars: '96 characters', body: 'Twelve tubs of pistachio are left.', source: 'Stock.csv', badge: 'CSV', tone: 'green' },
		{ title: 'Launch slides', chars: '310 characters', body: 'The mint launch is planned for May.', source: 'Launch.ppt', badge: 'PPT', tone: 'orange' },
		{ title: 'Meeting notes', chars: '75 characters', body: 'Ask the dairy for a second quote.', source: 'Notes.doc', badge: 'DOC', tone: 'accent' },
		{ title: '<b>Markup</b> &amp; more', chars: '<i>12</i>', body: '<img src=x onerror="document.body.dataset.injected = 1">', source: '<u>page</u>.htm', badge: '<s>' },
		{ title: '', chars: '', body: '', source: '', badge: '' },
	],
};

/**
 * The chunks of `tones` with badges that fit their square on every platform.
 * axe does not measure the contrast of a text that reaches past its square, and
 * whether three letters do depends on how the platform draws them. It skips a single letter too.
 */
export const shortBadges: readonly Chunk[] = tones.chunks.map((chunk) => ({ ...chunk, badge: chunk.badge && 'JS' }));

/** Texts that do not fit: each field in turn, then all of them. */
export const long: ContextCardsDataset = {
	heading: 'Every chunk retrieved for the question about seasonal reorder thresholds',
	count: '5 of 128',
	chunks: [
		{
			title: 'Seasonal reorder thresholds for frozen goods in the northern distribution region',
			chars: '290 characters',
			body: 'A long title.',
			source: 'Thresholds.pdf',
			badge: 'PDF',
			tone: 'red',
		},
		{
			title: 'Size',
			chars: '1,250 characters in 14 paragraphs, 3 tables and 2 footnotes of the original document',
			body: 'A long size beside a short title.',
			source: 'Sizes.csv',
			badge: 'CSV',
			tone: 'green',
		},
		{
			title: 'Unbroken text',
			chars: '96 characters',
			body: '3f9a7c21d84be605f1729c3ad5e8b0467f13c92ea6d054b8713fce90a25d6b48',
			source: 'Checksum.pdf',
			badge: 'PDF',
			tone: 'red',
		},
		{
			title: 'Long source and badge',
			chars: '180 characters',
			body: 'The name of the source is longer than the card is wide.',
			source: 'Northern Distribution Region Seasonal Reorder Thresholds for Frozen Goods 2026 final.xlsx',
			badge: 'XLSX',
			tone: 'orange',
		},
		{
			title: 'Seasonal reorder thresholds for frozen goods in the northern distribution region',
			chars: '1,250 characters in 14 paragraphs, 3 tables and 2 footnotes of the original document',
			body: 'Thresholds are reviewed every quarter. When a flavor sells fewer than 40 scoops a week for two quarters, it leaves the reorder workflow until the next season.',
			source: 'Northern Distribution Region Seasonal Reorder Thresholds for Frozen Goods 2026 final.xlsx',
			badge: 'SPREADSHEET WITH MACROS, REVIEWED AND APPROVED BY THE NORTHERN DISTRIBUTION REGION',
			tone: 'accent',
		},
	],
};

export const contextCardsDatasets = { demo, tones, long } as const;

export type ContextCardsDatasetName = keyof typeof contextCardsDatasets;

export const contextCardsDatasetNames = ['demo', 'tones', 'long'] as const satisfies readonly ContextCardsDatasetName[];

/** `given` passes the dataset's count. `none` leaves it out, so each side shows its own default. */
export const countOptions = ['given', 'none'] as const;
