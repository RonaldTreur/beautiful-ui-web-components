// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not, which proves the detail types are
// not `any`.

import 'beautiful-ui-web-components/components/chat-composer';
import type {
	BuiChatComposer,
	ChatComposerAction,
	ChatComposerLabels,
	ChatComposerPromptSentDetail,
	ChatReply,
} from 'beautiful-ui-web-components/components/chat-composer';

const replies: ChatReply[] = [
	{ label: 'Stock', sub: 'Freezer Count', time: '1s', body: 'Counted 48 tubs.' },
	{ label: 'Orders', sub: 'Supplier Data', time: '3s', body: 'Looking…', resolving: true },
];
const labels: Partial<ChatComposerLabels> = { placeholder: 'Ask about a supplier', send: 'Ask', replyTime: 'took {time}' };

const chat = document.querySelector('bui-chat-composer');
if (chat) {
	chat.setSuggestions(['Flavors', 'Suppliers']);
	chat.setReplies(replies);
	chat.setLabels(labels);
	const active: string = chat.activeTab;
	const prompt: string = chat.prompt;
	console.log(active, prompt);

	chat.addEventListener('prompt-sent', (event) => {
		const text: string = event.detail.text;
		// @ts-expect-error prompt-sent has no index.
		console.log(text, event.detail.index);
	});
	chat.addEventListener('tab-selected', (event) => {
		const text: string = event.detail.text;
		const index: number = event.detail.index;
		// @ts-expect-error tab-selected has no action.
		console.log(text, index, event.detail.action);
	});
	chat.addEventListener('header-action', (event) => {
		const action: ChatComposerAction = event.detail.action;
		// @ts-expect-error there is no action of this name.
		console.log(action, event.detail.action === 'close');
	});
	const onSent = (event: CustomEvent<ChatComposerPromptSentDetail>): void => {
		console.log(event.detail.text);
	};
	chat.addEventListener('prompt-sent', onSent);
	chat.removeEventListener('prompt-sent', onSent);

	// Native events keep their own types.
	chat.addEventListener('keydown', (event) => console.log(event.key));
}

const created: BuiChatComposer = document.createElement('bui-chat-composer');
// @ts-expect-error a tab is a string.
created.setSuggestions([{ text: 'Flavors' }]);
// @ts-expect-error a reply has a body.
created.setReplies([{ label: 'Stock', sub: 'Freezer Count', time: '1s' }]);
// @ts-expect-error resolving is a boolean.
created.setReplies([{ label: 'Stock', sub: 'Freezer Count', time: '1s', body: 'Counted.', resolving: 'yes' }]);
// @ts-expect-error there is no label of this name.
created.setLabels({ title: 'Chat' });
