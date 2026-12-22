// Upstream behavior that only the reference has, observed on its production
// build. Decision 0013 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { ApprovalExpiredDriver } from '../../drivers/approval-expired.ts';
import { animationsDone } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { referenceSettableStatuses } from './dataset.ts';
import { restockExpected, timing } from './expected.ts';

test.describe('ApprovalExpired reference: what the port changes', () => {
	test('on mount it reports the tab it shows', async ({ page }) => {
		const card = await ApprovalExpiredDriver.open(page, 'reference');
		expect(await card.newEvents()).toEqual([{ type: 'variant-change', detail: { variant: 'Waiting' } }]);
	});

	test('left alone, it plays a script by itself until the first pointer or key event', async ({ page }) => {
		await page.clock.install();
		const card = await ApprovalExpiredDriver.open(page, 'reference', { script: 'demo' });
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		// The script holds the waiting card for 3.2 seconds, far short of the countdown, then shows it expired.
		await card.advance(2300);
		await card.expectStatus('expired');
		// After 2.8 seconds it presses the one action itself.
		await card.advance(2800);
		await card.expectStatus('waiting');
		expect(await card.newEvents()).toEqual([
			{ type: 'variant-change', detail: { variant: 'Waiting' } },
			{ type: 'variant-change', detail: { variant: 'Expired' } },
			{ type: 'variant-change', detail: { variant: 'Waiting' } },
		]);

		// A pointer event stops the script: the card now waits out its countdown.
		await card.card.dispatchEvent('pointerdown');
		await card.advance(10_000);
		await card.expectStatus('waiting');
		await card.advance(2000);
		await card.expectStatus('expired');
	});

	test('the countdown counts its own ticks: when the clock jumps, it shows one second less', async ({ page }) => {
		const card = await ApprovalExpiredDriver.openAtStart(page, 'reference');
		await expect(card.time).toHaveText(timing.countdown[0]);
		// The clock jumps five seconds, as when a browser holds a background tab's timers back. One tick runs.
		await card.settle();
		await page.clock.fastForward(5000);
		await card.settle();
		await expect(card.time).toHaveText(timing.countdown[1]);
	});

	test('it approves by itself 900ms after Approve, and focus falls to the page when the buttons go', async ({ page }) => {
		const card = await ApprovalExpiredDriver.openAtStart(page, 'reference');
		await card.press(card.approveButton);
		await card.expectStatus('sending');
		expect(await card.focusPlace()).toBe('page');
		await card.advance(timing.sendingMs);
		await card.expectStatus('approved');
		await card.press(card.undoButton);
		await card.expectStatus('waiting');
		expect(await card.focusPlace()).toBe('page');
		await card.press(card.declineButton);
		await card.expectStatus('declined');
		expect(await card.focusPlace()).toBe('page');
		await expect(card.text(restockExpected.messages.declined)).toBeVisible();
	});

	test('its text fails the contrast check in every state, in both themes', async ({ page }) => {
		for (const theme of ['light', 'dark'] as const) {
			const card = await ApprovalExpiredDriver.open(page, 'reference', { theme });
			for (const status of referenceSettableStatuses) {
				await card.setStatus(status);
				await card.expectStatus(status);
				await animationsDone(page);
				const contrast = (await axeViolations(page)).filter(({ rule }) => rule === 'color-contrast');
				expect(contrast, `${theme}, ${status}`).toHaveLength(1);
				expect(contrast[0].targets.length, `${theme}, ${status}`).toBeGreaterThan(0);
			}
		}
	});
});
