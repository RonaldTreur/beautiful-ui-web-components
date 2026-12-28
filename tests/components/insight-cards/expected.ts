// Expected outcomes for upstream's three pages, which `demo` in dataset.ts
// copies, written out by hand and not derived from the dataset.
// docs/decisions/0034-insight-cards.md records where the sides differ.

/** A segment of the allocation: its button in the bar and in the legend, and what selecting it shows. */
export interface ExpectedSegment {
	readonly part: string;
	readonly key: string;
	readonly amount: string;
	/** The name in the box under the legend. */
	readonly name: string;
}

/** INSIGHT-01 · The pages in order. */
export const insight01 = [
	{ prose: 'The worst performer in your @Creamery is Rocky Road — down -6% or -$2,453.44.', followUp: 'Should I rebalance flavors?' },
	{ prose: 'Unusually high freezer bill on Dec 13 — +$1,834.66 above your average.', followUp: 'Get tips on cutting freezer costs' },
	{ prose: 'You’re heavily invested in @Vanilla — it’s 72.5% of your case.', followUp: 'If we look at seasonals, what changes?' },
] as const;

export const [compare, anomaly, allocation] = insight01;

/** INSIGHT-02 · The two metrics. */
export const insight02 = {
	spend: { button: 'Spend', caption: '$2,112 threshold', labels: ['$274', '$289', '$264', '$307', '$331', '$1,210', '$1,718', '$2,112'] },
	usage: { button: 'Usage', caption: '82 kWh threshold', labels: ['18 kWh', '19 kWh', '17 kWh', '21 kWh', '22 kWh', '58 kWh', '81 kWh', '96 kWh'] },
} as const;

/** INSIGHT-03 · The segments. */
export const insight03: readonly ExpectedSegment[] = [
	{ part: 'Vanilla: 72.5%', key: 'VAN 72.5%', amount: '$51,785', name: 'Vanilla' },
	{ part: 'Chocolate: 22.8%', key: 'CHOC 22.8%', amount: '$16,278', name: 'Chocolate' },
	{ part: 'Mint: 4.7%', key: 'MINT 4.7%', amount: '$3,357', name: 'Mint' },
];

/** INSIGHT-04 · The labels of each point of the comparison. */
export const insight04 = {
	mint: ['-2.90%', '-3.40%', '-3.05%', '-3.86%', '-3.52%', '-4.10%', '-3.82%', '-4.41%'],
	pistachio: ['+0.22%', '+0.58%', '+0.42%', '+0.91%', '+0.76%', '+1.08%', '+0.96%', '+1.15%'],
} as const;
