// The FineTuneCard catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark, ?dataset=demo|mixed and
// ?frame=default|constrained.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/fine-tune-card';
import type { BuiFineTuneCard } from 'beautiful-ui-web-components/components/fine-tune-card';
import {
	type FineTuneCardDataset,
	demo,
	fineTuneCardDatasetNames,
	fineTuneCardDatasets,
	mixed,
} from '../../../tests/components/fine-tune-card/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

function examples(name: string): BuiFineTuneCard[] {
	return [...document.querySelectorAll<BuiFineTuneCard>(`bui-fine-tune-card[data-example="${name}"]`)];
}

function supply(name: string, { heading, fields, options }: FineTuneCardDataset): void {
	for (const element of examples(name)) {
		element.heading = heading;
		element.setFields(fields);
		element.setOptions(options);
	}
}

function setUpLog(): void {
	const log = document.querySelector('[role="log"] ol');
	for (const element of examples('fixture')) {
		element.addEventListener('fine-tune-changed', (event) => {
			const entry = document.createElement('li');
			entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
			log?.append(entry);
		});
	}
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());
}

async function main(): Promise<void> {
	const search = window.location.search;
	const theme = parseChoice(search, 'theme', themes);
	const frame = parseChoice(search, 'frame', frames);
	const dataset = parseChoice(search, 'dataset', fineTuneCardDatasetNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error) {
		const [problem] = [theme, frame, dataset].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'fine-tune-card',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: fineTuneCardDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-fine-tune-card');
	setUpLog();
	supply('fixture', fineTuneCardDatasets[dataset]);
	supply('adjusted', demo);
	for (const element of examples('adjusted')) {
		element.setValues({ width: 480, radius: 12 });
	}
	supply('mixed', mixed);
	supply('no-options', { ...demo, options: [] });
	supply('labels', { ...demo, heading: 'Sorte' });
	for (const element of examples('labels')) {
		element.setLabels({
			layout: 'Anordnung',
			type: 'Art',
			placeholder: 'Art wählen',
			adjust: 'Anpassen',
			edited: 'Geändert',
			rowLayout: 'Zeile',
			colLayout: 'Spalte',
			gridLayout: 'Raster',
			fieldValue: 'Wert für {label}',
		});
	}
	supply('theme', demo);
	document.body.dataset.ready = '';
}

void main();
