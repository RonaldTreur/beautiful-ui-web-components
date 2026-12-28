// The AgentScreen catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark,
// ?dataset=image|clip|missing|none|loading|long and ?frame=default|constrained.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/agent-screen';
import type { BuiAgentScreen } from 'beautiful-ui-web-components/components/agent-screen';
import clip from '../../../tests/components/agent-screen/clip.webm';
import {
	type Media,
	agentScreenDatasetNames,
	agentScreenDatasets,
	missingImage,
} from '../../../tests/components/agent-screen/dataset.ts';
import image from '../../../tests/components/agent-screen/screen.png';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

function examples(name: string): BuiAgentScreen[] {
	return [...document.querySelectorAll<BuiAgentScreen>(`bui-agent-screen[data-example="${name}"]`)];
}

/** The `stream-src` of each choice. `none` leaves the attribute out. */
const sources: Record<Media, string | undefined> = { image, clip, missing: missingImage, none: undefined };

function setUpLog(): void {
	const log = document.querySelector('[role="log"] ol');
	for (const element of examples('fixture')) {
		for (const type of ['open-changed', 'recording-changed'] as const) {
			element.addEventListener(type, (event) => {
				const entry = document.createElement('li');
				entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
				log?.append(entry);
			});
		}
	}
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());
}

async function main(): Promise<void> {
	const search = window.location.search;
	const theme = parseChoice(search, 'theme', themes);
	const frame = parseChoice(search, 'frame', frames);
	const dataset = parseChoice(search, 'dataset', agentScreenDatasetNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error) {
		const [problem] = [theme, frame, dataset].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'agent-screen',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: agentScreenDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	// Attributes work before the element is defined.
	const { agentName, media, loading } = agentScreenDatasets[dataset];
	const source = sources[media];
	for (const element of examples('fixture')) {
		element.setAttribute('agent-name', agentName);
		element.toggleAttribute('loading', loading);
		if (source !== undefined) {
			element.setAttribute('stream-src', source);
		}
	}
	for (const element of [...examples('image'), ...examples('labels')]) {
		element.setAttribute('stream-src', image);
	}
	for (const element of examples('video')) {
		element.setAttribute('stream-src', clip);
	}

	await customElements.whenDefined('bui-agent-screen');
	setUpLog();
	for (const element of examples('labels')) {
		element.setLabels({
			caption: 'Bildschirm von {name}',
			open: 'Öffnen',
			teach: 'Aufgabe zeigen',
			end: 'Beenden',
			collapse: 'Schließen',
			connecting: 'Verbindung wird hergestellt',
		});
	}
	document.body.dataset.ready = '';
}

void main();
