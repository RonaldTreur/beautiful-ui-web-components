import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'RecordsTable',
	summary: 'A grid of records with row selection, sorting, resizable columns, a summary row, a panel for each column and menus to add a column and set up the table.',
	async preview(stage) {
		const [{ recordsTableInputNames, recordsTableInputs }] = await Promise.all([
			import('../../../../tests/components/records-table/inputs.ts'),
			import('beautiful-ui-web-components/components/records-table'),
		]);
		const { name, labels, columns, rows, summaries, sortKey, types, tools, settings } = recordsTableInputs[recordsTableInputNames[0]];
		const element = document.createElement('bui-records-table');
		element.label = name;
		element.sortKey = sortKey;
		element.setLabels(labels);
		element.setColumnTypes(types);
		element.setTools(tools);
		element.setColumnSettings(settings);
		element.setColumns(columns);
		element.setRows(rows);
		element.setSummaries(summaries);
		stage.append(element);
	},
};
