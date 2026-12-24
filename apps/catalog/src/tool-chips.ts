// The ToolChips catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark, ?dataset=run|repeated and
// ?frame=default|constrained.
//
// The element has no timeline of its own. The fixture is the host that follows
// upstream's: it gives one more step every 700ms, and the diffs 700ms after
// the last step.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/tool-chips';
import type { BuiToolChips } from 'beautiful-ui-web-components/components/tool-chips';
import {
	type ToolChipsDataset,
	repeated,
	run,
	stepInterval,
	toolChipsDatasetNames,
	toolChipsDatasets,
	unusualData,
} from '../../../tests/components/tool-chips/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

function examples(name: string): BuiToolChips[] {
	return [...document.querySelectorAll<BuiToolChips>(`bui-tool-chips[data-example="${name}"]`)];
}

/** Gives an instance a dataset's labels, steps and diffs, as a run that is over. */
function supply(element: BuiToolChips, { labels, steps, diffs }: ToolChipsDataset): void {
	element.setLabels(labels);
	element.setSteps(steps);
	element.setDiffs(diffs);
}

/**
 * A host that follows upstream's timeline with a new element. Returns the
 * element and a function that stops the timers still pending.
 */
function startRun(dataset: ToolChipsDataset, record: (event: Event) => void): { element: BuiToolChips; stop: () => void } {
	const element = document.createElement('bui-tool-chips');
	element.dataset.example = 'fixture';
	element.setLabels(dataset.labels);
	element.addEventListener('open-changed', record);
	element.addEventListener('row-toggled', record);
	element.addEventListener('more-requested', record);

	const timers = [
		...dataset.steps.map((_, index) => window.setTimeout(() => {
			element.setSteps(dataset.steps.slice(0, index + 1));
		}, (index + 1) * stepInterval)),
		window.setTimeout(() => {
			element.setDiffs(dataset.diffs);
		}, (dataset.steps.length + 1) * stepInterval),
	];
	return { element, stop: () => timers.forEach((timer) => window.clearTimeout(timer)) };
}

function setUpFixture(placeholder: BuiToolChips, dataset: ToolChipsDataset): void {
	const log = document.querySelector('[role="log"] ol');
	const record = (event: Event): void => {
		if (log && event instanceof CustomEvent) {
			const entry = document.createElement('li');
			entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
			log.append(entry);
		}
	};
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());

	// Each run is a new element, as each of upstream's is a new instance: the
	// rows the user opened belong to the run they were opened in.
	let current = startRun(dataset, record);
	placeholder.replaceWith(current.element);
	document.querySelector('[data-action="replay"]')?.addEventListener('click', () => {
		current.stop();
		const next = startRun(dataset, record);
		current.element.replaceWith(next.element);
		current = next;
	});
}

async function main(): Promise<void> {
	const query = window.location.search;
	const theme = parseChoice(query, 'theme', themes);
	const frame = parseChoice(query, 'frame', frames);
	const dataset = parseChoice(query, 'dataset', toolChipsDatasetNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error) {
		const [problem] = [theme, frame, dataset].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'tool-chips',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: toolChipsDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-tool-chips');
	const [fixture] = examples('fixture');
	setUpFixture(fixture, toolChipsDatasets[dataset]);

	for (const name of ['finished', 'stage', 'theme']) {
		for (const element of examples(name)) {
			supply(element, run);
		}
	}
	for (const element of examples('labels')) {
		supply(element, run);
		element.setLabels({
			header: 'Ran 4 tools',
			more: 'and 2 more files',
			diffLabel: 'Preview the changes to {file}',
			blankRowLabel: 'Unnamed tool call',
			blankFileLabel: 'a file without a name',
		});
	}
	for (const element of examples('steps-only')) {
		element.setSteps(run.steps);
	}
	for (const element of examples('repeated')) {
		supply(element, repeated);
	}
	for (const element of examples('unusual')) {
		element.setSteps(unusualData.steps);
		element.setDiffs(unusualData.diffs);
	}
	document.body.dataset.ready = '';
}

void main();
