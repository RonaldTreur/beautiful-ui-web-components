import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'AgentAsk',
	summary: 'An agent asks for one thing at a time, with the asks that wait as a stack behind it.',
	async preview(stage) {
		const [{ agentAskDatasetNames, agentAskDatasets }] = await Promise.all([
			import('../../../../tests/components/agent-ask/dataset.ts'),
			import('beautiful-ui-web-components/components/agent-ask'),
		]);
		const element = document.createElement('bui-agent-ask');
		element.setAsks(agentAskDatasets[agentAskDatasetNames[0]]);
		stage.append(element);
	},
};
