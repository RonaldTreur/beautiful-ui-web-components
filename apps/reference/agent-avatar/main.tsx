// AgentAvatar fixture: upstream's exported AgentFace for each entry of a
// dataset from the shared file, not the demo card around it.
// URL: /agent-avatar/?theme=light|dark&dataset=demo|names|blank&state=idle|working|waiting&salt=0|1|2|7&frame=default|constrained
//
// The adapter maps a state to upstream's capitalised name. The hop's keyframes
// are in AVATAR_CSS, which only the demo card puts on its page, so the route
// adds it. Upstream has no callbacks, so there is no event log.
//
// The host side of a scenario is window.agentAvatarFixture: setState(state)
// and setSalt(salt) render the same instances with the new value. Each renders
// before the call returns, as with the custom element.

import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { AVATAR_CSS, AgentFace, type AvatarState as UpstreamState } from '@/components/primitives/AgentAvatar';
import {
	type AgentAvatarDatasetName,
	type AvatarState,
	agentAvatarDatasetNames,
	avatarRows,
	avatarStates,
	saltNames,
} from '../../../tests/components/agent-avatar/dataset.ts';
import '../../../tests/components/agent-avatar/stage.css';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

declare global {
	interface Window {
		agentAvatarFixture?: {
			setState: (state: AvatarState) => void;
			setSalt: (salt: number) => void;
		};
	}
}

const upstreamStates: Record<AvatarState, UpstreamState> = { idle: 'Idle', working: 'Working', waiting: 'Waiting' };

interface FixtureProps {
	dataset: AgentAvatarDatasetName;
	initialState: AvatarState;
	initialSalt: number;
}

function Fixture({ dataset, initialState, initialSalt }: FixtureProps) {
	const [state, setState] = useState(initialState);
	const [salt, setSalt] = useState(initialSalt);
	useEffect(() => {
		window.agentAvatarFixture = {
			setState: (next) => flushSync(() => setState(next)),
			setSalt: (next) => flushSync(() => setSalt(next)),
		};
		return () => {
			delete window.agentAvatarFixture;
		};
	}, []);
	return (
		<>
			<style>{AVATAR_CSS}</style>
			{avatarRows(dataset, state, salt).map((row, rowIndex) => (
				<div key={rowIndex} className="avatar-row">
					{row.map((avatar, index) => (
						<AgentFace key={index} name={avatar.name} salt={avatar.salt} size={avatar.size} state={upstreamStates[avatar.state]} />
					))}
				</div>
			))}
		</>
	);
}

const search = window.location.search;
const dataset = parseChoice(search, 'dataset', agentAvatarDatasetNames);
const state = parseChoice(search, 'state', avatarStates);
const salt = parseChoice(search, 'salt', saltNames);
mountFixture('AgentAvatar', dataset instanceof Error
	? dataset
	: state instanceof Error
		? state
		: salt instanceof Error
			? salt
			: <Fixture dataset={dataset} initialState={state} initialSalt={Number(salt)} />);
