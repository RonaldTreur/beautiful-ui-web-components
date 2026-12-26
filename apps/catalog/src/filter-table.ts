// The FilterTable catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark,
// ?dataset=demo|distribution|unusual and ?frame=default|constrained.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/filter-table';
import type { BuiFilterTable, FilterTableLabels } from 'beautiful-ui-web-components/components/filter-table';
import {
	type FilterTableDataset,
	demo,
	distribution,
	filterTableDatasetNames,
	filterTableDatasets,
	unusual,
} from '../../../tests/components/filter-table/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

interface Input {
	rows: FilterTableDataset['rows'];
	labels: Partial<FilterTableLabels>;
}

/** Gives an example its rows and labels. Each scrolling region is a landmark, so each is named after the example's heading. */
function supply(example: string, { rows, labels }: Input): void {
	for (const element of document.querySelectorAll<BuiFilterTable>(`bui-filter-table[data-example="${example}"]`)) {
		const heading = element.parentElement?.querySelector('h3')?.textContent;
		element.setLabels({ ...(heading ? { tableLabel: `Tasks: ${heading}` } : {}), ...labels });
		element.setRows(rows);
	}
}

function setUpLog(): void {
	const log = document.querySelector('[role="log"] ol');
	document.querySelector<BuiFilterTable>('bui-filter-table[data-example="fixture"]')?.addEventListener('filter-selected', (event) => {
		const entry = document.createElement('li');
		entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
		log?.append(entry);
	});
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());
}

async function main(): Promise<void> {
	const search = window.location.search;
	const theme = parseChoice(search, 'theme', themes);
	const frame = parseChoice(search, 'frame', frames);
	const dataset = parseChoice(search, 'dataset', filterTableDatasetNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error) {
		const [problem] = [theme, frame, dataset].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'filter-table',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: filterTableDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-filter-table');
	setUpLog();
	supply('fixture', filterTableDatasets[dataset]);
	supply('filtered', distribution);
	supply('empty', { rows: [], labels: {} });
	supply('unusual', unusual);
	supply('theme', demo);
	supply('labels', {
		rows: demo.rows,
		labels: {
			taskColumn: 'Aufgabe',
			dateColumn: 'Datum',
			statusColumn: 'Stand',
			ownerColumn: 'Zuständig',
			all: 'Alle',
			todo: 'Offen',
			progress: 'In Arbeit',
			done: 'Erledigt',
			filtersLabel: 'Nach Stand filtern',
			tableLabel: 'Aufgabentabelle',
		},
	});
	document.body.dataset.ready = '';
}

void main();
