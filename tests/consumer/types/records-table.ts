// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/records-table';
import type {
	BuiRecordsTable,
	RecordsTableColumn,
	RecordsTableLabels,
	RecordsTableRow,
	RecordsTableSortDirection,
	RecordsTableSummary,
} from 'beautiful-ui-web-components/components/records-table';

const columns: RecordsTableColumn[] = [
	{ key: 'name', label: 'Name', kind: 'primary', width: 260, minWidth: 180, sortable: true },
	{ key: 'topics', label: 'Topics', kind: 'tags', icon: 'multi-select', summaryAction: true },
];
const rows: RecordsTableRow[] = [{
	id: 'north',
	cells: {
		name: { text: 'North', href: 'https://north.example.com' },
		topics: { tags: [{ text: 'Milk', color: 'cyan' }], sortValue: 1 },
		state: { text: 'Active', tone: 'positive' },
	},
}];
const summaries: Record<string, RecordsTableSummary> = { topics: { text: '1 topic', tone: 'neutral', muted: true } };
const labels: Partial<RecordsTableLabels> = { untitled: 'No name' };

const table = document.querySelector('bui-records-table');
if (table) {
	table.label = 'Suppliers';
	table.fill = true;
	table.sortKey = 'name';
	table.sortDirection = 'descending';
	table.setColumns(columns);
	table.setRows(rows);
	table.setSelection(['north']);
	table.setColumnWidths({ name: 300 });
	table.setSummaries(summaries);
	table.setLabels(labels);
	console.log(table.selection.join());
	table.addEventListener('sort-changed', ({ detail }) => {
		const direction: RecordsTableSortDirection = detail.direction;
		console.log(detail.key, direction);
	});
	table.addEventListener('selection-changed', ({ detail }) => console.log(detail.ids.length));
	table.addEventListener('columns-resized', ({ detail }) => console.log(detail.widths.name.toFixed()));
	table.addEventListener('summary-requested', ({ detail }) => console.log(detail.key));
	// Native events keep their own types.
	table.addEventListener('click', (event) => console.log(event.clientX));
	// @ts-expect-error the detail has no such field.
	table.addEventListener('sort-changed', (event) => console.log(event.detail.column));
	// @ts-expect-error the selection is read only.
	table.selection = [];
}

const created: BuiRecordsTable = document.createElement('bui-records-table');
// @ts-expect-error a label is required.
created.setColumns([{ key: 'name', kind: 'primary' }]);
// @ts-expect-error a column kind the element does not have.
created.setColumns([{ key: 'name', label: 'Name', kind: 'chart' }]);
// @ts-expect-error a tag color the element does not have.
created.setRows([{ id: 'north', cells: { topics: { tags: [{ text: 'Milk', color: 'beige' }] } } }]);
// @ts-expect-error a label the element does not have.
created.setLabels({ title: 'Label' });
