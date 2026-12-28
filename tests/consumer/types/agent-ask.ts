// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/agent-ask';
import {
	type AgentAskLabels,
	type Ask,
	type AskEvidence,
	type AskStatus,
	type BuiAgentAsk,
	defaultAgentAskLabels,
} from 'beautiful-ui-web-components/components/agent-ask';

const evidence: AskEvidence = { source: 'design', sourcePrefix: '#', when: 'today', rows: [{ text: 'A link', accent: true }], note: '1 link' };
const asks: readonly Ask[] = [
	{ id: 'files', title: 'Read your files', reason: 'You shared one.', action: 'Allow', workingText: 'Connecting…', doneText: 'Connected', mark: '/files.svg', evidence },
	{ id: 'mail', title: 'Sort your mail', reason: '', action: '', workingText: '', doneText: '' },
];
const status: AskStatus = 'done';
const labels: Partial<AgentAskLabels> = { notNow: defaultAgentAskLabels.notNow };

const element = document.querySelector('bui-agent-ask');
if (element) {
	element.setAsks(asks);
	element.setAskStatus('files', status);
	element.bringForward('mail');
	element.setLabels(labels);
	element.folded = true;
	element.restorable = true;
	element.addEventListener('ask-accepted', (event) => {
		const id: string = event.detail.id;
		console.log(id);
	});
	element.addEventListener('ask-dismissed', ({ detail }) => console.log(detail.id));
	element.addEventListener('ask-brought-forward', ({ detail }) => console.log(detail.id));
	element.addEventListener('folded-changed', ({ detail }) => {
		const folded: boolean = detail.folded;
		console.log(folded);
	});
	element.addEventListener('restore-requested', ({ detail }) => {
		const nothing: null = detail;
		console.log(nothing);
	});
	// Native events keep their own types.
	element.addEventListener('click', (event) => console.log(event.clientX));
	// @ts-expect-error the detail has no such field.
	element.addEventListener('ask-accepted', (event) => console.log(event.detail.folded));
}

const created: BuiAgentAsk = document.createElement('bui-agent-ask');
// @ts-expect-error a status the element does not have.
created.setAskStatus('files', 'failed');
// @ts-expect-error an ask without its texts.
created.setAsks([{ id: 'files' }]);
// @ts-expect-error a label the element does not have.
created.setLabels({ title: 'Asks' });
