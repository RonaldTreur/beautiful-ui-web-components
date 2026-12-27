import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'CodeBlock',
	summary: 'Shows a file as numbered lines to copy, or as a diff.',
	async preview(stage) {
		const [{ codeBlockDatasetNames, codeBlockDatasets }] = await Promise.all([
			import('../../../../tests/components/code-block/dataset.ts'),
			import('beautiful-ui-web-components/components/code-block'),
		]);
		const { filename, lines, copyText } = codeBlockDatasets[codeBlockDatasetNames[0]];
		const element = document.createElement('bui-code-block');
		element.filename = filename;
		element.setLines(lines, copyText);
		stage.append(element);
	},
};
