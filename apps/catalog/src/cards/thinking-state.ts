import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'ThinkingState',
	summary: 'Shows what an agent is doing as an expandable trace.',
	async preview(stage) {
		const [{ thinkingStateDatasetNames, thinkingStateDatasets, timeline }] = await Promise.all([
			import('../../../../tests/components/thinking-state/dataset.ts'),
			import('beautiful-ui-web-components/components/thinking-state'),
		]);
		const { variant, query, labels, rows } = thinkingStateDatasets[thinkingStateDatasetNames[0]];
		const element = document.createElement('bui-thinking-state');
		element.variant = variant;
		element.query = query ?? '';
		element.setLabels({ active: labels.active, done: labels.done });
		stage.append(element);
		// The element has no timeline of its own. This is the host its page is: one run of the dataset's timeline.
		window.setTimeout(() => {
			element.working = true;
		}, timeline.opens);
		window.setTimeout(() => {
			element.setRows(rows.slice(0, timeline.firstBatch));
		}, timeline.opens + timeline.firstRows);
		window.setTimeout(() => {
			element.setRows(rows);
			element.setLabels(labels);
			element.working = false;
		}, timeline.opens + timeline.firstRows + timeline.settles);
	},
};
