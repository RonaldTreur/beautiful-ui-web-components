// The Flowchart catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark, ?dataset=demo|rows and
// ?frame=default|constrained.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/flowchart';
import type { BuiFlowchart } from 'beautiful-ui-web-components/components/flowchart';
import { type Flow, demo, flowchartDatasetNames, flowchartDatasets, rows } from '../../../tests/components/flowchart/dataset.ts';
import { slotIcons } from './flowchart-icons.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

function examples(name: string): BuiFlowchart[] {
	return [...document.querySelectorAll<BuiFlowchart>(`bui-flowchart[data-example="${name}"]`)];
}

function supply(name: string, flow: Flow): void {
	for (const element of examples(name)) {
		slotIcons(element, flow);
		element.setFlow(flow);
	}
}

function setUpLog(): void {
	const log = document.querySelector('[role="log"] ol');
	for (const element of examples('fixture')) {
		for (const type of ['step-selected', 'step-moved', 'condition-changed'] as const) {
			element.addEventListener(type, (event: CustomEvent<unknown>) => {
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
	const dataset = parseChoice(search, 'dataset', flowchartDatasetNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error) {
		const [problem] = [theme, frame, dataset].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'flowchart',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: flowchartDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-flowchart');
	setUpLog();
	supply('fixture', flowchartDatasets[dataset]);
	supply('selected', { ...demo, steps: demo.steps.map((step) => step.id === 'trigger' ? { ...step, dx: -40, dy: 10 } : step) });
	supply('rows', rows);
	supply('blank', { steps: [{ id: 'plain', row: 0, x: 0.5, width: 240, caption: 'No title, no pill and no hue' }], edges: [] });
	supply('labels', demo);
	for (const element of examples('labels')) {
		element.setLabels({ canvas: 'Ablauf', moveStep: '{title} verschieben. Pfeiltasten benutzen', menu: 'Auswahl', blankStep: 'Schritt ohne Titel' });
	}
	// The condition card is the first one, so its menus have no room inside the canvas.
	supply('stage', { steps: demo.steps.map((step) => ({ ...step, row: step.id === 'cond' ? 0 : 1 })), edges: [{ from: 'cond', to: 'trigger' }] });
	supply('theme', demo);
	document.body.dataset.ready = '';
}

void main();
