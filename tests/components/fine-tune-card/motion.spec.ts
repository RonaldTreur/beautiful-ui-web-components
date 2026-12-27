// Paired FineTuneCard motion. Each test reads the animations and transitions
// that one action starts on the React reference and on the catalog page, and
// checks that the port's are the reference's: the same durations and timing
// functions. Runs in Chromium, Firefox and WebKit.

import { type Browser, expect, test } from '@playwright/test';
import { FineTuneCardDriver, sides } from '../../drivers/fine-tune-card.ts';
import { type RunningMotion, animationsDone, holdNewMotion, runningMotion } from '../../support/animations.ts';

const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';
const standard = 'cubic-bezier(0.4, 0, 0.2, 1)';

/** What `act` starts on each side, once `prepare` has run and its motion has ended. The shimmer, which never ends, is left out. */
async function read(
	browser: Browser,
	act: (card: FineTuneCardDriver) => Promise<RunningMotion[]>,
	prepare?: (card: FineTuneCardDriver) => Promise<void>,
): Promise<RunningMotion[][]> {
	const result: RunningMotion[][] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const card = await FineTuneCardDriver.open(page, side);
		await prepare?.(card);
		await page.mouse.move(0, 0);
		await animationsDone(page);
		result.push((await act(card)).filter(({ duration }) => duration !== 1400));
		await page.close();
	}
	return result;
}

const press = (name: string) => (card: FineTuneCardDriver): Promise<RunningMotion[]> => runningMotion(card.scope, name);

const thumb = { target: 'other', kind: 'transition transform', duration: 300, delay: 0, easing: strong };
const edited = { target: 'other', kind: 'animation', duration: 250, delay: 0, easing: strong };
const menu = { target: 'other', kind: 'animation', duration: 200, delay: 0, easing: strong };
const chevron = { target: 'other', kind: 'transition transform', duration: 200, delay: 0, easing: standard };
const tint = (property: string) => ({ target: 'other', kind: `transition ${property}`, duration: 200, delay: 0, easing: standard });

test.describe('FineTuneCard motion', () => {
	test('the shimmer of "Adjust" runs over 1400ms on both sides', async ({ browser }) => {
		for (const side of sides) {
			const page = await browser.newPage();
			const card = await FineTuneCardDriver.open(page, side);
			expect(await runningMotion(card.scope)).toEqual([{ target: 'other', kind: 'animation', duration: 1400, delay: 0, easing: 'linear' }]);
			await page.close();
		}
	});

	test('a layout moves the thumb over 300ms and "Edited" pops in over 250ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, press('grid layout'));
		expect(port).toEqual(reference);
		expect(port).toEqual(expect.arrayContaining([thumb, edited]));
		// "Edited" shows already: only the thumb and the icons move.
		const [again, portAgain] = await read(browser, press('col layout'), (card) => card.layout('grid').click());
		expect(portAgain).toEqual(again);
		expect(portAgain).toContainEqual(thumb);
		expect(portAgain).not.toContainEqual(edited);
	});

	test('a changed field takes its tint and its ring over 200ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, async (card) => {
			await card.slider('W').focus();
			await holdNewMotion(card.scope);
			await card.page.keyboard.press('ArrowUp');
			await card.expectValue('W', 325);
			return runningMotion(card.scope);
		});
		expect(port).toEqual(reference);
		expect(port).toEqual(expect.arrayContaining([edited, tint('background-color'), tint('box-shadow')]));
	});

	test('the menu pops in over 200ms and closes at once, and the chevron turns, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, press('Select type'));
		expect(reference).toEqual(expect.arrayContaining([menu, chevron]));
		// The port's menu takes focus, so its highlight shows as it does in the reference when a row is focused.
		const highlight = ['transition height', 'transition opacity', 'transition top'];
		expect(port.filter(({ kind }) => !highlight.includes(kind))).toEqual(reference);

		const [closing, portClosing] = await read(browser, press('Select type'), async (card) => {
			await card.openMenu();
		});
		expect(portClosing).toEqual(closing);
		expect(portClosing).toContainEqual(chevron);
		expect(portClosing).not.toContainEqual(menu);
	});

	test('the highlight glides between rows over 220ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, async (card) => {
			await card.row('Seasonal').hover();
			await animationsDone(card.page);
			await holdNewMotion(card.scope);
			await card.row('Limited').hover();
			await expect.poll(async () => (await runningMotion(card.scope)).length).toBeGreaterThan(0);
			return runningMotion(card.scope);
		}, (card) => card.openMenu());
		expect(port).toEqual(reference);
		expect(port).toContainEqual({ target: 'other', kind: 'transition top', duration: 220, delay: 0, easing: strong });
	});
});
