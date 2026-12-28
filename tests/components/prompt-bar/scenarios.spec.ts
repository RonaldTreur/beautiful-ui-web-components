// Paired PromptBar scenarios. Each test runs the same actions against the
// React reference route and the catalog page, in Chromium, Firefox and WebKit,
// and checks the same visible outcome on both. Where the port's approved
// behavior differs from the reference, the test checks each side against its
// own value in expected.ts, so a change on either side is noticed.
//
// Upstream attaches its files, connects its source and runs its dictation
// inside the component; the port's host does, which is the catalog page.
// Playwright's clock stands in for the page's timers, so the dictation is
// checked to the millisecond. The reference's walkthrough is off.

import { expect, test } from '@playwright/test';
import { hasWebGL } from '../../drivers/agent-avatar.ts';
import { PromptBarDriver, fixtureUrl, keepDrawings, sides } from '../../drivers/prompt-bar.ts';
import { settleReact } from '../../support/fixture.ts';
import { customPlaceholder, demo, dictationDelay } from './dataset.ts';
import {
	attachRequested,
	attachmentRemoved,
	dictationToggled,
	modelSelected,
	prompt01,
	prompt02,
	prompt03,
	prompt04,
	prompt05,
	prompt06,
	prompt07,
	prompt08,
	prompt09,
	prompt10,
	prompt11,
	promptSent,
	referenceSent,
	sourceConnectRequested,
} from './expected.ts';

/** How many pixels of the sweep's canvas have paint. None without a canvas. */
async function painted(bar: PromptBarDriver): Promise<number> {
	return bar.canvas.evaluateAll((canvases) => canvases.reduce((sum, source) => {
		const copy = document.createElement('canvas');
		copy.width = (source as HTMLCanvasElement).width;
		copy.height = (source as HTMLCanvasElement).height;
		const context = copy.getContext('2d');
		if (!context) {
			throw new Error('No 2D canvas context.');
		}
		context.drawImage(source as HTMLCanvasElement, 0, 0);
		const { data } = context.getImageData(0, 0, copy.width, copy.height);
		return sum + data.filter((value, index) => index % 4 === 3 && value > 0).length;
	}, 0));
}

/**
 * Types PROMPT-08's letter until the field leaves its place beside the
 * controls. Returns how many letters fitted there: one fewer than were typed.
 */
async function lettersBeside(bar: PromptBarDriver): Promise<number> {
	const beside = await bar.boxOf(bar.field);
	for (let typed = 1; typed <= 60; typed++) {
		await bar.type(prompt08.letter);
		if ((await bar.boxOf(bar.field)).x !== beside.x) {
			return typed - 1;
		}
	}
	throw new Error('Sixty letters fitted beside the controls.');
}

test('PROMPT-08 · the draft moves above the controls at the same letter on the reference and on the catalog', async ({ context }) => {
	const fitted: number[] = [];
	for (const side of sides) {
		const bar = await PromptBarDriver.openPaused(await context.newPage(), side);
		fitted.push(await lettersBeside(bar));
	}
	expect(fitted[1]).toBe(fitted[0]);
	// A row of letters fits, and it is well short of the bar's width.
	expect(fitted[0]).toBeGreaterThan(10);
	expect(fitted[0]).toBeLessThan(30);
});

