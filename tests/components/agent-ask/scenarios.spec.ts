// Paired AgentAsk scenarios. Each runs on the React reference and on the
// catalog page through one driver, in Chromium, Firefox and WebKit. Upstream
// answers its own primary button. On the catalog page the page's script does
// that as a host, with upstream's timing.

import { expect, test } from '@playwright/test';
import { AgentAskDriver, sides } from '../../drivers/agent-ask.ts';
import { type FocusPlace, type LoggedEvent, accepted, broughtForward, dismissed, figma, foldedChanged, linear, restoreRequested, stripe, timing } from './expected.ts';

for (const side of sides) {
	test.describe(`AgentAsk on the ${side}`, () => {
		/** Checks focus. Upstream lets it fall to the page in several places (decision 0032). */
		const expectFocus = (ask: AgentAskDriver, port: FocusPlace, reference: FocusPlace = port): Promise<void> => ask.expectFocus(side === 'catalog' ? port : reference);

		/** Checks that the catalog logged exactly these events since the page opened. Upstream reports nothing. */
		const expectEvents = async (ask: AgentAskDriver, events: LoggedEvent[]): Promise<void> => {
			if (side === 'catalog') {
				expect(await ask.events()).toEqual(events);
			}
		};

		test('ASK-01 · an accepted ask works, shows its result and leaves, "Not now" empties the rest, and all come back', async ({ page }) => {
			const ask = await AgentAskDriver.openAtRest(page, side);
			await ask.expectAsks(figma, [stripe, linear]);
			await expect(ask.text('38 links, 6 files')).toBeVisible();

			await ask.press(ask.accept(figma.action));
			await expect(ask.text(figma.workingText)).toBeVisible();
			await expect(ask.notNow).toHaveCount(0);
			await expect(ask.cover(stripe.title)).toBeDisabled();
			await expectFocus(ask, `card ${figma.title}`, 'page');
			await ask.advance(timing.working - 10);
			await expect(ask.text(figma.workingText)).toBeVisible();
			await ask.advance(10);
			await expect(ask.text(figma.doneText)).toBeVisible();
			await expect(ask.text(figma.workingText)).toBeHidden();
			await expect(ask.cover(stripe.title)).toBeDisabled();
			await ask.advance(timing.result);
			await expect(ask.text(figma.doneText)).toBeVisible();
			await ask.advance(timing.exit);
			await ask.expectAsks(stripe, [linear]);
			await expectFocus(ask, `button ${stripe.action}`, 'page');

			await ask.press(ask.notNow);
			await ask.advance(timing.exit);
			await ask.expectAsks(linear, []);
			await expectFocus(ask, `button ${linear.action}`, 'page');
			await ask.press(ask.notNow, 'Space');
			await ask.advance(timing.exit);
			await expect(ask.emptyText).toBeVisible();
			await expectFocus(ask, 'button Show them again', 'page');

			await ask.press(ask.restore);
			await ask.expectAsks(figma, [stripe, linear]);
			await expectFocus(ask, `button ${figma.action}`, 'page');
			await expectEvents(ask, [accepted('figma'), dismissed('stripe'), dismissed('linear'), restoreRequested]);
		});

		test('ASK-02 · a waiting ask trades places with the front one, by pointer and by keyboard', async ({ page, browserName }) => {
			const ask = await AgentAskDriver.open(page, side);
			await ask.pointAt(figma.title, 5);
			await ask.expectStack('fan');
			await ask.pointAt(figma.title, -10);
			await page.mouse.down();
			await page.mouse.up();
			await ask.expectAsks(stripe, [figma, linear]);
			if (browserName !== 'webkit') {
				// Safari does not focus a button it clicks, so there is no focus to keep.
				await expectFocus(ask, `button ${stripe.action}`, 'page');
			}
			await page.mouse.move(0, 0);

			await ask.press(ask.cover(linear.title));
			await ask.expectAsks(linear, [figma, stripe]);
			await expectFocus(ask, `button ${linear.action}`);
			await ask.press(ask.cover(figma.title), 'Space');
			await ask.expectAsks(figma, [linear, stripe]);
			await expectFocus(ask, `button ${figma.action}`);
			await expectEvents(ask, [broughtForward('stripe'), broughtForward('linear'), broughtForward('figma')]);
		});

		test('ASK-03 · the card folds with its button and with Escape, and the pill opens it', async ({ page }) => {
			const ask = await AgentAskDriver.open(page, side);
			await ask.press(ask.fold);
			await expect(ask.pill).toHaveAccessibleName('Show 3 suggestions');
			await expect(ask.pill).toHaveText('3 suggestions', { useInnerText: true });
			await expect(ask.pill).toHaveAttribute('aria-expanded', 'false');
			await expect(ask.card(figma.title)).toHaveCount(0);
			await expectFocus(ask, 'button Show 3 suggestions');
			await page.keyboard.press('Enter');
			await ask.expectAsks(figma, [stripe, linear]);
			await expect(ask.pill).toHaveCount(0);
			await expect(ask.fold).toHaveAttribute('aria-expanded', 'true');
			await expectFocus(ask, `button ${figma.action}`);
			await page.keyboard.press('Escape');
			await expect(ask.pill).toBeVisible();
			await expectFocus(ask, 'button Show 3 suggestions');
			await page.keyboard.press('Escape');
			await expect(ask.pill).toBeVisible();
			await ask.pill.click();
			await ask.expectAsks(figma, [stripe, linear]);
			await expectFocus(ask, `button ${figma.action}`);
			await expectEvents(ask, [foldedChanged(true), foldedChanged(false), foldedChanged(true), foldedChanged(false)]);
		});

		test('ASK-04 · the fan opens at the top edge, keeps open for some pixels, and closes below them or when the pointer leaves', async ({ page }) => {
			const ask = await AgentAskDriver.open(page, side);
			await ask.expectStack('rest');
			await ask.pointAt(figma.title, 18);
			await ask.expectStack('rest');
			await ask.pointAt(figma.title, 5);
			await ask.expectStack('fan');
			await ask.pointAt(figma.title, 18);
			await page.waitForTimeout(100);
			expect(await ask.lifts()).toEqual([-32, -60]);
			await ask.pointAt(figma.title, 30);
			await ask.expectStack('rest');
			await ask.pointAt(figma.title, 5);
			await ask.expectStack('fan');
			await page.mouse.move(0, 0);
			await ask.expectStack('rest');
		});

		test('ASK-05 · keyboard focus on a waiting card opens the fan, and leaving it closes the fan', async ({ page }) => {
			const ask = await AgentAskDriver.open(page, side);
			await ask.accept(figma.action).focus();
			await page.keyboard.press('Shift+Tab');
			// The waiting cards come before the front one in the tab order, nearest first.
			await ask.expectFocus(`button Bring forward: ${linear.title}`);
			await ask.expectStack('fan');
			await page.keyboard.press('Shift+Tab');
			await ask.expectFocus(`button Bring forward: ${stripe.title}`);
			await ask.expectStack('fan');
			await page.keyboard.press('Tab');
			await page.keyboard.press('Tab');
			await ask.expectFocus(`button ${figma.action}`);
			await ask.expectStack('rest');
		});

		test('ASK-06 · the fan stays open after a card comes forward by keyboard, until the pointer moves', async ({ page }) => {
			const ask = await AgentAskDriver.open(page, side);
			await ask.accept(figma.action).focus();
			await page.keyboard.press('Shift+Tab');
			await ask.expectStack('fan');
			await page.keyboard.press('Enter');
			await ask.expectAsks(linear, [stripe, figma]);
			await ask.expectStack('fan');
			await page.keyboard.press('Tab');
			await ask.expectStack('fan');
			await ask.pointAt(linear.title, 60);
			await ask.expectStack('rest');
		});

		test('ASK-07 · a narrow container hides the evidence and keeps the rest', async ({ page }) => {
			const ask = await AgentAskDriver.open(page, side, { frame: 'constrained' });
			await ask.expectAsks(figma, [stripe, linear]);
			await expect(ask.text('38 links, 6 files').first()).toBeHidden();
			await ask.press(ask.cover(stripe.title));
			await ask.expectAsks(stripe, [figma, linear]);
		});

		test('ASK-08 · reduced motion reaches the same states', async ({ page }) => {
			await page.emulateMedia({ reducedMotion: 'reduce' });
			const ask = await AgentAskDriver.open(page, side);
			await ask.press(ask.cover(linear.title));
			await ask.expectAsks(linear, [stripe, figma]);
			await ask.press(ask.fold);
			await expect(ask.pill).toBeVisible();
			await ask.press(ask.pill);
			await ask.expectAsks(linear, [stripe, figma]);
			await ask.press(ask.notNow);
			await ask.expectAsks(stripe, [figma]);
		});
	});
}

test.describe('AgentAsk by touch', () => {
	test.use({ hasTouch: true });

	for (const side of sides) {
		test(`ASK-09 · a tap on a waiting card brings it forward and leaves the fan open, on the ${side}`, async ({ page }) => {
			const ask = await AgentAskDriver.open(page, side);
			const box = await ask.cover(stripe.title).boundingBox();
			await page.touchscreen.tap((box?.x ?? 0) + 100, (box?.y ?? 0) + 2);
			await ask.expectAsks(stripe, [figma, linear]);
			await ask.expectStack('fan');
		});
	}
});
