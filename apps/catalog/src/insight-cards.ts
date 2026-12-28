// The InsightCards catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route, ?theme=light|dark and ?frame=default|constrained,
// and ?dataset=demo|tones|blank.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/insight-cards';
import type { BuiInsightCards, InsightPage } from 'beautiful-ui-web-components/components/insight-cards';
import { blank, demo, insightCardsDatasetNames, insightCardsDatasets, tones } from '../../../tests/components/insight-cards/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

function examples(name: string): BuiInsightCards[] {
	return [...document.querySelectorAll<BuiInsightCards>(`bui-insight-cards[data-example="${name}"]`)];
}

function supply(name: string, pages: readonly InsightPage[]): void {
	for (const element of examples(name)) {
		element.setPages(pages);
	}
}

function setUpLog(): void {
	const log = document.querySelector('[role="log"] ol');
	for (const element of examples('fixture')) {
		for (const type of ['page-changed', 'follow-up-selected'] as const) {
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
	const dataset = parseChoice(search, 'dataset', insightCardsDatasetNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error) {
		const [problem] = [theme, frame, dataset].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'insight-cards',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: insightCardsDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-insight-cards');
	setUpLog();
	supply('fixture', insightCardsDatasets[dataset]);
	for (const name of ['second', 'allocation', 'labels', 'theme']) {
		supply(name, demo);
	}
	supply('tones', tones);
	supply('blank', blank);
	supply('one', demo.slice(0, 1));
	for (const element of examples('labels')) {
		element.setLabels({
			title: 'Einblicke',
			previous: 'Vorheriger Einblick',
			next: 'Nächster Einblick',
			segments: 'Anteile',
			segment: '{label}: {percent} Prozent',
			chart: 'Diagramm: {names}',
			blankName: 'Ohne Namen',
		});
	}
	document.body.dataset.ready = '';
}

void main();
