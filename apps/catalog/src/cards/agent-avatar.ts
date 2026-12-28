import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'AgentAvatar',
	summary: 'A glass marble grown from an agent\'s name, which shows whether it works or waits.',
	async preview(stage) {
		const [{ roster }] = await Promise.all([
			import('../../../../tests/components/agent-avatar/dataset.ts'),
			import('beautiful-ui-web-components/components/agent-avatar'),
		]);
		const { name, state } = roster[2];
		const element = document.createElement('bui-agent-avatar');
		element.setAttribute('name', name);
		element.setAttribute('state', state);
		element.setAttribute('size', '64');
		stage.append(element);
	},
};
