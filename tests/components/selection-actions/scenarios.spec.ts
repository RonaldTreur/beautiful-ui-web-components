// Paired SelectionActions scenarios. Each test runs the same actions against
// the React reference route and the catalog page, in Chromium, Firefox and
// WebKit, and checks the same visible outcome on both. Where the port's
// approved behavior differs from the reference, the test checks each side
// against its own value in expected.ts, so a change on either side is noticed.
//
// Upstream's timeline runs inside its component; the port's runs in the
// catalog page, which is its host. Playwright's clock stands in for the page's
// timers, so each boundary is checked to the millisecond.

import { expect, test } from '@playwright/test';
import { type Geometry, SelectionActionsDriver, fixtureUrl, sides } from '../../drivers/selection-actions.ts';
import { animationsDone } from '../../support/animations.ts';
import { mark } from '../../support/fixture.ts';
import { thinkingTime } from './dataset.ts';
import {
	original,
	promptRequested,
	select01,
	select02,
	select03,
	select04,
	select05,
	select06,
	select07,
	select08,
	select09,
	select10,
	select11,
	select12,
	select13,
	select16,
} from './expected.ts';

/** The bar's center is the highlighted part's, to the pixel it is rounded to. */
function expectCentered({ highlight, bar }: Geometry): void {
	expect(Math.abs(bar.x + bar.width / 2 - (highlight.x + highlight.width / 2))).toBeLessThanOrEqual(0.51);
}

