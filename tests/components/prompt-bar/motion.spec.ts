// Paired PromptBar motion. Each test reads the animations and transitions
// that one step starts on the React reference and on the catalog page, and
// checks that the port's are the reference's: the same durations, delays and
// timing functions. Reduced motion is a case of its own, so a sampled moment
// cannot hide a menu that never arrives. Runs in Chromium, Firefox and WebKit.
//
// CSS animations run on the document timeline, which Playwright's clock does
// not stop. So the motion a step starts is paused as it starts, and a reading
// finds all of it however long the browser takes to answer.

import { type Browser, expect, test } from '@playwright/test';
import { PromptBarDriver, sides } from '../../drivers/prompt-bar.ts';
import { type RunningMotion, animationsDone, framesDrawn, holdAnimationsAt, holdNewMotion, runningMotion } from '../../support/animations.ts';
import { demo } from './dataset.ts';
import { prompt03, prompt06 } from './expected.ts';

const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';
const standard = 'cubic-bezier(0.4, 0, 0.2, 1)';

type Step = (bar: PromptBarDriver) => Promise<unknown>;

/**
 * What `act` starts on each side, once `prepare` is done and its motion has
 * ended. The page's clock is real here.
 */
async function readAction(browser: Browser, prepare: Step, act: Step): Promise<RunningMotion[][]> {
	const read: RunningMotion[][] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const bar = await PromptBarDriver.open(page, side);
		await page.mouse.move(0, 0);
		await prepare(bar);
		await animationsDone(page);
		await holdNewMotion(bar.scope);
		await act(bar);
		read.push(await runningMotion(bar.scope));
		await page.close();
	}
	return read;
}

const kinds = (motion: RunningMotion[], kind: string): RunningMotion[] => motion.filter((entry) => entry.kind === kind);

