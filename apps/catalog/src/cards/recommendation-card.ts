import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'RecommendationCard',
	summary: 'Recommends one option, with a drawer of alternatives to pick from.',
	async preview(stage) {
		const [{ recommendationCardDatasetNames, recommendationCardDatasets }] = await Promise.all([
			import('../../../../tests/components/recommendation-card/dataset.ts'),
			import('beautiful-ui-web-components/components/recommendation-card'),
		]);
		const { heading, options } = recommendationCardDatasets[recommendationCardDatasetNames[0]];
		const element = document.createElement('bui-recommendation-card');
		element.heading = heading;
		element.setOptions(options);
		stage.append(element);
	},
};