for (const side of sides) {
	const own = side === 'catalog' ? 'port' : 'reference';

	test.describe(`SelectionActions scenarios on the ${side}`, () => {
		test('refuses an unknown dataset or frame instead of falling back', async ({ page }) => {
			for (const [option, value] of [['dataset', 'nine'], ['frame', 'tiny']]) {
				await page.goto(fixtureUrl(side).replace(new RegExp(`${option}=[a-z]+`), `${option}=${value}`));
				await expect(page.getByRole('alert')).toContainText(`Unknown ${option} "${value}"`);
			}
		});

		test('SELECT-01 · the passage shows at once and the bar 280ms later, and nothing else happens by itself', async ({ page }) => {
			const selection = await SelectionActionsDriver.openStopped(page, side);
			await selection.advance(select01.delay - 1);
			await animationsDone(page, { frames: false });
			expect(await selection.shown()).toEqual({ ...select01.start, bar: [] });
			await selection.advance(1);
			await selection.settle();
			await selection.expectShown(select01.start);
			await selection.advance(5000);
			await selection.expectShown(select01.start);
			await selection.expectEvents([]);
		});

		test('SELECT-02 · the bar expands and collapses, by pointer and by keyboard', async ({ page }) => {
			const selection = await SelectionActionsDriver.openPaused(page, side);
			await expect(selection.button('Show more actions')).toHaveAttribute('aria-expanded', 'false');
			await selection.press('Show more actions');
			await selection.settle();
			await selection.expectShown(select02.expanded);
			await expect(selection.button('Show fewer actions')).toHaveAttribute('aria-expanded', 'true');
			await selection.button('Show fewer actions').focus();
			await selection.key('Enter');
			await selection.settle();
			await selection.expectShown(select02.collapsed);
			await selection.key('Space');
			await selection.settle();
			await selection.expectShown(select02.expanded);
			await selection.expectEvents([]);
		});

		test('SELECT-03 · an action runs through thinking and the reveal to the result', async ({ page }) => {
			const selection = await SelectionActionsDriver.openPaused(page, side);
			await selection.press('Improve');
			await selection.settle();
			await selection.expectShown(select03.thinking);
			await selection.expectEvents(select03.events);
			await selection.advance(thinkingTime - 17 - 1);
			await selection.expectShown(select03.thinking);
			await selection.advance(1);
			await selection.expectShown({ ...select03.thinking, passage: select03.thinking.passage.replace(original, ''), highlighted: '' });

			await selection.reveal(select03.partialTicks);
			await selection.expectShown(select03.partial);
			await selection.reveal(select03.ticks - select03.partialTicks - 1);
			await selection.expectShown(select03.lastPartial);
			await selection.reveal(1);
			await selection.settle();
			await selection.expectShown(select03.result);
			await selection.advance(5000);
			await selection.expectShown(select03.result);
			await selection.expectEvents(select03.events);
		});

		test('SELECT-04 · Try again repeats the request', async ({ page }) => {
			const selection = await SelectionActionsDriver.openPaused(page, side);
			await selection.press('Improve');
			await selection.finish();
			await selection.press('Try again');
			await selection.settle();
			await selection.expectShown(select03.thinking);
			await selection.finish();
			await selection.expectShown(select03.result);
			await selection.expectEvents(select04.events[own]);
		});

		test('SELECT-05 · Keep', async ({ page }) => {
			const selection = await SelectionActionsDriver.openPaused(page, side);
			await selection.press('Improve');
			await selection.finish();
			await selection.press('Keep');
			await selection.settle();
			await selection.expectShown(select05.shown[own]);
			await selection.expectEvents(select05.events[own]);
		});

		test('SELECT-06 · Discard', async ({ page }) => {
			const selection = await SelectionActionsDriver.openPaused(page, side);
			await selection.press('Improve');
			await selection.finish();
			await selection.press('Discard');
			await selection.settle();
			await selection.expectShown(select06.shown);
			await selection.expectEvents(select06.events[own]);
		});

		for (const way of ['Enter', 'the send button'] as const) {
			test(`SELECT-07 · a typed instruction sent with ${way}`, async ({ page }) => {
				const selection = await SelectionActionsDriver.openPaused(page, side);
				await selection.type(select07.typed);
				await selection.settle();
				await selection.expectShown(select07.drafted);
				if (way === 'Enter') {
					await selection.key('Enter');
				} else {
					// By keyboard, so the button has focus in every engine.
					await selection.button('Send edit instruction').focus();
					await selection.key('Space');
				}
				await selection.settle();
				await selection.expectShown(select07.thinking);
				await selection.expectEvents(select07.events);
				expect(await selection.focusPlace()).toBe(select07.focus[own]);
				await selection.finish();
				await selection.expectShown(select07.result);
				await selection.expectEvents(select07.events);

				// Keep and Discard both empty the draft.
				await selection.press('Discard');
				await selection.settle();
				await selection.expectShown(select06.shown);
				await expect(selection.field).toHaveValue('');
			});
		}

		test('SELECT-08 · extra actions, with and without a busy label', async ({ page }) => {
			const selection = await SelectionActionsDriver.openPaused(page, side);
			await selection.press('Show more actions');
			await selection.settle();
			await selection.press('Tone');
			await selection.settle();
			await selection.expectShown(select08.tone);
			await selection.finish();
			await selection.press('Discard');
			await selection.settle();
			await selection.expectShown(select08.after);
			await selection.press('Show more actions');
			await selection.settle();
			await selection.press('Grammar');
			await selection.settle();
			await selection.expectShown(select08.grammar);
			await selection.expectEvents(select08.events[own]);
		});

		for (const draft of select09.drafts) {
			test(`SELECT-09 · Enter with the draft ${JSON.stringify(draft)}`, async ({ page }) => {
				const selection = await SelectionActionsDriver.openPaused(page, side);
				await selection.type(draft);
				await selection.key('Enter');
				await selection.settle();
				await selection.expectShown(select09.shown[own]);
				await selection.expectEvents(select09.events[own]);
			});
		}

		test('SELECT-10 · an action upstream has no action for', async ({ page }) => {
			const selection = await SelectionActionsDriver.openPaused(page, side);
			await selection.press('Show more actions');
			await selection.settle();
			await selection.press('Explain');
			await selection.settle();
			await selection.expectShown(select10.shown[own]);
			await selection.expectEvents(select10.events[own]);
		});

		test('SELECT-11 · a draft takes the place of the actions in a bar that keeps its width, and emptying it brings them back', async ({ page }) => {
			const selection = await SelectionActionsDriver.openPaused(page, side);
			const before = (await selection.geometry()).bar.width;
			await selection.type('W');
			await selection.settle();
			await selection.expectShown(select11.drafted);
			// Upstream rounds the width up to a whole pixel.
			expect((await selection.geometry()).bar.width).toBe(Math.ceil(before));
			await page.keyboard.type('armer, with a much longer instruction than the field can show at once');
			await selection.settle();
			expect((await selection.geometry()).bar.width).toBe(Math.ceil(before));
			await selection.field.fill('');
			await selection.settle();
			await selection.expectShown(select11.emptied);
			expect((await selection.geometry()).bar.width).toBe(before);
		});

		test('SELECT-12 · what Tab reaches from the field', async ({ page }) => {
			const selection = await SelectionActionsDriver.openPaused(page, side);
			await selection.field.focus();
			for (const place of select12[own]) {
				await selection.key('Tab');
				expect(await selection.focusPlace()).toBe(place);
			}
			await selection.key('Tab');
			expect(['page', 'elsewhere']).toContain(await selection.focusPlace());
		});

		test('SELECT-13 · the draft and the selection in it survive new texts, actions and labels, and a new place', async ({ page }) => {
			const selection = await SelectionActionsDriver.openPaused(page, side);
			await selection.type(select13.draft);
			await selection.field.evaluate((field: HTMLInputElement, [start, end]) => field.setSelectionRange(start, end), select13.selection);
			await mark(selection.field, 'field');
			const kept = { value: select13.draft, selection: [...select13.selection] };
			const place = (await selection.geometry()).bar;

			await selection.setPassage(select13.passage);
			await selection.sizesReported();
			await selection.settle();
			await selection.expectShown(select13.shown);
			const moved = await selection.placed();
			expect(moved.bar.y).toBeLessThan(place.y);
			expectCentered(moved);
			expect(await selection.fieldState()).toEqual(kept);
			await selection.setActions({ primary: selection.dataset.primary.slice(1), more: [] });
			expect(await selection.fieldState()).toEqual(kept);
			await selection.setLabels({ keep: 'Accept' });
			expect(await selection.fieldState()).toEqual(kept);
			expect(await selection.focusPlace()).toBe('field');
			await expect(selection.field).toHaveAttribute('data-test-mark', 'field');
			// Typing goes on where the selection was.
			await page.keyboard.type('this');
			await expect(selection.field).toHaveValue('Make this warmer');
			await selection.expectEvents([]);
		});

		test('SELECT-16 · a new text of the same height moves the highlighted part sideways', async ({ page }) => {
			const selection = await SelectionActionsDriver.openPaused(page, side);
			await selection.setPassage(select13.passage);
			await selection.sizesReported();
			await selection.settle();
			const { bar, highlight } = await selection.placed();
			await selection.setPassage(select16.passage);
			await selection.sizesReported();
			await selection.settle();
			const next = await selection.geometry();
			expect(next.highlight.x).toBeLessThan(highlight.x - 20);
			if (select16.follows[own]) {
				expectCentered(await selection.placed());
			} else {
				expect(next.bar).toEqual(bar);
			}
		});

		test('SELECT-17 · Enter that belongs to an input method sends nothing', async ({ page, browserName }) => {
			test.skip(browserName !== 'chromium', 'Only Chromium lets a test compose text as an input method does.');
			const selection = await SelectionActionsDriver.openPaused(page, side);
			await selection.field.focus();
			const session = await page.context().newCDPSession(page);
			await session.send('Input.imeSetComposition', { text: 'かき', selectionStart: 2, selectionEnd: 2 });
			await expect(selection.field).toHaveValue('かき');
			// What the browser gets for a key the input method takes: key code 229, and no character.
			await session.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229 });
			await session.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
			await session.send('Input.insertText', { text: 'かき' });
			await selection.settle();
			await selection.expectEvents([]);
			await selection.key('Enter');
			await selection.expectEvents([promptRequested('かき')]);
		});

		test('SELECT-14 · a drag across the passage and a double press on a word select nothing', async ({ page }) => {
			const selection = await SelectionActionsDriver.openPaused(page, side);
			const paragraph = selection.scope.getByRole('paragraph');
			const box = await paragraph.boundingBox();
			if (!box) {
				throw new Error('The passage has no box.');
			}
			await page.mouse.move(box.x + 4, box.y + 10);
			await page.mouse.down();
			await page.mouse.move(box.x + box.width - 20, box.y + box.height - 10, { steps: 8 });
			expect(await page.evaluate(() => window.getSelection()?.toString() ?? '')).toBe('');
			await page.mouse.up();
			expect(await page.evaluate(() => window.getSelection()?.toString() ?? '')).toBe('');
			await page.mouse.dblclick(box.x + 20, box.y + 10);
			expect(await page.evaluate(() => window.getSelection()?.toString() ?? '')).toBe('');
		});
	});
}

