// Paired LoadingState scenarios. Each test runs the same actions against the
// React reference route and the catalog page, in Chromium, Firefox and WebKit,
// and checks the same visible outcome on both. Where the port's approved
// behavior differs from the reference, the test checks each side against its
// own value in expected.ts, so a change on either side is noticed.
//
// Playwright's clock stands in for the page's timers, so the elapsed time is
// checked to the tenth of a second.

import { expect, test } from '@playwright/test';
import { LoadingStateDriver, fixtureUrl, sides } from '../../drivers/loading-state.ts';
import { loadingStateDatasetNames, orbit } from './dataset.ts';
import { afterSlowMinute, elapsedSteps, videoUnavailable } from './expected.ts';

for (const side of sides) {
	const own = side === 'catalog' ? 'port' : 'reference';

	test.describe(`LoadingState scenarios on the ${side}`, () => {
		test('refuses an unknown dataset, frame or video instead of falling back', async ({ page }) => {
			for (const [option, value] of [['dataset', 'nine'], ['frame', 'tiny'], ['video', 'film']]) {
				const url = fixtureUrl(side).replace(new RegExp(`${option}=[a-z]+`), `${option}=${value}`);
				await page.goto(url);
				await expect(page.getByRole('alert')).toContainText(`Unknown ${option} "${value}"`);
				await expect(page.getByRole('status')).toHaveCount(0);
			}
		});

		for (const dataset of loadingStateDatasetNames) {
			test(`LOAD-01 · ${dataset}: the label, and the time from 0.0s through a minute to 10m 0.0s`, async ({ page }) => {
				const loading = await LoadingStateDriver.openAtStart(page, side, { dataset });
				await loading.alone();
				for (const { advance, shows } of elapsedSteps) {
					await loading.advance(advance);
					await expect(loading.time).toHaveText(shows);
					// The whole loader is one status region: the label, then the time.
					await loading.expectStatus(loading.dataset.label, shows);
				}
			});
		}

		test('LOAD-02 · a minute in which the timer runs once', async ({ page }) => {
			const loading = await LoadingStateDriver.openAtStart(page, side);
			await loading.jump(60_000);
			await expect(loading.time).toHaveText(afterSlowMinute[own]);
			// From there both count on in tenths.
			await loading.advance(300);
			await expect(loading.time).toHaveText(own === 'port' ? '1m 0.3s' : '0.4s');
		});

		test('LOAD-03 · a new label or variant keeps the time; a loader put back in the page starts from zero', async ({ page }) => {
			const loading = await LoadingStateDriver.openAtStart(page, side);
			await loading.advance(4_200);
			await expect(loading.time).toHaveText('4.2s');

			await loading.setLabel('Archiving vendor');
			await loading.expectStatus('Archiving vendor', '4.2s');
			await loading.setVariant(orbit.variant);
			await loading.advance(100);
			await loading.expectStatus('Archiving vendor', '4.3s');
			await loading.setVariant('surfer');
			await expect(loading.video).toBeVisible();
			await loading.advance(100);
			await expect(loading.time).toHaveText('4.4s');

			await loading.reconnect();
			await expect(loading.time).toHaveText('0.0s');
			await loading.advance(700);
			await expect(loading.time).toHaveText('0.7s');
		});

		test('LOAD-04 · surfer with a clip: the video is muted, loops, plays inline and starts by itself', async ({ page }) => {
			const loading = await LoadingStateDriver.open(page, side, { dataset: 'surfer', video: 'clip' });
			await expect(loading.video).toBeVisible();
			await expect(loading.status.getByText(videoUnavailable)).toBeHidden();
			await expect.poll(async () => (await loading.videoState()).paused).toBe(false);
			expect(await loading.videoState()).toMatchObject({ muted: true, loop: true, autoplay: true, playsInline: true, controls: false });
			expect((await loading.videoState()).file).toMatch(/^clip-.+\.webm$/);
			// It plays: its time moves on. The clip is 2 seconds long and loops, so it never ends.
			const position = (): Promise<number> => loading.video.evaluate((video: HTMLVideoElement) => video.currentTime);
			const before = await position();
			await expect.poll(async () => await position() !== before).toBe(true);
			await page.waitForTimeout(2_500);
			expect(await loading.video.evaluate((video: HTMLVideoElement) => [video.paused, video.ended])).toEqual([false, false]);
			// 224 by 126: the 16:9 card.
			expect(await loading.video.boundingBox()).toMatchObject({ width: 224, height: 126 });
		});

		test('LOAD-05 · surfer with a clip that fails to load: the fallback takes the video\'s place', async ({ page }) => {
			const loading = await LoadingStateDriver.open(page, side, { dataset: 'surfer', video: 'missing' });
			await expect(loading.status.getByText(videoUnavailable)).toBeVisible();
			await expect(loading.video).toBeHidden();
			await expect(loading.status.getByText(loading.dataset.label, { exact: true })).toBeVisible();
			// For good: it does not try again by itself.
			await page.waitForTimeout(1_000);
			await expect(loading.status.getByText(videoUnavailable)).toBeVisible();
			await expect(loading.video).toBeHidden();
		});

		test('LOAD-06 · what the status region exposes: the label, the time and the fallback\'s text', async ({ page }) => {
			const grid = await LoadingStateDriver.openAtStart(page, side);
			await grid.advance(1_500);
			await grid.expectStatus(grid.dataset.label, '1.5s');
			// The time is part of the live region, so each tenth changes its text.
			await grid.advance(100);
			await grid.expectStatus(grid.dataset.label, '1.6s');
			for (const attribute of ['aria-live', 'aria-atomic', 'aria-label', 'aria-busy']) {
				await expect(grid.status).not.toHaveAttribute(attribute);
			}

			const failed = await LoadingStateDriver.openAtStart(page, side, { dataset: 'surfer', video: 'missing' });
			await expect(failed.status.getByText(videoUnavailable)).toBeVisible();
			await failed.expectStatus(failed.dataset.label, '0.0s', videoUnavailable);
		});
	});
}
