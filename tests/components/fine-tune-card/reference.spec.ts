// Upstream behavior that only the reference has, observed on its production
// build. Decision 0029 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { FineTuneCardDriver } from '../../drivers/fine-tune-card.ts';

test.describe('FineTuneCard reference: what the port fixes', () => {
	test('the open menu takes no focus, ignores Escape, the arrows and a press outside, and loses focus after a choice', async ({ page }) => {
		const card = await FineTuneCardDriver.open(page, 'reference');
		await card.trigger.focus();
		await page.keyboard.press('Enter');
		await expect(card.trigger).toBeFocused();
		for (const key of ['ArrowDown', 'Escape']) {
			await page.keyboard.press(key);
			await expect(card.trigger).toBeFocused();
		}
		await card.scope.getByText('Layout', { exact: true }).click();
		await expect(card.trigger).toHaveAttribute('aria-expanded', 'true');
		await card.row('Classic').press('Enter');
		await expect(card.trigger).toHaveText('Classic');
		await expect(page.locator('body')).toBeFocused();
	});

	test('the selected option is told by its background alone', async ({ page }) => {
		const card = await FineTuneCardDriver.open(page, 'reference');
		await card.choose('Classic');
		await card.openMenu();
		expect(await card.row('Classic').evaluate((row) => row.getAttributeNames().filter((name) => name.startsWith('aria-')))).toEqual([]);
	});

	test('another placeholder makes the old one count as a chosen option', async ({ page }) => {
		const card = await FineTuneCardDriver.open(page, 'reference');
		await card.expectEdited(false);
		await card.setPlaceholder('Pick one');
		await expect(card.trigger).toHaveText('Select type');
		await card.expectEdited(true);
	});

	test('of two options with one text, one stays after the list drops it', async ({ page }) => {
		const card = await FineTuneCardDriver.open(page, 'reference');
		await card.setOptions([{ key: 'a', label: 'Same' }, { key: 'b', label: 'Same' }, { key: 'c', label: 'Other' }]);
		await card.openMenu();
		await card.setOptions([{ key: 'c', label: 'Other' }]);
		await expect(card.rows).toHaveText(['Same', 'Other']);
	});

	test('new fields keep the old values, and a field that is new shows none', async ({ page }) => {
		const card = await FineTuneCardDriver.open(page, 'reference');
		await card.setFields([
			{ key: 'width', label: 'W', value: 500, min: 40, max: 999 },
			{ key: 'depth', label: 'D', value: 5, min: 0, max: 9 },
		]);
		await expect(card.input('W')).toHaveValue('324');
		await expect(card.input('D')).toHaveValue('');
	});
});
