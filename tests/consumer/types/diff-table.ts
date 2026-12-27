// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/diff-table';
import type {
	BuiDiffTable,
	DiffRow,
	DiffRowTone,
	DiffTableLabels,
	DiffTableStage,
} from 'beautiful-ui-web-components/components/diff-table';

const categoryTone: DiffRowTone = 'accent';
const row: DiffRow = { key: 'rocky', change: 'removed', name: 'Rocky Road', category: 'Classic', categoryTone, detail: 'aurora-scoops', included: false };
const rows: readonly DiffRow[] = [row, { key: 'mint', name: 'Mint Chip', category: 'Classic', detail: 'maple-orbit' }];
const labels: Partial<DiffTableLabels> = { columnName: 'Flavor' };
const stage: DiffTableStage = 'removals';

const table = document.querySelector('bui-diff-table');
if (table) {
	table.heading = 'Proposed cleanup';
	table.stage = stage;
	table.applied = false;
	table.setRows(rows);
	table.setLabels(labels);
	table.addEventListener('row-toggled', (event) => console.log(event.detail.key.length, event.detail.index.toFixed(), event.detail.included === true));
	table.addEventListener('changes-applied', (event) => console.log(event.detail.removed.join(), event.detail.added.join()));
	// Native events keep their own types.
	table.addEventListener('click', (event) => console.log(event.clientX));
	// @ts-expect-error the detail has no such field.
	table.addEventListener('row-toggled', (event) => console.log(event.detail.name));
}

const created: BuiDiffTable = document.createElement('bui-diff-table');
// @ts-expect-error a key is required.
created.setRows([{ name: 'Mint Chip', category: 'Classic', detail: 'maple-orbit' }]);
// @ts-expect-error a change is a removal or an addition.
created.setRows([{ ...row, change: 'changed' }]);
// @ts-expect-error a tone is one of the four.
created.setRows([{ ...row, categoryTone: 'danger' }]);
// @ts-expect-error a stage is one of the three.
created.stage = 'applied';
// @ts-expect-error a label the element does not have.
created.setLabels({ title: 'Proposed cleanup' });
