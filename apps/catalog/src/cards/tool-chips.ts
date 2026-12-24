import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'ToolChips',
	summary: 'Shows an agent run as compact rows of tool calls and the files it changed.',
	async preview(stage) {
		const [{ stepInterval, toolChipsDatasetNames, toolChipsDatasets }] = await Promise.all([
			import('../../../../tests/components/tool-chips/dataset.ts'),
			import('beautiful-ui-web-components/components/tool-chips'),
		]);
		const { labels, steps, diffs } = toolChipsDatasets[toolChipsDatasetNames[0]];
		const element = document.createElement('bui-tool-chips');
		element.setLabels(labels);
		stage.append(element);
		// The element has no timeline of its own. This is the host its page is: one more step at each interval, then the diffs.
		for (const index of steps.keys()) {
			window.setTimeout(() => {
				element.setSteps(steps.slice(0, index + 1));
			}, (index + 1) * stepInterval);
		}
		window.setTimeout(() => {
			element.setDiffs(diffs);
		}, (steps.length + 1) * stepInterval);
	},
};
