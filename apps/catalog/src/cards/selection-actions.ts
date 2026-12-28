import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'SelectionActions',
	summary: 'A bar under a highlighted text that asks for an edit and streams the rewrite.',
	async preview(stage) {
		const [{ selectionActionsDatasetNames, selectionActionsDatasets }, { actionIcon }] = await Promise.all([
			import('../../../../tests/components/selection-actions/dataset.ts'),
			import('../selection-actions-icons.ts'),
			import('beautiful-ui-web-components/components/selection-actions'),
		]);
		const { before, selected, after, primary, more } = selectionActionsDatasets[selectionActionsDatasetNames[0]];
		const element = document.createElement('bui-selection-actions');
		element.setPassage({ before, selected, after });
		element.setActions({ primary, more });
		element.append(...[...primary, ...more].map(actionIcon));
		stage.append(element);
	},
};
