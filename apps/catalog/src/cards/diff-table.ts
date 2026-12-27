import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'DiffTable',
	summary: 'Shows a proposed edit as removed and added rows, to include one by one and apply.',
	async preview(stage) {
		const [{ diffTableDatasetNames, diffTableDatasets }] = await Promise.all([
			import('../../../../tests/components/diff-table/dataset.ts'),
			import('beautiful-ui-web-components/components/diff-table'),
		]);
		const { heading, labels, rows } = diffTableDatasets[diffTableDatasetNames[0]];
		const element = document.createElement('bui-diff-table');
		element.heading = heading;
		element.setLabels(labels);
		element.setRows(rows);
		stage.append(element);
	},
};
