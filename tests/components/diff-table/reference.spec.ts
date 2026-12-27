// Upstream behavior that only the reference has, observed on its production
// build. Decision 0026 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { DiffTableDriver } from '../../drivers/diff-table.ts';
import { computeIn } from '../../support/css.ts';
import { diff03Reference } from './expected.ts';

test.describe('DiffTable reference: what the port fixes', () => {
	test('a removed row under another key looks included after a press, and is still not counted', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'reference', { dataset: 'mixed' });
		await expect(table.control('Cola Float')).not.toHaveAttribute('aria-selected');
		await table.pressRow('Cola Float');
		const [vanilla, lemon, cola, ...rest] = diff03Reference.rows;
		await table.expectShown({ ...diff03Reference, rows: [vanilla, lemon, { ...cola, tint: 'removed', struck: true, mark: 'included' }, ...rest] });
	});

	test('a removed row takes focus as a plain row, and the added row is one cell with a checkbox', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'reference');
		await expect(table.table).toMatchAriaSnapshot(`
			- table:
				- rowgroup:
					- row "Flavor Category Supplier":
						- columnheader "Flavor"
						- columnheader "Category"
						- columnheader "Supplier"
				- rowgroup:
					- row "Rocky Road Classic aurora-scoops" [selected]
					- row "Bubblegum Retro kumo-creamery" [selected]
					- row "Mint Chip Classic maple-orbit"
					- row "Include adding Pistachio":
						- cell "Include adding Pistachio":
							- checkbox "Include adding Pistachio" [checked]
		`.replaceAll('\t', '  '));
		await expect(table.scope.getByRole('checkbox')).toHaveCount(1);
	});

	test('the added row takes focus while it is folded away, and toggles', async ({ page }) => {
		const table = await DiffTableDriver.openAtStart(page, 'reference');
		await page.keyboard.press('Tab');
		await expect(table.control('Pistachio')).toBeFocused();
		await page.keyboard.press('Space');
		await expect(table.control('Pistachio')).toHaveAttribute('aria-checked', 'false');
	});

	test('applying with the keyboard leaves focus on no control, and the added row keeps its role', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'reference');
		await table.apply.press('Enter');
		await expect(table.scope.getByText('3 edits applied')).toBeVisible();
		await expect(page.locator('body')).toBeFocused();
		await expect(table.scope.getByRole('checkbox')).toHaveAttribute('tabindex', '-1');
		await expect(table.control('Rocky Road')).not.toHaveAttribute('tabindex');
	});

	test('a focused row shows the page\'s outline around it, and its inset ring in the color of --inset', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'reference');
		await page.keyboard.press('Tab');
		const row = table.control('Rocky Road');
		await expect(row).toBeFocused();
		const [accent, inset] = await computeIn(page, ['var(--accent)', 'var(--inset)'].map((value) => ({ property: 'color', value })));
		await expect(row).toHaveCSS('outline-color', accent);
		await expect(row).toHaveCSS('outline-style', 'solid');
		await expect(row).toHaveCSS('outline-width', '2px');
		await expect(row).toHaveCSS('outline-offset', '2px');
		expect(await row.evaluate((element) => getComputedStyle(element).boxShadow)).toContain(`${inset} 0px 0px 0px 1px inset`);
	});
});
