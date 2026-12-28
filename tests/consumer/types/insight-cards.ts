// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/insight-cards';
import type {
	BuiInsightCards,
	InsightAllocationCard,
	InsightAnomalyCard,
	InsightCardsLabels,
	InsightCompareCard,
	InsightPage,
	InsightPoint,
	InsightTone,
} from 'beautiful-ui-web-components/components/insight-cards';

const tone: InsightTone = 'accent';
const points: InsightPoint[] = [{ value: 1, label: '1' }, { value: 2, label: '2' }];
const compare: InsightCompareCard = { kind: 'compare', caption: 'Week', series: [{ key: 'a', name: 'A', points, sub: '+1', sentiment: 'positive', tone }] };
const anomaly: InsightAnomalyCard = { kind: 'anomaly', title: 'High', arrow: 'up', tone: 'red', metrics: [{ key: 'a', label: 'A', caption: 'A', points }], summary: { text: '2' } };
const allocation: InsightAllocationCard = { kind: 'allocation', title: 'All', mark: { text: 'A', tone }, segments: [{ key: 'a', short: 'A', label: 'A', percent: 100, amount: '2', tone }], note: '' };
const pages: InsightPage[] = [compare, anomaly, allocation].map((card, index) => ({
	key: String(index),
	prose: ['See ', { kind: 'entity', text: 'A', tone }, { kind: 'negative', text: '-1' }],
	card,
}));
const labels: Partial<InsightCardsLabels> = { blankName: 'No name' };

const cards = document.querySelector('bui-insight-cards');
if (cards) {
	cards.page = '1';
	cards.setPages(pages);
	cards.setLabels(labels);
	cards.addEventListener('page-changed', ({ detail }) => console.log(detail.key.length, detail.index.toFixed()));
	cards.addEventListener('follow-up-selected', ({ detail }) => console.log(detail.key.length, detail.text.length));
	// Native events keep their own types.
	cards.addEventListener('click', (event) => console.log(event.clientX));
	// @ts-expect-error the detail has no such field.
	cards.addEventListener('page-changed', (event) => console.log(event.detail.page));
}

const created: BuiInsightCards = document.createElement('bui-insight-cards');
// @ts-expect-error the card is required.
created.setPages([{ key: 'a', prose: [] }]);
// @ts-expect-error a tone the element does not have.
const wrong: InsightTone = 'purple';
// @ts-expect-error an entity has a tone.
created.setPages([{ key: 'a', prose: [{ kind: 'entity', text: 'A' }], card: compare }]);
// @ts-expect-error a label the element does not have.
created.setLabels({ heading: 'Label' });
console.log(wrong);
