// The RecommendationCard datasets. The React reference route and the catalog
// page both import this file, so each side renders exactly the same input.
//
// `demo` holds the question and the options upstream's RecommendationCard
// ships as its defaults (components/primitives/RecommendationCard.tsx at
// d89776f). The other data is made up for the scenarios. All of it is synthetic.

export type Tone = 'success' | 'warning' | 'danger' | 'accent' | 'neutral';

export type BodyPart =
	| string
	| { readonly type: 'entity'; readonly name: string; readonly monogram?: string }
	| { readonly type: 'value'; readonly text: string; readonly tone?: Tone }
	| { readonly type: 'strong'; readonly text: string };

export interface Option {
	readonly key: string;
	readonly body: string | readonly BodyPart[];
	readonly short: string;
	readonly signal: number;
	readonly tone?: Tone;
	readonly label: string;
	readonly cta?: string;
	readonly ctaVariant?: 'primary' | 'accent';
}

export interface RecommendationCardDataset {
	readonly heading: string;
	readonly options: readonly Option[];
}

export const demo: RecommendationCardDataset = {
	heading: 'Want me to place this restock order?',
	options: [
		{
			key: 'high',
			body: [
				'Reorder waffle cones from ',
				{ type: 'entity', name: 'Cone King' },
				' with lead time ',
				{ type: 'value', text: '7 days', tone: 'success' },
			],
			short: 'Reorder from Cone King · 7-day lead',
			signal: 3,
			tone: 'success',
			label: 'High confidence',
			cta: 'Accept',
			ctaVariant: 'accent',
		},
		{
			key: 'review',
			body: ['Switch vanilla to ', { type: 'value', text: 'Vanilla Madagascar' }, ' for peak season.'],
			short: 'Switch to Vanilla Madagascar',
			signal: 2,
			tone: 'warning',
			label: 'Needs review',
			cta: 'Configure',
			ctaVariant: 'primary',
		},
		{
			key: 'none',
			body: ['Fall back to a ', { type: 'strong', text: 'full restock' }, ' across every SKU.'],
			short: 'Full restock across every SKU',
			signal: 0,
			tone: 'neutral',
			label: 'No signal',
			cta: 'Accept full restock',
			ctaVariant: 'primary',
		},
	],
};

/** Every part type and tone, a meter of every tone, and text that looks like HTML. */
export const parts: RecommendationCardDataset = {
	heading: 'Which <b>supplier</b> &amp; when?',
	options: [
		{
			key: 'every-part',
			body: [
				'Order <i>now</i> from ',
				{ type: 'entity', name: '<b>Cone</b> King' },
				' or ',
				{ type: 'entity', name: 'Dairy Lane', monogram: 'DL' },
				' by ',
				{ type: 'value', text: 'Friday' },
				{ type: 'value', text: '7 days', tone: 'success' },
				{ type: 'value', text: '&lt;14 days', tone: 'warning' },
				{ type: 'value', text: 'late', tone: 'danger' },
				{ type: 'value', text: 'new', tone: 'accent' },
				', then ',
				{ type: 'strong', text: 'freeze <u>it</u>' },
				'.',
			],
			short: 'Order <i>now</i>',
			signal: 3,
			tone: 'danger',
			label: 'Low <b>stock</b>',
			cta: 'Order &amp; pay',
			ctaVariant: 'accent',
		},
		{ key: 'plain', body: 'Wait for the <em>next</em> delivery.', short: 'Wait', signal: 1, tone: 'accent', label: 'Some signal', cta: 'Wait', ctaVariant: 'primary' },
		{ key: 'untoned', body: ['Ask the shop.'], short: 'Ask', signal: 2, label: 'Two of three', cta: 'Ask', ctaVariant: 'primary' },
	],
};

/** Texts too long for the card, in the body and in the drawer. */
export const long: RecommendationCardDataset = {
	heading: 'Want me to move the whole summer order to the supplier that can still deliver before the festival?',
	options: [
		{
			key: 'move',
			body: [
				'Move the pistachio, vanilla and waffle cone orders to ',
				{ type: 'entity', name: 'Northern Dairy Cooperative' },
				' and ask for ',
				{ type: 'value', text: 'two deliveries a week', tone: 'warning' },
				' until the festival is over and the freezers are full again.',
			],
			short: 'Move every summer order to Northern Dairy Cooperative with two deliveries a week',
			signal: 2,
			tone: 'warning',
			label: 'Needs review',
			cta: 'Move orders',
			ctaVariant: 'accent',
		},
		{
			key: 'split',
			body: 'Split the order between both suppliers, and keep the pistachio where it is.',
			short: 'Split the order between both suppliers and keep the pistachio where it is',
			signal: 1,
			tone: 'danger',
			label: 'Low confidence',
			cta: 'Split',
			ctaVariant: 'primary',
		},
	],
};

/** Options that leave out or leave blank what they may. Upstream has no fallbacks, so only the port shows these. */
export const sparse: RecommendationCardDataset = {
	heading: 'What next?',
	options: [
		{ key: 'plain', body: 'Order as usual.', short: 'Order as usual', signal: 1, label: 'Some signal' },
		{ key: 'blank', body: '', short: ' ', signal: 0, label: '', cta: ' ' },
		{ key: 'astral', body: [{ type: 'entity', name: '🍦 Cone King' }], short: 'Ask Cone King', signal: 3, tone: 'accent', label: 'High confidence', cta: 'Ask' },
	],
};

export const recommendationCardDatasets = { demo, parts, long } as const;

export type RecommendationCardDatasetName = keyof typeof recommendationCardDatasets;

export const recommendationCardDatasetNames = ['demo', 'parts', 'long'] as const satisfies readonly RecommendationCardDatasetName[];
