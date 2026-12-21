// StreamingText fixture: upstream's component with a dataset from the shared file.
// URL: /streaming-text/?theme=light|dark&dataset=demo|citations&frame=default|constrained&loop=false|true|default&fill=default|false|true
//
// The adapter maps upstream's callbacks to the custom element's event shape and
// logs them, as the catalog page logs the element's events:
// - onDone() becomes `stream-finished` with null;
// - onFollowUp(text, index) becomes `follow-up-selected` with { text, index }.
// Upstream's action buttons have no callbacks, so nothing maps to
// `action-selected`. Each entry is written when the callback runs, so its count
// and order are upstream's. The log is plain DOM outside React, so logging
// cannot re-render the component.
//
// The host side of a scenario is window.streamingTextFixture, with the port's
// methods in upstream's terms:
// - setContent(tokens) renders a new instance with `content`, so the reveal
//   starts from the first token, as a host restarting the stream would. That
//   also resets upstream's open sources list, which is state of the instance.
// - appendTokens(tokens) renders the same instance with the tokens added to
//   `content`. Upstream's count carries on where it was.
// - setSources(), setFollowUps() and setLabels() render the same instance with
//   the new prop. setLabels() passes only the labels upstream has.
// Each renders before the call returns, so a test sees the result at once, as
// with the custom element. Upstream has no `streaming` state: it is done once
// every token of `content` shows.
//
// `loop` and `fill` are upstream's props. `loop` is false here unless the URL
// says otherwise, as the port has no loop (decision 0010); `loop=default` leaves
// the prop out, so reference-only tests observe upstream's own default. `fill`
// is left out unless the URL sets it, which gives upstream's gallery measure.

import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import StreamingText from '@/components/primitives/StreamingText';
import {
	type StreamingSource,
	type StreamingTextDataset,
	type StreamingToken,
	streamingTextDatasetNames,
	streamingTextDatasets,
} from '../../../tests/components/streaming-text/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

interface LabelsInput {
	readonly sources?: string;
	readonly followUps?: string;
}

declare global {
	interface Window {
		streamingTextFixture?: {
			setContent: (tokens: readonly StreamingToken[]) => void;
			appendTokens: (tokens: readonly StreamingToken[]) => void;
			setSources: (sources: readonly StreamingSource[]) => void;
			setFollowUps: (texts: readonly string[]) => void;
			setLabels: (labels: LabelsInput) => void;
		};
	}
}

/** Upstream's props are mutable types, so it gets copies. */
const copyTokens = (tokens: readonly StreamingToken[]) => tokens.map((token) => ({ ...token }));
const copySources = (sources: readonly StreamingSource[]) => sources.map((source) => ({ ...source }));

function log(type: string, detail: unknown): void {
	const list = document.querySelector('[role="log"] ol');
	if (list) {
		const entry = document.createElement('li');
		entry.textContent = `${type} ${JSON.stringify(detail)}`;
		list.append(entry);
	}
}

interface FixtureState {
	/** A new key renders a new instance, whose reveal starts from the first token. */
	stream: number;
	content: Array<{ text: string; cite?: boolean }>;
	sources: StreamingSource[];
	followUps: string[];
	labels: LabelsInput;
}

/** An upstream boolean prop from the URL: `undefined` leaves it out, so upstream's default applies. */
type PropChoice = boolean | undefined;

function Fixture({ dataset, loop, fill }: { dataset: StreamingTextDataset; loop: PropChoice; fill: PropChoice }) {
	const [state, setState] = useState<FixtureState>(() => ({
		stream: 0,
		content: copyTokens(dataset.tokens),
		sources: copySources(dataset.sources),
		followUps: [...dataset.followUps],
		labels: { ...dataset.labels },
	}));
	useEffect(() => {
		// flushSync renders before the call returns, so a test sees the new
		// props as soon as its call is done, as with the custom element.
		const update = (change: (current: FixtureState) => FixtureState) => flushSync(() => setState(change));
		window.streamingTextFixture = {
			setContent: (tokens) => update((current) => ({ ...current, stream: current.stream + 1, content: copyTokens(tokens) })),
			appendTokens: (tokens) => update((current) => ({ ...current, content: [...current.content, ...copyTokens(tokens)] })),
			setSources: (sources) => update((current) => ({ ...current, sources: copySources(sources) })),
			setFollowUps: (texts) => update((current) => ({ ...current, followUps: [...texts] })),
			setLabels: ({ sources, followUps }) => update((current) => ({
				...current,
				labels: { ...(sources === undefined ? {} : { sources }), ...(followUps === undefined ? {} : { followUps }) },
			})),
		};
		return () => {
			delete window.streamingTextFixture;
		};
	}, []);
	return (
		<StreamingText
			key={state.stream}
			content={state.content}
			sources={state.sources}
			followUps={state.followUps}
			labels={state.labels}
			{...(loop === undefined ? {} : { loop })}
			{...(fill === undefined ? {} : { fill })}
			onDone={() => log('stream-finished', null)}
			onFollowUp={(text, index) => log('follow-up-selected', { text, index })}
		/>
	);
}

const search = window.location.search;
const name = parseChoice(search, 'dataset', streamingTextDatasetNames);
const loop = parseChoice(search, 'loop', ['false', 'true', 'default'] as const);
const fill = parseChoice(search, 'fill', ['default', 'false', 'true'] as const);
const prop = (choice: 'false' | 'true' | 'default'): PropChoice => choice === 'default' ? undefined : choice === 'true';
mountFixture('StreamingText', name instanceof Error
	? name
	: loop instanceof Error
		? loop
		: fill instanceof Error
			? fill
			: <Fixture dataset={streamingTextDatasets[name]} loop={prop(loop)} fill={prop(fill)} />);
