// Drives the prototype page: labels the stage from the shared dataset, gives
// the table the dataset's rows as text, and removes the table when asked.

import { cellTexts, sixteenRows, stageLabels } from '../../../../tests/components/records-table/dataset.ts';
import type { PrototypeRow } from './bui-records-table-prototype.js';
import './bui-records-table-prototype.js';

function stageElement(name: string): HTMLElement {
	const element = document.querySelector<HTMLElement>(`[data-stage="${name}"]`);
	if (!element) {
		throw new Error(`The prototype page has no [data-stage="${name}"] element.`);
	}
	return element;
}

// The same text the reference shows in each cell.
const rows: PrototypeRow[] = sixteenRows.rows.map((row) => ({ id: row.id, cells: cellTexts(row) }));

stageElement('outside').setAttribute('aria-label', stageLabels.outside);
stageElement('host').setAttribute('aria-label', stageLabels.host);
const remove = stageElement('remove');
remove.textContent = stageLabels.remove;

const table = document.querySelector('bui-records-table-prototype');
if (!table) {
	throw new Error('The prototype page has no <bui-records-table-prototype>.');
}
table.setData({ label: sixteenRows.label, columns: sixteenRows.columns, rows });
remove.addEventListener('click', () => table.remove());
