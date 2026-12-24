// The ChatComposer catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark, ?dataset=demo|long and
// ?frame=default|constrained.
//
// The element starts no replies. The fixture is the host that follows
// upstream's reply sequence: on `prompt-sent` it takes the replies away, gives
// the first one 500ms later, the second 1400ms after that, still resolving,
// and settles it 1200ms later.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/chat-composer';
import type { BuiChatComposer } from 'beautiful-ui-web-components/components/chat-composer';
import {
	type ChatComposerDataset,
	chatComposerDatasetNames,
	chatComposerDatasets,
	demo,
	portData,
	replySchedule,
} from '../../../tests/components/chat-composer/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

function examples(name: string): BuiChatComposer[] {
	return [...document.querySelectorAll<BuiChatComposer>(`bui-chat-composer[data-example="${name}"]`)];
}

/** Gives an instance a dataset: its tabs, its prompt, its replies and its placeholder, as a conversation that is over. */
function supply(element: BuiChatComposer, { suggestions, prompt, replies, placeholder }: ChatComposerDataset): void {
	element.setSuggestions(suggestions);
	element.setReplies(replies);
	element.setLabels({ placeholder });
	element.prompt = prompt;
}

/**
 * A host that answers each prompt the user sends with the dataset's replies,
 * at the times upstream's demo shows its own. A prompt sent once the first
 * reply shows starts that again. One sent before then leaves the first reply
 * where it was due, as upstream's timer survives a send in that phase.
 */
function answerPrompts(element: BuiChatComposer, { replies }: ChatComposerDataset): void {
	let timers: number[] = [];
	let awaitingFirst = false;
	const { first, second, settle } = replySchedule;
	element.addEventListener('prompt-sent', () => {
		if (awaitingFirst) {
			return;
		}
		timers.forEach((timer) => window.clearTimeout(timer));
		// The replies that show answered the prompt before this one.
		element.setReplies([]);
		awaitingFirst = true;
		timers = [
			window.setTimeout(() => {
				awaitingFirst = false;
				element.setReplies(replies.slice(0, 1));
			}, first),
			window.setTimeout(() => element.setReplies(replies.map((reply, index) => index === 1 ? { ...reply, resolving: true } : reply).slice(0, 2)), first + second),
			window.setTimeout(() => element.setReplies(replies), first + second + settle),
		];
	});
}

function setUpFixture(element: BuiChatComposer, dataset: ChatComposerDataset): void {
	const log = document.querySelector('[role="log"] ol');
	const record = (event: Event): void => {
		if (log && event instanceof CustomEvent) {
			const entry = document.createElement('li');
			entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
			log.append(entry);
		}
	};
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());
	element.addEventListener('tab-selected', record);
	element.addEventListener('header-action', record);
	element.addEventListener('prompt-sent', record);
	supply(element, dataset);
	answerPrompts(element, dataset);
}

async function main(): Promise<void> {
	const query = window.location.search;
	const theme = parseChoice(query, 'theme', themes);
	const frame = parseChoice(query, 'frame', frames);
	const dataset = parseChoice(query, 'dataset', chatComposerDatasetNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error) {
		const [problem] = [theme, frame, dataset].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'chat-composer',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: chatComposerDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-chat-composer');
	const [fixture] = examples('fixture');
	setUpFixture(fixture, chatComposerDatasets[dataset]);

	for (const element of examples('theme')) {
		supply(element, demo);
	}
	for (const element of examples('resolving')) {
		supply(element, demo);
		element.setReplies(portData.fourReplies);
	}
	for (const element of examples('labels')) {
		supply(element, demo);
		element.setLabels({
			placeholder: 'Ask about a flavor',
			field: 'Question',
			send: 'Ask',
			new: 'Start over',
			history: 'Earlier questions',
			more: 'Options',
			conversation: 'Question and answers',
			replyTime: 'took {time}',
			blankReply: 'Unnamed step',
		});
	}
	for (const element of examples('blank')) {
		supply(element, demo);
		element.setReplies([portData.blankReply, demo.replies[1]]);
	}
	// The example without data stays as the element is before a host calls anything.
	document.body.dataset.ready = '';
}

void main();
