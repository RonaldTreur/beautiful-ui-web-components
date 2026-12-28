import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'Flowchart',
	summary: 'A workflow of step and condition cards that can be dragged, joined by connectors.',
	async preview(stage) {
		const [{ flowchartDatasetNames, flowchartDatasets }, { slotIcons }] = await Promise.all([
			import('../../../../tests/components/flowchart/dataset.ts'),
			import('../flowchart-icons.ts'),
			import('beautiful-ui-web-components/components/flowchart'),
		]);
		const flow = flowchartDatasets[flowchartDatasetNames[0]];
		const element = document.createElement('bui-flowchart');
		slotIcons(element, flow);
		element.setFlow(flow);
		stage.append(element);
	},
};
