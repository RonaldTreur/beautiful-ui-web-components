// ContextCards fixture: upstream's component with a dataset from the shared file.
// URL: /context-cards/?theme=light|dark&dataset=demo|tones|long&count=given|none&frame=default|constrained
//
// The adapter maps the custom element's shape to upstream's props:
// - `heading` and `count` become `labels.header` and `labels.count`. With
//   ?count=none the count is left out, so upstream's own default shows;
// - a chunk's `tone` becomes the Tailwind class upstream takes, and a chunk
//   without one gets the class of the port's default.
// Upstream has no callbacks, so there is no event log.
//
// The host side of a scenario is window.contextCardsFixture:
// - setChunks(chunks) renders the same instance with other chunks;
// - remount() renders a new instance, whose entrance starts from 0.
// Each renders before the call returns, as with the custom element.

import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import ContextCards from '@/components/primitives/ContextCards';
import {
	type Chunk,
	type ChunkTone,
	type ContextCardsDataset,
	contextCardsDatasetNames,
	contextCardsDatasets,
	countOptions,
} from '../../../tests/components/context-cards/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

declare global {
	interface Window {
		contextCardsFixture?: {
			setChunks: (chunks: readonly Chunk[]) => void;
			remount: () => void;
		};
	}
}

/** Each class is written out in full, so Tailwind finds it and generates it. */
const toneClasses: Record<ChunkTone, string> = {
	red: 'bg-red',
	green: 'bg-green',
	orange: 'bg-orange',
	accent: 'bg-accent',
};

function Fixture({ dataset, withCount }: { dataset: ContextCardsDataset; withCount: boolean }) {
	const [chunks, setChunks] = useState(dataset.chunks);
	const [run, setRun] = useState(0);
	useEffect(() => {
		window.contextCardsFixture = {
			setChunks: (next) => flushSync(() => setChunks(next)),
			remount: () => flushSync(() => setRun((current) => current + 1)),
		};
		return () => {
			delete window.contextCardsFixture;
		};
	}, []);
	return (
		<ContextCards
			key={run}
			chunks={chunks.map(({ tone = 'accent', ...chunk }) => ({ ...chunk, tone: toneClasses[tone] }))}
			labels={{ header: dataset.heading, ...(withCount ? { count: dataset.count } : {}) }}
		/>
	);
}

const { search } = window.location;
const name = parseChoice(search, 'dataset', contextCardsDatasetNames);
const count = parseChoice(search, 'count', countOptions);
mountFixture('ContextCards', name instanceof Error
	? name
	: count instanceof Error ? count : <Fixture dataset={contextCardsDatasets[name]} withCount={count === 'given'} />);
