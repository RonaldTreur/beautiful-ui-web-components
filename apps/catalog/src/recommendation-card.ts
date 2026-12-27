// The RecommendationCard catalog page. It is the demo, the test fixture and
// the documentation example. The fixture instance takes the same URL options
// as the React reference route: ?theme=light|dark, ?dataset=demo|parts|long
// and ?frame=default|constrained.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/recommendation-card';
import type { BuiRecommendationCard } from 'beautiful-ui-web-components/components/recommendation-card';
import {
	type RecommendationCardDataset,
	demo,
	long,
	parts,
	recommendationCardDatasetNames,
	recommendationCardDatasets,
	sparse,
} from '../../../tests/components/recommendation-card/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

function examples(name: string): BuiRecommendationCard[] {
	return [...document.querySelectorAll<BuiRecommendationCard>(`bui-recommendation-card[data-example="${name}"]`)];
}

function supply(name: string, { heading, options }: RecommendationCardDataset): void {
	for (const element of examples(name)) {
		element.heading = heading;
		element.setOptions(options);
	}
}

function setUpLog(): void {
	const log = document.querySelector('[role="log"] ol');
	for (const element of examples('fixture')) {
		for (const type of ['option-selected', 'option-accepted', 'open-changed'] as const) {
			element.addEventListener(type, (event) => {
				const entry = document.createElement('li');
				entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
				log?.append(entry);
			});
		}
	}
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());
}

async function main(): Promise<void> {
	const search = window.location.search;
	const theme = parseChoice(search, 'theme', themes);
	const frame = parseChoice(search, 'frame', frames);
	const dataset = parseChoice(search, 'dataset', recommendationCardDatasetNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error) {
		const [problem] = [theme, frame, dataset].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'recommendation-card',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: recommendationCardDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-recommendation-card');
	setUpLog();
	supply('fixture', recommendationCardDatasets[dataset]);
	supply('accepted', demo);
	supply('parts', parts);
	supply('long', long);
	supply('sparse', sparse);
	supply('one', { ...demo, options: demo.options.slice(0, 1) });
	supply('labels', { ...demo, options: demo.options.map((option) => ({ ...option, cta: undefined })) });
	for (const element of examples('labels')) {
		element.setLabels({
			alternatives: 'Alternativen',
			otherOptions: 'Weitere Optionen',
			accepted: 'Angenommen',
			accept: 'Annehmen',
			blankOptionLabel: 'Ohne Titel',
		});
	}
	supply('theme', demo);
	document.body.dataset.ready = '';
}

void main();
