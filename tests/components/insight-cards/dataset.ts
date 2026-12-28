// The InsightCards datasets. The catalog page and the tests import this file.
//
// `demo` writes out the three pages upstream's InsightCards ships as its
// defaults (components/primitives/InsightCards.tsx at d89776f). Upstream does
// not export them, so the React reference route shows its own, and only `demo`
// shows the same on both sides. A point's label is the value in upstream's own
// format. The other data is made up. All of it is synthetic.

import type { InsightCard, InsightPage, InsightPoint } from '../../../packages/ui/src/components/insight-cards/pages.ts';

/** Points whose labels `format` makes of their values, as a host does. */
export function points(values: readonly number[], format: (value: number) => string): InsightPoint[] {
	return values.map((value) => ({ value, label: format(value) }));
}

const percent = (value: number): string => `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;
const money = (value: number): string => `$${value.toLocaleString('en-US')}`;
const energy = (value: number): string => `${value} kWh`;

export const demo: readonly InsightPage[] = [
	{
		key: 'compare',
		prose: [
			'The worst performer in your ',
			{ kind: 'entity', text: 'Creamery', tone: 'orange' },
			' is Rocky Road — down ',
			{ kind: 'negative', text: '-6%' },
			' or ',
			{ kind: 'negative', text: '-$2,453.44' },
			'.',
		],
		card: {
			kind: 'compare',
			caption: 'Trend snapshot',
			badge: 'Snapshot',
			series: [
				{
					key: 'mint-chip',
					name: 'Mint Chip',
					points: points([-2.9, -3.4, -3.05, -3.86, -3.52, -4.1, -3.82, -4.41], percent),
					sub: '-$2,377.66',
					sentiment: 'negative',
					tone: 'orange',
				},
				{
					key: 'pistachio',
					name: 'Pistachio',
					points: points([0.22, 0.58, 0.42, 0.91, 0.76, 1.08, 0.96, 1.15], percent),
					sub: '+$617.22',
					sentiment: 'positive',
					tone: 'accent',
				},
			],
		},
		followUp: 'Should I rebalance flavors?',
	},
	{
		key: 'anomaly',
		prose: [
			'Unusually high freezer bill on ',
			{ kind: 'strong', text: 'Dec 13' },
			' — ',
			{ kind: 'negative', text: '+$1,834.66' },
			' above your average.',
		],
		card: {
			kind: 'anomaly',
			title: 'High freezer spend',
			arrow: 'up',
			badge: 'Snapshot',
			tone: 'red',
			metrics: [
				{ key: 'spend', label: 'Spend', caption: '$2,112 threshold', points: points([274, 289, 264, 307, 331, 1210, 1718, 2112], money) },
				{ key: 'usage', label: 'Usage', caption: '82 kWh threshold', points: points([18, 19, 17, 21, 22, 58, 81, 96], energy) },
			],
			summary: { text: '$2,112 spent', sub: '+$1,834.66', sentiment: 'negative', note: 'vs 3 months' },
		},
		followUp: 'Get tips on cutting freezer costs',
	},
	{
		key: 'allocation',
		prose: [
			'You’re heavily invested in ',
			{ kind: 'entity', text: 'Vanilla', tone: 'orange' },
			' — it’s ',
			{ kind: 'strong', text: '72.5%' },
			' of your case.',
		],
		card: {
			kind: 'allocation',
			title: 'Vanilla allocation',
			mark: { text: 'V', tone: 'orange' },
			segments: [
				{ key: 'vanilla', short: 'VAN', label: 'Vanilla', percent: 72.5, amount: '$51,785', tone: 'orange' },
				{ key: 'chocolate', short: 'CHOC', label: 'Chocolate', percent: 22.8, amount: '$16,278', tone: 'neutral' },
				{ key: 'mint', short: 'MINT', label: 'Mint', percent: 4.7, amount: '$3,357', tone: 'subtle' },
			],
			note: 'Contribution snapshot across current inventory value. Segment selection changes the inspected group without moving the card.',
		},
		followUp: 'If we look at seasonals, what changes?',
	},
];

function page(key: string, card: InsightCard): InsightPage {
	return { key, prose: [`The ${key} card.`], card };
}

const scoops = (value: number): string => `${value} scoops`;

const allTones = ['accent', 'orange', 'red', 'green', 'neutral', 'subtle'] as const;

/** Every tone, every kind of run, both sentiments, and charts of 2 and of 30 points. */
export const tones: readonly InsightPage[] = [
	{
		...page('compare', {
			kind: 'compare',
			caption: 'Scoops per day',
			series: allTones.map((tone, at) => ({
				key: tone,
				name: tone,
				points: points(Array.from({ length: 30 }, (_, index) => 20 * at + (index * (at + 3)) % 11), String),
				sub: at % 2 === 0 ? 'fewer' : 'more',
				sentiment: at % 2 === 0 ? 'negative' : 'positive',
				tone,
			})),
		}),
		prose: [
			{ kind: 'strong', text: 'Six' },
			' flavors, from ',
			{ kind: 'entity', text: 'Accent', tone: 'accent' },
			' to ',
			{ kind: 'entity', text: 'Subtle', tone: 'subtle' },
			', are ',
			{ kind: 'positive', text: '+12' },
			' or ',
			{ kind: 'negative', text: '-3' },
			'. <b>This</b> is text.',
		],
	},
	page('anomaly', {
		kind: 'anomaly',
		title: 'Fewer cones',
		arrow: 'down',
		tone: 'green',
		metrics: [
			{ key: 'cones', label: 'Cones', caption: 'Two points', points: points([40, 12], scoops) },
			{ key: 'cups', label: 'Cups', caption: 'Always the same', points: points([7, 7, 7], scoops) },
		],
		summary: { text: '12 cones', sub: '-28', sentiment: 'positive' },
	}),
	page('allocation', {
		kind: 'allocation',
		title: 'Toppings',
		mark: { text: 'T', tone: 'neutral' },
		segments: allTones.map((tone, at) => ({
			key: tone,
			short: `T${at + 1}`,
			label: `Topping ${tone}`,
			percent: 30 - at * 5,
			amount: `${30 - at * 5} of 105`,
			tone,
		})),
		note: 'Six toppings.',
	}),
];

/** Names and labels that show nothing, and the fields a host may leave out. */
export const blank: readonly InsightPage[] = [
	{
		...page('compare', {
			kind: 'compare',
			caption: 'Names are data',
			series: [{ key: 'nameless', name: ' ', points: [{ value: 1.5, label: '' }, { value: 2, label: '\u200b' }], sub: '', sentiment: 'positive', tone: 'green' }],
		}),
		followUp: ' ',
	},
	page('anomaly', {
		kind: 'anomaly',
		title: 'No arrow',
		tone: 'accent',
		metrics: [{ key: 'nameless', label: '', caption: '', points: points([1, 3], scoops) }],
		summary: { text: 'Text alone' },
	}),
	page('allocation', {
		kind: 'allocation',
		title: 'No mark',
		segments: [{ key: 'nameless', short: '', label: ' ', percent: 100, amount: 'All', tone: 'accent' }],
		note: '',
	}),
];

export const insightCardsDatasets = { demo, tones, blank } as const;

export type InsightCardsDatasetName = keyof typeof insightCardsDatasets;

export const insightCardsDatasetNames = ['demo', 'tones', 'blank'] as const satisfies readonly InsightCardsDatasetName[];
