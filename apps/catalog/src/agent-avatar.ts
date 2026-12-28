// The AgentAvatar catalog page. It is the demo, the test fixture and the
// documentation example. The fixture takes the same URL options as the React
// reference route: ?theme=light|dark, ?dataset=demo|names|blank,
// ?state=idle|working|waiting, ?salt=0|1|2|7 and ?frame=default|constrained.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/agent-avatar';
import type { BuiAgentAvatar } from 'beautiful-ui-web-components/components/agent-avatar';
import {
	type ShownAvatar,
	agentAvatarDatasetNames,
	avatarRows,
	avatarStates,
	roster,
	saltNames,
} from '../../../tests/components/agent-avatar/dataset.ts';
import '../../../tests/components/agent-avatar/stage.css';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

function avatar({ name, salt, size, state }: ShownAvatar): BuiAgentAvatar {
	const element = document.createElement('bui-agent-avatar');
	element.name = name;
	element.salt = salt;
	element.size = size;
	element.state = state;
	return element;
}

/** The roster as a host shows it: the name and the status are text, so the avatar is hidden from assistive technology. */
function rosterItems(): HTMLElement[] {
	return roster.map(({ name, state, status }) => {
		const item = document.createElement('li');
		const face = avatar({ name, state, salt: 0, size: 48 });
		face.setAttribute('aria-hidden', 'true');
		const text = document.createElement('span');
		text.textContent = `${name} · ${status}`;
		item.append(face, text);
		return item;
	});
}

async function main(): Promise<void> {
	const query = window.location.search;
	const theme = parseChoice(query, 'theme', themes);
	const frame = parseChoice(query, 'frame', frames);
	const dataset = parseChoice(query, 'dataset', agentAvatarDatasetNames);
	const state = parseChoice(query, 'state', avatarStates);
	const salt = parseChoice(query, 'salt', saltNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error || state instanceof Error || salt instanceof Error) {
		const [problem] = [theme, frame, dataset, state, salt].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'agent-avatar',
		theme,
		options: [
			{ name: 'state', label: 'State', choices: avatarStates, value: state },
			{ name: 'salt', label: 'Salt', choices: saltNames, value: salt },
			{ name: 'dataset', label: 'Dataset', choices: agentAvatarDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	document.querySelector('[data-example="fixture"]')?.append(...avatarRows(dataset, state, Number(salt)).map((row) => {
		const element = document.createElement('div');
		element.className = 'avatar-row';
		element.append(...row.map(avatar));
		return element;
	}));
	document.querySelector('[data-example="roster"]')?.append(...rosterItems());

	await customElements.whenDefined('bui-agent-avatar');
	document.querySelector<BuiAgentAvatar>('bui-agent-avatar[data-example="labels"]')?.setLabels({ waiting: '{name} needs an answer' });
	document.body.dataset.ready = '';
}

void main();
