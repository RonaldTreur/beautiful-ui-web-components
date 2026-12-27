// The DiffTable catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark, ?dataset=demo|mixed|long and
// ?frame=default|constrained.
//
// The element has no timeline of its own. The fixture is the host that follows
// upstream's: it sets the stage to removals after 180ms and to complete after 440ms.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/diff-table';
import type { BuiDiffTable } from 'beautiful-ui-web-components/components/diff-table';
import {
	type DiffTableDataset,
	demo,
	diffTableDatasetNames,
	diffTableDatasets,
	long,
	mixed,
	stageTimes,
} from '../../../tests/components/diff-table/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

function supply(element: BuiDiffTable, { heading, labels, rows }: DiffTableDataset): void {
	element.heading = heading;
	element.setLabels(labels);
	element.setRows(rows);
}

/** Supplies every instance of one example. */
function supplyExample(name: string, dataset: DiffTableDataset): void {
	for (const element of document.querySelectorAll<BuiDiffTable>(`bui-diff-table[data-example="${name}"]`)) {
		supply(element, dataset);
	}
}

function record(event: Event): void {
	if (event instanceof CustomEvent) {
		const entry = document.createElement('li');
		entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
		document.querySelector('[role="log"] ol')?.append(entry);
	}
}

/** Puts a new element in the fixture, as each run of upstream's is a new instance, and follows upstream's stages. */
function setUpFixture(dataset: DiffTableDataset): void {
	let timers: number[] = [];
	const play = (): void => {
		timers.forEach((timer) => window.clearTimeout(timer));
		const element = document.createElement('bui-diff-table');
		element.dataset.example = 'fixture';
		element.stage = 'plain';
		supply(element, dataset);
		element.addEventListener('row-toggled', record);
		element.addEventListener('changes-applied', record);
		document.querySelector('[data-example="fixture"]')?.replaceWith(element);
		timers = (['removals', 'complete'] as const).map((stage) => window.setTimeout(() => {
			element.stage = stage;
		}, stageTimes[stage]));
	};
	play();
	document.querySelector('[data-action="replay"]')?.addEventListener('click', play);
}

async function main(): Promise<void> {
	const search = window.location.search;
	const theme = parseChoice(search, 'theme', themes);
	const frame = parseChoice(search, 'frame', frames);
	const dataset = parseChoice(search, 'dataset', diffTableDatasetNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error) {
		const [problem] = [theme, frame, dataset].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'diff-table',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: diffTableDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => {
		document.querySelector('[role="log"] ol')?.replaceChildren();
	});

	await customElements.whenDefined('bui-diff-table');
	setUpFixture(diffTableDatasets[dataset]);
	for (const name of ['plain', 'removals', 'applied', 'theme']) {
		supplyExample(name, demo);
	}
	supplyExample('excluded', { ...mixed, rows: mixed.rows.map((row) => ({ ...row, included: false })) });
	supplyExample('long', long);
	supplyExample('labels', demo);
	for (const element of document.querySelectorAll<BuiDiffTable>('bui-diff-table[data-example="labels"]')) {
		element.setLabels({
			hint: 'Zeile anklicken zum Umschalten',
			columnName: 'Sorte',
			columnCategory: 'Kategorie',
			columnDetail: 'Lieferant',
			removalOne: '{count} Löschung',
			removalOther: '{count} Löschungen',
			additionOne: '{count} Ergänzung',
			additionOther: '{count} Ergänzungen',
			applyOne: '{count} anwenden',
			applyOther: '{count} anwenden',
			appliedOne: '{count} Änderung angewendet',
			appliedOther: '{count} Änderungen angewendet',
			includeRemoval: '{name} löschen',
			includeAddition: '{name} ergänzen',
			blankRowLabel: 'Zeile ohne Namen',
		});
	}
	document.body.dataset.ready = '';
}

void main();
