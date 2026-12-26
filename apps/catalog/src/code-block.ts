// The CodeBlock catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark,
// ?dataset=demo|wrapping|unusual, ?variant=code|diff and
// ?frame=default|constrained.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/code-block';
import type { BuiCodeBlock } from 'beautiful-ui-web-components/components/code-block';
import {
	type CodeBlockDataset,
	codeBlockDatasetNames,
	codeBlockDatasets,
	codeBlockVariants,
	demo,
	unusual,
	wrapping,
} from '../../../tests/components/code-block/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

function examples(name: string): BuiCodeBlock[] {
	return [...document.querySelectorAll<BuiCodeBlock>(`bui-code-block[data-example="${name}"]`)];
}

function supply(name: string, { filename, lines, copyText, diff }: CodeBlockDataset): void {
	for (const element of examples(name)) {
		element.filename = filename;
		element.setLines(lines, copyText);
		element.setDiff(diff);
	}
}

function setUpLog(): void {
	const log = document.querySelector('[role="log"] ol');
	for (const element of examples('fixture')) {
		element.addEventListener('code-copied', (event) => {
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
	const dataset = parseChoice(search, 'dataset', codeBlockDatasetNames);
	const variant = parseChoice(search, 'variant', codeBlockVariants);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error || variant instanceof Error) {
		const [problem] = [theme, frame, dataset, variant].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'code-block',
		theme,
		options: [
			{ name: 'variant', label: 'Variant', choices: codeBlockVariants, value: variant },
			{ name: 'dataset', label: 'Dataset', choices: codeBlockDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-code-block');
	setUpLog();
	supply('fixture', codeBlockDatasets[dataset]);
	for (const element of examples('fixture')) {
		element.variant = variant;
	}
	supply('diff', demo);
	supply('wrapping', wrapping);
	supply('unusual', unusual);
	supply('theme', demo);
	supply('labels', demo);
	for (const element of examples('labels')) {
		element.setLabels({
			copy: 'Kopieren',
			copied: 'Kopiert',
			copyName: 'Kopieren: Quelltext',
			addedLine: 'Hinzugefügt',
			removedLine: 'Entfernt',
		});
	}
	document.body.dataset.ready = '';
}

void main();