for (const width of [375, 1280]) {
	test.describe(`SelectionActions placement at ${width}px`, () => {
		test.use({ viewport: { width, height: 800 } });

		for (const dataset of ['demo', 'long'] as const) {
			test(`SELECT-15 · the bar lies where the reference puts it, with the ${dataset} dataset`, async ({ browser }) => {
				// Both sides at once. Each page has a clock of its own, and one after the other
				// took most of the test's 30 seconds in WebKit on CI (decision 0020).
				const [reference, port] = await Promise.all(sides.map(async (side) => {
					const page = await browser.newPage({ viewport: { width, height: 800 } });
					const selection = await SelectionActionsDriver.openPaused(page, side, { dataset });
					const places: Record<string, unknown> = { rest: await selection.placed() };
					await selection.button('Improve').or(selection.button('Improve the wording')).evaluate((button: HTMLElement) => button.click());
					await selection.settle();
					places.thinking = await selection.placed();
					places.partial = await selection.finishTo(select03.partialTicks + 10);
					// The container changes width part-way through the reveal.
					await selection.scope.getByTestId('fixture-frame').evaluate((frame) => {
						frame.style.width = '260px';
					});
					await selection.sizesReported();
					// Past the tick at which the long text takes a fourth line.
					places.narrow = await selection.revealTo(select03.partialTicks + 17);
					await page.close();
					return places;
				}));
				expect(port).toEqual(reference);
			});
		}
	});
}
