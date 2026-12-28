// AgentScreen fixture: upstream's component with a dataset from the shared file.
// URL: /agent-screen/?theme=light|dark&dataset=image|clip|missing|none|loading|long&frame=default|constrained&source=given|default
//
// The adapter maps the custom element's shape to upstream's props:
// - the dataset's `media` becomes the `streamSrc` prop. `none` is an empty
//   one, which upstream shows as a drawn window;
// - `loading` becomes upstream's variant "Loading";
// - `?source=default` leaves `streamSrc` out, so upstream's own default
//   applies, a file in its public/ folder that this build does not have.
// Upstream always draws its pointer, so the catalog's fixture sets `cursor`.
// Upstream has no callbacks, so there is no event log.
//
// The host side of a scenario is window.agentScreenFixture: remount() renders
// a new instance, and setAgentName(name), setMedia(media) and
// setLoading(loading) render the same one with the new prop. Each renders
// before the call returns, as with the custom element.

import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import AgentScreen from '@/components/primitives/AgentScreen';
import clip from '../../../tests/components/agent-screen/clip.webm';
import {
	type AgentScreenDataset,
	type Media,
	agentScreenDatasetNames,
	agentScreenDatasets,
	missingImage,
} from '../../../tests/components/agent-screen/dataset.ts';
import image from '../../../tests/components/agent-screen/screen.png';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

declare global {
	interface Window {
		agentScreenFixture?: {
			remount: () => void;
			setAgentName: (name: string) => void;
			setMedia: (media: Media) => void;
			setLoading: (loading: boolean) => void;
		};
	}
}

const sources: Record<Media, string> = { image, clip, missing: missingImage, none: '' };

function Fixture({ dataset, given }: { dataset: AgentScreenDataset; given: boolean }) {
	const [state, setState] = useState<AgentScreenDataset & { run: number }>(() => ({ ...dataset, run: 0 }));
	useEffect(() => {
		const update = (change: Partial<AgentScreenDataset>) => flushSync(() => setState((current) => ({ ...current, ...change })));
		window.agentScreenFixture = {
			remount: () => flushSync(() => setState((current) => ({ ...current, run: current.run + 1 }))),
			setAgentName: (agentName) => update({ agentName }),
			setMedia: (media) => update({ media }),
			setLoading: (loading) => update({ loading }),
		};
		return () => {
			delete window.agentScreenFixture;
		};
	}, []);
	return (
		<AgentScreen
			key={state.run}
			agentName={state.agentName}
			streamSrc={given ? sources[state.media] : undefined}
			variant={state.loading ? 'Loading' : undefined}
		/>
	);
}

const name = parseChoice(window.location.search, 'dataset', agentScreenDatasetNames);
const source = parseChoice(window.location.search, 'source', ['given', 'default']);
mountFixture('AgentScreen', name instanceof Error
	? name
	: source instanceof Error
		? source
		: <Fixture dataset={agentScreenDatasets[name]} given={source === 'given'} />);
