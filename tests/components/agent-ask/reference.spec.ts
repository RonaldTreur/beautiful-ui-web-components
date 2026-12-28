// Upstream behavior that only the reference has, observed on its production
// build. Decision 0032 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { AgentAskDriver, fixtureUrl, sides } from '../../drivers/agent-ask.ts';
import { animationsDone } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { figma, linear, stripe, timing } from './expected.ts';

test.describe('AgentAsk reference: what the port drops or fixes', () => {
	test('a script plays through the states by itself, and stops at the first key', async ({ page }) => {
		await page.clock.install();
		await page.goto(`${fixtureUrl('reference')}&script=demo`);
		const ask = AgentAskDriver.on(page, 'reference');
		await expect(ask.accept(figma.action)).toBeVisible();
		await ask.expectStack('fan');
		await ask.press(ask.accept(figma.action), 'Shift');
		await page.clock.runFor(20_000);
		await ask.expectFocus(`button ${figma.action}`);
	});

	test('Escape does nothing after "Not now", because focus fell to the page', async ({ page }) => {
		const ask = await AgentAskDriver.openAtRest(page, 'reference');
		await ask.press(ask.notNow);
		await ask.advance(timing.exit);
		await expect(ask.accept(stripe.action)).toBeVisible();
		await ask.expectFocus('page');
		await page.keyboard.press('Escape');
		await expect(ask.pill).toHaveCount(0);
	});

	test('the focus ring of a waiting card is not in the accent color, and the accent outline outside it is cut off', async ({ page }) => {
		const rings: string[] = [];
		for (const side of sides) {
			const ask = await AgentAskDriver.open(page, side);
			await ask.accept(figma.action).focus();
			await page.keyboard.press('Shift+Tab');
			const cover = ask.cover(linear.title);
			await expect(cover).toBeFocused();
			await animationsDone(page);
			const [accent] = await computeIn(page, [{ property: 'color', value: themeValue('--theme-bui-accent', 'light') }]);
			const style = await cover.evaluate((element) => ({
				shadow: getComputedStyle(element).boxShadow,
				clipped: element.parentElement !== null && getComputedStyle(element.parentElement).overflow === 'hidden',
			}));
			expect(style.clipped).toBe(true);
			rings.push(style.shadow.includes(accent) ? 'accent' : 'other');
		}
		expect(rings).toEqual(['other', 'accent']);
	});
});
