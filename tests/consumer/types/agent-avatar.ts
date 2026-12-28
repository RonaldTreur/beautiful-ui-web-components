// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/agent-avatar';
import type {
	AgentAvatarLabels,
	AgentAvatarState,
	BuiAgentAvatar,
} from 'beautiful-ui-web-components/components/agent-avatar';

const state: AgentAvatarState = 'waiting';
const labels: Partial<AgentAvatarLabels> = { waiting: '{name} needs an answer', blankName: 'Nobody' };

const avatar = document.querySelector('bui-agent-avatar');
if (avatar) {
	avatar.name = 'Flavor Lab';
	avatar.salt = 2;
	avatar.size = 48;
	avatar.state = state;
	avatar.setLabels(labels);

	// Native events keep their own types.
	avatar.addEventListener('click', (event) => console.log(event.clientX));
}

const created: BuiAgentAvatar = document.createElement('bui-agent-avatar');
// @ts-expect-error a state is not any string.
created.state = 'asleep';
// @ts-expect-error a size is a number.
created.size = '48px';
// @ts-expect-error there is no label of this name.
created.setLabels({ title: 'Agent' });
