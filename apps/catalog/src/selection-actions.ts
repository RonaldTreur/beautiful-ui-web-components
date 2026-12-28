// The SelectionActions catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark, ?dataset=demo|long and
// ?frame=default|constrained.
//
// The element has no timeline of its own. This page is the fixture's host: it
// answers a request with upstream's timing, 700ms of thinking and then the
// rewrite, and it applies the rewrite the person keeps.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/selection-actions';
import type { BuiSelectionActions } from 'beautiful-ui-web-components/components/selection-actions';
import {
	type SelectionActionsDataset,
	demo,
	selectionActionsDatasetNames,
	selectionActionsDatasets,
	thinkingTime,
} from '../../../tests/components/selection-actions/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import { actionIcon } from './selection-actions-icons.ts';
import './catalog.css';

function examples(name: string): BuiSelectionActions[] {
	return [...document.querySelectorAll<BuiSelectionActions>(`bui-selection-actions[data-example="${name}"]`)];
}

function setUpLog(element: BuiSelectionActions): void {
	const log = document.querySelector('[role="log"] ol');
	for (const type of ['action-requested', 'rewrite-kept', 'rewrite-discarded'] as const) {
		element.addEventListener(type, (event) => {
			const entry = document.createElement('li');
			entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
			log?.append(entry);
		});
	}
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());
}

/** Gives the element the dataset's passage, actions and icons. */
function supply(element: BuiSelectionActions, { before, selected, after, primary, more }: SelectionActionsDataset): void {
	element.setPassage({ before, selected, after });
	element.setActions({ primary, more });
	element.append(...[...primary, ...more].map(actionIcon));
}

/** Answers the element's events as a host would. */
function serve(element: BuiSelectionActions, { before, after, rewrite, primary, more }: SelectionActionsDataset): void {
	let timer: number | undefined;
	element.addEventListener('action-requested', ({ detail: { id } }) => {
		// Upstream does nothing for an action without an `action`, such as Explain.
		if (id !== null && [...primary, ...more].find((action) => action.id === id)?.action === undefined) {
			return;
		}
		window.clearTimeout(timer);
		element.status = 'thinking';
		timer = window.setTimeout(() => {
			element.status = 'streaming';
			// The whole rewrite is here already, so it is complete. The element reveals it before it shows the result.
			element.setRewrite(rewrite);
			element.status = 'result';
		}, thinkingTime);
	});
	element.addEventListener('rewrite-kept', ({ detail: { text } }) => {
		element.setPassage({ before, selected: text, after });
		element.status = 'idle';
	});
	element.addEventListener('rewrite-discarded', () => {
		element.status = 'idle';
	});
}

/** One action and no more, for the examples in narrow columns. */
const small: SelectionActionsDataset = { ...demo, primary: demo.primary.slice(1), more: [] };

async function main(): Promise<void> {
	const search = window.location.search;
	const theme = parseChoice(search, 'theme', themes);
	const frame = parseChoice(search, 'frame', frames);
	const dataset = parseChoice(search, 'dataset', selectionActionsDatasetNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error) {
		const [problem] = [theme, frame, dataset].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'selection-actions',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: selectionActionsDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-selection-actions');
	for (const element of examples('fixture')) {
		supply(element, selectionActionsDatasets[dataset]);
		setUpLog(element);
		serve(element, selectionActionsDatasets[dataset]);
	}
	for (const element of examples('state')) {
		supply(element, small);
		element.setRewrite(element.status === 'streaming' ? demo.rewrite.slice(0, 48) : demo.rewrite);
	}
	for (const element of examples('theme')) {
		supply(element, small);
		serve(element, small);
	}
	for (const element of examples('labels')) {
		supply(element, small);
		element.setLabels({
			keep: 'Behalten',
			discard: 'Verwerfen',
			placeholder: 'Änderung beschreiben',
			retry: 'Noch einmal',
			showMore: 'Mehr Aktionen',
			showFewer: 'Weniger Aktionen',
			send: 'Anweisung senden',
			editing: 'Wird bearbeitet',
		});
		serve(element, small);
	}
	document.body.dataset.ready = '';
}

void main();
