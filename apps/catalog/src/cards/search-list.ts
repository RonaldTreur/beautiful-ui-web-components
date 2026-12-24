import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'SearchList',
	summary: 'A search field that filters a list of strings as you type.',
	async preview(stage) {
		const [{ searchListDatasetNames, searchListDatasets }] = await Promise.all([
			import('../../../../tests/components/search-list/dataset.ts'),
			import('beautiful-ui-web-components/components/search-list'),
		]);
		const { items, labels } = searchListDatasets[searchListDatasetNames[0]];
		const element = document.createElement('bui-search-list');
		element.setLabels(labels);
		element.setItems(items);
		stage.append(element);
	},
};
