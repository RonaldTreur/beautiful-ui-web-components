// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/recommendation-card';
import type {
	BuiRecommendationCard,
	RecommendationBodyPart,
	RecommendationCardLabels,
	RecommendationOption,
	RecommendationTone,
} from 'beautiful-ui-web-components/components/recommendation-card';

const tone: RecommendationTone = 'success';
const body: readonly RecommendationBodyPart[] = [
	'Reorder from ',
	{ type: 'entity', name: 'Cone King', monogram: 'CK' },
	{ type: 'value', text: '7 days', tone },
	{ type: 'strong', text: 'today' },
];
const option: RecommendationOption = { key: 'reorder', body, short: 'Reorder', signal: 3, tone, label: 'High confidence', cta: 'Accept', ctaVariant: 'accent' };
const options: readonly RecommendationOption[] = [option, { key: 'wait', body: 'Wait.', short: 'Wait', signal: 0, label: 'No signal' }];
const labels: Partial<RecommendationCardLabels> = { accepted: 'Placed' };

const card = document.querySelector('bui-recommendation-card');
if (card) {
	card.heading = 'Place this order?';
	card.selected = 'wait';
	card.accepted = false;
	card.setOptions(options);
	card.setLabels(labels);
	card.addEventListener('option-selected', (event) => console.log(event.detail.key.length, event.detail.index.toFixed()));
	card.addEventListener('option-accepted', (event) => console.log(event.detail.key.length, event.detail.index.toFixed()));
	card.addEventListener('open-changed', (event) => console.log(event.detail.open === true));
	// Native events keep their own types.
	card.addEventListener('click', (event) => console.log(event.clientX));
	// @ts-expect-error the detail has no such field.
	card.addEventListener('option-selected', (event) => console.log(event.detail.short));
}

const created: BuiRecommendationCard = document.createElement('bui-recommendation-card');
// @ts-expect-error a key is required.
created.setOptions([{ body: 'Wait.', short: 'Wait', signal: 0, label: 'No signal' }]);
// @ts-expect-error a tone is one of the five.
created.setOptions([{ ...option, tone: 'green' }]);
// @ts-expect-error the button has two looks.
created.setOptions([{ ...option, ctaVariant: 'success' }]);
// @ts-expect-error a part is one of the four types.
created.setOptions([{ ...option, body: [{ type: 'link', text: 'Wait' }] }]);
// @ts-expect-error a label the element does not have.
created.setLabels({ title: 'Place this order?' });
