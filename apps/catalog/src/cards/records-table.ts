import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'RecordsTable',
	summary: 'A grid of records with row selection, sorting, resizable columns and a summary row.',
	async preview(stage) {
		const [{ recordsTableInputNames, recordsTableInputs }] = await Promise.all([
			import('../../../../tests/components/records-table/inputs.ts'),
			import('beautiful-ui-web-components/components/records-table'),
		]);
		const { name, labels, columns, rows, summaries, sortKey } = recordsTableInputs[recordsTableInputNames[0]];
		const element = document.createElement('bui-records-table');
		element.label = name;
		element.sortKey = sortKey;
		element.setLabels(labels);
		element.setColumns(columns);
		element.setRows(rows);
		element.setSummaries(summaries);
		stage.append(element);
	},
};
