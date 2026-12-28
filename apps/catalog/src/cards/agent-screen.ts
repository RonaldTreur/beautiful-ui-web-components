import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'AgentScreen',
	summary: 'Shows an agent\'s screen, opens it over the page and starts a recording.',
	async preview(stage) {
		const [{ agentScreenDatasetNames, agentScreenDatasets }, { default: image }] = await Promise.all([
			import('../../../../tests/components/agent-screen/dataset.ts'),
			import('../../../../tests/components/agent-screen/screen.png'),
			import('beautiful-ui-web-components/components/agent-screen'),
		]);
		const { agentName } = agentScreenDatasets[agentScreenDatasetNames[0]];
		const element = document.createElement('bui-agent-screen');
		element.agentName = agentName;
		element.streamSrc = image;
		element.cursor = true;
		stage.append(element);
	},
};