for (const side of sides) {
	const own = side === 'catalog' ? 'port' : 'reference';

	test.describe(`PromptBar scenarios on the ${side}`, () => {
		test('refuses an unknown option instead of falling back', async ({ page }) => {
			for (const [option, value] of [['dataset', 'nine'], ['frame', 'tiny'], ['variant', 'square'], ['tall', 'yes'], ['placeholder', 'other']]) {
				const url = fixtureUrl(side).replace(new RegExp(`${option}=[a-z]+`), `${option}=${value}`);
				await page.goto(url);
				await expect(page.getByRole('alert')).toContainText(`Unknown ${option} "${value}"`);
				await expect(page.getByRole('textbox', { name: 'Prompt' })).toHaveCount(0);
			}
		});

		test('PROMPT-01 · starts with an empty field, nothing to send, the model it was given and no menu', async ({ page }) => {
			const bar = await PromptBarDriver.openPaused(page, side);
			await expect(bar.field).toHaveValue('');
			await expect(bar.field).toHaveAttribute('placeholder', prompt01.placeholder);
			await expect(bar.sendButton).toBeDisabled();
			expect(await bar.shownModel()).toBe(prompt01.model);
			await expect(bar.addButton).toHaveAttribute('aria-expanded', 'false');
			await expect(bar.modelButton).toHaveAttribute('aria-expanded', 'false');
			await expect(bar.dictateButton).toHaveAttribute('aria-pressed', 'false');
			await bar.expectRows([]);
			await bar.expectChips([]);
			expect((await bar.boxOf(bar.field)).height).toBe(prompt01.fieldHeight);

			// Nothing happens by itself: the walkthrough is off, and nothing was reported.
			await bar.advance(5000);
			await expect(bar.field).toHaveValue('');
			await bar.expectRows([]);
			await bar.expectEvents([]);
		});

		test('PROMPT-02 · a prompt sent with Enter goes out trimmed, once, and the field is ready for the next', async ({ page }) => {
			const bar = await PromptBarDriver.openPaused(page, side);
			// White space alone is nothing to send.
			await bar.type('   ');
			await expect(bar.sendButton).toBeDisabled();
			await bar.press('Enter');
			await bar.expectEvents([]);
			await bar.field.fill('');

			await bar.type(prompt02.typed);
			await expect(bar.sendButton).toBeEnabled();
			await bar.press('Enter');
			await expect(bar.field).toHaveValue('');
			await expect(bar.sendButton).toBeDisabled();
			expect(await bar.focusPlace()).toBe('field');
			await bar.expectEvents([side === 'catalog' ? promptSent(prompt02.text) : referenceSent(prompt02.text)]);

			// Typing goes on at once, and each send is reported once.
			await bar.type(prompt02.second);
			await bar.press('Enter');
			await bar.expectEvents(side === 'catalog'
				? [promptSent(prompt02.text), promptSent(prompt02.second)]
				: [referenceSent(prompt02.text), referenceSent(prompt02.second)]);
		});

		test('PROMPT-02 · Shift+Enter adds a line, and the send button sends', async ({ page }) => {
			const bar = await PromptBarDriver.openPaused(page, side);
			await bar.type('One');
			await bar.press('Shift+Enter');
			await bar.type('two');
			await expect(bar.field).toHaveValue('One\ntwo');
			await bar.expectEvents([]);

			await bar.click(bar.sendButton);
			await expect(bar.field).toHaveValue('');
			await bar.expectEvents([side === 'catalog' ? promptSent('One\ntwo') : referenceSent('One\ntwo')]);
			// The port has focus in the field for the next prompt. Upstream leaves it to the browser.
			if (side === 'catalog') {
				expect(await bar.focusPlace()).toBe(prompt02.focusAfterButton);
			} else {
				expect(await bar.focusPlace()).not.toBe(prompt02.focusAfterButton);
			}
		});

		test('PROMPT-02 · Enter that an input method uses to compose text sends nothing, and the next Enter sends', async ({ page }) => {
			const bar = await PromptBarDriver.openPaused(page, side);
			await bar.type('Typed');
			await bar.field.evaluate((field) => {
				field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, composed: true, cancelable: true }));
			});
			await settleReact(page);
			await expect(bar.field).toHaveValue('Typed');
			await bar.expectEvents([]);

			await bar.press('Enter');
			await expect(bar.field).toHaveValue('');
			await bar.expectEvents([side === 'catalog' ? promptSent('Typed') : referenceSent('Typed')]);
		});

		test('PROMPT-03 · typing @ opens the sources, what follows filters them whatever its case, and Escape dismisses', async ({ page }) => {
			const bar = await PromptBarDriver.openPaused(page, side);
			await bar.type('@');
			await bar.expectRows(prompt03.all);
			await expect(bar.scope.getByText(prompt03.hint)).toBeVisible();
			expect(await bar.focusPlace()).toBe('field');

			await bar.type(prompt03.query);
			await bar.expectRows(prompt03.filtered);

			await bar.press('Escape');
			await bar.expectRows([]);
			await expect(bar.field).toHaveValue(`@${prompt03.query}`);
			// The next edit brings the menu back.
			await bar.press('Backspace');
			await bar.expectRows(prompt03.all);

			await bar.field.fill(`@${prompt03.noMatchQuery}`);
			await bar.expectRows([]);
			await expect(bar.scope.getByText(prompt03.noMatches)).toBeVisible();

			for (const draft of prompt03.closed) {
				await bar.field.fill(draft);
				await bar.expectRows([]);
				await expect(bar.scope.getByText(prompt03.hint)).toBeHidden();
			}
			await bar.expectEvents([]);
		});

		test('PROMPT-03 · the arrow keys move through the sources, Enter picks one and writes its name in place of the typed word', async ({ page }) => {
			const bar = await PromptBarDriver.openPaused(page, side);
			await bar.type('@');
			await bar.press('ArrowDown');
			await bar.press('ArrowDown');
			await bar.press('Enter');
			await expect(bar.field).toHaveValue(prompt03.picked);
			await bar.expectRows([]);
			expect(await bar.focusPlace()).toBe('field');
			expect((await bar.fieldState()).selection).toEqual([prompt03.picked.length, prompt03.picked.length]);

			// A word in the middle of a draft: only the word is replaced.
			await bar.field.fill('');
			await bar.type(prompt03.before);
			await bar.expectRows(['Flavor records']);
			await bar.click(bar.source('flavors'));
			await expect(bar.field).toHaveValue(prompt03.after);
			expect(await bar.focusPlace()).toBe('field');
			// A pick sends nothing.
			await bar.expectEvents([]);
		});

		test('PROMPT-04 · a source that needs a connection', async ({ page }) => {
			const bar = await PromptBarDriver.openPaused(page, side);
			await bar.type('@');
			await expect(bar.source(prompt04.key)).toContainText(prompt04.connect);
			// The up arrow from the first row goes to the last one.
			await bar.press('ArrowUp');
			await bar.press('Enter');
			await expect(bar.field).toHaveValue(prompt04.draft[own]);
			await bar.expectRows(prompt04.menuStaysOpen[own] ? prompt03.all : []);
			expect(await bar.focusPlace()).toBe('field');
			await bar.expectEvents(side === 'catalog' ? [sourceConnectRequested(prompt04.key)] : []);

			if (side === 'catalog') {
				// The catalog's host connected it. The same row now writes its name.
				await expect(bar.source(prompt04.key)).toContainText(prompt04.connected);
				await bar.press('Enter');
				await expect(bar.field).toHaveValue(prompt04.afterConnected);
				await bar.expectEvents([sourceConnectRequested(prompt04.key)]);
			}
		});

		test('PROMPT-05 · typing / opens the commands, the arrows move, and Enter or Tab picks', async ({ page }) => {
			const bar = await PromptBarDriver.openPaused(page, side);
			await bar.type('/');
			await bar.expectRows(prompt05.all);
			await expect(bar.scope.getByText(prompt05.hint)).toBeVisible();

			await bar.type(prompt05.query);
			await bar.expectRows(prompt05.filtered);
			await bar.press('ArrowDown');
			await bar.press('Enter');
			await expect(bar.field).toHaveValue(prompt05.picked);
			await bar.expectRows([]);
			expect(await bar.focusPlace()).toBe('field');

			await bar.field.fill('');
			await bar.type('/');
			await bar.press('ArrowUp');
			await bar.press('Tab');
			await expect(bar.field).toHaveValue(prompt05.pickedByTab);
			expect(await bar.focusPlace()).toBe('field');

			// A press on a row picks it, and the caret stays in the field.
			await bar.field.fill('');
			await bar.type('/');
			await bar.click(bar.command('restock'));
			await expect(bar.field).toHaveValue('/restock ');
			expect(await bar.focusPlace()).toBe('field');
			await bar.expectEvents([]);
		});

		test('PROMPT-06 · a model chosen from the model menu shows on the button and goes out with the next prompt', async ({ page }) => {
			const bar = await PromptBarDriver.openPaused(page, side);
			// With a key: not every browser gives a pressed button focus.
			await bar.modelButton.focus();
			await bar.press('Enter');
			await expect(bar.modelButton).toHaveAttribute('aria-expanded', 'true');
			await bar.expectRows(prompt06.all);
			expect(await bar.focusPlace()).toBe(prompt06.focusOpen[own]);

			await bar.click(bar.model(prompt06.key));
			await bar.expectRows([]);
			await expect(bar.modelButton).toHaveAttribute('aria-expanded', 'false');
			expect(await bar.shownModel()).toBe(prompt06.name);
			expect(await bar.focusPlace()).toBe('field');
			await bar.expectEvents(side === 'catalog' ? [modelSelected(prompt06.key)] : []);

			await bar.type(prompt02.text);
			await bar.press('Enter');
			await bar.expectEvents(side === 'catalog'
				? [modelSelected(prompt06.key), promptSent(prompt02.text, [], prompt06.key)]
				: [referenceSent(prompt02.text)]);
			// The model stays chosen after a send.
			expect(await bar.shownModel()).toBe(prompt06.name);
		});

		test('PROMPT-06 · the plus button opens the sources with focus in the field; it and the model menu close each other, and a press outside closes both', async ({ page }) => {
			const bar = await PromptBarDriver.openPaused(page, side);
			await bar.click(bar.addButton);
			await expect(bar.addButton).toHaveAttribute('aria-expanded', 'true');
			await bar.expectRows(prompt03.all);
			expect(await bar.focusPlace()).toBe('field');

			await bar.click(bar.modelButton);
			await expect(bar.addButton).toHaveAttribute('aria-expanded', 'false');
			await bar.expectRows(prompt06.all);

			await bar.click(bar.addButton);
			await expect(bar.modelButton).toHaveAttribute('aria-expanded', 'false');
			await bar.expectRows(prompt03.all);

			// A press outside the bar, on the page's heading or its frame.
			await bar.frame.click({ position: { x: 24, y: 24 } });
			await bar.expectRows([]);
			await expect(bar.addButton).toHaveAttribute('aria-expanded', 'false');

			// The arrows and Enter work the plus button's menu from the field, and typing closes it.
			await bar.click(bar.addButton);
			await bar.press('ArrowDown');
			await bar.press('Enter');
			await expect(bar.field).toHaveValue('@Scoop Data ');
			await bar.expectRows([]);
			await bar.click(bar.addButton);
			await bar.expectRows(prompt03.all);
			await bar.type('x');
			await bar.expectRows([]);
			await expect(bar.addButton).toHaveAttribute('aria-expanded', 'false');
		});

		test('PROMPT-07 · an attachment added from the sources, removed with its chip, and sent without a draft', async ({ page }) => {
			const bar = await PromptBarDriver.openPaused(page, side);
			const [first, second] = prompt07.files;
			await bar.type('See @add');
			await bar.expectRows(['Add photos & files']);
			await bar.press('Enter');
			// The typed word goes, a chip shows, and the chip alone can be sent.
			await expect(bar.field).toHaveValue('See ');
			await bar.expectChips([first]);
			expect(await bar.focusPlace()).toBe('field');

			await bar.click(bar.addButton);
			await bar.click(bar.source('attach'));
			await bar.expectChips([first, second]);
			await expect(bar.field).toHaveValue('See ');
			await bar.expectRows([]);

			// With a key: not every browser gives a pressed button focus.
			await bar.removeButton(first).focus();
			await bar.press('Enter');
			await bar.expectChips([second]);
			expect(await bar.focusPlace()).toBe(prompt07.focusAfterRemove[own]);

			await bar.field.fill('');
			await expect(bar.sendButton).toBeEnabled();
			await bar.field.press('Enter');
			await bar.expectChips([]);
			await expect(bar.sendButton).toBeDisabled();
			await bar.expectEvents(side === 'catalog'
				? [attachRequested, attachRequested, attachmentRemoved(prompt07.ids[0]), promptSent('', [prompt07.ids[1]])]
				: [referenceSent('')]);
		});

		test('PROMPT-08 · a draft that no longer fits moves above the controls, and the field grows with its lines until it scrolls', async ({ page }) => {
			const bar = await PromptBarDriver.openPaused(page, side);
			const beside = await bar.boxOf(bar.field);
			const model = await bar.boxOf(bar.modelButton);
			// Letters until one no longer fits: the field then takes the whole width, with the controls below it.
			const fitted = await lettersBeside(bar);
			expect(fitted).toBeGreaterThan(10);
			const above = await bar.boxOf(bar.field);
			const add = await bar.boxOf(bar.addButton);
			expect(above.x).toBe(add.x);
			expect(above.width).toBeGreaterThan(beside.width + model.width);
			expect(above.height).toBe(prompt08.heights[0]);
			expect(add.y).toBeGreaterThan(above.y + above.height);
			expect((await bar.boxOf(bar.modelButton)).x).toBeLessThan(model.x);

			// Back beside the controls once it fits again, with every letter that fitted.
			await bar.press('Backspace');
			expect(await bar.boxOf(bar.field)).toEqual(beside);
			await expect(bar.field).toHaveValue(prompt08.letter.repeat(fitted));

			await bar.field.fill('');
			await bar.type('1');
			for (let lines = 1; lines <= prompt08.heights.length; lines++) {
				expect((await bar.boxOf(bar.field)).height, `${lines} lines`).toBe(prompt08.heights[lines - 1]);
				const scroll = await bar.fieldScroll();
				expect(scroll.scrolls, `${lines} lines`).toBe(lines >= prompt08.scrollsFrom);
				expect(scroll.overflows, `${lines} lines`).toBe(lines >= prompt08.scrollsFrom);
				await bar.press('Shift+Enter');
				await bar.type(String(lines + 1));
			}
			// A line break alone moves the field above the controls.
			expect((await bar.boxOf(bar.field)).x).toBe(add.x);

			await bar.press('Enter');
			expect(await bar.boxOf(bar.field)).toEqual(beside);
		});

		test('PROMPT-09 · dictation listens for 2200ms, then its sentence lands at the end of the draft', async ({ page }) => {
			const bar = await PromptBarDriver.openPaused(page, side);
			await bar.type(prompt09.draft);
			await bar.click(bar.dictateButton);
			await expect(bar.dictateButton).toHaveAttribute('aria-pressed', 'true');
			await expect(bar.dictateButton).toHaveAccessibleName(prompt09.stop);
			await expect(bar.field).toHaveAttribute('placeholder', prompt09.listening);

			await bar.advance(dictationDelay - 1);
			await expect(bar.field).toHaveValue(prompt09.draft);
			await bar.advance(1);
			await expect(bar.field).toHaveValue(prompt09.after);
			await expect(bar.dictateButton).toHaveAttribute('aria-pressed', 'false');
			await expect(bar.dictateButton).toHaveAccessibleName(prompt09.start);
			await expect(bar.field).toHaveAttribute('placeholder', prompt01.placeholder);
			expect(await bar.focusPlace()).toBe('field');
			await bar.expectEvents(side === 'catalog' ? [dictationToggled(true)] : []);

			// Into an empty draft the sentence lands alone. Stopped early, nothing lands.
			await bar.field.fill('');
			await bar.click(bar.dictateButton);
			await bar.advance(dictationDelay - 1);
			await bar.click(bar.dictateButton);
			await expect(bar.dictateButton).toHaveAttribute('aria-pressed', 'false');
			await bar.advance(dictationDelay);
			await expect(bar.field).toHaveValue('');
			await bar.click(bar.dictateButton);
			await bar.advance(dictationDelay);
			await expect(bar.field).toHaveValue(demo.dictation);
		});

		test('PROMPT-10 · the host changes the variant, the tall layout and the placeholder without touching the draft', async ({ page }) => {
			const bar = await PromptBarDriver.openPaused(page, side);
			await bar.type('Which @fla');
			await bar.field.evaluate((field: HTMLTextAreaElement) => field.setSelectionRange(2, 5));
			const state = await bar.fieldState();

			await bar.setVariant('pill');
			await bar.setTall(true);
			await bar.setPlaceholder(customPlaceholder);
			expect(await bar.fieldState()).toEqual(state);
			expect(await bar.focusPlace()).toBe('field');
			await bar.expectRows(['Flavor records']);
			await expect(bar.field).toHaveAttribute('placeholder', customPlaceholder);
			// Tall: the field is above the controls, and at least 68px high.
			const field = await bar.boxOf(bar.field);
			expect(field.height).toBe(prompt10.tallFieldHeight);
			expect((await bar.boxOf(bar.addButton)).y).toBeGreaterThan(field.y + field.height);

			await bar.setTall(false);
			await bar.setVariant('rounded');
			await bar.setPlaceholder(null);
			expect(await bar.fieldState()).toEqual(state);
			await expect(bar.field).toHaveAttribute('placeholder', prompt01.placeholder);
			expect((await bar.boxOf(bar.field)).height).toBe(prompt01.fieldHeight);
			await bar.expectEvents([]);
		});

		test('PROMPT-10 · the URL options set the variant, the tall layout and the placeholder from the start', async ({ page }) => {
			const bar = await PromptBarDriver.openPaused(page, side, { variant: 'pill', tall: true, placeholder: 'custom' });
			await expect(bar.field).toHaveAttribute('placeholder', customPlaceholder);
			expect((await bar.boxOf(bar.field)).height).toBe(prompt10.tallFieldHeight);
			// Pill: the send button is round. Each engine reports the full radius as another large number.
			expect(await bar.sendButton.evaluate((button) => parseFloat(getComputedStyle(button).borderTopLeftRadius))).toBeGreaterThan(14);
		});

		test('PROMPT-11 · picking the first model plays one sweep, and picking another plays none', async ({ page }) => {
			test.skip(!await hasWebGL(page), 'This browser gives no WebGL context.');
			await keepDrawings(page);
			const bar = await PromptBarDriver.openAtFixedTime(page, side);
			await bar.pickModel(prompt11.otherModel);
			for (let elapsed = 0; elapsed < prompt11.over; elapsed += 100) {
				await bar.advance(100);
				expect(await painted(bar)).toBe(0);
			}

			await bar.startSweep();
			for (const moment of [100, 200, 400]) {
				await bar.advance(moment === 100 ? 100 : moment / 2);
				expect(await painted(bar), `paint after ${moment}ms`).toBeGreaterThan(0);
			}
			await bar.advance(prompt11.over - 400);
			expect(await painted(bar)).toBe(0);
			expect(await bar.shownModel()).toBe(demo.models[0].name);
			expect(await bar.focusPlace()).toBe('field');
			await bar.expectEvents(side === 'catalog' ? [modelSelected(prompt11.otherModel), modelSelected(demo.sweepModel)] : []);
		});

		test.describe('at 375px', () => {
			test.use({ viewport: { width: 375, height: 800 } });

			test('PROMPT-08 · the bar fits a narrow page, and a draft wraps sooner', async ({ page }) => {
				const bar = await PromptBarDriver.openPaused(page, side);
				expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
				const beside = await bar.boxOf(bar.field);
				await bar.type(prompt08.letter.repeat(prompt08.wraps));
				const above = await bar.boxOf(bar.field);
				expect(above.width).toBeGreaterThan(beside.width);
				expect(above.x).toBe((await bar.boxOf(bar.addButton)).x);

				await bar.field.fill('');
				await bar.type('@');
				await bar.expectRows(prompt03.all);
				expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
			});
		});
	});
}
