import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'FineTuneCard',
	summary: 'Adjusts a layout, a few numbers and a type in a compact inspector.',
	async preview(stage) {
		const [{ fineTuneCardDatasetNames, fineTuneCardDatasets }] = await Promise.all([
			import('../../../../tests/components/fine-tune-card/dataset.ts'),
			import('beautiful-ui-web-components/components/fine-tune-card'),
		]);
		const { heading, fields, options } = fineTuneCardDatasets[fineTuneCardDatasetNames[0]];
		const element = document.createElement('bui-fine-tune-card');
		element.heading = heading;
		element.setFields(fields);
		element.setOptions(options);
		stage.append(element);
	},
};
