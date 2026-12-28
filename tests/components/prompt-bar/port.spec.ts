// What only the port has: the host contract (the attributes, the methods and
// the events), its accessible names, its focus rules, stable nodes, cleanup on
// detaching, theming (THEME-01) and an automated accessibility check. They run
// on the catalog page in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiPromptBar } from '../../../packages/ui/src/components/prompt-bar/index.ts';
import { PromptBarDriver } from '../../drivers/prompt-bar.ts';
import { animationsDone } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { demo, portData } from './dataset.ts';
import {
	attachRequested,
	attachmentRemoved,
	dictationToggled,
	modelSelected,
	prompt01,
	prompt03,
	prompt05,
	prompt06,
	promptSent,
	sourceConnectRequested,
} from './expected.ts';

const themes = ['light', 'dark'] as const;

const eventTypes = ['prompt-sent', 'model-selected', 'attach-requested', 'attachment-removed', 'source-connect-requested', 'dictation-toggled'] as const;

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

/** What a listener the page adds sees of each event, read back later. */
interface Seen {
	type: string;
	detail: unknown;
	bubbles: boolean;
	composed: boolean;
	cancelable: boolean;
	/** What the element showed inside the listener: its attributes, its draft, its chips and whether it could send. */
	shown: { model: string | null; listening: boolean; draft: string; chips: number; sendDisabled: boolean };
}

/** Records every event of the element that reaches the document, with what the element showed at that moment. */
async function watchEvents(page: Page): Promise<() => Promise<Seen[]>> {
	await page.evaluate((types) => {
		const seen: unknown[] = [];
		(window as unknown as { seen: unknown[] }).seen = seen;
		for (const type of types) {
			document.addEventListener(type, (event) => {
				const element = event.composedPath().find((target) => target instanceof HTMLElement && target.localName === 'bui-prompt-bar') as HTMLElement;
				const detail: unknown = event instanceof CustomEvent ? event.detail : undefined;
				const root = element.shadowRoot;
				seen.push({
					type: event.type,
					detail: structuredClone(detail),
					bubbles: event.bubbles,
					composed: event.composed,
					cancelable: event.cancelable,
					shown: {
						model: element.getAttribute('model'),
						listening: element.hasAttribute('listening'),
						draft: root?.querySelector('textarea')?.value ?? '',
						chips: [...root?.querySelectorAll('button') ?? []].filter((button) => button.getAttribute('aria-label')?.startsWith('Remove ')).length,
						sendDisabled: [...root?.querySelectorAll('button') ?? []].some((button) => button.disabled),
					},
				});
				// A listener that writes to the detail changes nothing in the element.
				if (typeof detail === 'object' && detail !== null) {
					Object.assign(detail, { text: 'changed', key: 'changed', id: 'changed', model: 'changed', listening: 'changed' });
					if ('attachments' in detail && Array.isArray(detail.attachments)) {
						detail.attachments.push('changed');
					}
				}
			});
		}
	}, eventTypes);
	return () => page.evaluate(() => (window as unknown as { seen: Seen[] }).seen);
}

type Setter = 'setSources' | 'setCommands' | 'setModels' | 'setAttachments' | 'setLabels' | 'insertText';

/** The name of the error a method throws for `argument`, or null. */
async function thrown(element: Locator, setter: Setter, argument: unknown): Promise<string | null> {
	return element.evaluate((host: BuiPromptBar, { setter, argument }) => {
		try {
			(host[setter] as (value: unknown) => void)(argument);
			return null;
		} catch (error) {
			return error instanceof Error ? error.name : String(error);
		}
	}, { setter, argument });
}

async function call(element: Locator, setter: Setter, argument: unknown): Promise<void> {
	await element.evaluate((host: BuiPromptBar, { setter, argument }) => {
		(host[setter] as (value: unknown) => void)(argument);
	}, { setter, argument });
}

