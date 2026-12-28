// The PromptBar catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark, ?dataset=demo,
// ?frame=default|constrained, ?variant=rounded|pill, ?tall=false|true and
// ?placeholder=default|custom.
//
// The element reads no files, connects nothing and hears nothing. The fixture
// is the host that does what upstream's demo does inside the component: it
// attaches the dataset's file names in turn, marks a source as connected when
// asked, inserts the dataset's sentence after `dictationDelay`, and plays the
// sweep when the dataset's `sweepModel` is picked.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/prompt-bar';
import type { BuiPromptBar } from 'beautiful-ui-web-components/components/prompt-bar';
import {
	type PromptAttachment,
	type PromptBarDataset,
	type PromptSource,
	customPlaceholder,
	demo,
	dictationDelay,
	portData,
	promptBarDatasetNames,
	promptBarDatasets,
	promptBarVariants,
} from '../../../tests/components/prompt-bar/dataset.ts';
import '../../../tests/components/prompt-bar/stage.css';
import { setUpComponentPage } from './gallery/component-page.ts';
import { booleans, frames, parseChoice, showProblem, themes } from './page.ts';
import { slotIcons } from './prompt-bar-icons.ts';
import './catalog.css';

/** `custom` gives the fixture the dataset's own placeholder. */
const placeholders = ['default', 'custom'] as const;

function examples(name: string): BuiPromptBar[] {
	return [...document.querySelectorAll<BuiPromptBar>(`bui-prompt-bar[data-example="${name}"]`)];
}

/** Gives an instance a dataset: its sources with their icons, its commands, its models and the selected model. */
function supply(element: BuiPromptBar, { sources, commands, models, model }: PromptBarDataset): void {
	// The model first: the field is measured beside the model button when the models arrive.
	element.model = model;
	element.setSources(sources);
	slotIcons(element, sources);
	element.setCommands(commands);
	element.setModels(models);
}

/**
 * A host that does what upstream's demo does inside the component. It
 * attaches the dataset's file names in turn, marks a source connected when
 * the user asks for the connection, plays the sweep when the user picks the
 * dataset's `sweepModel`, and inserts the dataset's sentence `dictationDelay`
 * after dictation starts, unless it is stopped first.
 */
function actAsHost(element: BuiPromptBar, dataset: PromptBarDataset): void {
	let sources: readonly PromptSource[] = dataset.sources;
	let attachments: PromptAttachment[] = [];
	/** Counts the files ever attached, so each gets an id of its own. */
	let attached = 0;
	let dictation: number | undefined;
	element.addEventListener('attach-requested', () => {
		// Upstream names a file by how many chips show, so a removed name comes back.
		const name = dataset.files[attachments.length % dataset.files.length];
		attached += 1;
		attachments = [...attachments, { id: `file-${attached}`, name }];
		element.setAttachments(attachments);
	});
	element.addEventListener('attachment-removed', (event) => {
		attachments = attachments.filter(({ id }) => id !== event.detail.id);
	});
	element.addEventListener('prompt-sent', () => {
		attachments = [];
	});
	element.addEventListener('source-connect-requested', (event) => {
		sources = sources.map((source) => source.key === event.detail.key ? { ...source, connected: true } : source);
		element.setSources(sources);
	});
	element.addEventListener('model-selected', (event) => {
		if (event.detail.key === dataset.sweepModel) {
			element.playSweep();
		}
	});
	element.addEventListener('dictation-toggled', (event) => {
		window.clearTimeout(dictation);
		if (event.detail.listening) {
			dictation = window.setTimeout(() => {
				element.insertText(dataset.dictation);
				element.listening = false;
			}, dictationDelay);
		}
	});
}

function setUpFixture(element: BuiPromptBar, dataset: PromptBarDataset): void {
	const log = document.querySelector('[role="log"] ol');
	const record = (event: Event): void => {
		if (log && event instanceof CustomEvent) {
			const entry = document.createElement('li');
			entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
			log.append(entry);
		}
	};
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());
	for (const type of ['prompt-sent', 'model-selected', 'attach-requested', 'attachment-removed', 'source-connect-requested', 'dictation-toggled'] as const) {
		element.addEventListener(type, record);
	}
	supply(element, dataset);
	actAsHost(element, dataset);
}

async function main(): Promise<void> {
	const query = window.location.search;
	const theme = parseChoice(query, 'theme', themes);
	const frame = parseChoice(query, 'frame', frames);
	const dataset = parseChoice(query, 'dataset', promptBarDatasetNames);
	const variant = parseChoice(query, 'variant', promptBarVariants);
	const tall = parseChoice(query, 'tall', booleans);
	const placeholder = parseChoice(query, 'placeholder', placeholders);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error || variant instanceof Error || tall instanceof Error || placeholder instanceof Error) {
		const [problem] = [theme, frame, dataset, variant, tall, placeholder].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'prompt-bar',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: promptBarDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
			{ name: 'variant', label: 'Variant', choices: promptBarVariants, value: variant },
			{ name: 'tall', label: 'Tall', choices: booleans, value: tall },
			{ name: 'placeholder', label: 'Placeholder', choices: placeholders, value: placeholder },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-prompt-bar');
	const [fixture] = examples('fixture');
	fixture.variant = variant;
	fixture.tall = tall === 'true';
	if (placeholder === 'custom') {
		fixture.placeholder = customPlaceholder;
	}
	setUpFixture(fixture, promptBarDatasets[dataset]);

	for (const name of ['pill', 'tall', 'theme']) {
		for (const element of examples(name)) {
			supply(element, demo);
			actAsHost(element, demo);
		}
	}
	for (const element of examples('labels')) {
		const dataset: PromptBarDataset = { ...demo, sources: portData.otherSources, commands: portData.otherCommands, models: portData.otherModels, model: portData.otherModels[0].key };
		supply(element, dataset);
		actAsHost(element, dataset);
		element.setAttachments(portData.blankAttachments);
		element.setLabels({
			placeholder: 'Ask the shop',
			listening: 'Go ahead…',
			field: 'Question',
			add: 'Add a source',
			model: 'Model: {name}',
			startDictation: 'Speak',
			stopDictation: 'Stop speaking',
			send: 'Ask',
			removeAttachment: 'Take {name} away',
			connect: 'Link',
			connected: 'Linked',
			noMatches: 'Nothing called “{query}”',
			sourcesHint: 'Type to find a source',
			commandsHint: 'Type to find a command',
			blankAttachment: 'Unnamed file',
		});
	}
	// The example without data stays as the element is before a host calls anything.
	document.body.dataset.ready = '';
}

void main();
