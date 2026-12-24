import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'LoadingState',
	summary: 'A small loader for long-running work, with the time it has taken.',
	async preview(stage) {
		const [{ loadingStateDatasetNames, loadingStateDatasets }] = await Promise.all([
			import('../../../../tests/components/loading-state/dataset.ts'),
			import('beautiful-ui-web-components/components/loading-state'),
		]);
		const { variant, label } = loadingStateDatasets[loadingStateDatasetNames[0]];
		const element = document.createElement('bui-loading-state');
		element.setAttribute('variant', variant);
		element.setAttribute('label', label);
		stage.append(element);
	},
};
