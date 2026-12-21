// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not, which proves the detail types are
// not `any`.

import 'beautiful-ui-web-components/components/streaming-text';
import type {
	BuiStreamingText,
	StreamingSource,
	StreamingTextAction,
	StreamingToken,
} from 'beautiful-ui-web-components/components/streaming-text';

const tokens: StreamingToken[] = [{ text: 'Releases' }, { text: 'ship' }, { text: '', cite: true, source: 0 }];
const sources: StreamingSource[] = [{ name: 'Docs', domain: 'docs.example', href: 'https://docs.example/', image: '' }];

const answer = document.querySelector('bui-streaming-text');
if (answer) {
	answer.streaming = true;
	answer.setSources(sources);
	answer.setFollowUps(['Show an example']);
	answer.setContent(tokens);
	answer.appendTokens([{ text: 'weekly.' }]);
	answer.setLabels({ sources: 'Where this comes from', likeLabel: 'Helpful' });

	answer.addEventListener('follow-up-selected', (event) => {
		const text: string = event.detail.text;
		const index: number = event.detail.index;
		// @ts-expect-error follow-up-selected has no action.
		console.log(text, index, event.detail.action);
	});
	answer.addEventListener('action-selected', (event) => {
		const action: StreamingTextAction = event.detail.action;
		// @ts-expect-error an action is not any string.
		const unknown: 'share' = event.detail.action;
		console.log(action, unknown);
	});
	const onFinished = (event: CustomEvent<null>): void => {
		console.log(event.detail);
	};
	answer.addEventListener('stream-finished', onFinished);
	answer.removeEventListener('stream-finished', onFinished);

	// Native events keep their own types.
	answer.addEventListener('keydown', (event) => console.log(event.key));
}

const created: BuiStreamingText = document.createElement('bui-streaming-text');
// @ts-expect-error a token's text is a string.
created.setContent([{ text: 3 }]);
// @ts-expect-error a source has a domain.
created.setSources([{ name: 'Docs', href: 'https://docs.example/', image: '' }]);
// @ts-expect-error labels are known names.
created.setLabels({ sorces: 'Typo' });
