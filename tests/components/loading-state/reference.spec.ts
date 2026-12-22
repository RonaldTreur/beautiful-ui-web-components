// Upstream behavior that only the reference has, observed on its production
// build. Decision 0012 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { LoadingStateDriver, fixtureUrl } from '../../drivers/loading-state.ts';
import { axeViolations } from '../../support/axe.ts';
import { videoUnavailable } from './expected.ts';

test.describe('LoadingState reference: what the port changes', () => {
	test('without videoSrc, the video is a clip on upstream\'s own storage', async ({ page, baseURL }) => {
		const foreign: string[] = [];
		await page.route((url) => url.origin !== new URL(baseURL ?? '').origin, (route) => {
			foreign.push(route.request().url());
			// Answered here, so no test reaches upstream's storage. An aborted request raises no error on the
			// video in WebKit on Linux; an answer that is not a video does in every engine.
			return route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' });
		});
		await page.goto(fixtureUrl('reference', { dataset: 'surfer', video: 'default' }));
		await expect.poll(() => [...new Set(foreign)]).toEqual(['https://95dnc2a95qgwt9ff.public.blob.vercel-storage.com/subway-surfers-min.mp4']);
		// It fails to load, and the fallback shows.
		await expect(page.getByRole('status').getByText(videoUnavailable)).toBeVisible();
	});

	test('the elapsed time fails the contrast check in both themes', async ({ page }) => {
		for (const theme of ['light', 'dark'] as const) {
			const loading = await LoadingStateDriver.open(page, 'reference', { theme });
			const contrast = (await axeViolations(page)).filter(({ rule }) => rule === 'color-contrast');
			expect(contrast, theme).toHaveLength(1);
			await expect(loading.time).toHaveCSS('font-size', '12px');
		}
	});

	test('with reduced motion each cell still waits for its turn before it comes to rest', async ({ browser }) => {
		const context = await browser.newContext({ reducedMotion: 'reduce' });
		const page = await context.newPage();
		const loading = await LoadingStateDriver.open(page, 'reference', { dataset: 'orbit' });
		expect((await loading.cells()).map((cell) => cell.delay)).toEqual(['0s', '0.11s', '0.22s', '0.77s', '0s', '0.33s', '0.66s', '0.55s', '0.44s']);
		await context.close();
	});
});
