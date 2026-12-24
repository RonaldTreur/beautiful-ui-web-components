// The StreamingText catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark, ?dataset=demo|citations and
// ?frame=default|constrained.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/streaming-text';
import type { BuiStreamingText } from 'beautiful-ui-web-components/components/streaming-text';
import {
	type StreamingTextDataset,
	demo,
	streamingTextDatasetNames,
	streamingTextDatasets,
	unusualData,
	words,
} from '../../../tests/components/streaming-text/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

/** How often the chunked demo appends, and how many tokens at a time: faster than the 55ms reveal can show them. */
const chunkInterval = 120;
const chunkSize = 4;

function examples(name: string): BuiStreamingText[] {
	return [...document.querySelectorAll<BuiStreamingText>(`bui-streaming-text[data-example="${name}"]`)];
}

/** Gives an instance a dataset's data and starts its stream. */
function supply(element: BuiStreamingText, { tokens, sources, followUps, labels }: StreamingTextDataset): void {
	element.setLabels(labels);
	element.setSources(sources);
	element.setFollowUps(followUps);
	element.setContent(tokens);
}

function setUpFixture(fixture: BuiStreamingText, dataset: StreamingTextDataset): void {
	supply(fixture, dataset);

	const log = document.querySelector('[role="log"] ol');
	const record = (event: Event): void => {
		if (log && event instanceof CustomEvent) {
			const entry = document.createElement('li');
			entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
			log.append(entry);
		}
	};
	fixture.addEventListener('stream-finished', record);
	fixture.addEventListener('follow-up-selected', record);
	fixture.addEventListener('action-selected', record);
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());

	const status = document.querySelector('[data-host-status]');
	const say = (message: string): void => {
		if (status) {
			status.textContent = message;
		}
	};

	// A host that receives the text in chunks: `streaming` while they arrive,
	// each chunk appended, and `streaming` removed after the last.
	let chunkTimer: number | undefined;
	const stopChunks = (): void => {
		window.clearInterval(chunkTimer);
		chunkTimer = undefined;
	};
	document.querySelector('[data-action="replay"]')?.addEventListener('click', () => {
		stopChunks();
		fixture.streaming = false;
		fixture.setContent(dataset.tokens);
		say('Replaying the text from the first token.');
	});
	document.querySelector('[data-action="stream-chunks"]')?.addEventListener('click', () => {
		stopChunks();
		const tokens = [...dataset.tokens];
		fixture.streaming = true;
		fixture.setContent([]);
		say(`Streaming in chunks of ${chunkSize} tokens.`);
		chunkTimer = window.setInterval(() => {
			fixture.appendTokens(tokens.splice(0, chunkSize));
			if (tokens.length === 0) {
				stopChunks();
				fixture.streaming = false;
				say('The last chunk arrived. The stream finishes once it shows.');
			}
		}, chunkInterval);
	});
}

async function main(): Promise<void> {
	const search = window.location.search;
	const theme = parseChoice(search, 'theme', themes);
	const frame = parseChoice(search, 'frame', frames);
	const dataset = parseChoice(search, 'dataset', streamingTextDatasetNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error) {
		const [problem] = [theme, frame, dataset].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'streaming-text',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: streamingTextDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-streaming-text');
	const [fixture] = examples('fixture');
	setUpFixture(fixture, streamingTextDatasets[dataset]);

	for (const element of examples('labels')) {
		supply(element, demo);
		element.setLabels({
			sources: 'Where this comes from',
			followUps: 'Ask next',
			copyTextLabel: 'Copy the answer',
			retryLabel: 'Answer again',
			likeLabel: 'Helpful',
			dislikeLabel: 'Not helpful',
		});
	}
	for (const element of examples('unusual')) {
		element.setSources([...unusualData.unsafeSources, ...unusualData.blankSource]);
		element.setFollowUps(unusualData.followUps);
		element.setContent([
			...words('Only http: and https: sources are links'),
			{ text: '', cite: true, source: 3 },
			...words('and these have blank names'),
			{ text: '', cite: true, source: 4 },
			{ text: '', cite: true, source: 5 },
		]);
	}
	for (const element of examples('waiting')) {
		element.setSources(demo.sources);
		element.setFollowUps(demo.followUps);
		element.setContent(words('The rest of this answer has not arrived yet'));
	}
	for (const element of examples('theme')) {
		supply(element, { ...demo, tokens: demo.tokens.slice(0, 12) });
	}
	document.body.dataset.ready = '';
}

void main();
