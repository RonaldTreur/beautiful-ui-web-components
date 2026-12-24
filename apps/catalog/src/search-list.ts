// The SearchList catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark, ?dataset=seven|empty|repeated
// and ?frame=default|constrained.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/search-list';
import type { BuiSearchList } from 'beautiful-ui-web-components/components/search-list';
import {
	type SearchListDataset,
	replacementItems,
	repeatedItems,
	searchListDatasetNames,
	searchListDatasets,
	sevenItems,
} from '../../../tests/components/search-list/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

/** How long the replacement demo waits after its button, so a reader can then focus a result or select text. */
const replaceDelay = 5000;

function examples(name: string): BuiSearchList[] {
	return [...document.querySelectorAll<BuiSearchList>(`bui-search-list[data-example="${name}"]`)];
}

function setUpFixture(fixture: BuiSearchList, { items, labels }: SearchListDataset): void {
	fixture.setLabels(labels);
	fixture.setItems(items);

	const log = document.querySelector('[role="log"] ol');
	const record = (event: Event): void => {
		if (log && event instanceof CustomEvent) {
			const entry = document.createElement('li');
			entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
			log.append(entry);
		}
	};
	fixture.addEventListener('result-selected', record);
	fixture.addEventListener('query-changed', record);
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());

	const status = document.querySelector('[data-replace-status]');
	let pending: number | undefined;
	for (const button of document.querySelectorAll<HTMLButtonElement>('[data-replace]')) {
		button.addEventListener('click', () => {
			const key = button.dataset.replace;
			const next = key && key in replacementItems ? replacementItems[key as keyof typeof replacementItems] : items;
			window.clearTimeout(pending);
			if (status) {
				status.textContent = `Replacing the items in ${replaceDelay / 1000} seconds. Focus a result or select text in the field now.`;
			}
			pending = window.setTimeout(() => {
				fixture.setItems(next);
				if (status) {
					status.textContent = `Replaced: ${button.textContent}.`;
				}
			}, replaceDelay);
		});
	}
}

async function main(): Promise<void> {
	const search = window.location.search;
	const theme = parseChoice(search, 'theme', themes);
	const frame = parseChoice(search, 'frame', frames);
	const dataset = parseChoice(search, 'dataset', searchListDatasetNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error) {
		const [problem] = [theme, frame, dataset].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'search-list',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: searchListDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-search-list');
	const [fixture] = examples('fixture');
	setUpFixture(fixture, searchListDatasets[dataset]);

	for (const element of examples('empty')) {
		element.setItems([]);
	}
	for (const element of examples('repeated')) {
		element.setItems(repeatedItems.items);
	}
	for (const element of examples('labels')) {
		element.setLabels({
			placeholder: 'Search tasks…',
			ariaLabel: 'Search tasks',
			emptyTitle: 'Nothing matches',
			emptyHint: 'Try a shorter word',
			clearLabel: 'Clear the task search',
			resultsLabel: 'Matching tasks',
		});
		element.setItems(['Plan the sprint', 'Review the draft', 'Plan the launch']);
	}
	for (const element of examples('theme')) {
		element.setItems(sevenItems.items.slice(0, 3));
	}
	document.body.dataset.ready = '';
}

void main();
