// Paired SelectionActions motion. Each test reads the animations and
// transitions that one step starts on the React reference and on the catalog
// page, and checks that the port's are the reference's: the same durations,
// delays and timing functions. Runs in Chromium, Firefox and WebKit.
//
// CSS animations run on the document timeline, which Playwright's clock does
// not stop. So the motion a step starts is paused as it starts, and a reading
// finds all of it however long the browser takes to answer.

import { type Browser, expect, test } from '@playwright/test';
import { SelectionActionsDriver, sides } from '../../drivers/selection-actions.ts';
import { type RunningMotion, animationsDone, holdNewMotion, runningMotion } from '../../support/animations.ts';
import { appearDelay, thinkingTime } from './dataset.ts';
import { select03 } from './expected.ts';

const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';

/** What `act` starts on each side, once `prepare` and the motion it started are over. */
async function read(browser: Browser, prepare: (selection: SelectionActionsDriver) => Promise<void>, act: (selection: SelectionActionsDriver) => Promise<void>): Promise<RunningMotion[][]> {
	const motion: RunningMotion[][] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const selection = await SelectionActionsDriver.openStopped(page, side);
		await page.mouse.move(0, 0);
		await prepare(selection);
		await animationsDone(page, { frames: false });
		await holdNewMotion(selection.scope);
		await act(selection);
		motion.push(await runningMotion(selection.scope));
		await page.close();
	}
	return motion;
}

async function appear(selection: SelectionActionsDriver): Promise<void> {
	await selection.advance(appearDelay);
	await selection.settle();
}

const other = (kind: string, duration: number, easing: string): RunningMotion => ({ target: 'other', kind, duration, delay: 0, easing });

test.describe('SelectionActions motion', () => {
	test('the bar pops in over 220ms and fades in over 180ms, the same on both sides', async ({ browser }) => {
		// The bar is placed first. Nothing but the last millisecond is left.
		const [reference, port] = await read(browser, (selection) => selection.advance(appearDelay - 1), (selection) => selection.advance(1));
		expect(port).toEqual(reference);
		expect(port).toEqual([other('animation', 220, strong), other('transition opacity', 180, 'ease-out')]);
	});

	test('expanding moves the regions and the chevron over 400ms, the same on both sides', async ({ browser }) => {
		const click = async (selection: SelectionActionsDriver): Promise<void> => {
			await selection.button('Show more actions').evaluate((button: HTMLElement) => button.click());
			await selection.advance(0);
		};
		const [reference, port] = await read(browser, appear, click);
		expect(port).toEqual(reference);
		expect(port.length).toBeGreaterThan(0);
		expect(new Set(port.map(({ duration, easing }) => `${duration} ${easing}`))).toEqual(new Set([`400 ${strong}`]));
	});

	test('a draft moves the regions over 400ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, async (selection) => {
			await appear(selection);
			await selection.field.focus();
		}, (selection) => selection.type('W'));
		expect(port).toEqual(reference);
		expect(new Set(port.map(({ duration, easing }) => `${duration} ${easing}`))).toEqual(new Set([`400 ${strong}`]));
	});

	test('a request resizes the bar over 320ms, spins and shimmers, the same on both sides', async ({ browser }) => {
		const click = async (selection: SelectionActionsDriver): Promise<void> => {
			await selection.button('Improve').evaluate((button: HTMLElement) => button.click());
			await selection.advance(0);
		};
		const [reference, port] = await read(browser, appear, click);
		expect(port).toEqual(reference);
		expect(port.map(({ duration }) => duration).sort((a, b) => a - b)).toEqual([320, 700, 1800]);
	});

	const moves = (motion: RunningMotion[]): RunningMotion[] => motion.filter(({ kind }) => kind === 'transition transform');

	test('the bar moves to its new place over 320ms while the text is revealed, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, async (selection) => {
			await appear(selection);
			await selection.press('Improve');
			await selection.settle();
			await selection.advance(thinkingTime - 17);
		}, async (selection) => {
			await selection.reveal(2);
			await selection.settle();
			if (selection.side === 'reference') {
				// Upstream skips a frame that is due at the same millisecond as a tick, but never two in a row.
				await selection.settle();
			}
			// React moves the reference's bar some time after the frame that measured its place.
			await expect.poll(async () => moves(await runningMotion(selection.scope)).length).toBeGreaterThan(0);
		});
		expect(moves(port)).toEqual(moves(reference));
		expect(moves(port)).toContainEqual(other('transition transform', 320, 'cubic-bezier(0.77, 0, 0.175, 1)'));
	});

	test('the revealed text has the same soft edge and caret part-way on both sides', async ({ browser }) => {
		const looks: unknown[] = [];
		for (const side of sides) {
			const page = await browser.newPage();
			const selection = await SelectionActionsDriver.openPaused(page, side);
			await selection.press('Improve');
			await selection.think();
			await selection.reveal(select03.partialTicks);
			looks.push(await selection.scope.evaluate((scope) => {
				const highlight = window.selectionParts?.(scope).highlight;
				return [...highlight?.querySelectorAll('*') ?? []].filter((element) => element.childElementCount === 0 && element.checkVisibility()).map((element) => {
					const { filter, maskImage, width, height, marginLeft, translate, borderRadius, backgroundColor, animationName, display } = getComputedStyle(element);
					const inline = display === 'inline';
					return { text: element.textContent, filter, maskImage, size: inline ? null : [width, height, marginLeft, translate, borderRadius, backgroundColor], blinks: animationName !== 'none' };
				}).filter(({ text, filter, size }) => filter !== 'none' || (text === '' && size));
			}));
			await page.close();
		}
		const [reference, port] = looks;
		expect(port).toEqual(reference);
		// The last six characters, and the caret, which stands still.
		expect(port).toMatchObject([{ text: select03.partial.highlighted.slice(-6), filter: 'blur(1.6px)' }, { text: '', blinks: false }]);
	});
});
