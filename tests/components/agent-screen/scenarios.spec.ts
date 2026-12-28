// Paired AgentScreen scenarios. Each test runs the same actions against the
// React reference route and the catalog page, in Chromium, Firefox and WebKit,
// and checks the same visible outcome on both. Where the port's approved
// behavior differs from the reference, the test checks each side against its
// own value in expected.ts, so a change on either side is noticed. The events
// are the port's alone.

import { expect, test } from '@playwright/test';
import { AgentScreenDriver, fixtureUrl, sides } from '../../drivers/agent-screen.ts';
import { animationsDone } from '../../support/animations.ts';
import { agentScreenDatasets } from './dataset.ts';
import {
	afterSlowMinute,
	closed,
	opened,
	overflowAfter,
	recordingEnded,
	recordingStarted,
	recordingSteps,
	shownMedia,
} from './expected.ts';

for (const side of sides) {
	const own = side === 'catalog' ? 'port' : 'reference';

	test.describe(`AgentScreen scenarios on the ${side}`, () => {
		test('refuses an unknown dataset or frame instead of falling back', async ({ page }) => {
			for (const [option, value] of [['dataset', 'nine'], ['frame', 'tiny']]) {
				await page.goto(fixtureUrl(side).replace(new RegExp(`${option}=[a-z]+`), `${option}=${value}`));
				await expect(page.getByRole('alert')).toContainText(`Unknown ${option} "${value}"`);
			}
		});

		test('SCREEN-01 · open, record, collapse, reopen and end: the time ran on while the viewer was closed', async ({ page }) => {
			const screen = await AgentScreenDriver.openWithClock(page, side);
			await screen.openViewer();
			await expect(screen.time).toBeHidden();
			await screen.teach.click();
			await expect(screen.teach).toBeHidden();
			await expect(screen.end).toBeVisible();
			await screen.advance(5_000);
			await expect(screen.time).toHaveText('00:05');

			await screen.collapse.click();
			await expect(screen.viewer).toBeHidden();
			await screen.advance(60_000);
			await screen.openViewer();
			await expect(screen.time).toHaveText('01:05');
			await screen.end.click();
			await expect(screen.time).toBeHidden();
			await expect(screen.end).toBeHidden();
			await expect(screen.teach).toBeVisible();
			await screen.expectEvents([opened, recordingStarted, closed, opened, recordingEnded]);
		});

		test('SCREEN-02 · the time from 00:00 through a minute, and from 00:00 again after a second start', async ({ page }) => {
			const screen = await AgentScreenDriver.openWithClock(page, side);
			await screen.openViewer();
			for (let start = 0; start < 2; start++) {
				await screen.teach.click();
				for (const { advance, shows } of recordingSteps) {
					await screen.advance(advance);
					await expect(screen.time).toHaveText(shows);
				}
				await screen.end.click();
				await screen.advance(3_000);
			}
		});

		test('SCREEN-03 · a minute in which the timer runs once', async ({ page }) => {
			const screen = await AgentScreenDriver.openWithClock(page, side);
			await screen.openViewer();
			await screen.teach.click();
			await screen.jump(60_000);
			await expect(screen.time).toHaveText(afterSlowMinute[own]);
		});

		test('SCREEN-04 · the card and its button open the viewer; Collapse, Escape and the backdrop close it; a press inside does not', async ({ page }) => {
			const screen = await AgentScreenDriver.open(page, side);
			const closings = [() => screen.collapse.click(), () => page.keyboard.press('Escape'), () => screen.pressBackdrop()];
			for (const close of closings) {
				await screen.openViewer();
				await screen.media('viewer').click();
				await expect(screen.viewer).toBeVisible();
				await close();
				await expect(screen.viewer).toBeHidden();

				await screen.openButton.click();
				await expect(screen.viewer).toBeVisible();
				await close();
				await expect(screen.viewer).toBeHidden();
			}
			await screen.expectEvents(closings.flatMap(() => [opened, closed, opened, closed]));
		});

		for (const dataset of ['image', 'clip', 'missing', 'none'] as const) {
			test(`SCREEN-05 · ${dataset}: what the card and the viewer show`, async ({ page }) => {
				const screen = await AgentScreenDriver.open(page, side, { dataset });
				await screen.expectMedia('card', shownMedia[dataset].card[own]);
				await screen.openViewer();
				await screen.expectMedia('viewer', shownMedia[dataset].viewer[own]);
				if (dataset === 'clip') {
					for (const place of ['card', 'viewer'] as const) {
						await expect.poll(() => screen.media(place).evaluate((video: HTMLVideoElement) =>
							[video.paused, video.muted, video.loop, video.controls, video.hasAttribute('playsinline')])).toEqual([false, true, true, false, true]);
					}
				}
			});
		}

		test('SCREEN-06 · the connecting state: no Open button and no opening; set and removed while the viewer is open', async ({ page }) => {
			const screen = await AgentScreenDriver.open(page, side, { dataset: 'loading' });
			await expect(screen.connecting('card')).toBeVisible();
			await expect(screen.openButton).toBeHidden();
			await screen.expectMedia('card', null);
			await screen.pressCard();
			await expect(screen.viewer).toBeHidden();

			await screen.setLoading(false);
			await expect(screen.connecting('card')).toBeHidden();
			await screen.expectMedia('card', shownMedia.image.card[own]);
			await screen.openViewer();
			await screen.teach.click();
			await screen.setLoading(true);
			await expect(screen.connecting('viewer')).toBeVisible();
			await screen.expectMedia('viewer', null);
			await expect(screen.end).toBeVisible();
			await screen.setLoading(false);
			await expect(screen.connecting('viewer')).toBeHidden();
			await screen.expectMedia('viewer', shownMedia.image.viewer[own]);
			await screen.expectEvents([opened, recordingStarted]);
		});

		test('SCREEN-07 · the drawn pointer: at rest on the card, and in place of the mouse over the viewer\'s screen', async ({ page }) => {
			const screen = await AgentScreenDriver.open(page, side);
			await animationsDone(page, { frames: false });
			const card = await screen.cardBox();
			const resting = await screen.drawnPointer('card');
			expect(resting?.x).toBeCloseTo(card.width * 0.42, 0);
			expect(resting?.y).toBeCloseTo(card.height * 0.53, 0);

			await screen.openViewer();
			await page.mouse.move(5, 5);
			await expect.poll(() => screen.drawnPointer('viewer')).toBeNull();
			const box = await screen.media('viewer').boundingBox();
			for (const [x, y] of [[100, 80], [310, 205]]) {
				await page.mouse.move((box?.x ?? 0) + x, (box?.y ?? 0) + y);
				await expect.poll(async () => Math.round((await screen.drawnPointer('viewer'))?.x ?? -1)).toBe(x);
				expect(Math.round((await screen.drawnPointer('viewer'))?.y ?? -1)).toBe(y);
			}
			await expect(screen.media('viewer')).toHaveCSS('cursor', 'none');
			await page.mouse.move(5, 5);
			await expect.poll(() => screen.drawnPointer('viewer')).toBeNull();
		});

		test('SCREEN-08 · the page does not scroll while the viewer is open', async ({ page }) => {
			const screen = await AgentScreenDriver.open(page, side);
			await page.evaluate(() => {
				document.body.style.overflow = 'scroll';
				document.body.style.minHeight = '3000px';
			});
			await screen.openViewer();
			expect(await screen.bodyOverflow()).toBe('hidden');
			const before = await page.evaluate(() => window.scrollY);
			await page.mouse.move(5, 5);
			await page.mouse.wheel(0, 400);
			await page.waitForTimeout(300);
			expect(await page.evaluate(() => window.scrollY)).toBe(before);
			await page.keyboard.press('Escape');
			await expect(screen.viewer).toBeHidden();
			expect(await screen.bodyOverflow()).toBe(overflowAfter[own]);
		});

		test('SCREEN-09 · another name and another stream while the viewer is open; the name shows as text', async ({ page }) => {
			const screen = await AgentScreenDriver.openWithClock(page, side);
			await screen.openViewer();
			await screen.teach.click();
			await screen.advance(4_000);
			await screen.setAgentName(agentScreenDatasets.long.agentName);
			await expect(screen.viewer).toBeVisible();
			await expect(screen.viewer.getByText(agentScreenDatasets.long.agentName, { exact: true })).toBeVisible();
			await expect(screen.caption).toBeVisible();
			await screen.setMedia('clip');
			await screen.expectMedia('viewer', shownMedia.clip.viewer[own]);
			await screen.expectMedia('card', shownMedia.clip.card[own]);
			await screen.advance(1_000);
			await expect(screen.time).toHaveText('00:05');
		});
	});

	test.describe(`AgentScreen with reduced motion on the ${side}`, () => {
		test.use({ contextOptions: { reducedMotion: 'reduce' } });

		test('SCREEN-10 · the card, the viewer and the badge show without waiting, and nothing keeps moving', async ({ page }) => {
			const screen = await AgentScreenDriver.open(page, side);
			await screen.openViewer();
			await screen.teach.click();
			await screen.setLoading(true);
			await expect(screen.connecting('viewer')).toBeVisible();
			await expect(screen.time).toBeVisible();
			await expect.poll(() => page.evaluate(() => {
				const roots: Array<Document | ShadowRoot> = [document, ...[...document.querySelectorAll('*')].flatMap(({ shadowRoot }) => shadowRoot ?? [])];
				return roots.flatMap((root) => root.getAnimations()).filter(({ playState }) => playState === 'running').length;
			})).toBe(0);
		});
	});
}
