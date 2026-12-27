import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'ContextCards',
	summary: 'Shows the chunks of knowledge that were retrieved, each with its source.',
	async preview(stage) {
		const [{ contextCardsDatasetNames, contextCardsDatasets }] = await Promise.all([
			import('../../../../tests/components/context-cards/dataset.ts'),
			import('beautiful-ui-web-components/components/context-cards'),
		]);
		const { heading, chunks } = contextCardsDatasets[contextCardsDatasetNames[0]];
		const element = document.createElement('bui-context-cards');
		element.heading = heading;
		element.setChunks(chunks);
		stage.append(element);
	},
};