test.describe('bui-prompt-bar on the catalog page', () => {
	for (const theme of themes) {
		test(`an automated accessibility check passes in the ${theme} theme, at rest and with each menu, a chip and dictation`, async ({ page }) => {
			// The page's clock is real here: axe waits on timers of its own.
			const bar = await PromptBarDriver.open(page, 'catalog', { theme });
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);

			// The sources, with a row under the pointer and one connected.
			await bar.type('@');
			await bar.click(bar.source('gmail'));
			await bar.source('web').hover();
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);

			await bar.field.fill(`@${prompt03.noMatchQuery}`);
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);

			// The commands, a chip and a draft.
			await bar.field.fill('@add');
			await bar.press('Enter');
			await bar.type('Then /');
			await bar.press('ArrowDown');
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);

			await bar.press('Escape');
			await bar.click(bar.modelButton);
			await bar.model('sprinkles-5').hover();
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);

			await bar.press('Escape');
			await bar.click(bar.dictateButton);
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
		});
	}

	test('every control has an accessible name, and Tab goes through the composer in order', async ({ page }) => {
		const bar = await PromptBarDriver.openPaused(page, 'catalog');
		await bar.type('@add');
		await bar.press('Enter');
		await bar.type('x');
		await bar.click(bar.modelButton);
		for (const control of await page.getByRole('main').getByRole('button').all()) {
			await expect(control).toHaveAccessibleName(/\S/);
		}
		for (const field of await page.getByRole('main').getByRole('textbox').all()) {
			await expect(field).toHaveAccessibleName(/\S/);
		}
		await bar.press('Escape');
		expect(await bar.focusPlace()).toBe('button Choose model: Vanilla 1');

		await bar.removeButton(demo.files[0]).focus();
		for (const place of ['button Add attachments and sources', 'field', 'button Choose model: Vanilla 1', 'button Start dictation', 'button Send']) {
			await page.keyboard.press('Tab');
			expect(await bar.focusPlace()).toBe(place);
		}
		// The model button names the model it shows, and the selected model's row is the current one.
		await expect(bar.modelButton).toHaveAccessibleName(`Choose model: ${prompt01.model}`);
		await bar.click(bar.modelButton);
		await expect(bar.model(demo.model)).toHaveAttribute('aria-current', 'true');
		await expect(bar.model('sprinkles-5')).not.toHaveAttribute('aria-current');
		// A row's name keeps its texts apart.
		await expect(bar.model(demo.model)).toHaveAccessibleName('Vanilla 1 Basic');
	});

	test('the model menu takes focus, the arrow keys move through it, Enter selects and Escape returns focus to its button', async ({ page }) => {
		const bar = await PromptBarDriver.openPaused(page, 'catalog');
		await bar.modelButton.focus();
		await bar.press('Enter');
		expect(await bar.focusPlace()).toBe(prompt06.focusOpen.port);
		await bar.press('ArrowDown');
		expect(await bar.focusPlace()).toBe('button Freezer Burn 0.4 Stale');
		await bar.press('ArrowDown');
		expect(await bar.focusPlace()).toBe('button Sprinkles 5 Flagship');
		await bar.press('ArrowUp');
		expect(await bar.focusPlace()).toBe('button Freezer Burn 0.4 Stale');

		await bar.press('Escape');
		await bar.expectRows([]);
		expect(await bar.focusPlace()).toBe('button Choose model: Vanilla 1');
		await bar.expectEvents([]);

		// From the button, the down arrow goes to the first row and the up arrow to the last.
		await bar.press('Enter');
		await bar.modelButton.focus();
		await bar.press('ArrowUp');
		expect(await bar.focusPlace()).toBe('button Freezer Burn 0.4 Stale');
		await bar.press('Enter');
		await bar.expectRows([]);
		expect(await bar.focusPlace()).toBe('field');
		await expect(bar.element).toHaveAttribute('model', 'freezer-burn');
		await bar.expectEvents([modelSelected('freezer-burn')]);

		// The selected model again: the menu closes and nothing is reported.
		await bar.click(bar.modelButton);
		await bar.press('Enter');
		await bar.expectRows([]);
		await bar.expectEvents([modelSelected('freezer-burn')]);
	});

	test('setLabels() names every part, starts from the defaults each time and refuses what it does not know', async ({ page }) => {
		const bar = await PromptBarDriver.openPaused(page, 'catalog');
		const labels = region(page, 'Custom labels');
		const field = labels.getByRole('textbox', { name: 'Question', exact: true });
		await expect(field).toHaveAttribute('placeholder', 'Ask the shop');
		await expect(labels.getByRole('button', { name: 'Add a source', exact: true })).toBeVisible();
		await expect(labels.getByRole('button', { name: 'Model: Cone 2', exact: true })).toBeVisible();
		await expect(labels.getByRole('button', { name: 'Ask', exact: true })).toBeEnabled();
		// The first attachment's name shows nothing, so it takes the fallback label, in its remove button too.
		await expect(labels.getByText('Unnamed file', { exact: true })).toBeVisible();
		await expect(labels.getByRole('button', { name: 'Take Unnamed file away', exact: true })).toBeVisible();
		await expect(labels.getByRole('button', { name: 'Take pos-export.csv away', exact: true })).toBeVisible();

		await field.focus();
		await page.keyboard.type('@');
		await expect(labels.getByText('Type to find a source', { exact: true })).toBeVisible();
		await expect(labels.getByRole('button').filter({ hasText: 'Read the books' })).toContainText('Linked');
		await expect(labels.getByRole('button').filter({ hasText: 'Read supplier mail' })).toContainText('Link');
		await page.keyboard.type('zz');
		await expect(labels.getByText('Nothing called “zz”', { exact: true })).toBeVisible();
		await field.fill('/');
		await expect(labels.getByText('Type to find a command', { exact: true })).toBeVisible();
		await field.fill('');

		await labels.getByRole('button', { name: 'Speak', exact: true }).click();
		await expect(labels.getByRole('button', { name: 'Stop speaking', exact: true })).toHaveAttribute('aria-pressed', 'true');
		await expect(field).toHaveAttribute('placeholder', 'Go ahead…');

		// The `placeholder` attribute wins over the label, and a call without a label reverts it to its default.
		await bar.element.evaluate((element: BuiPromptBar) => {
			element.setLabels({ send: 'Go', placeholder: 'From the label' });
		});
		await expect(bar.scope.getByRole('button', { name: 'Go', exact: true })).toBeDisabled();
		await expect(bar.field).toHaveAttribute('placeholder', 'From the label');
		await bar.setPlaceholder('From the attribute');
		await expect(bar.field).toHaveAttribute('placeholder', 'From the attribute');
		await bar.setPlaceholder(null);
		await call(bar.element, 'setLabels', {});
		await expect(bar.sendButton).toBeDisabled();
		await expect(bar.field).toHaveAttribute('placeholder', prompt01.placeholder);

		for (const refused of [null, [], 'Send', { title: 'Bar' }, { send: 4 }, { send: ' ' }, { model: '' }]) {
			expect(await thrown(bar.element, 'setLabels', refused), JSON.stringify(refused)).toBe('TypeError');
		}
		await expect(bar.sendButton).toBeDisabled();
	});

	test('without data the element shows its controls with the default labels, no model button, and sends without a model', async ({ page }) => {
		await PromptBarDriver.openPaused(page, 'catalog');
		const empty = region(page, 'Without data');
		const field = empty.getByRole('textbox', { name: 'Prompt', exact: true });
		await expect(field).toHaveAttribute('placeholder', prompt01.placeholder);
		await expect(empty.getByRole('button', { name: 'Add attachments and sources', exact: true })).toBeVisible();
		await expect(empty.getByRole('button', { name: 'Start dictation', exact: true })).toBeVisible();
		await expect(empty.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
		await expect(empty.getByRole('button', { name: /^Choose model/ })).toHaveCount(0);

		await field.focus();
		await page.keyboard.type('@');
		await expect(empty.getByText('No matches for “”', { exact: true })).toBeVisible();
		await expect(empty.getByText(prompt03.hint, { exact: true })).toBeVisible();
		// Enter has no row to pick, so it sends the draft.
		await empty.locator('bui-prompt-bar').evaluate((element) => {
			element.addEventListener('prompt-sent', (event) => {
				document.body.dataset.sent = JSON.stringify((event as CustomEvent<unknown>).detail);
			});
		});
		await page.keyboard.press('Enter');
		await expect(page.locator('body')).toHaveAttribute('data-sent', JSON.stringify({ text: '@', attachments: [], model: null }));
		await expect(field).toHaveValue('');
	});

	test('the setters refuse input of the wrong shape with a TypeError and keep what they had', async ({ page }) => {
		const bar = await PromptBarDriver.openPaused(page, 'catalog');
		const source = { key: 'a', name: 'Orders', desc: 'Open orders' };
		const refusedSources: unknown[] = [
			null, 'orders', [null], ['orders'],
			[{ ...source, key: '' }], [{ ...source, key: 4 }], [source, { ...source }],
			[{ ...source, name: ' ' }], [{ ...source, name: 4 }], [{ key: 'a', name: 'Orders' }],
			[{ ...source, attach: 'yes' }], [{ ...source, connect: 1 }], [{ ...source, connected: 'no' }],
		];
		for (const refused of refusedSources) {
			expect(await thrown(bar.element, 'setSources', refused), JSON.stringify(refused)).toBe('TypeError');
		}
		const command = { key: 'a', name: '/count', desc: 'Count again' };
		for (const refused of [null, [{ ...command, key: '' }], [command, command], [{ ...command, name: '' }], [{ ...command, desc: 4 }]]) {
			expect(await thrown(bar.element, 'setCommands', refused), JSON.stringify(refused)).toBe('TypeError');
		}
		const model = { key: 'a', name: 'Cone', tag: 'Fast' };
		for (const refused of [null, [{ ...model, key: '' }], [model, model], [{ ...model, name: '\n' }], [{ key: 'a', name: 'Cone' }]]) {
			expect(await thrown(bar.element, 'setModels', refused), JSON.stringify(refused)).toBe('TypeError');
		}
		const file = { id: 'a', name: 'chart.png' };
		for (const refused of [null, [{ ...file, id: '' }], [file, file], [{ id: 'a' }], [{ id: 4, name: 'chart.png' }]]) {
			expect(await thrown(bar.element, 'setAttachments', refused), JSON.stringify(refused)).toBe('TypeError');
		}
		expect(await thrown(bar.element, 'insertText', 4)).toBe('TypeError');

		// Nothing changed.
		await bar.type('@');
		await bar.expectRows(prompt03.all);
		await bar.field.fill('/');
		await bar.expectRows(prompt05.all);
		await bar.field.fill('');
		await bar.click(bar.modelButton);
		await bar.expectRows(prompt06.all);
		await bar.expectChips([]);

		// An attachment whose name shows nothing is data: it is kept, under the fallback name.
		expect(await thrown(bar.element, 'setAttachments', portData.blankAttachments)).toBeNull();
		await bar.expectChips(['Untitled file', 'pos-export.csv']);
		await expect(bar.scope.getByText('Untitled file', { exact: true })).toBeVisible();
	});

	test('the element keeps copies: changing a list after supplying it changes nothing', async ({ page }) => {
		const bar = await PromptBarDriver.openPaused(page, 'catalog');
		await bar.element.evaluate((element: BuiPromptBar) => {
			const sources = [{ key: 'a', name: 'Orders', desc: 'Open orders' }];
			const commands = [{ key: 'a', name: '/count', desc: 'Count again' }];
			const models = [{ key: 'a', name: 'Cone', tag: 'Fast' }];
			const files = [{ id: 'a', name: 'chart.png' }];
			element.setSources(sources);
			element.setCommands(commands);
			element.setModels(models);
			element.setAttachments(files);
			sources[0].name = 'Changed';
			sources.push({ key: 'b', name: 'More', desc: 'More' });
			commands[0].name = '/changed';
			models[0].name = 'Changed';
			files[0].name = 'changed.png';
			files.length = 0;
		});
		await bar.expectChips(['chart.png']);
		await expect(bar.scope.getByRole('button', { name: 'Choose model: Cone', exact: true })).toBeVisible();
		await bar.type('@');
		await expect(bar.row('Open orders')).toContainText('Orders');
		await expect(bar.scope.getByText('More', { exact: true })).toHaveCount(0);
		await bar.field.fill('/');
		await expect(bar.row('Count again')).toContainText('/count');
	});

	test('texts are shown as text, never as markup', async ({ page }) => {
		const bar = await PromptBarDriver.openPaused(page, 'catalog');
		const markup = '<img src=x onerror="document.body.dataset.injected=1"><b>bold</b>';
		await bar.element.evaluate((element: BuiPromptBar, markup) => {
			element.setSources([{ key: 'a', name: markup, desc: markup }]);
			element.setCommands([{ key: 'a', name: markup, desc: markup }]);
			element.setModels([{ key: 'a', name: markup, tag: markup }]);
			element.setAttachments([{ id: 'a', name: markup }]);
			element.setLabels({ sourcesHint: markup, noMatches: `${markup}{query}`, placeholder: markup });
		}, markup);
		await bar.click(bar.addButton);
		await expect(bar.scope.getByText(markup, { exact: true }).first()).toBeVisible();
		await expect(bar.scope.getByRole('img')).toHaveCount(0);
		await expect(bar.field).toHaveAttribute('placeholder', markup);
		await expect(page.locator('body')).not.toHaveAttribute('data-injected');
	});

	test('data and attributes given before the element connects show when it does', async ({ page }) => {
		await PromptBarDriver.openPaused(page, 'catalog');
		const created = region(page, 'Without data');
		await created.evaluate((section, { sources, commands, models, files }) => {
			const element = document.createElement('bui-prompt-bar');
			element.setSources(sources);
			element.setCommands(commands);
			element.setModels(models);
			element.setAttachments(files);
			element.setLabels({ send: 'Ask' });
			element.insertText('Typed before');
			element.model = 'sundae-9';
			element.variant = 'pill';
			element.tall = true;
			element.placeholder = 'Ask away';
			section.querySelector('bui-prompt-bar')?.replaceWith(element);
		}, { sources: portData.otherSources, commands: portData.otherCommands, models: portData.otherModels, files: portData.blankAttachments });
		const field = created.getByRole('textbox', { name: 'Prompt', exact: true });
		await expect(field).toHaveValue('Typed before');
		await expect(field).toHaveAttribute('placeholder', 'Ask away');
		await expect(created.getByRole('button', { name: 'Ask', exact: true })).toBeEnabled();
		await expect(created.getByRole('button', { name: 'Choose model: Sundae 9 Extended', exact: true })).toBeVisible();
		await expect(created.getByRole('button', { name: 'Remove Untitled file', exact: true })).toBeVisible();
		await expect(created.getByRole('button', { name: 'Remove pos-export.csv', exact: true })).toBeVisible();
		expect((await field.boundingBox())?.height).toBe(68);
		await field.fill('@');
		await expect(created.getByRole('button').filter({ hasText: 'Open and past orders' })).toBeVisible();
	});

	test('each event fires once per action, after the element shows the change, and its detail is a snapshot', async ({ page }) => {
		const bar = await PromptBarDriver.openPaused(page, 'catalog');
		const seen = await watchEvents(page);

		await bar.click(bar.modelButton);
		await bar.click(bar.model('freezer-burn'));
		await bar.type('@add');
		await bar.press('Enter');
		await bar.type('@gmai');
		await bar.press('Enter');
		await bar.field.fill('  See this ');
		await bar.click(bar.dictateButton);
		await bar.click(bar.dictateButton);
		await bar.click(bar.removeButton(demo.files[0]));
		await bar.click(bar.addButton);
		await bar.click(bar.source('attach'));
		await bar.click(bar.sendButton);

		const common = { bubbles: true, composed: true, cancelable: false };
		const shown = { model: 'freezer-burn', listening: false, draft: '', chips: 0, sendDisabled: true };
		expect(await seen()).toEqual([
			{ type: 'model-selected', detail: { key: 'freezer-burn' }, ...common, shown },
			// The typed word is gone by the time the host is asked. The catalog's host, which heard the event first, has added the chip.
			{ type: 'attach-requested', detail: null, ...common, shown: { ...shown, chips: 1, sendDisabled: false } },
			{ type: 'source-connect-requested', detail: { key: 'gmail' }, ...common, shown: { ...shown, draft: '@gmai', chips: 1, sendDisabled: false } },
			{ type: 'dictation-toggled', detail: { listening: true }, ...common, shown: { ...shown, listening: true, draft: '  See this ', chips: 1, sendDisabled: false } },
			{ type: 'dictation-toggled', detail: { listening: false }, ...common, shown: { ...shown, draft: '  See this ', chips: 1, sendDisabled: false } },
			{ type: 'attachment-removed', detail: { id: 'file-1' }, ...common, shown: { ...shown, draft: '  See this ', sendDisabled: false } },
			{ type: 'attach-requested', detail: null, ...common, shown: { ...shown, draft: '  See this ', chips: 1, sendDisabled: false } },
			{ type: 'prompt-sent', detail: { text: 'See this', attachments: ['file-2'], model: 'freezer-burn' }, ...common, shown },
		]);
		// The catalog's own listener ran after one that wrote to the detail, and logged what the element sent.
		await bar.expectEvents([
			modelSelected('freezer-burn'),
			attachRequested,
			sourceConnectRequested('gmail'),
			dictationToggled(true),
			dictationToggled(false),
			attachmentRemoved('file-1'),
			attachRequested,
			promptSent('See this', ['file-2'], 'freezer-burn'),
		]);
		await expect(bar.element).toHaveAttribute('model', 'freezer-burn');
		expect(await bar.focusPlace()).toBe('field');
	});

	test('the host sets the model and the listening state through attributes, and insertText() adds to the draft; none fires an event', async ({ page }) => {
		const bar = await PromptBarDriver.openPaused(page, 'catalog');
		await bar.element.evaluate((element: BuiPromptBar) => {
			element.model = 'sprinkles-5';
		});
		expect(await bar.shownModel()).toBe('Sprinkles 5');
		await expect(bar.modelButton).toHaveAccessibleName('Choose model: Sprinkles 5');
		// A key no model has, and no key at all: the first model.
		await bar.element.evaluate((element) => element.setAttribute('model', 'none'));
		expect(await bar.shownModel()).toBe('Sprinkles 5');
		await bar.element.evaluate((element) => element.setAttribute('model', 'vanilla-1'));
		expect(await bar.shownModel()).toBe('Vanilla 1');
		await bar.element.evaluate((element) => element.removeAttribute('model'));
		expect(await bar.shownModel()).toBe('Sprinkles 5');
		await bar.type('x');
		await bar.press('Enter');
		await bar.expectEvents([promptSent('x', [], 'sprinkles-5')]);
		await bar.clearEvents();

		await bar.element.evaluate((element: BuiPromptBar) => {
			element.listening = true;
		});
		await expect(bar.dictateButton).toHaveAttribute('aria-pressed', 'true');
		await expect(bar.field).toHaveAttribute('placeholder', 'Listening…');

		// insertText() leaves `listening` alone, and moves focus to the field, as upstream does when its sentence lands.
		await page.getByRole('button', { name: 'Clear the log' }).focus();
		await call(bar.element, 'insertText', 'First');
		await expect(bar.field).toHaveValue('First');
		expect(await bar.focusPlace()).toBe('field');
		await expect(bar.dictateButton).toHaveAttribute('aria-pressed', 'true');
		await expect(bar.sendButton).toBeEnabled();

		await bar.dictateButton.focus();
		await bar.field.evaluate((field: HTMLTextAreaElement) => {
			field.value = 'First  \n';
		});
		await call(bar.element, 'insertText', 'second @fla');
		await expect(bar.field).toHaveValue('First second @fla');
		expect(await bar.focusPlace()).toBe('field');
		// The inserted text ends in a word that opens the sources.
		await bar.expectRows(['Flavor records']);
		await bar.element.evaluate((element: BuiPromptBar) => {
			element.listening = false;
		});
		await expect(bar.dictateButton).toHaveAttribute('aria-pressed', 'false');
		await bar.expectEvents([]);
	});

	test('the draft, the caret, focus and the open menu survive every setter, and each row keeps its node', async ({ page }) => {
		const bar = await PromptBarDriver.openPaused(page, 'catalog');
		await bar.type('Compare @a with');
		// The caret goes back into the draft. The menu needs the word at the end, so the draft is completed first.
		await bar.field.fill('Compare @fl');
		await bar.field.evaluate((field: HTMLTextAreaElement) => field.setSelectionRange(3, 6));
		await bar.expectRows(['Flavor records']);
		const state = await bar.fieldState();
		await mark(bar.field, 'field');
		await mark(bar.source('flavors'), 'flavors');
		await bar.press('ArrowDown');

		const [attach, scoop, flavors, ...others] = demo.sources;
		await call(bar.element, 'setSources', [{ key: 'floats', name: 'Floats', desc: 'Root beer and cola' }, flavors, { ...scoop, name: 'Flavor data' }, ...others, attach]);
		await call(bar.element, 'setCommands', portData.otherCommands);
		await call(bar.element, 'setModels', [...portData.otherModels, demo.models[1]]);
		await call(bar.element, 'setAttachments', [{ id: 'a', name: 'chart.png' }]);
		await call(bar.element, 'setLabels', { send: 'Ask' });

		expect(await bar.fieldState()).toEqual(state);
		expect(await bar.focusPlace()).toBe('field');
		await expect(bar.field).toHaveAttribute('data-test-mark', 'field');
		// The menu is still open, on the new list in its new order, and the kept row is the same node.
		await expect.poll(() => bar.scope.getByRole('button').filter({ hasText: /Root beer|26 makers|Sales & churn/ }).allTextContents().then((texts) => texts.map((text) => text.replace(/\s+/g, ' ').trim())))
			.toEqual(['Floats Root beer and cola', 'Flavor records 26 makers, tags, links', 'Flavor data Sales & churn metrics']);
		await expect(bar.row('26 makers, tags, links')).toHaveAttribute('data-test-mark', 'flavors');
		await bar.expectChips(['chart.png']);
		expect(await bar.shownModel()).toBe('Vanilla 1');
		await bar.expectEvents([]);

		// The commands arrived while their menu was closed. Their filter ignores case and a missing slash.
		await bar.field.fill('/f');
		await expect.poll(() => bar.scope.getByRole('button').filter({ hasText: /Next week|Count the freezer/ }).filter({ visible: true }).count()).toBe(1);
		await bar.press('Enter');
		await expect(bar.field).toHaveValue('/Forecast ');
		await bar.field.fill('/RE');
		await bar.press('Enter');
		await expect(bar.field).toHaveValue('recount ');
	});

	test('chips keep their nodes through new lists, and only a new chip pops in', async ({ page }) => {
		const bar = await PromptBarDriver.open(page, 'catalog');
		await call(bar.element, 'setAttachments', [{ id: 'a', name: 'one.png' }, { id: 'b', name: 'two.png' }]);
		await animationsDone(page);
		await mark(bar.removeButton('one.png'), 'a');
		await mark(bar.removeButton('two.png'), 'b');
		await bar.removeButton('two.png').focus();

		// Reordered, renamed and joined by a new one: the kept chips are the same nodes, and focus stays.
		const started = await bar.element.evaluate((element: BuiPromptBar) => {
			const before = new Set(element.shadowRoot?.getAnimations());
			element.setAttachments([{ id: 'c', name: 'three.png' }, { id: 'b', name: 'two.pdf' }, { id: 'a', name: 'one.png' }]);
			return (element.shadowRoot?.getAnimations() ?? []).filter((animation) => !before.has(animation)).length;
		});
		expect(started).toBe(1);
		await bar.expectChips(['three.png', 'two.pdf', 'one.png']);
		await expect(bar.removeButton('two.pdf')).toHaveAttribute('data-test-mark', 'b');
		await expect(bar.removeButton('one.png')).toHaveAttribute('data-test-mark', 'a');
		expect(await bar.focusPlace()).toBe('button Remove two.pdf');

		// The focused chip goes: focus moves to the field, not to the page.
		await call(bar.element, 'setAttachments', [{ id: 'a', name: 'one.png' }]);
		expect(await bar.focusPlace()).toBe('field');
		// A key on a chip's remove button removes it, and focus is in the field.
		await bar.removeButton('one.png').focus();
		await bar.press('Enter');
		await bar.expectChips([]);
		expect(await bar.focusPlace()).toBe('field');
		await bar.expectEvents([attachmentRemoved('a')]);
	});

	test('the model menu stays open through new models; when the focused model goes, focus moves to the field', async ({ page }) => {
		const bar = await PromptBarDriver.openPaused(page, 'catalog');
		await bar.click(bar.modelButton);
		await bar.press('ArrowDown');
		expect(await bar.focusPlace()).toBe('button Freezer Burn 0.4 Stale');
		await mark(bar.model('freezer-burn'), 'freezer');

		const [sprinkles, vanilla, freezer] = demo.models;
		await call(bar.element, 'setModels', [{ ...freezer, tag: 'Old' }, sprinkles, vanilla]);
		await expect(bar.modelButton).toHaveAttribute('aria-expanded', 'true');
		expect(await bar.focusPlace()).toBe('button Freezer Burn 0.4 Old');
		await expect(bar.row('Old')).toHaveAttribute('data-test-mark', 'freezer');

		await call(bar.element, 'setModels', [sprinkles, vanilla]);
		expect(await bar.focusPlace()).toBe('field');
		await expect(bar.modelButton).toHaveAttribute('aria-expanded', 'true');
		// The selected model goes too: the first one takes its place, and nothing is reported.
		await call(bar.element, 'setModels', [sprinkles]);
		expect(await bar.shownModel()).toBe('Sprinkles 5');
		// Without models the button and its menu go.
		await call(bar.element, 'setModels', []);
		await expect(bar.scope.getByRole('button', { name: /^Choose model/ })).toHaveCount(0);
		await bar.expectRows([]);
		await bar.expectEvents([]);
	});

	test('a key that an input method uses to compose text picks no row', async ({ page }) => {
		const bar = await PromptBarDriver.openPaused(page, 'catalog');
		const compose = (key: string) => bar.field.evaluate((field, key) => {
			field.dispatchEvent(new KeyboardEvent('keydown', { key, isComposing: true, bubbles: true, composed: true, cancelable: true }));
		}, key);
		await bar.type('@');
		await compose('ArrowDown');
		await compose('Enter');
		await expect(bar.field).toHaveValue('@');
		await bar.expectRows(prompt03.all);
		await bar.expectEvents([]);
	});

	test('a source\'s icon is the host\'s, shown in its row through the slot of its key', async ({ page }) => {
		const bar = await PromptBarDriver.openPaused(page, 'catalog');
		await bar.type('@');
		// The menu has popped in to its full size.
		await animationsDone(page, { frames: false });
		const row = await bar.source('scoop').boundingBox();
		const icon = await bar.element.locator('[slot="source-icon-scoop"]').boundingBox();
		if (!row || !icon) {
			throw new Error('The row or its icon has no box.');
		}
		expect(icon.width).toBe(15);
		expect(icon.x).toBeGreaterThan(row.x);
		expect(icon.x + icon.width).toBeLessThan(row.x + 40);
		expect(icon.y).toBeGreaterThan(row.y);
		expect(icon.y + icon.height).toBeLessThan(row.y + row.height);
		// The host replaces the icon while the menu is open: the new one shows in the same row.
		await bar.element.evaluate((element) => {
			element.querySelector('[slot="source-icon-scoop"]')?.remove();
			const replacement = document.createElement('span');
			replacement.slot = 'source-icon-scoop';
			replacement.dataset.replacement = '';
			replacement.style.cssText = 'display: block; width: 12px; height: 12px;';
			element.append(replacement);
		});
		await expect(bar.element.locator('[slot="source-icon-scoop"]')).toHaveCount(1);
		const replaced = await bar.element.locator('[data-replacement]').boundingBox();
		if (!replaced) {
			throw new Error('The replacement icon has no box.');
		}
		expect(replaced.width).toBe(12);
		expect(replaced.x).toBeGreaterThan(row.x);
		expect(replaced.x + replaced.width).toBeLessThan(row.x + 40);
		expect(replaced.y).toBeGreaterThan(row.y);
		expect(replaced.y + replaced.height).toBeLessThan(row.y + row.height);
		await bar.expectRows(demo.sources.map(({ name }) => name));
		await bar.click(bar.source('scoop'));
		await expect(bar.field).toHaveValue('@Scoop Data ');
		// At rest the element has no canvas. sweep.spec.ts covers the one it has during a sweep.
		expect(await bar.element.evaluate((element) => element.shadowRoot?.querySelector('canvas') ?? null)).toBeNull();
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await PromptBarDriver.openPaused(page, 'catalog', { theme });
			await page.mouse.move(0, 0);
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), surface: themeValue('--theme-bui-surface-card', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', surface: 'var(--global-bui-color-gray-209)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', surface: 'var(--global-bui-color-green-958)' },
			};
			const controls: string[] = [];
			for (const [name, { text, surface }] of Object.entries(instances)) {
				const container = region(page, name);
				const [color, background] = await computeIn(page, [{ property: 'color', value: text }, { property: 'background-color', value: surface }]);
				const field = container.getByRole('textbox', { name: 'Prompt', exact: true });
				await expect(field, `${name}: text`).toHaveCSS('color', color);
				// The styled host's own font family and size do not reach inside.
				await expect(field).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(field).toHaveCSS('font-size', '13px');
				// With a draft the send button is drawn in the text color, with the card surface's color as its ink.
				await field.fill('x');
				const send = container.getByRole('button', { name: 'Send', exact: true });
				await expect(send, `${name}: surface`).toHaveCSS('color', background);
				await expect(send).toHaveCSS('background-color', color);

				const control = container.getByRole('button', { name: 'Surrounding control' });
				controls.push(await control.evaluate((element) => {
					const style = getComputedStyle(element);
					return [style.backgroundColor, style.color, style.fontFamily, style.fontStyle].join(' | ');
				}));
			}
			expect(new Set(controls).size).toBe(1);
		});
	}
});

