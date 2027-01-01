// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/records-table';
import type {
	BuiRecordsTable,
	RecordsTableColumn,
	RecordsTableColumnConfig,
	RecordsTableColumnSetting,
	RecordsTableColumnType,
	RecordsTableLabels,
	RecordsTablePromptPart,
	RecordsTableRow,
	RecordsTableSortDirection,
	RecordsTableSummary,
	RecordsTableTool,
} from 'beautiful-ui-web-components/components/records-table';

const prompt: RecordsTablePromptPart[] = ['Tag ', { column: 'name' }];
const config: RecordsTableColumnConfig = { type: 'text', tool: 'small', grounding: true, inputs: ['name'], prompt, pinned: false, settings: { required: true } };
const types: RecordsTableColumnType[] = [{ key: 'text', label: 'Text', icon: 'text' }];
const tools: RecordsTableTool[] = [{ key: 'small', label: 'Small', kind: 'model' }, { key: 'person', label: 'Person', kind: 'user', selectable: false }];
const settings: RecordsTableColumnSetting[] = [{ key: 'required', label: 'Required value' }];
const columns: RecordsTableColumn[] = [
	{ key: 'name', label: 'Name', kind: 'primary', width: 260, minWidth: 180, compactWidth: 200, sortable: true },
	{ key: 'topics', label: 'Topics', kind: 'tags', icon: 'multi-select', summaryAction: true, hideable: true, config },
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
	table.setColumnTypes(types);
	table.setTools(tools);
	table.setColumnSettings(settings);
	table.setPendingCells('topics', ['north']);
	table.openColumnPanel('topics');
	table.closeColumnPanel();
	console.log(table.selection.join());
	table.addEventListener('sort-changed', ({ detail }) => {
		const direction: RecordsTableSortDirection = detail.direction;
		console.log(detail.key, direction);
	});
	table.addEventListener('selection-changed', ({ detail }) => console.log(detail.ids.length));
	table.addEventListener('columns-resized', ({ detail }) => console.log(detail.widths.name.toFixed()));
	table.addEventListener('summary-requested', ({ detail }) => console.log(detail.key));
	table.addEventListener('column-config-changed', ({ detail }) => {
		const next: RecordsTableColumn = { ...columns[1], config: detail.config };
		console.log(next.key, detail.config.settings.required, detail.config.prompt.length);
	});
	table.addEventListener('calculate-requested', ({ detail }) => console.log(detail.key, detail.config.tool));
	table.addEventListener('column-hide-requested', ({ detail }) => console.log(detail.key));
	table.addEventListener('column-add-requested', ({ detail }) => console.log(detail.type.length));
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
// @ts-expect-error a configuration without its tool.
created.setColumns([{ key: 'name', label: 'Name', kind: 'primary', config: { type: 'text' } }]);
// @ts-expect-error a kind of tool the element does not have.
created.setTools([{ key: 'small', label: 'Small', kind: 'robot' }]);
// @ts-expect-error a label the element does not have.
created.setLabels({ title: 'Label' });
