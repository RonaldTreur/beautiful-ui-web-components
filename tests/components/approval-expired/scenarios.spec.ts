// Paired ApprovalExpired scenarios. Each runs on the React reference and on the
// catalog page through one driver, with the expectations in expected.ts.
// Where the two sides are expected to differ, expected.ts holds both values
// and docs/decisions/0013-approval-expired.md records why.
//
// Upstream counts down and approves by itself. On the catalog page the page's
// script does both as a host, with upstream's timing.

import { expect, test } from '@playwright/test';
import { ApprovalExpiredDriver, type Side, sides } from '../../drivers/approval-expired.ts';
import { animationsDone } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { countdownInk, demoScenario, keyboardScenario, restockExpected, timing, unknownDataset } from './expected.ts';

const sideKey = (side: Side): 'port' | 'reference' => (side === 'catalog' ? 'port' : 'reference');

for (const side of sides) {
	test.describe(`ApprovalExpired on the ${side}`, () => {
		test('EXPIRED-01 · the approval expires, times out, is approved and fails, is retried, approved and taken back', async ({ page }) => {
			const card = await ApprovalExpiredDriver.openAtStart(page, side);
			const key = sideKey(side);
			await card.expectStatus('waiting');
			await expect(card.text(restockExpected.heading)).toBeVisible();
			await expect(card.text(restockExpected.detail)).toBeVisible();
			await expect(card.time).toHaveText(timing.countdown[0]);

			const acts: Record<string, () => Promise<void>> = {
				'the countdown ends': () => card.advance(timing.countdown.length * 1000),
				'press Ask again': () => card.press(card.action('expired')),
				'the host sets timed-out': () => card.setStatus('timed-out'),
				'press Resume': () => card.press(card.action('timed-out')),
				'press Approve': () => card.press(card.approveButton),
				'the host sets failed before the approval goes through': () => card.setStatus('failed'),
				'press Retry': () => card.press(card.action('failed')),
				'the approval goes through after 900ms': () => card.advance(timing.sendingMs),
				'press Undo': () => card.press(card.undoButton),
			};
			for (const step of demoScenario) {
				await test.step(step.name, async () => {
					await acts[step.name]();
					await card.expectStatus(step.status);
					expect(await card.newEvents()).toEqual(step.events[key]);
					await card.expectFocus(step.focus[key]);
					if (step.status === 'waiting') {
						// Each wait starts a new countdown.
						await expect(card.time).toHaveText(timing.countdown[0]);
					}
				});
			}
		});

		test('EXPIRED-02 · Enter on the card approves, Escape declines, and Undo takes each back', async ({ page }) => {
			const card = await ApprovalExpiredDriver.openAtStart(page, side);
			const key = sideKey(side);
			const check = async ({ status, events, focus }: typeof keyboardScenario[keyof typeof keyboardScenario]): Promise<void> => {
				await card.expectStatus(status);
				expect(await card.newEvents()).toEqual(events[key]);
				await card.expectFocus(focus[key]);
			};

			await card.card.focus();
			await page.keyboard.press('Enter');
			await check(keyboardScenario.enterOnCard);
			await card.advance(timing.sendingMs);
			await check(keyboardScenario.approved);
			await card.press(card.undoButton);
			await check(keyboardScenario.undo);

			await card.declineButton.focus();
			await page.keyboard.press('Escape');
			await check(keyboardScenario.escapeOnDecline);
			await card.press(card.undoButton);
			await check(keyboardScenario.undoDeclined);
		});

		test('EXPIRED-03 · the countdown shows each second and turns urgent for the last five', async ({ page }) => {
			const card = await ApprovalExpiredDriver.openAtStart(page, side);
			const [calm, urgent] = await computeIn(page, [
				{ property: 'color', value: themeValue(countdownInk.calm, 'light') },
				{ property: 'color', value: themeValue(countdownInk.urgent[sideKey(side)], 'light') },
			]);
			await expect(card.countdown).toBeVisible();
			for (const [index, time] of timing.countdown.entries()) {
				if (index > 0) {
					await card.advance(1000);
				}
				await expect(card.time).toHaveText(time);
				if (time === timing.lastCalm) {
					await expect(card.time).toHaveCSS('color', calm);
				} else if (time === timing.firstUrgent) {
					await expect(card.time).toHaveCSS('color', urgent);
				}
			}
			expect(await card.newEvents()).toEqual([]);
			await card.advance(1000);
			await card.expectStatus('expired');
		});

		test('EXPIRED-04 · Enter on Decline declines, and the buttons are out of reach while sending', async ({ page }) => {
			const card = await ApprovalExpiredDriver.openAtStart(page, side);
			await card.declineButton.focus();
			await page.keyboard.press('Enter');
			await card.expectStatus('declined');
			// The card eases to its new height, and a click on a button that still moves can be lost: so each click waits for the card to rest.
			await card.settle();
			await animationsDone(page, { frames: false });
			await card.undoButton.click();
			await card.expectStatus('waiting');
			await card.settle();
			await animationsDone(page, { frames: false });
			await card.approveButton.click();
			await card.expectStatus('sending');
			await card.card.focus();
			// Neither key answers while the approval is sent.
			await page.keyboard.press('Enter');
			await page.keyboard.press('Escape');
			await card.expectStatus('sending');
			await card.advance(timing.sendingMs);
			await card.expectStatus('approved');
		});

		test('an unknown dataset shows an alert instead of the card', async ({ page }) => {
			await page.goto(`${side === 'reference' ? '/reference/approval-expired/' : '/catalog/approval-expired.html'}?dataset=nope`);
			await expect(page.getByRole('alert')).toHaveText(unknownDataset);
		});
	});
}
