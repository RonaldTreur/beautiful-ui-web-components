import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'TaskRows',
	summary: 'Lists the tasks of an agent with their status. Each opens to show its details.',
	async preview(stage) {
		const [{ taskRowsDatasetNames, taskRowsDatasets }] = await Promise.all([
			import('../../../../tests/components/task-rows/dataset.ts'),
			import('beautiful-ui-web-components/components/task-rows'),
		]);
		const element = document.createElement('bui-task-rows');
		element.setRows(taskRowsDatasets[taskRowsDatasetNames[0]]);
		stage.append(element);
	},
};
