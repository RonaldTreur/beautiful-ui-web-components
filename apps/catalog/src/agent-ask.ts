// The AgentAsk catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the URL options of the
// React reference route, ?theme=light|dark and ?frame=default|constrained, and
// ?dataset= and ?restorable=true|false, which upstream's component has not.
//
// The page plays the host of upstream's demo: it answers a press on the
// primary button after 1500ms and removes the ask 1200ms later.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/agent-ask';
import type { AgentAskEventMap, Ask, BuiAgentAsk } from 'beautiful-ui-web-components/components/agent-ask';
import { type AgentAskDatasetName, agentAskDatasetNames, agentAskDatasets, demoTiming } from '../../../tests/components/agent-ask/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

const restorables = ['true', 'false'] as const;

const eventNames: ReadonlyArray<keyof AgentAskEventMap> = ['ask-accepted', 'ask-dismissed', 'ask-brought-forward', 'folded-changed', 'restore-requested'];

function examples(name: string): BuiAgentAsk[] {
	return [...document.querySelectorAll<BuiAgentAsk>(`bui-agent-ask[data-example="${name}"]`)];
}

/** The asks for an example. The card is a landmark, named by its title, so the front ask's title carries the heading of the example. */
function asksFor(element: BuiAgentAsk, [front, ...waiting]: readonly Ask[]): readonly Ask[] {
	const heading = element.closest('section')?.querySelector('h3')?.textContent;
	return [{ ...front, title: `${front.title} (${heading})` }, ...waiting];
}

/** The host's side of upstream's demo. It keeps its own list of the asks that are left. */
function host(element: BuiAgentAsk, asks: readonly Ask[]): void {
	let left = asks;
	const remove = (id: string): void => {
		left = left.filter((ask) => ask.id !== id);
	};
	element.addEventListener('ask-accepted', ({ detail: { id } }) => {
		window.setTimeout(() => {
			element.setAskStatus(id, 'done');
			window.setTimeout(() => {
				remove(id);
				element.setAsks(left);
			}, demoTiming.resultMs);
		}, demoTiming.workingMs);
	});
	element.addEventListener('ask-dismissed', ({ detail: { id } }) => remove(id));
	element.addEventListener('restore-requested', () => {
		left = asks;
		element.setAsks(left);
	});
	element.setAsks(left);
}

function setUpLog(element: BuiAgentAsk): void {
	const log = document.querySelector('[role="log"] ol');
	for (const name of eventNames) {
		element.addEventListener(name, (event) => {
			const entry = document.createElement('li');
			entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
			log?.append(entry);
		});
	}
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());
}

async function main(): Promise<void> {
	const search = window.location.search;
	const theme = parseChoice(search, 'theme', themes);
	const frame = parseChoice(search, 'frame', frames);
	const dataset = parseChoice<AgentAskDatasetName>(search, 'dataset', agentAskDatasetNames);
	const restorable = parseChoice(search, 'restorable', restorables);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error || restorable instanceof Error) {
		const [problem] = [theme, frame, dataset, restorable].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'agent-ask',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: agentAskDatasetNames, value: dataset },
			{ name: 'restorable', label: 'Restorable', choices: restorables, value: restorable },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-agent-ask');
	for (const element of examples('fixture')) {
		element.restorable = restorable === 'true';
		setUpLog(element);
		host(element, agentAskDatasets[dataset]);
	}
	for (const status of ['working', 'done'] as const) {
		for (const element of examples(status)) {
			element.setAsks(asksFor(element, agentAskDatasets.one));
			element.setAskStatus(agentAskDatasets.one[0].id, status);
		}
	}
	for (const element of ['folded', 'theme'].flatMap(examples)) {
		host(element, asksFor(element, agentAskDatasets.demo));
	}
	for (const element of examples('plain')) {
		host(element, asksFor(element, agentAskDatasets.plain));
	}
	for (const element of examples('empty')) {
		element.setAsks([]);
	}
	for (const element of examples('labels')) {
		host(element, [
			{ id: 'calendar', title: 'Darf ich den Kalender lesen?', reason: 'Zwei Termine lagen letzte Woche übereinander.', action: 'Freigeben', workingText: 'Wird freigegeben …', doneText: 'Freigegeben' },
			{ id: 'mail', title: 'Darf ich E-Mails sortieren?', reason: 'Im Posteingang liegen 212 ungelesene Nachrichten.', action: 'Erlauben', workingText: 'Wird eingerichtet …', doneText: 'Eingerichtet' },
		]);
		element.setLabels({
			notNow: 'Nicht jetzt',
			fold: 'Vorschläge einklappen',
			showOne: '{count} Vorschlag zeigen',
			showMany: '{count} Vorschläge zeigen',
			countOne: '{count} Vorschlag',
			countMany: '{count} Vorschläge',
			bringForward: 'Nach vorn holen: {title}',
			empty: 'Keine weiteren Vorschläge',
			restore: 'Noch einmal zeigen',
			untitled: 'Vorschlag ohne Titel',
			accept: 'Annehmen',
			working: 'Läuft …',
			done: 'Fertig',
		});
	}
	document.body.dataset.ready = '';
}

void main();
