// Upstream behavior that only the reference has, observed on its production
// build. Decision 0031 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { AutomationSentenceDriver, fixtureUrl } from '../../drivers/automation-sentence.ts';

test.describe('AutomationSentence reference: what the port drops or fixes', () => {
	test('a script types a sentence by itself, and stops at the first key without clearing it', async ({ page }) => {
		await page.goto(`${fixtureUrl('reference')}&script=demo`);
		const field = page.getByRole('combobox', { name: 'Automation sentence' });
		const text = page.getByText('When', { exact: false }).and(page.locator('span')).filter({ hasNotText: 'something happens' });
		await expect(text.first()).toBeVisible();
		await field.press('Shift');
		const typed = async (): Promise<string> => `${await field.evaluate((element: HTMLInputElement) => `${element.closest('div')?.textContent}|${element.value}`)}`;
		const before = await typed();
		// Longer than any step of the script but its pauses.
		await page.waitForTimeout(600);
		expect(await typed()).toBe(before);
		expect(before).toContain('When');
	});

	test('an open menu does not name its active row, and its list is not there while the field names it', async ({ page }) => {
		const card = await AutomationSentenceDriver.open(page, 'reference');
		await expect(card.field).toHaveAttribute('aria-controls', 'p-as-list');
		await expect(page.locator('#p-as-list')).toHaveCount(0);
		await card.writeReady();
		await card.openMenu('a freezer runs warm');
		await expect(card.menu).not.toHaveAttribute('aria-activedescendant');
	});

	test('focus falls to the page when a tag closes its own menu', async ({ page }) => {
		const card = await AutomationSentenceDriver.open(page, 'reference');
		await card.writeReady();
		await card.openMenu('a freezer runs warm');
		await card.tag('a freezer').click();
		await expect(card.menu).toHaveCount(0);
		await expect(page.locator('body')).toBeFocused();
	});

	test('a held Enter turns the automation on, and a tag wider than the card runs past its edge', async ({ page }) => {
		const card = await AutomationSentenceDriver.open(page, 'reference', { frame: 'constrained' });
		await card.field.focus();
		await card.complete('When a r', ', dr');
		await page.keyboard.type('every');
		await page.keyboard.down('Enter');
		await page.keyboard.down('Enter');
		await page.keyboard.up('Enter');
		await expect(card.switch).toBeChecked();
		const [tag, frame] = [await card.tag('a review').boundingBox(), await card.scope.getByText('New automation').boundingBox()];
		expect((tag?.x ?? 0) + (tag?.width ?? 0)).toBeGreaterThan((frame?.x ?? 0) + (frame?.width ?? 0));
	});
});
