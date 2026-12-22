// LoadingState fixture: upstream's component with a dataset from the shared file.
// URL: /loading-state/?theme=light|dark&dataset=drive|dots|orbit|surfer|unknown&frame=default|constrained&video=clip|missing|default
//
// The adapter maps the custom element's shape to upstream's props:
// - the dataset's `variant` becomes upstream's capitalised name, and a value
//   that is none of the four is passed on as it is;
// - its `label` becomes the `label` prop;
// - `video` picks the `videoSrc` prop: the shared synthetic clip, an address
//   that answers 404, or, with `default`, no prop at all, which leaves
//   upstream's own default, a clip on its storage.
// Upstream has no callbacks, so there is no event log.
//
// The host side of a scenario is window.loadingStateFixture:
// - remount() renders a new instance, whose timer starts from 0;
// - setLabel(label) and setVariant(variant) render the same instance with the
//   new prop.
// Each renders before the call returns, so a test sees the result at once, as
// with the custom element.

import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import LoadingState from '@/components/primitives/LoadingState';
import clip from '../../../tests/components/loading-state/clip.webm';
import {
	type LoadingStateDataset,
	type ReferenceVideoName,
	loadingStateDatasetNames,
	loadingStateDatasets,
	missingClip,
	referenceVideoNames,
} from '../../../tests/components/loading-state/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

declare global {
	interface Window {
		loadingStateFixture?: {
			remount: () => void;
			setLabel: (label: string) => void;
			setVariant: (variant: string) => void;
		};
	}
}

/** Upstream's names for the four variants. */
const upstreamVariants: Record<string, string> = {
	drive: 'Drive',
	dots: 'Dots',
	orbit: 'Orbit',
	surfer: 'Surfer',
};

const videoSources: Record<ReferenceVideoName, string | undefined> = {
	clip,
	missing: missingClip,
	default: undefined,
};

interface FixtureState {
	/** A new key renders a new instance, whose timer starts from 0. */
	run: number;
	label: string;
	variant: string;
}

function Fixture({ dataset, video }: { dataset: LoadingStateDataset; video: ReferenceVideoName }) {
	const [state, setState] = useState<FixtureState>(() => ({ run: 0, label: dataset.label, variant: dataset.variant }));
	useEffect(() => {
		// flushSync renders before the call returns, so a test sees the new
		// props as soon as its call is done, as with the custom element.
		const update = (change: (current: FixtureState) => FixtureState) => flushSync(() => setState(change));
		window.loadingStateFixture = {
			remount: () => update((current) => ({ ...current, run: current.run + 1 })),
			setLabel: (label) => update((current) => ({ ...current, label })),
			setVariant: (variant) => update((current) => ({ ...current, variant })),
		};
		return () => {
			delete window.loadingStateFixture;
		};
	}, []);
	return (
		<LoadingState
			key={state.run}
			label={state.label}
			variant={upstreamVariants[state.variant] ?? state.variant}
			videoSrc={videoSources[video]}
		/>
	);
}

const search = window.location.search;
const name = parseChoice(search, 'dataset', loadingStateDatasetNames);
const video = parseChoice(search, 'video', referenceVideoNames);
mountFixture('LoadingState', name instanceof Error
	? name
	: video instanceof Error
		? video
		: <Fixture dataset={loadingStateDatasets[name]} video={video} />);
