// Expected outcomes for the RecommendationCard datasets in dataset.ts, written
// out by hand and not derived from the dataset.
// docs/decisions/0025-recommendation-card.md records where the sides differ.

/** A bar of the meter: the tone it is lit in, or not lit. */
export type Bar = 'success' | 'warning' | 'danger' | 'accent' | 'neutral' | 'unlit';

export interface ShownEntry {
	short: string;
	label: string;
	meter: Bar[];
}

/** Everything the card shows that depends on its options and its state. */
export interface Shown {
	body: string;
	meter: Bar[];
	label: string;
	button: string;
	entries: ShownEntry[];
}

const high: ShownEntry = { short: 'Reorder from Cone King · 7-day lead', label: 'High confidence', meter: ['success', 'success', 'success'] };
const review: ShownEntry = { short: 'Switch to Vanilla Madagascar', label: 'Needs review', meter: ['warning', 'warning', 'unlit'] };
const none: ShownEntry = { short: 'Full restock across every SKU', label: 'No signal', meter: ['unlit', 'unlit', 'unlit'] };

/** RECOMMEND-01 · `demo` with each option as the recommendation. The "C" is the monogram of Cone King. */
export const recommend01 = {
	high: { body: 'Reorder waffle cones from CCone King with lead time 7 days', meter: high.meter, label: high.label, button: 'Accept', entries: [review, none] },
	review: { body: 'Switch vanilla to Vanilla Madagascar for peak season.', meter: review.meter, label: review.label, button: 'Configure', entries: [high, none] },
	none: { body: 'Fall back to a full restock across every SKU.', meter: none.meter, label: none.label, button: 'Accept full restock', entries: [high, review] },
} as const satisfies Record<string, Shown>;

/** RECOMMEND-02 · `parts`: every text shows as it is, and a meter without a tone is neutral. */
export const recommend02: Shown = {
	body: 'Order <i>now</i> from <<b>Cone</b> King or DLDairy Lane by Friday7 days&lt;14 dayslatenew, then freeze <u>it</u>.',
	meter: ['danger', 'danger', 'danger'],
	label: 'Low <b>stock</b>',
	button: 'Order &amp; pay',
	entries: [
		{ short: 'Wait', label: 'Some signal', meter: ['accent', 'unlit', 'unlit'] },
		{ short: 'Ask', label: 'Two of three', meter: ['neutral', 'neutral', 'unlit'] },
	],
};

/** The `accepted` label, the same on both sides. */
export const acceptedLabel = 'Accepted';
