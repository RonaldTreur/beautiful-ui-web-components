// ChatComposer fixture: upstream's component with a dataset from the shared file.
// URL: /chat-composer/?theme=light|dark&dataset=demo|long&frame=default|constrained
//
// Upstream starts in its finished state, with the initial prompt and both
// replies showing. After a send it runs its own reply sequence: the replies
// go, the first shows 500ms later, the second 1400ms after that, and it
// settles 1200ms later.
//
// The adapter maps upstream's props and callbacks to the custom element's shape:
// - the dataset's `suggestions` become the `suggestions` prop;
// - its `prompt` becomes `labels.initialPrompt`, which upstream reads once,
//   as the instance mounts, and its `placeholder` becomes `labels.placeholder`;
// - its `replies` become the `messages` prop, without `resolving`, which
//   upstream decides by itself;
// - onSend(text) becomes `prompt-sent` with { text }.
// Each entry is written when the callback runs, so its count and order are
// upstream's. The log is plain DOM outside React, so logging cannot re-render
// the component. Upstream's tabs and its three header buttons have no
// callback, so nothing maps to `tab-selected` or `header-action`.
//
// The host side of a scenario is window.chatComposerFixture:
// - setSuggestions(texts), setReplies(replies) and setLabels({ placeholder })
//   render the same instance with the new props.
// Each renders before the call returns, so a test sees the result at once, as
// with the custom element.

import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import ChatComposer from '@/components/primitives/ChatComposer';
import {
	type ChatComposerDataset,
	type ChatReply,
	chatComposerDatasetNames,
	chatComposerDatasets,
} from '../../../tests/components/chat-composer/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

interface LabelsInput {
	readonly placeholder?: string;
}

declare global {
	interface Window {
		chatComposerFixture?: {
			setSuggestions: (texts: readonly string[]) => void;
			setReplies: (replies: readonly ChatReply[]) => void;
			setLabels: (labels: LabelsInput) => void;
		};
	}
}

function log(type: string, detail: unknown): void {
	const list = document.querySelector('[role="log"] ol');
	if (list) {
		const entry = document.createElement('li');
		entry.textContent = `${type} ${JSON.stringify(detail)}`;
		list.append(entry);
	}
}

interface FixtureState {
	suggestions: readonly string[];
	replies: readonly ChatReply[];
	labels: LabelsInput;
}

function Fixture({ dataset }: { dataset: ChatComposerDataset }) {
	const [state, setState] = useState<FixtureState>(() => ({
		suggestions: dataset.suggestions,
		replies: dataset.replies,
		labels: { placeholder: dataset.placeholder },
	}));
	useEffect(() => {
		// flushSync renders before the call returns, so a test sees the new
		// props as soon as its call is done, as with the custom element.
		const update = (change: (current: FixtureState) => FixtureState) => flushSync(() => setState(change));
		window.chatComposerFixture = {
			setSuggestions: (suggestions) => update((current) => ({ ...current, suggestions })),
			setReplies: (replies) => update((current) => ({ ...current, replies })),
			// A label left out is not passed, so upstream falls back to its own default.
			setLabels: ({ placeholder }) => update((current) => ({ ...current, labels: placeholder === undefined ? {} : { placeholder } })),
		};
		return () => {
			delete window.chatComposerFixture;
		};
	}, []);
	return (
		<ChatComposer
			// Upstream's props are mutable types, so it gets copies.
			suggestions={[...state.suggestions]}
			messages={state.replies.map(({ label, sub, time, body }) => ({ label, sub, time, body }))}
			labels={{ initialPrompt: dataset.prompt, ...state.labels }}
			onSend={(text) => log('prompt-sent', { text })}
		/>
	);
}

const name = parseChoice(window.location.search, 'dataset', chatComposerDatasetNames);
mountFixture('ChatComposer', name instanceof Error ? name : <Fixture dataset={chatComposerDatasets[name]} />);
