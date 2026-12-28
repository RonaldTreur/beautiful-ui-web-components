// The sweep of the port: when a call plays and when it does nothing, what it
// leaves behind, and that it disturbs nothing. Its paint is compared with the
// reference in visual.spec.ts. These run on the catalog page in Chromium,
// Firefox and WebKit, wherever the browser gives a WebGL context.

import { type Page, expect, test } from '@playwright/test';
import type { BuiPromptBar } from '../../../packages/ui/src/components/prompt-bar/index.ts';
import { hasWebGL } from '../../drivers/agent-avatar.ts';
import { type FixtureOptions, PromptBarDriver } from '../../drivers/prompt-bar.ts';
import { animationsDone } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { trackDrawing } from '../agent-avatar/drawing.ts';
import { demo } from './dataset.ts';
import { modelSelected, promptSent, prompt11 } from './expected.ts';

/** The sweep's code, in the catalog's build. */
const chunk = /\/sweep-[^/]*\.js$/;

/** Opens the catalog page with its clock stopped, and with what it draws and has pending counted. */
async function open(page: Page, options: FixtureOptions = {}, webgl = true): Promise<PromptBarDriver> {
	return PromptBarDriver.openAtFixedTime(page, 'catalog', options, async () => {
		await trackPending(page);
		await trackDrawing(page, { webgl });
	});
}

async function play(bar: PromptBarDriver): Promise<void> {
	await bar.element.evaluate((element: BuiPromptBar) => element.playSweep());
}

/** Keeps the sweep's code from loading until the returned function is called. */
async function holdChunk(page: Page): Promise<() => void> {
	let load = (): void => undefined;
	const held = new Promise<void>((resolve) => {
		load = resolve;
	});
	await page.route(chunk, async (route) => {
		await held;
		await route.continue();
	});
	return load;
}

/** For each WebGL context the page got, whether it is still alive. */
async function contexts(page: Page): Promise<boolean[]> {
	return page.evaluate(() => (window.drawing?.contexts ?? []).map((context) => !context.isContextLost()));
}

/** Collects the errors the page logs, throws or leaves in a rejection from now on. */
function recordErrors(page: Page): string[] {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') {
			errors.push(message.text());
		}
	});
	return errors;
}

