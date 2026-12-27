// The ContextCards catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark, ?dataset=demo|tones|long,
// ?count=given|none and ?frame=default|constrained.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/context-cards';
import type { BuiContextCards } from 'beautiful-ui-web-components/components/context-cards';
import {
	type Chunk,
	type ContextCardsDataset,
	contextCardsDatasetNames,
	contextCardsDatasets,
	countOptions,
	demo,
	long,
	tones,
} from '../../../tests/components/context-cards/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

function supply(name: string, chunks: readonly Chunk[]): void {
	for (const element of document.querySelectorAll<BuiContextCards>(`bui-context-cards[data-example="${name}"]`)) {
		element.setChunks(chunks);
	}
}

function setUpFixture({ heading, count, chunks }: ContextCardsDataset, withCount: boolean): void {
	const fixture = document.querySelector<BuiContextCards>('bui-context-cards[data-example="fixture"]');
	if (!fixture) {
		return;
	}
	fixture.heading = heading;
	if (withCount) {
		fixture.count = count;
	}
	fixture.setChunks(chunks);

	let shown = chunks;
	document.querySelector('[data-action="add"]')?.addEventListener('click', () => {
		shown = [...shown, chunks[shown.length % chunks.length]];
		fixture.setChunks(shown);
	});
	document.querySelector('[data-action="replay"]')?.addEventListener('click', () => {
		const parent = fixture.parentElement;
		fixture.remove();
		parent?.append(fixture);
	});
}

async function main(): Promise<void> {
	const { search } = window.location;
	const theme = parseChoice(search, 'theme', themes);
	const frame = parseChoice(search, 'frame', frames);
	const dataset = parseChoice(search, 'dataset', contextCardsDatasetNames);
	const count = parseChoice(search, 'count', countOptions);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error || count instanceof Error) {
		const [problem] = [theme, frame, dataset, count].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'context-cards',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: contextCardsDatasetNames, value: dataset },
			{ name: 'count', label: 'Count', choices: countOptions, value: count },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-context-cards');
	setUpFixture(contextCardsDatasets[dataset], count === 'given');
	supply('tones', tones.chunks);
	supply('long', long.chunks);
	supply('count', demo.chunks);
	supply('theme', demo.chunks);
	document.body.dataset.ready = '';
}

void main();
