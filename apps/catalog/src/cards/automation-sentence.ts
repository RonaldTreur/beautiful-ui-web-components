import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'AutomationSentence',
	summary: 'Writes an automation as a sentence, with the phrases it knows as tags.',
	async preview(stage) {
		const [{ options, ready, rules }] = await Promise.all([
			import('../../../../tests/components/automation-sentence/dataset.ts'),
			import('beautiful-ui-web-components/components/automation-sentence'),
		]);
		const element = document.createElement('bui-automation-sentence');
		element.setOptions(options);
		element.setRules(rules);
		element.setSentence(ready);
		stage.append(element);
	},
};