test.describe('bui-prompt-bar sweep', () => {
	test.beforeEach(async ({ page }) => {
		test.skip(!await hasWebGL(page), 'This browser gives no WebGL context.');
	});

	test('the canvas and its context are there only while a sweep plays, and no frame is asked for afterwards', async ({ page }) => {
		const bar = await open(page);
		const atRest = await pending(page);
		await expect(bar.canvas).toHaveCount(0);
		expect(await contexts(page)).toEqual([]);

		await bar.startSweep();
		expect(await contexts(page)).toEqual([true]);
		await expect(bar.canvas).toHaveAttribute('aria-hidden', 'true');
		// What lies in the middle of the canvas for a pointer is the field in front of it.
		expect(await bar.canvas.evaluate((canvas) => {
			const { left, top, width, height } = canvas.getBoundingClientRect();
			return (canvas.getRootNode() as ShadowRoot).elementFromPoint(left + width / 2, top + height / 2)?.localName;
		})).toBe('textarea');
		await expect(bar.canvas).toHaveCSS('pointer-events', 'none');
		await expect(bar.canvas).toHaveCSS('border-top-left-radius', '14px');

		await bar.advance(500);
		await expect(bar.canvas).toHaveCount(1);
		await bar.advance(prompt11.over - 500);
		await expect(bar.canvas).toHaveCount(0);
		expect(await contexts(page)).toEqual([false]);
		expect(await pending(page)).toEqual(atRest);
		// The pick is the only event.
		await bar.expectEvents([modelSelected(demo.sweepModel)]);
	});

	test('a call plays nothing more during a sweep, while its code loads and on a detached element', async ({ page }) => {
		const load = await holdChunk(page);
		const bar = await open(page);
		await bar.element.evaluate((element: BuiPromptBar) => {
			const parent = element.parentElement;
			element.remove();
			element.playSweep();
			parent?.append(element);
		});
		const requested = page.waitForRequest(chunk);
		await play(bar);
		await requested;
		await play(bar);
		await expect(bar.canvas).toHaveCount(0);
		load();
		await expect(bar.canvas).toHaveCount(1);
		await bar.advance(300);
		await play(bar);
		await expect(bar.canvas).toHaveCount(1);
		// The sweep that played ends when it would have, and no other follows.
		await bar.advance(prompt11.over - 300);
		await expect(bar.canvas).toHaveCount(0);
		await bar.advance(prompt11.over);
		expect(await contexts(page)).toEqual([false]);

		await play(bar);
		await expect(bar.canvas).toHaveCount(1);
		expect(await contexts(page)).toEqual([false, true]);
	});

	test('what the host and the person do during a sweep does not stop it, and it leaves the draft, the caret, focus and an open menu alone', async ({ page }) => {
		const bar = await open(page);
		await bar.type('Compare @');
		await bar.press('ArrowDown');
		const before = { field: await bar.fieldState(), rows: await bar.rows() };
		await play(bar);
		await expect(bar.canvas).toHaveCount(1);
		await bar.element.evaluate((element: BuiPromptBar, { sources, models }) => {
			element.setSources(sources);
			element.setModels(models);
			element.setAttachments([{ id: 'a', name: 'menu.pdf' }]);
			element.setLabels({ send: 'Send' });
			element.variant = 'pill';
			element.tall = true;
			element.model = models[2].key;
		}, demo);
		await bar.advance(300);
		await expect(bar.canvas).toHaveCount(1);
		expect({ field: await bar.fieldState(), rows: await bar.rows() }).toEqual(before);
		expect(await bar.focusPlace()).toBe('field');
		await bar.advance(prompt11.over - 300);
		await expect(bar.canvas).toHaveCount(0);
		expect(await contexts(page)).toEqual([false]);
		expect({ field: await bar.fieldState(), rows: await bar.rows() }).toEqual(before);
		expect(await bar.focusPlace()).toBe('field');
		await bar.expectEvents([]);
	});

	test('removing the element ends its sweep and leaves nothing behind; back in the page, a call plays one sweep', async ({ page }) => {
		const bar = await open(page);
		// Only the fixture: what is left is this one's.
		await page.evaluate(() => {
			for (const other of document.querySelectorAll('bui-prompt-bar:not([data-example="fixture"])')) {
				other.remove();
			}
		});
		await play(bar);
		await expect(bar.canvas).toHaveCount(1);
		await bar.advance(200);
		expect((await pending(page)).frames).toBeGreaterThan(0);
		const element = await bar.element.elementHandle();
		const left = await bar.element.evaluate(async (element) => {
			(window as unknown as { parent: Element | null }).parent = element.parentElement;
			element.remove();
			await Promise.resolve();
			return element.shadowRoot?.querySelectorAll('canvas').length;
		});
		expect(left).toBe(0);
		expect(await contexts(page)).toEqual([false]);
		expect(await pending(page)).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });

		await element?.evaluate((element) => (window as unknown as { parent: Element }).parent.append(element));
		await play(bar);
		await expect(bar.canvas).toHaveCount(1);
		expect(await contexts(page)).toEqual([false, true]);
		await bar.advance(prompt11.over);
		await expect(bar.canvas).toHaveCount(0);
		expect(await contexts(page)).toEqual([false, false]);
	});

	test('an element removed while the code loads plays nothing when it has loaded', async ({ page }) => {
		const load = await holdChunk(page);
		const bar = await open(page);
		await play(bar);
		await bar.element.evaluate((element) => {
			const parent = element.parentElement;
			element.remove();
			parent?.append(element);
		});
		load();
		// The next call loads the same code, so once it plays the first has had its turn.
		await play(bar);
		await expect(bar.canvas).toHaveCount(1);
		expect(await contexts(page)).toEqual([true]);
	});

	test('a context the browser takes away ends the sweep, and the next call plays', async ({ page }) => {
		const bar = await open(page);
		await play(bar);
		await expect(bar.canvas).toHaveCount(1);
		await bar.advance(100);
		await page.evaluate(() => window.drawing?.lose());
		await expect(bar.canvas).toHaveCount(0);
		expect((await pending(page)).frames).toBe(0);
		await play(bar);
		await expect(bar.canvas).toHaveCount(1);
		expect(await contexts(page)).toEqual([false, true]);
	});

	// In real time and without the counters, which keep every context they count. WebKit frees the place of a released
	// context when it collects it, which takes a moment and cannot happen while something refers to it (decision 0036).
	test('twenty bars sweep in turn, and a context the page made first stays alive', async ({ page }) => {
		test.slow();
		await PromptBarDriver.open(page, 'catalog');
		const result = await page.evaluate(async (count) => {
			const own = document.createElement('canvas').getContext('webgl');
			const bars = Array.from({ length: count }, () => document.createElement('bui-prompt-bar'));
			document.querySelector('main')?.append(...bars);
			let played = 0;
			for (const bar of bars) {
				await new Promise<void>((resolve) => {
					const observer = new MutationObserver(() => {
						if (!bar.shadowRoot?.querySelector('canvas')) {
							observer.disconnect();
							played++;
							resolve();
						}
					});
					observer.observe(bar.shadowRoot as ShadowRoot, { subtree: true, childList: true });
					bar.playSweep();
				});
			}
			return { played, ownIsAlive: own?.isContextLost() === false };
		}, 20);
		expect(result).toEqual({ played: 20, ownIsAlive: true });
	});

	test('when the code does not load nothing plays and no error escapes, and the next call plays', async ({ page }) => {
		const bar = await open(page);
		const thrown: string[] = [];
		page.on('pageerror', (error) => thrown.push(error.message));
		await page.route(chunk, (route) => route.abort());
		const failed = page.waitForEvent('requestfailed', (request) => chunk.test(request.url()));
		await play(bar);
		await failed;
		await expect(bar.canvas).toHaveCount(0);
		await page.unroute(chunk);
		// The failure reaches the element a moment after the request fails. A call before that does nothing.
		await expect(async () => {
			await play(bar);
			await expect(bar.canvas).toHaveCount(1, { timeout: 250 });
		}).toPass();
		expect(await contexts(page)).toEqual([true]);
		expect(thrown).toEqual([]);
	});

	for (const theme of ['light', 'dark'] as const) {
		test(`after a sweep the automated accessibility check finds nothing in the ${theme} theme`, async ({ page, browserName }) => {
			test.skip(browserName !== 'chromium', 'The automated accessibility check runs in the pinned Chromium.');
			const bar = await open(page, { theme });
			await bar.startSweep();
			await bar.advance(prompt11.over);
			await expect(bar.canvas).toHaveCount(0);
			// The check waits on timers of its own.
			await page.clock.resume();
			await page.mouse.move(0, 0);
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
		});
	}
});

