// The TaskRows catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark, ?dataset=demo|long|empty,
// ?variant=capsules|list and ?frame=default|constrained.
//
// The element has no timeline of its own. With the demo rows the fixture is
// the host that follows upstream's: it calls setRows() at 1500, 3900 and 5300ms.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/task-rows';
import type { BuiTaskRows } from 'beautiful-ui-web-components/components/task-rows';
import {
	type Row,
	type TaskRowsDatasetName,
	type Variant,
	statuses,
	taskRowsDatasetNames,
	taskRowsDatasets,
	timeline,
	variants,
} from '../../../tests/components/task-rows/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

function examples(name: string): NodeListOf<BuiTaskRows> {
	return document.querySelectorAll<BuiTaskRows>(`bui-task-rows[data-example="${name}"]`);
}

function supplyExample(name: string, rows: readonly Row[]): void {
	for (const element of examples(name)) {
		element.setRows(rows);
	}
}

/** Puts a new element in the fixture, as each run of upstream's is a new instance, and follows upstream's timeline. */
function setUpFixture(dataset: TaskRowsDatasetName, variant: Variant): void {
	const log = document.querySelector('[role="log"] ol');
	let timers: number[] = [];
	const play = (): void => {
		timers.forEach((timer) => window.clearTimeout(timer));
		const element = document.createElement('bui-task-rows');
		element.dataset.example = 'fixture';
		element.variant = variant;
		element.setRows(taskRowsDatasets[dataset]);
		element.addEventListener('row-toggled', (event) => {
			const entry = document.createElement('li');
			entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
			log?.append(entry);
		});
		document.querySelector('[data-example="fixture"]')?.replaceWith(element);
		timers = dataset === 'demo' ? timeline.map(({ at, rows }) => window.setTimeout(() => element.setRows(rows), at)) : [];
	};
	play();
	document.querySelector('[data-action="replay"]')?.addEventListener('click', play);
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());
}

async function main(): Promise<void> {
	const search = window.location.search;
	const theme = parseChoice(search, 'theme', themes);
	const frame = parseChoice(search, 'frame', frames);
	const dataset = parseChoice(search, 'dataset', taskRowsDatasetNames);
	const variant = parseChoice(search, 'variant', variants);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error || variant instanceof Error) {
		const [problem] = [theme, frame, dataset, variant].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'task-rows',
		theme,
		options: [
			{ name: 'variant', label: 'Variant', choices: variants, value: variant },
			{ name: 'dataset', label: 'Dataset', choices: taskRowsDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-task-rows');
	setUpFixture(dataset, variant);
	supplyExample('statuses', statuses);
	supplyExample('blank', [{ key: 'blank', label: ' ', amount: '2 files', status: 'running' }, { key: 'bare', label: 'Only a label', status: 'done' }]);
	supplyExample('labels', statuses);
	supplyExample('theme', statuses.map((row) => ({ ...row, open: row.status === 'failed' })));
	for (const element of examples('labels')) {
		element.setLabels({
			completed: 'Fertig',
			failed: 'Fehler',
			running: 'Läuft',
			pending: 'Wartet',
			blankRowLabel: 'Aufgabe ohne Namen',
		});
	}
	document.body.dataset.ready = '';
}

void main();