test.describe('bui-prompt-bar on detaching', () => {
	test.beforeEach(async ({ page }) => {
		await trackPending(page);
	});

	test('detaching leaves no timer, frame, observer or listener; reconnecting keeps the draft, with one event per action', async ({ page }) => {
		const bar = await PromptBarDriver.open(page, 'catalog');
		// Only the fixture: the page's other instances go, so what is left is this one's.
		await page.evaluate(() => {
			for (const other of document.querySelectorAll('bui-prompt-bar:not([data-example="fixture"])')) {
				other.remove();
			}
		});
		await bar.type('Which flavor');
		// The plus button's menu is open, so the document is listened to for a press outside.
		await bar.click(bar.addButton);
		await animationsDone(page);
		const connected = await pending(page);
		expect(connected).toMatchObject({ timeouts: 0, intervals: 0, observed: 0 });
		expect(connected.listeners).toBeGreaterThan(0);

		const detached = await bar.element.evaluate((element) => {
			const parent = element.parentElement;
			const added: string[] = [];
			const removed: string[] = [];
			const { addEventListener, removeEventListener } = document;
			document.addEventListener = function (this: Document, type: string, ...rest: unknown[]) {
				added.push(type);
				return Reflect.apply(addEventListener, this, [type, ...rest]);
			} as typeof document.addEventListener;
			document.removeEventListener = function (this: Document, type: string, ...rest: unknown[]) {
				removed.push(type);
				return Reflect.apply(removeEventListener, this, [type, ...rest]);
			} as typeof document.removeEventListener;
			element.remove();
			(window as unknown as { detached: { parent: HTMLElement | null; element: Element } }).detached = { parent, element };
			return { pending: window.pendingWork?.(), added, removed };
		});
		expect(detached.pending).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });
		// The element stopped listening to the document as it left.
		expect(detached).toMatchObject({ added: [], removed: ['pointerdown'] });

		// Data given while detached shows on reconnecting.
		await page.evaluate((models) => {
			const { parent, element } = (window as unknown as { detached: { parent: HTMLElement; element: BuiPromptBar } }).detached;
			element.setModels(models);
			element.setAttachments([{ id: 'kept', name: 'kept.png' }]);
			parent.append(element);
		}, portData.otherModels);
		// The base class also listens to each slot that is there as the element connects: one for each source row by now.
		const reconnected = await pending(page);
		expect(reconnected).toMatchObject({ timeouts: 0, intervals: 0, observed: 0, listeners: connected.listeners + demo.sources.length });
		// Reconnected again: the same listeners, once each.
		await page.evaluate(() => {
			const { parent, element } = (window as unknown as { detached: { parent: HTMLElement; element: BuiPromptBar } }).detached;
			element.remove();
			parent.append(element);
		});
		expect(await pending(page)).toMatchObject({ timeouts: 0, intervals: 0, observed: 0, listeners: reconnected.listeners });
		await expect(bar.field).toHaveValue('Which flavor');
		await expect(bar.sendButton).toBeEnabled();
		// The menu that was open as the element left is closed.
		await expect(bar.addButton).toHaveAttribute('aria-expanded', 'false');
		await bar.expectRows([]);
		await bar.expectChips(['kept.png']);
		await expect(bar.scope.getByRole('button', { name: 'Choose model: Cone 2', exact: true })).toBeVisible();

		await bar.click(bar.scope.getByRole('button', { name: 'Choose model: Cone 2', exact: true }));
		await bar.click(bar.row('Thorough'));
		await bar.click(bar.dictateButton);
		await bar.click(bar.dictateButton);
		await bar.click(bar.removeButton('kept.png'));
		await bar.type(' sold best?');
		await bar.press('Enter');
		await bar.expectEvents([
			modelSelected('sundae-9'),
			dictationToggled(true),
			dictationToggled(false),
			attachmentRemoved('kept'),
			promptSent('Which flavor sold best?', [], 'sundae-9'),
		]);
		await expect(bar.field).toHaveValue('');

		// The model menu that is open as the element leaves is closed when it returns.
		const modelButton = bar.scope.getByRole('button', { name: /^Choose model: / });
		await bar.click(modelButton);
		await expect(bar.row('Thorough')).toBeVisible();
		await page.evaluate(() => {
			const { parent, element } = (window as unknown as { detached: { parent: HTMLElement; element: BuiPromptBar } }).detached;
			element.remove();
			parent.append(element);
		});
		await expect(modelButton).toHaveAttribute('aria-expanded', 'false');
		await bar.expectRows([]);
		expect(await pending(page)).toMatchObject({ timeouts: 0, intervals: 0, observed: 0, listeners: reconnected.listeners });
	});
});
