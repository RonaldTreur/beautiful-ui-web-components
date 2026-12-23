// The PromptBar catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark, ?dataset=demo,
// ?frame=default|constrained, ?variant=rounded|pill, ?tall=false|true and
// ?placeholder=default|custom.
//
// The element reads no files, connects nothing and hears nothing. The fixture
// is the host that does what upstream's demo does inside the component: it
// attaches the dataset's file names in turn, marks a source as connected when
// asked, and inserts the dataset's sentence after `dictationDelay`.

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
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

const svgNamespace = 'http://www.w3.org/2000/svg';

/**
 * The path of each source's icon, drawn at 15px with a 1.8 stroke. The first
 * four are upstream's own glyphs. Upstream draws the marks of three products
 * for the others. This page draws a neutral glyph for each (decision 0017):
 * Iconoir's nib, hashtag and mail (MIT, see THIRD_PARTY_NOTICES.md).
 */
const iconPaths: Record<string, readonly string[]> = {
	attach: ['m21.4 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48'],
	scoop: ['M4 20V10M10 20V4M16 20v-7M22 20H2'],
	flavors: ['M12 2 2 7l10 5 10-5-10-5z', 'M2 17l10 5 10-5M2 12l10 5 10-5'],
	web: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z'],
	figma: [
		'M17.6744 11.4075L15.7691 17.1233C15.7072 17.309 15.5586 17.4529 15.3709 17.5087L3.69348 20.9803C3.22819 21.1186 2.79978 20.676 2.95328 20.2155L6.74467 8.84131C6.79981 8.67588 6.92419 8.54263 7.08543 8.47624L12.472 6.25822C12.696 6.166 12.9535 6.21749 13.1248 6.38876L17.5294 10.7935C17.6901 10.9542 17.7463 11.1919 17.6744 11.4075Z',
		'M3.2959 20.6016L9.65986 14.2376',
		'M17.7917 11.0557L20.6202 8.22724C21.4012 7.44619 21.4012 6.17986 20.6202 5.39881L18.4989 3.27749C17.7178 2.49645 16.4515 2.49645 15.6704 3.27749L12.842 6.10592',
		'M11.7814 12.1163C11.1956 11.5305 10.2458 11.5305 9.66004 12.1163C9.07426 12.7021 9.07426 13.6519 9.66004 14.2376C10.2458 14.8234 11.1956 14.8234 11.7814 14.2376C12.3671 13.6519 12.3671 12.7021 11.7814 12.1163Z',
	],
	slack: ['M10 3L6 21', 'M20.5 16H2.5', 'M22 7H4', 'M18 3L14 21'],
	gmail: ['M7 9L12 12.5L17 9', 'M2 17V7C2 5.89543 2.89543 5 4 5H20C21.1046 5 22 5.89543 22 7V17C22 18.1046 21.1046 19 20 19H4C2.89543 19 2 18.1046 2 17Z'],
};

/** The icon every other source gets. */
const fallbackIcon: readonly string[] = ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z'];

function examples(name: string): BuiPromptBar[] {
	return [...document.querySelectorAll<BuiPromptBar>(`bui-prompt-bar[data-example="${name}"]`)];
}

/** Slots an icon for each source that has none yet: the host's part of a source row. */
function slotIcons(element: BuiPromptBar, sources: readonly PromptSource[]): void {
	for (const { key } of sources) {
		const slot = `source-icon-${key}`;
		if ([...element.children].some((child) => child.slot === slot)) {
			continue;
		}
		const icon = document.createElementNS(svgNamespace, 'svg');
		icon.setAttribute('slot', slot);
		icon.setAttribute('viewBox', '0 0 24 24');
		icon.setAttribute('aria-hidden', 'true');
		icon.classList.add('source-icon');
		for (const d of iconPaths[key] ?? fallbackIcon) {
			const path = document.createElementNS(svgNamespace, 'path');
			path.setAttribute('d', d);
			icon.append(path);
		}
		element.append(icon);
	}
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
 * the user asks for the connection, and inserts the dataset's sentence
 * `dictationDelay` after dictation starts, unless it is stopped first.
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
	const tall = parseChoice(query, 'tall', ['false', 'true']);
	const placeholder = parseChoice(query, 'placeholder', ['default', 'custom']);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error || variant instanceof Error || tall instanceof Error || placeholder instanceof Error) {
		const [problem] = [theme, frame, dataset, variant, tall, placeholder].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	document.documentElement.dataset.theme = theme;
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
