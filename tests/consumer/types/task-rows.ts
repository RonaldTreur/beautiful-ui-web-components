// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/task-rows';
import type {
	BuiTaskRows,
	TaskDetail,
	TaskRow,
	TaskRowsLabels,
	TaskRowsVariant,
	TaskStatus,
} from 'beautiful-ui-web-components/components/task-rows';

const status: TaskStatus = 'failed';
const details: readonly TaskDetail[] = [{ label: 'Second attempt', meta: '2/3' }, { label: 'Waiting' }];
const row: TaskRow = { key: 'fetch', label: 'Fetch the price list', amount: '1 file', status, retrying: true, step: 2, open: true, details };
const rows: readonly TaskRow[] = [row, { key: 'check', label: 'Check the stock', status: 'done' }];
const labels: Partial<TaskRowsLabels> = { completed: 'Ready' };
const variant: TaskRowsVariant = 'list';

const list = document.querySelector('bui-task-rows');
if (list) {
	list.variant = variant;
	list.setRows(rows);
	list.setLabels(labels);
	list.addEventListener('row-toggled', (event) => console.log(event.detail.key.length, event.detail.index.toFixed(), event.detail.open === true));
	// Native events keep their own types.
	list.addEventListener('click', (event) => console.log(event.clientX));
	// @ts-expect-error the detail has no such field.
	list.addEventListener('row-toggled', (event) => console.log(event.detail.label));
}

const created: BuiTaskRows = document.createElement('bui-task-rows');
// @ts-expect-error a key is required.
created.setRows([{ label: 'Check the stock', status: 'done' }]);
// @ts-expect-error a status is one of the four.
created.setRows([{ ...row, status: 'sequence' }]);
// @ts-expect-error a step is a number.
created.setRows([{ ...row, step: '2' }]);
// @ts-expect-error a variant is one of the two.
created.variant = 'cards';
// @ts-expect-error a label the element does not have.
created.setLabels({ title: 'Tasks' });
