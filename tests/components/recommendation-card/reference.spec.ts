// Upstream behavior that only the reference has, observed on its production
// build. Decision 0025 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { RecommendationCardDriver } from '../../drivers/recommendation-card.ts';
import { animationsDone } from '../../support/animations.ts';
import { demo, sparse } from './dataset.ts';
import { acceptedLabel, recommend01 } from './expected.ts';

test.describe('RecommendationCard reference: what the port fixes', () => {
	test('a replaced list keeps the index, so another option shows as accepted', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'reference');
		await card.primary.click();
		await card.expectShown({ ...recommend01.high, button: acceptedLabel });
		await card.setOptions([demo.options[1], demo.options[0], demo.options[2]]);
		await card.expectShown({ ...recommend01.review, button: acceptedLabel });
	});

	test('picking an alternative with the keyboard leaves focus on no control', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'reference');
		await card.alternatives.click();
		await card.entry('Switch to Vanilla Madagascar').press('Enter');
		await card.expectShown(recommend01.review);
		await expect(page.locator('body')).toBeFocused();
	});

	test('Tab reaches the entries of a closed drawer, and the button does not name what it opens', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'reference');
		await expect(card.alternatives).not.toHaveAttribute('aria-controls');
		await card.alternatives.focus();
		await page.keyboard.press('Shift+Tab');
		await expect(card.entry('Full restock')).toBeFocused();
	});

	test('with one option the drawer opens on its heading alone', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'reference');
		await card.setOptions(demo.options.slice(0, 1));
		await expect(card.alternatives).toBeEnabled();
		await card.alternatives.click();
		await animationsDone(page);
		await expect(card.scope.getByText('Other options', { exact: true })).toBeVisible();
		expect((await card.shown()).entries).toEqual([]);
	});

	test('without options it throws, and nothing is left on the page', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'reference');
		const failed = page.waitForEvent('pageerror');
		await card.setOptions([]).catch(() => undefined);
		await failed;
		await expect(page.getByRole('button')).toHaveCount(0);
	});

	test('a button whose text changes while the card is hidden is left 1px wide', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'reference');
		await card.frame.evaluate((frame) => frame.style.setProperty('display', 'none', 'important'));
		await card.setOptions(demo.options.map((option) => ({ ...option, cta: 'Another text' })));
		await card.frame.evaluate((frame) => frame.style.removeProperty('display'));
		await animationsDone(page);
		const { box, text } = await card.primaryWidths();
		expect(text).toBeGreaterThan(50);
		expect(box).toBeCloseTo(1, 1);
	});

	test('a monogram splits a character outside the basic plane', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'reference');
		await card.setOptions([sparse.options[2]]);
		await expect.poll(async () => (await card.shown()).body.codePointAt(0)).toBe('🍦'.charCodeAt(0));
	});
});
