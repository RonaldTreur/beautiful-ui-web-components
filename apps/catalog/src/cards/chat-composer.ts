import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'ChatComposer',
	summary: 'A compact chat panel with tabs, the last prompt, its replies and a field.',
	async preview(stage) {
		const [{ chatComposerDatasetNames, chatComposerDatasets }] = await Promise.all([
			import('../../../../tests/components/chat-composer/dataset.ts'),
			import('beautiful-ui-web-components/components/chat-composer'),
		]);
		const { suggestions, prompt, replies, placeholder } = chatComposerDatasets[chatComposerDatasetNames[0]];
		const element = document.createElement('bui-chat-composer');
		element.setSuggestions(suggestions);
		element.setReplies(replies);
		element.setLabels({ placeholder });
		element.prompt = prompt;
		stage.append(element);
	},
};
