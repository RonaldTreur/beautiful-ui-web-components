import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'InsightCards',
	summary: 'Pages through insights, each with a chart or an allocation and a follow-up.',
	async preview(stage) {
		const [{ insightCardsDatasetNames, insightCardsDatasets }] = await Promise.all([
			import('../../../../tests/components/insight-cards/dataset.ts'),
			import('beautiful-ui-web-components/components/insight-cards'),
		]);
		const element = document.createElement('bui-insight-cards');
		element.setPages(insightCardsDatasets[insightCardsDatasetNames[0]]);
		stage.append(element);
	},
};
