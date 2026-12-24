import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'PromptBar',
	summary: 'A prompt field with attachments, data sources, commands and a model picker.',
	async preview(stage) {
		const [{ promptBarDatasetNames, promptBarDatasets }, { slotIcons }] = await Promise.all([
			import('../../../../tests/components/prompt-bar/dataset.ts'),
			import('../prompt-bar-icons.ts'),
			import('beautiful-ui-web-components/components/prompt-bar'),
		]);
		const { sources, commands, models, model } = promptBarDatasets[promptBarDatasetNames[0]];
		const element = document.createElement('bui-prompt-bar');
		// The model first: the field is measured beside the model button when the models arrive.
		element.model = model;
		element.setSources(sources);
		slotIcons(element, sources);
		element.setCommands(commands);
		element.setModels(models);
		stage.append(element);
	},
};
