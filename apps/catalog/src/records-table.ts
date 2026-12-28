// The RecordsTable catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the framed view of the React reference route: ?theme=light|dark,
// ?frame=default|constrained, ?width=default|wide, ?fill=false|true and
// ?dataset=sixteen|sixty, and the datasets mixed and empty besides.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/records-table';
import type { BuiRecordsTable } from 'beautiful-ui-web-components/components/records-table';
import { recordsTableWidths } from '../../../tests/components/records-table/dataset.ts';
import { type RecordsTableInput, recordsTableInputNames, recordsTableInputs } from '../../../tests/components/records-table/inputs.ts';
import '../../../tests/components/records-table/frame.css';
import { setUpComponentPage } from './gallery/component-page.ts';
import { booleans, frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

const selector = (example: string): string => `bui-records-table[data-example="${example}"]`;

/** Gives an example its data. Each scrolling region is a landmark, so each is named after the example's heading. */
function supply(example: string, { name, labels, columns, rows, summaries, sortKey }: RecordsTableInput): void {
	for (const element of document.querySelectorAll<BuiRecordsTable>(selector(example))) {
		const heading = element.closest('section')?.querySelector('h3')?.textContent;
		element.label = heading ? `${name}: ${heading}` : name;
		element.sortKey = sortKey;
		element.setLabels(labels);
		element.setColumns(columns);
		element.setRows(rows);
		element.setSummaries(summaries);
	}
}

function setUpLog(): void {
	const log = document.querySelector('[role="log"] ol');
	const element = document.querySelector<BuiRecordsTable>(selector('fixture'));
	for (const type of ['sort-changed', 'selection-changed', 'columns-resized', 'summary-requested'] as const) {
		element?.addEventListener(type, (event) => {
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
	const width = parseChoice(search, 'width', recordsTableWidths);
	const fill = parseChoice(search, 'fill', booleans);
	const dataset = parseChoice(search, 'dataset', recordsTableInputNames);
	if (theme instanceof Error || frame instanceof Error || width instanceof Error || fill instanceof Error || dataset instanceof Error) {
		const [problem] = [theme, frame, width, fill, dataset].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'records-table',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: recordsTableInputNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
			{ name: 'width', label: 'Width', choices: recordsTableWidths, value: width },
			{ name: 'fill', label: 'Fill', choices: booleans, value: fill },
		],
	});
	const section = document.querySelector('.fixture-section');
	section?.setAttribute('data-frame', frame);
	section?.setAttribute('data-fixture-width', width);
	section?.querySelector('.fixture-content')?.toggleAttribute('data-fill', fill === 'true');
	section?.querySelector('bui-records-table')?.toggleAttribute('fill', fill === 'true');

	await customElements.whenDefined('bui-records-table');
	setUpLog();
	const { sixteen, sixty, mixed, empty } = recordsTableInputs;
	supply('fixture', recordsTableInputs[dataset]);
	supply('selected', sixteen);
	document.querySelector<BuiRecordsTable>(selector('selected'))?.setSelection(['aurora', 'blue-fig']);
	supply('filled', sixty);
	supply('mixed', mixed);
	supply('empty', empty);
	supply('theme', { ...sixteen, rows: sixteen.rows.slice(0, 4) });
	supply('labels', {
		...sixteen,
		name: 'Unternehmen',
		rows: sixteen.rows.slice(0, 4),
		labels: {
			region: 'Tabelle {label}. Waagerecht und senkrecht scrollen, um alles zu sehen.',
			selectAll: 'Alle auswählen',
			selectRow: '{name} auswählen',
			sortBy: 'Nach {label} sortieren',
			resizeColumn: 'Breite von {label} ändern',
			rowCount: '{count} Zeilen',
			addCalculation: 'Berechnung hinzufügen',
			untitled: 'Ohne Namen',
		},
	});
	document.body.dataset.ready = '';
}

void main();
