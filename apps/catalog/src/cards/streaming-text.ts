import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'StreamingText',
	summary: 'Shows a response as it streams in, with its sources and follow-up prompts.',
	async preview(stage) {
		const [{ streamingTextDatasetNames, streamingTextDatasets }] = await Promise.all([
			import('../../../../tests/components/streaming-text/dataset.ts'),
			import('beautiful-ui-web-components/components/streaming-text'),
		]);
		const { tokens, sources, followUps, labels } = streamingTextDatasets[streamingTextDatasetNames[0]];
		const element = document.createElement('bui-streaming-text');
		element.setLabels(labels);
		element.setSources(sources);
		element.setFollowUps(followUps);
		// The element fills its container. This is the measure its page gives it.
		const measure = document.createElement('div');
		measure.className = 'streaming-stage';
		measure.append(element);
		stage.append(measure);
		// The stream starts once the element shows.
		element.setContent(tokens);
	},
};
