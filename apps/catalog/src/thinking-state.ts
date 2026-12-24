// The ThinkingState catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark,
// ?dataset=steps|reasoning|search|coding|repeated, ?frame=default|constrained
// and ?icon=default|custom.
//
// The element has no timeline of its own. The fixture is the host that follows
// upstream's: it sets `working` after 800ms, gives the first two rows at
// 1400ms, and gives every row and removes `working` at 3200ms. The element
// closes the trace itself, 2600ms after that.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/thinking-state';
import type { BuiThinkingState } from 'beautiful-ui-web-components/components/thinking-state';
import {
	type IconName,
	type ThinkingStateDataset,
	coding,
	customIconPath,
	iconNames,
	repeated,
	search,
	steps,
	thinkingStateDatasetNames,
	thinkingStateDatasets,
	timeline,
	unusualData,
} from '../../../tests/components/thinking-state/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

function examples(name: string): BuiThinkingState[] {
	return [...document.querySelectorAll<BuiThinkingState>(`bui-thinking-state[data-example="${name}"]`)];
}

/** Gives an instance a dataset's variant, query, labels and rows, as a trace that is over. */
function supply(element: BuiThinkingState, { variant, query, labels, rows }: ThinkingStateDataset): void {
	element.variant = variant;
	element.query = query ?? '';
	element.setLabels(labels);
	element.setRows(rows);
}

/** The host's own glyph for the header, in the `icon` slot. */
function customIcon(): SVGSVGElement {
	const namespace = 'http://www.w3.org/2000/svg';
	const icon = document.createElementNS(namespace, 'svg');
	const path = document.createElementNS(namespace, 'path');
	path.setAttribute('d', customIconPath);
	for (const [name, value] of Object.entries({
		'slot': 'icon',
		'width': '16',
		'height': '16',
		'viewBox': '0 0 24 24',
		'fill': 'none',
		'stroke': 'currentColor',
		'stroke-width': '2',
		'stroke-linecap': 'round',
		'stroke-linejoin': 'round',
		'aria-hidden': 'true',
	})) {
		icon.setAttribute(name, value);
	}
	icon.append(path);
	return icon;
}

/**
 * A host that follows upstream's timeline with a new element. Returns the
 * element and a function that stops the timers still pending.
 */
function startRun(dataset: ThinkingStateDataset, icon: IconName, record: (event: Event) => void): { element: BuiThinkingState; stop: () => void } {
	const element = document.createElement('bui-thinking-state');
	element.dataset.example = 'fixture';
	element.variant = dataset.variant;
	element.query = dataset.query ?? '';
	// The line below the sources arrives with the last of them.
	element.setLabels({ active: dataset.labels.active, done: dataset.labels.done });
	if (icon === 'custom') {
		element.append(customIcon());
	}
	element.addEventListener('settled', record);
	element.addEventListener('row-toggled', record);

	const timers = [
		window.setTimeout(() => {
			element.working = true;
		}, timeline.opens),
		window.setTimeout(() => {
			element.setRows(dataset.rows.slice(0, timeline.firstBatch));
		}, timeline.opens + timeline.firstRows),
		window.setTimeout(() => {
			element.setRows(dataset.rows);
			element.setLabels(dataset.labels);
			element.working = false;
		}, timeline.opens + timeline.firstRows + timeline.settles),
	];
	return { element, stop: () => timers.forEach((timer) => window.clearTimeout(timer)) };
}

function setUpFixture(placeholder: BuiThinkingState, dataset: ThinkingStateDataset, icon: IconName): void {
	const log = document.querySelector('[role="log"] ol');
	const record = (event: Event): void => {
		if (log && event instanceof CustomEvent) {
			const entry = document.createElement('li');
			entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
			log.append(entry);
		}
	};
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());

	// Each run is a new element, as each of upstream's is a new instance: a
	// choice the user made from the header belongs to the run it was made in.
	let run = startRun(dataset, icon, record);
	placeholder.replaceWith(run.element);
	document.querySelector('[data-action="replay"]')?.addEventListener('click', () => {
		run.stop();
		const next = startRun(dataset, icon, record);
		run.element.replaceWith(next.element);
		run = next;
	});
}

async function main(): Promise<void> {
	const query = window.location.search;
	const theme = parseChoice(query, 'theme', themes);
	const frame = parseChoice(query, 'frame', frames);
	const dataset = parseChoice(query, 'dataset', thinkingStateDatasetNames);
	const icon = parseChoice(query, 'icon', iconNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error || icon instanceof Error) {
		const [problem] = [theme, frame, dataset, icon].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'thinking-state',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: thinkingStateDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
			{ name: 'icon', label: 'Icon', choices: iconNames, value: icon },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-thinking-state');
	const [fixture] = examples('fixture');
	setUpFixture(fixture, thinkingStateDatasets[dataset], icon);

	for (const element of examples('settled')) {
		supply(element, steps);
	}
	for (const element of examples('working')) {
		supply(element, steps);
	}
	for (const element of examples('labels')) {
		supply(element, search);
		element.setLabels({ active: 'Looking it up', done: 'Looked it up', more: 'and 7 more sources', blankRowLabel: 'Unnamed source' });
	}
	for (const element of examples('tools')) {
		supply(element, { ...coding, rows: [...repeated.rows, ...unusualData.counts] });
	}
	for (const element of examples('unusual')) {
		supply(element, { ...search, rows: [...unusualData.unsafeSources, ...unusualData.blankSources] });
	}
	for (const element of examples('theme')) {
		supply(element, steps);
	}
	document.body.dataset.ready = '';
}

void main();