test('under reduced motion a call adds no canvas and loads no code', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const requests: string[] = [];
	page.on('request', (request) => requests.push(request.url()));
	const bar = await open(page);
	await bar.pickModel(demo.sweepModel);
	await play(bar);
	await bar.advance(prompt11.over);
	await expect(bar.canvas).toHaveCount(0);
	expect(await contexts(page)).toEqual([]);
	expect(requests.filter((url) => chunk.test(url))).toEqual([]);
	expect(await bar.shownModel()).toBe(demo.models[0].name);
});

test('without WebGL a call plays nothing and logs no error, the model changes and a prompt is sent', async ({ page }) => {
	const errors = recordErrors(page);
	const bar = await open(page, {}, false);
	const loaded = page.waitForResponse(chunk);
	await bar.pickModel(demo.sweepModel);
	await loaded;
	// The element asked for a context, and got none.
	await expect.poll(() => page.evaluate(() => window.drawing?.attempts)).toBeGreaterThan(0);
	await expect(bar.canvas).toHaveCount(0);
	expect(await bar.shownModel()).toBe(demo.models[0].name);
	await bar.type('Which flavor sold best?');
	await bar.press('Enter');
	await bar.expectEvents([modelSelected(demo.sweepModel), promptSent('Which flavor sold best?', [], demo.sweepModel)]);
	expect(errors).toEqual([]);
});
