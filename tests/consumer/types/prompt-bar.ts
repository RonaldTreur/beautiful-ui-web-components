// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not, which proves the detail types are
// not `any`.

import 'beautiful-ui-web-components/components/prompt-bar';
import type {
	BuiPromptBar,
	PromptBarAttachment,
	PromptBarCommand,
	PromptBarLabels,
	PromptBarModel,
	PromptBarPromptSentDetail,
	PromptBarSource,
} from 'beautiful-ui-web-components/components/prompt-bar';

const sources: PromptBarSource[] = [
	{ key: 'files', name: 'Upload a file', desc: 'From this device', attach: true },
	{ key: 'ledger', name: 'Ledger', desc: 'Read the books', connect: true, connected: false },
];
const commands: PromptBarCommand[] = [{ key: 'restock', name: '/restock', desc: 'Build a reorder list' }];
const models: PromptBarModel[] = [{ key: 'cone-2', name: 'Cone 2', tag: 'Fast' }];
const files: PromptBarAttachment[] = [{ id: 'a1', name: 'pos-export.csv' }];
const labels: Partial<PromptBarLabels> = { send: 'Ask', model: 'Model: {name}', noMatches: 'Nothing called “{query}”' };

const bar = document.querySelector('bui-prompt-bar');
if (bar) {
	bar.setSources(sources);
	bar.setCommands(commands);
	bar.setModels(models);
	bar.setAttachments(files);
	bar.setLabels(labels);
	bar.insertText('Compare weekends');
	bar.playSweep();
	const variant: string = bar.variant;
	const tall: boolean = bar.tall;
	const placeholder: string = bar.placeholder;
	const model: string = bar.model;
	const listening: boolean = bar.listening;
	console.log(variant, tall, placeholder, model, listening);

	bar.addEventListener('prompt-sent', (event) => {
		const text: string = event.detail.text;
		const attachments: string[] = event.detail.attachments;
		const sentModel: string | null = event.detail.model;
		// @ts-expect-error prompt-sent has no key.
		console.log(text, attachments, sentModel, event.detail.key);
	});
	bar.addEventListener('model-selected', (event) => {
		const key: string = event.detail.key;
		// @ts-expect-error model-selected has no text.
		console.log(key, event.detail.text);
	});
	bar.addEventListener('attach-requested', (event) => {
		const detail: null = event.detail;
		console.log(detail);
	});
	bar.addEventListener('attachment-removed', (event) => {
		const id: string = event.detail.id;
		// @ts-expect-error attachment-removed has no name.
		console.log(id, event.detail.name);
	});
	bar.addEventListener('source-connect-requested', (event) => {
		const key: string = event.detail.key;
		// @ts-expect-error source-connect-requested has no connected flag.
		console.log(key, event.detail.connected);
	});
	bar.addEventListener('dictation-toggled', (event) => {
		const on: boolean = event.detail.listening;
		// @ts-expect-error listening is a boolean.
		console.log(on, event.detail.listening === 'yes');
	});
	const onSent = (event: CustomEvent<PromptBarPromptSentDetail>): void => {
		console.log(event.detail.text);
	};
	bar.addEventListener('prompt-sent', onSent);
	bar.removeEventListener('prompt-sent', onSent);

	// Native events keep their own types.
	bar.addEventListener('keydown', (event) => console.log(event.key));
}

const created: BuiPromptBar = document.createElement('bui-prompt-bar');
// @ts-expect-error a source has a description.
created.setSources([{ key: 'files', name: 'Upload a file' }]);
// @ts-expect-error attach is a boolean.
created.setSources([{ key: 'files', name: 'Upload a file', desc: 'From this device', attach: 'yes' }]);
// @ts-expect-error a command has a key.
created.setCommands([{ name: '/restock', desc: 'Build a reorder list' }]);
// @ts-expect-error a model has a tag.
created.setModels([{ key: 'cone-2', name: 'Cone 2' }]);
// @ts-expect-error an attachment is identified by id.
created.setAttachments([{ key: 'a1', name: 'pos-export.csv' }]);
// @ts-expect-error there is no label of this name.
created.setLabels({ title: 'Bar' });
// @ts-expect-error the text is a string.
created.insertText(4);