test.describe('PromptBar motion', () => {
	test('the sources menu pops in over 180ms, and the send button takes its inks over 200ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readAction(browser, (bar) => bar.field.focus(), (bar) => bar.type('@'));
		expect(port).toEqual(reference);
		expect(port).toEqual([
			{ target: 'button Send', kind: 'transition background-color', duration: 200, delay: 0, easing: standard },
			{ target: 'button Send', kind: 'transition color', duration: 200, delay: 0, easing: standard },
			{ target: 'other', kind: 'animation', duration: 180, delay: 0, easing: strong },
			// The highlight goes to the first row, unseen.
			{ target: 'other', kind: 'transition height', duration: 220, delay: 0, easing: strong },
			{ target: 'other', kind: 'transition top', duration: 220, delay: 0, easing: strong },
		]);
	});

	test('halfway through its 180ms entrance the sources menu has a row in the same place on both sides, short of where it rests', async ({ browser }) => {
		const boxes = [];
		for (const side of sides) {
			const page = await browser.newPage();
			const bar = await PromptBarDriver.open(page, side);
			await page.mouse.move(0, 0);
			await bar.field.focus();
			await animationsDone(page);
			await holdNewMotion(bar.scope);
			await bar.type('@');
			expect(await holdAnimationsAt(bar.scope, 90)).toBeGreaterThan(0);
			const row = bar.source('scoop');
			const midway = await bar.boxOf(row);
			await holdAnimationsAt(bar.scope, 1000);
			boxes.push({ midway, rested: await bar.boxOf(row) });
			await page.close();
		}
		const [reference, port] = boxes;
		expect(port).toEqual(reference);
		// The moment sampled is one of motion: the row is smaller than at rest.
		expect(port.midway.width).toBeLessThan(port.rested.width);
	});

	test('the highlight shows over 150ms and glides to the next row over 220ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readAction(browser, (bar) => bar.type('@'), (bar) => bar.press('ArrowDown'));
		expect(port).toEqual(reference);
		expect(port).toEqual([
			{ target: 'other', kind: 'transition opacity', duration: 150, delay: 0, easing: 'ease' },
			{ target: 'other', kind: 'transition top', duration: 220, delay: 0, easing: strong },
		]);
	});

	test('in a menu that opens again the highlight glides from where it was, unseen, the same on both sides', async ({ browser }) => {
		// The highlight was on the last row and showing when the menu closed.
		const [reference, port] = await readAction(browser, async (bar) => {
			await bar.type('@');
			await bar.press('ArrowUp');
			await bar.press('Escape');
			await bar.field.fill('');
		}, (bar) => bar.type('/'));
		expect(port).toEqual(reference);
		expect(kinds(port, 'transition top')).toEqual([{ target: 'other', kind: 'transition top', duration: 220, delay: 0, easing: strong }]);
		// It was showing when the menu closed, and does not fade out in the new one.
		expect(kinds(port, 'transition opacity')).toEqual([]);
		expect(kinds(port, 'animation')).toEqual([{ target: 'other', kind: 'animation', duration: 180, delay: 0, easing: strong }]);
	});

	test('a chip pops in over 200ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readAction(browser, (bar) => bar.type('@add'), (bar) => bar.press('Enter'));
		expect(port).toEqual(reference);
		expect(kinds(port, 'animation')).toEqual([{ target: 'other', kind: 'animation', duration: 200, delay: 0, easing: strong }]);
	});

	test('the model menu pops in over 180ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readAction(browser, async () => undefined, async (bar) => {
			// At the start of a frame, so everything the press starts shares one start time.
			await bar.modelButton.evaluate((button: HTMLElement) => new Promise<void>((resolve) => requestAnimationFrame(() => {
				button.click();
				queueMicrotask(resolve);
			})));
		});
		expect(kinds(port, 'animation')).toEqual(kinds(reference, 'animation'));
		expect(kinds(port, 'animation')).toEqual([{ target: 'other', kind: 'animation', duration: 180, delay: 0, easing: strong }]);
		// The highlight goes to the selected model, unseen.
		expect(kinds(port, 'transition top')).toEqual(kinds(reference, 'transition top'));
		expect(kinds(port, 'transition top')).toEqual([{ target: 'other', kind: 'transition top', duration: 220, delay: 0, easing: strong }]);
		expect(kinds(port, 'transition opacity')).toEqual(kinds(reference, 'transition opacity'));
	});

	test('the model menu\'s highlight glides from the selected model to the one under the pointer, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readAction(browser, async (bar) => {
			await bar.click(bar.modelButton);
			await bar.page.mouse.move(0, 0);
		}, async (bar) => {
			await bar.model(prompt06.key).dispatchEvent('mouseover');
			// The reference listens for the pointer entering a row.
			await bar.model(prompt06.key).dispatchEvent('mouseenter');
		});
		expect(port).toEqual(reference);
		expect(port).toEqual([
			{ target: 'other', kind: 'transition opacity', duration: 150, delay: 0, easing: 'ease' },
			{ target: 'other', kind: 'transition top', duration: 220, delay: 0, easing: strong },
		]);
	});

	test('while listening three bars bounce over 900ms, each 150ms after the one before, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readAction(browser, async () => undefined, async (bar) => {
			await bar.dictateButton.evaluate((button: HTMLElement) => new Promise<void>((resolve) => requestAnimationFrame(() => {
				button.click();
				queueMicrotask(resolve);
			})));
		});
		expect(kinds(port, 'animation')).toEqual(kinds(reference, 'animation'));
		expect(kinds(port, 'animation')).toEqual([0, 150, 300].map((delay) => ({ target: 'other', kind: 'animation', duration: 900, delay, easing: 'ease-in-out' })));
		const colors = (motion: RunningMotion[]) => motion.filter(({ target }) => target === 'button Stop dictation');
		expect(colors(port)).toEqual(colors(reference));
		expect(colors(port)).toEqual([
			{ target: 'button Stop dictation', kind: 'transition background-color', duration: 150, delay: 0, easing: standard },
			{ target: 'button Stop dictation', kind: 'transition color', duration: 150, delay: 0, easing: standard },
		]);
	});

	test.describe('with reduced motion', () => {
		test.use({ reducedMotion: 'reduce' });

		for (const side of sides) {
			test(`the ${side} shows each menu, the highlight and a chip at once`, async ({ page }) => {
				const bar = await PromptBarDriver.openPaused(page, side);
				/** The look of the box that holds `text` and of the two around it, read as it is after two frames, without waiting for motion to end. */
				const look = async (text: string): Promise<string[]> => {
					await framesDrawn(page);
					return bar.scope.getByText(text, { exact: true }).evaluate((element) => {
						let box: Element | null = element;
						const looks: string[] = [];
						while (box && looks.length < 3) {
							const { opacity, transform } = getComputedStyle(box);
							looks.push(`${opacity} ${transform === 'none' || transform === 'matrix(1, 0, 0, 1, 0, 0)' ? 'in place' : transform}`);
							box = box.parentElement;
						}
						return looks;
					});
				};
				const settled = Array.from({ length: 3 }, () => '1 in place');

				await bar.type('@');
				await bar.expectRows(prompt03.all);
				expect(await look(prompt03.hint)).toEqual(settled);
				await bar.press('ArrowDown');
				await bar.press('ArrowDown');
				await bar.press('Enter');
				await expect(bar.field).toHaveValue(prompt03.picked);

				await bar.field.fill('@add');
				await bar.press('Enter');
				await bar.expectChips([demo.files[0]]);
				expect(await look(demo.files[0])).toEqual(settled);

				await bar.click(bar.modelButton);
				await bar.expectRows(prompt06.all);
				expect(await look(demo.models[2].tag)).toEqual(settled);
				await bar.model(prompt06.key).hover();

				// Every animation and transition that ends is capped far below a frame.
				const durations = await bar.scope.evaluate((scope) => {
					const roots: Array<Element | ShadowRoot> = [scope];
					for (let index = 0; index < roots.length; index++) {
						for (const child of roots[index].querySelectorAll('*')) {
							if (child.shadowRoot) {
								roots.push(child.shadowRoot);
							}
						}
					}
					return roots.flatMap((root) => root instanceof ShadowRoot ? root.getAnimations() : root.getAnimations({ subtree: true }))
						.map((animation) => Number(animation.effect?.getTiming().duration));
				});
				expect(Math.max(0, ...durations)).toBeLessThan(1);
			});
		}
	});
});
