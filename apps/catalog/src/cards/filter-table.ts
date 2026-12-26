import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'FilterTable',
	summary: 'A small task table with chips that filter its rows by status.',
	async preview(stage) {
		const [{ filterTableDatasetNames, filterTableDatasets }] = await Promise.all([
			import('../../../../tests/components/filter-table/dataset.ts'),
			import('beautiful-ui-web-components/components/filter-table'),
		]);
		const { rows, labels } = filterTableDatasets[filterTableDatasetNames[0]];
		const element = document.createElement('bui-filter-table');
		element.setLabels(labels);
		element.setRows(rows);
		stage.append(element);
	},
};
