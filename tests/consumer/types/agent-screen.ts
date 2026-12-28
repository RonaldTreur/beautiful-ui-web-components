// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/agent-screen';
import type {
	AgentScreenLabels,
	AgentScreenStreamType,
	BuiAgentScreen,
} from 'beautiful-ui-web-components/components/agent-screen';

const labels: Partial<AgentScreenLabels> = { caption: 'View of {name}' };
const type: AgentScreenStreamType = 'video';

const screen = document.querySelector('bui-agent-screen');
if (screen) {
	screen.agentName = 'Research agent';
	screen.streamSrc = '/screen.webm';
	screen.streamType = type;
	screen.loading = false;
	screen.open = true;
	screen.recording = true;
	screen.cursor = true;
	screen.setLabels(labels);
	screen.addEventListener('open-changed', (event) => {
		const open: boolean = event.detail.open;
		console.log(open);
	});
	screen.addEventListener('recording-changed', ({ detail }) => {
		const recording: boolean = detail.recording;
		console.log(recording);
	});
	// Native events keep their own types.
	screen.addEventListener('click', (event) => console.log(event.clientX));
	// @ts-expect-error the detail has no such field.
	screen.addEventListener('open-changed', (event) => console.log(event.detail.recording));
}

const created: BuiAgentScreen = document.createElement('bui-agent-screen');
// @ts-expect-error a type the element does not have.
created.streamType = 'audio';
// @ts-expect-error a state is a boolean.
created.recording = 'true';
// @ts-expect-error a label the element does not have.
created.setLabels({ title: 'Screen' });
