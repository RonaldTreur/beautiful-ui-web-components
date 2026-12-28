// The AutomationSentence catalog page. It is the demo, the test fixture and
// the documentation example. The fixture instance takes the URL options of the
// React reference route, ?theme=light|dark and ?frame=default|constrained, and
// ?dataset=empty|ready, the sentence it starts with. Upstream's always starts
// empty.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/automation-sentence';
import type { BuiAutomationSentence } from 'beautiful-ui-web-components/components/automation-sentence';
import { options, ready, rules } from '../../../tests/components/automation-sentence/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

const datasets = { empty: [], ready } as const;
const datasetNames = ['empty', 'ready'] as const;

function examples(name: string): BuiAutomationSentence[] {
	return [...document.querySelectorAll<BuiAutomationSentence>(`bui-automation-sentence[data-example="${name}"]`)];
}

function setUpLog(): void {
	const log = document.querySelector('[role="log"] ol');
	const write = (event: CustomEvent): void => {
		const entry = document.createElement('li');
		entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
		log?.append(entry);
	};
	for (const element of examples('fixture')) {
		element.addEventListener('sentence-changed', write);
		element.addEventListener('automation-toggled', write);
	}
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());
}

async function main(): Promise<void> {
	const search = window.location.search;
	const theme = parseChoice(search, 'theme', themes);
	const frame = parseChoice(search, 'frame', frames);
	const dataset = parseChoice(search, 'dataset', datasetNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error) {
		const [problem] = [theme, frame, dataset].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'automation-sentence',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: datasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-automation-sentence');
	setUpLog();
	for (const element of ['fixture', 'ready', 'on', 'theme'].flatMap(examples)) {
		element.setOptions(options);
		element.setRules(rules);
	}
	for (const element of examples('fixture')) {
		element.setSentence(datasets[dataset]);
	}
	for (const element of ['ready', 'on', 'theme'].flatMap(examples)) {
		element.setSentence(ready);
	}
	for (const element of examples('labels')) {
		element.setOptions([
			{ id: 'invoice', kind: 'trigger', label: 'eine Rechnung eingeht', hint: 'Auslöser' },
			{ id: 'archive', kind: 'action', label: 'lege sie ab', hint: 'Aktion' },
			{ id: 'forward', kind: 'action', label: 'leite sie weiter', hint: 'Aktion' },
		]);
		element.setRules([
			{ kind: 'trigger', after: /\bwenn\s+$/i },
			{ kind: 'action', after: /,\s+$/ },
		]);
		element.setLabels({
			title: 'Neue Automatisierung',
			placeholder: 'Wenn etwas passiert, tu etwas …',
			field: 'Satz der Automatisierung',
			suggestions: 'Vorschläge',
			completeHint: 'Tab zum Vervollständigen',
			turnOn: 'Einschalten',
			on: 'An',
			off: 'Aus',
			switch: 'Automatisierung an',
			remove: 'Entfernen',
			trigger: 'Auslöser',
			filter: 'Filter',
			action: 'Aktion',
			channel: 'Kanal',
			schedule: 'Zeitplan',
			token: '{kind}: {label}. Ändern oder entfernen',
			changeKind: '{kind} ändern',
		});
	}
	document.body.dataset.ready = '';
}

void main();
