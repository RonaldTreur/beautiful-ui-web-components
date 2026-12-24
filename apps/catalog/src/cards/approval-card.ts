import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'ApprovalCard',
	summary: 'Asks a person to approve a plan, one question at a time.',
	async preview(stage) {
		const [{ approvalCardDatasetNames, approvalCardDatasets }] = await Promise.all([
			import('../../../../tests/components/approval-card/dataset.ts'),
			import('beautiful-ui-web-components/components/approval-card'),
		]);
		const { questions, labels } = approvalCardDatasets[approvalCardDatasetNames[0]];
		const element = document.createElement('bui-approval-card');
		element.setLabels(labels);
		element.setQuestions(questions);
		stage.append(element);
	},
};
