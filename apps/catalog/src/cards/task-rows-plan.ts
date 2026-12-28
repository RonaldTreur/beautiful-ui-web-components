import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'TaskRowsPlan',
	summary: 'An agent proposes a plan of steps to edit, reorder and run. The same card then shows the run.',
	async preview(stage) {
		const [{ demoHeading, taskRowsPlanDatasetNames, taskRowsPlanDatasets }] = await Promise.all([
			import('../../../../tests/components/task-rows-plan/dataset.ts'),
			import('beautiful-ui-web-components/components/task-rows-plan'),
		]);
		const element = document.createElement('bui-task-rows-plan');
		element.heading = demoHeading;
		element.setSteps(taskRowsPlanDatasets[taskRowsPlanDatasetNames[0]]);
		stage.append(element);
	},
};
