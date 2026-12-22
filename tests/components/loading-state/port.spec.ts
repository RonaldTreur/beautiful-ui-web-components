// Checks of <bui-loading-state> that have no counterpart on the reference: its
// own host API, its defaults, cleanup, accessibility and theming. They run on
// the catalog page in Chromium, Firefox and WebKit. docs/decisions/0012-loading-state.md
// records each difference from upstream that they pin.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiLoadingState } from '../../../packages/ui/src/components/loading-state/index.ts';
import { LoadingStateDriver } from '../../drivers/loading-state.ts';
import { runningMotion } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { missingClip } from './dataset.ts';
import { gridMotion, statusSnapshot, videoUnavailable } from './expected.ts';

const themes = ['light', 'dark'] as const;

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

/** What the video element of an instance has loaded: the file's name, or null without an address. */
function loadedFile(element: Locator): Promise<string | null> {
	return element.locator('video').evaluate((video: HTMLVideoElement) => video.hasAttribute('src') ? video.src.split('/').pop() ?? '' : null);
}

test.describe('bui-loading-state on the catalog page', () => {
	for (const theme of themes) {
		test(`an automated accessibility check passes in the ${theme} theme, with a video, a failed video and no video`, async ({ page }) => {
			// The page's clock is real here: axe waits on timers of its own.
			for (const video of ['clip', 'missing', 'none'] as const) {
				const loading = await LoadingStateDriver.open(page, 'catalog', { theme, dataset: 'surfer', video });
				if (video === 'clip') {
					await expect(loading.video).toBeVisible();
				} else {
					await expect(loading.status.getByText(videoUnavailable)).toBeVisible();
				}
				expect(await axeViolations(page), video).toEqual([]);
			}
		});

		test(`the elapsed time is drawn in the muted ink in the ${theme} theme`, async ({ page }) => {
			const loading = await LoadingStateDriver.open(page, 'catalog', { theme });
			const [muted] = await computeIn(page, [{ property: 'color', value: themeValue('--theme-bui-text-muted', theme) }]);
			await expect(loading.time).toHaveCSS('color', muted);
		});
	}

	test('the element has no controls: nothing in it takes focus, with or without a video', async ({ page }) => {
		for (const video of ['clip', 'none'] as const) {
			const loading = await LoadingStateDriver.open(page, 'catalog', { dataset: 'surfer', video });
			await expect(loading.scope.getByRole('button').or(loading.scope.getByRole('link'))).toHaveCount(0);
			await page.keyboard.press('Tab');
			expect(await loading.element.evaluate((element) => element.matches(':focus-within') || element.shadowRoot?.activeElement !== null)).toBe(false);
		}
	});

	test('without attributes it is the drive loader labelled "Loading", and has no video', async ({ page }) => {
		await LoadingStateDriver.open(page, 'catalog');
		const plain = region(page, 'Default').locator('bui-loading-state');
		await expect(plain.getByRole('status').getByText('Loading', { exact: true })).toBeVisible();
		expect(await runningMotion(region(page, 'Default'))).toEqual(gridMotion('drive'));
		expect(await plain.evaluate((element: BuiLoadingState) => [element.variant, element.label, element.videoSrc])).toEqual(['drive', 'Loading', '']);
		await expect(plain.locator('video')).toBeHidden();
		await expect(plain.getByText(videoUnavailable)).toBeHidden();
	});

	test('the label shows as text, never as markup, and an empty one shows nothing', async ({ page }) => {
		const loading = await LoadingStateDriver.openAtStart(page, 'catalog');
		await loading.setLabel('<img src=x onerror=alert(1)> & more');
		await loading.expectStatus('<img src=x onerror=alert(1)> & more', '0.0s');
		expect(await loading.element.evaluate((element) => element.shadowRoot?.querySelectorAll('img').length)).toBe(0);

		await loading.setLabel('');
		expect(await loading.status.ariaSnapshot()).toBe('- status: 0.0s');
		// Removed, the attribute's default is back.
		await loading.element.evaluate((element) => element.removeAttribute('label'));
		await loading.expectStatus('Loading', '0.0s');
	});

	test('changing the variant keeps the grid, the label and the time where they are; an unknown variant is drive', async ({ page }) => {
		const loading = await LoadingStateDriver.openAtStart(page, 'catalog', { dataset: 'dots', video: 'none' });
		expect(await loading.cells()).toHaveLength(9);
		await loading.markCell(4, 'middle');
		await mark(loading.time, 'time');
		await loading.advance(800);

		for (const [variant, pattern] of [['orbit', 'orbit'], ['surfer', 'drive'], ['spiral', 'drive'], ['dots', 'dots']] as const) {
			await loading.setVariant(variant);
			const running = (await runningMotion(loading.scope)).filter(({ easing }) => easing === 'ease-in-out');
			const expected = gridMotion(pattern).filter(({ easing }) => easing === 'ease-in-out');
			// The surfer without a video shows the fallback, which has a drive grid of its own.
			expect(running, variant).toEqual(variant === 'surfer'
				? [...expected, ...expected].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
				: expected);
			await expect(loading.status.getByText(videoUnavailable)).toBeVisible({ visible: variant === 'surfer' });
		}
		expect((await loading.cells()).map((cell) => cell.mark)).toEqual([null, null, null, null, 'middle', null, null, null, null]);
		await expect(loading.time).toHaveAttribute('data-test-mark', 'time');
		await expect(loading.time).toHaveText('0.8s');
	});

	test('the video: none without video-src, loaded only for the surfer, and the fallback for good after a failure, until the address changes', async ({ page }) => {
		const loading = await LoadingStateDriver.open(page, 'catalog', { dataset: 'surfer', video: 'none' });
		const fallback = loading.status.getByText(videoUnavailable);
		await expect(fallback).toBeVisible();
		await expect(loading.video).toBeHidden();
		expect(await loadedFile(loading.element)).toBeNull();

		// An address that fails: the fallback stays, and the address is let go of.
		const requests: string[] = [];
		page.on('request', (request) => requests.push(new URL(request.url()).pathname.split('/').pop() ?? ''));
		await loading.element.evaluate((element: BuiLoadingState, src) => {
			element.videoSrc = src;
		}, missingClip);
		await expect.poll(() => requests).toContain(missingClip);
		await expect(fallback).toBeVisible();
		await expect.poll(() => loadedFile(loading.element)).toBeNull();
		// The same address again, by way of another variant: it is not tried again.
		const tried = requests.filter((file) => file === missingClip).length;
		await loading.setVariant('drive');
		await loading.setVariant('surfer');
		await expect(fallback).toBeVisible();
		await page.waitForTimeout(300);
		expect(requests.filter((file) => file === missingClip).length).toBe(tried);

		// A new address is tried, and plays.
		const clip = await region(page, 'Surfer').locator('bui-loading-state').getAttribute('video-src');
		await loading.element.evaluate((element, src) => element.setAttribute('video-src', src ?? ''), clip);
		await expect(loading.video).toBeVisible();
		await expect(fallback).toBeHidden();
		await expect.poll(async () => (await loading.videoState()).paused).toBe(false);
		expect((await loading.videoState()).muted).toBe(true);

		// Another variant lets go of the video. Back, it loads again.
		await loading.setVariant('orbit');
		await expect(loading.video).toBeHidden();
		expect(await loadedFile(loading.element)).toBeNull();
		await loading.setVariant('surfer');
		await expect(loading.video).toBeVisible();
		await expect.poll(async () => (await loading.videoState()).paused).toBe(false);

		// Without the attribute, the fallback is back.
		await loading.element.evaluate((element) => element.removeAttribute('video-src'));
		await expect(fallback).toBeVisible();
		expect(await loadedFile(loading.element)).toBeNull();
	});

	test('setLabels replaces the fallback\'s text, reverts what is left out, refuses input of the wrong shape and works before connection', async ({ page }) => {
		const loading = await LoadingStateDriver.openAtStart(page, 'catalog', { dataset: 'surfer', video: 'none' });
		await loading.expectStatus(loading.dataset.label, '0.0s', videoUnavailable);
		// The catalog's own example.
		await expect(region(page, 'Custom fallback text').getByText('Nothing to watch')).toBeVisible();

		await loading.element.evaluate((element: BuiLoadingState) => element.setLabels({ videoUnavailable: 'No film today' }));
		await loading.expectStatus(loading.dataset.label, '0.0s', 'No film today');

		const refused = await loading.element.evaluate((element: BuiLoadingState) => {
			const inputs: unknown[] = [null, 'text', ['Video'], { title: 'Video' }, { videoUnavailable: 3 }, { videoUnavailable: '' }, { videoUnavailable: ' \u200b ' }];
			return inputs.map((input) => {
				try {
					element.setLabels(input as never);
					return 'accepted';
				} catch (error) {
					return error instanceof TypeError ? 'TypeError' : 'other';
				}
			});
		});
		expect(refused).toEqual(Array.from({ length: 7 }, () => 'TypeError'));
		await loading.expectStatus(loading.dataset.label, '0.0s', 'No film today');

		await loading.element.evaluate((element: BuiLoadingState) => element.setLabels({}));
		await loading.expectStatus(loading.dataset.label, '0.0s', videoUnavailable);

		// Before it connects: the label is there when it does.
		await page.evaluate(() => {
			const early = document.createElement('bui-loading-state');
			early.variant = 'surfer';
			early.setLabels({ videoUnavailable: 'Set early' });
			early.dataset.example = 'early';
			document.querySelector('main')?.append(early);
		});
		await expect(page.locator('bui-loading-state[data-example="early"]').getByText('Set early')).toBeVisible();
	});

	test('each instance counts from its own connection, and a detached one does not count', async ({ page }) => {
		const loading = await LoadingStateDriver.openAtStart(page, 'catalog');
		await loading.advance(5_000);
		await page.evaluate(() => {
			const late = document.createElement('bui-loading-state');
			late.dataset.example = 'late';
			document.querySelector('main')?.append(late);
		});
		const late = page.locator('bui-loading-state[data-example="late"]').getByRole('status');
		await loading.advance(2_000);
		await expect(loading.time).toHaveText('7.0s');
		expect(await late.ariaSnapshot()).toBe(statusSnapshot('Loading', '2.0s'));

		// Detached for a minute, then back: from zero, not from 7 seconds or 67.
		await loading.element.evaluate((element) => {
			const parent = element.parentElement;
			element.remove();
			(window as unknown as { detached: { parent: HTMLElement | null; element: Element } }).detached = { parent, element };
		});
		await page.clock.runFor(60_000);
		await page.evaluate(() => {
			const { parent, element } = (window as unknown as { detached: { parent: HTMLElement; element: Element } }).detached;
			parent.append(element);
		});
		await expect(loading.time).toHaveText('0.0s');
		await loading.advance(300);
		await expect(loading.time).toHaveText('0.3s');
		expect(await late.ariaSnapshot()).toBe(statusSnapshot('Loading', '1m 2.3s'));
	});

	test('the element is as wide as its content, and the video card is 224px wide', async ({ page }) => {
		const loading = await LoadingStateDriver.open(page, 'catalog', { dataset: 'surfer', video: 'none' });
		const [element, status] = await loading.element.evaluate((element) =>
			[element.getBoundingClientRect().width, element.shadowRoot?.querySelector('[role="status"]')?.getBoundingClientRect().width]);
		expect(element).toBe(224);
		expect(status).toBe(224);

		const grid = await LoadingStateDriver.open(page, 'catalog', { dataset: 'drive' });
		const width = (await grid.element.boundingBox())?.width ?? 0;
		expect(width).toBeGreaterThan(100);
		expect(width).toBeLessThan(224);
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await LoadingStateDriver.open(page, 'catalog', { theme });
			const instances = {
				'Unthemed': themeValue('--theme-bui-text-muted', theme),
				'Container override': 'var(--global-bui-color-gray-731)',
				'Instance override': 'var(--global-bui-color-gray-506)',
			};
			const controls: string[] = [];
			for (const [name, color] of Object.entries(instances)) {
				const container = region(page, name);
				const time = container.getByRole('status').getByText(/^\d+\.\ds$/);
				const [ink] = await computeIn(page, [{ property: 'color', value: color }]);
				await expect(time, `${name}: elapsed time`).toHaveCSS('color', ink);
				// The styled host's own font family and size do not reach inside.
				await expect(time).toHaveCSS('font-family', /^"?BUI JetBrains Mono"?,/);
				await expect(time).toHaveCSS('font-size', '12px');
				await expect(container.getByText('Churning')).toHaveCSS('font-family', /^"?BUI Inter"?,/);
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

test.describe('bui-loading-state on detaching', () => {
	test.beforeEach(async ({ page }) => {
		await trackPending(page);
	});

	test('detaching leaves no timer, listener or video behind; reconnecting starts one timer and plays the video again', async ({ page }) => {
		const loading = await LoadingStateDriver.open(page, 'catalog', { dataset: 'surfer', video: 'clip' });
		await expect.poll(async () => (await loading.videoState()).paused).toBe(false);
		// Only the fixture: the page's other instances go, so what is left is this one's.
		await page.evaluate(() => {
			for (const other of document.querySelectorAll('bui-loading-state:not([data-example="fixture"])')) {
				other.remove();
			}
		});
		// One timer for the elapsed time and one listener, for the video's error.
		expect(await pending(page)).toEqual({ timeouts: 0, intervals: 1, frames: 0, observed: 0, listeners: 1 });

		const detached = await loading.element.evaluate((element) => {
			const parent = element.parentElement;
			const video = element.shadowRoot?.querySelector('video');
			element.remove();
			(window as unknown as { detached: { parent: HTMLElement | null; element: Element } }).detached = { parent, element };
			return { pending: window.pendingWork?.(), src: video?.getAttribute('src'), paused: video?.paused };
		});
		expect(detached).toEqual({ pending: { timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 }, src: null, paused: true });

		// Reconnected twice: one timer, one listener, and the video plays from its start.
		await page.evaluate(() => {
			const { parent, element } = (window as unknown as { detached: { parent: HTMLElement; element: Element } }).detached;
			parent.append(element);
			element.remove();
			parent.append(element);
		});
		expect(await pending(page)).toEqual({ timeouts: 0, intervals: 1, frames: 0, observed: 0, listeners: 1 });
		await expect(loading.video).toBeVisible();
		await expect.poll(async () => (await loading.videoState()).paused).toBe(false);
		await expect(loading.time).toHaveText(/^[0-2]\.\ds$/);
	});
});

test.describe('bui-loading-state with reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });

	test('the grid rests at once, without each cell waiting for its turn, and the time still counts', async ({ page }) => {
		const loading = await LoadingStateDriver.openAtStart(page, 'catalog', { dataset: 'orbit' });
		expect((await loading.cells()).map((cell) => cell.delay)).toEqual(['0s', '0s', '0s', '0s', '0s', '0s', '0s', '0s', '0s']);
		await expect.poll(() => runningMotion(loading.scope)).toEqual([]);
		expect((await loading.cells()).map((cell) => cell.opacity)).toEqual([0.15, 0.15, 0.15, 0.15, 0.07, 0.15, 0.15, 0.15, 0.15]);
		await loading.advance(61_000);
		await expect(loading.time).toHaveText('1m 1.0s');

		// The surfer's card and video appear without an entrance left running.
		await loading.setVariant('surfer');
		await expect(loading.video).toBeVisible();
		await expect.poll(() => runningMotion(loading.scope)).toEqual([]);
	});
});
