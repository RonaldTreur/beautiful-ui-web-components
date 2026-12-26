// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/filter-table';
import type {
	BuiFilterTable,
	FilterTableEventMap,
	FilterTableFilter,
	FilterTableLabels,
	FilterTableRow,
} from 'beautiful-ui-web-components/components/filter-table';

const rows: FilterTableRow[] = [{ task: 'Plan the sprint', date: 'Mar 02', status: 'done', owner: 'Design' }];
const labels: Partial<FilterTableLabels> = { ownerColumn: 'Team', filtersLabel: 'Filter by status' };

const table = document.querySelector('bui-filter-table');
if (table) {
	table.setRows(rows);
	table.setLabels(labels);
	table.filter = 'progress';
	// @ts-expect-error there is no filter of this name.
	table.filter = 'paused';

	table.addEventListener('filter-selected', (event) => {
		const filter: FilterTableFilter = event.detail.filter;
		// @ts-expect-error filter-selected has no index.
		console.log(filter, event.detail.index);
	});
	const onSelected = (event: FilterTableEventMap['filter-selected']): void => console.log(event.detail.filter);
	table.addEventListener('filter-selected', onSelected);
	table.removeEventListener('filter-selected', onSelected);

	// Native events keep their own types.
	table.addEventListener('keydown', (event) => console.log(event.key));
}

const created: BuiFilterTable = document.createElement('bui-filter-table');
// @ts-expect-error a row's status is one of the three.
created.setRows([{ task: 'Task', date: 'Mar 02', status: 'all', owner: 'Design' }]);
// @ts-expect-error a row has an owner.
created.setRows([{ task: 'Task', date: 'Mar 02', status: 'todo' }]);
// @ts-expect-error there is no label of this name.
created.setLabels({ title: 'Tasks' });
