// Upstream behavior that only the reference has, observed on its production
// build. Decision 0027 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { TaskRowsDriver } from '../../drivers/task-rows.ts';
import { demo, timeline } from './dataset.ts';
import { index, opened, verify } from './expected.ts';

test.describe('TaskRows reference: what the port fixes', () => {
	test('a pending and a running row have no status in their names', async ({ page }) => {
		const rows = await TaskRowsDriver.openAtStart(page, 'reference');
		await expect(rows.rows.nth(1)).toHaveAccessibleName(/^2 ?Build reorder task list ?7 SKUs$/);
		await expect(rows.rows.nth(2)).toHaveAccessibleName(/^3 ?Draft supplier emails ?2 messages$/);
	});

	test('the timeline opens the row whose key is "index", wherever it is', async ({ page }) => {
		const rows = await TaskRowsDriver.openAtStart(page, 'reference');
		await rows.setRows([{ ...demo[0], key: 'index' }, { ...demo[1], key: 'other' }]);
		await rows.advanceTo(timeline[0].at);
		await expect(rows.rows.nth(0)).toHaveAttribute('aria-expanded', 'true');
		await expect(rows.rows.nth(1)).toHaveAttribute('aria-expanded', 'false');
	});

	test('after an update, two detail lines with one label leave a line behind', async ({ page }) => {
		const rows = await TaskRowsDriver.openAtStart(page, 'reference');
		const twice = (metas: string[]) => [{ ...demo[0], details: metas.map((meta) => ({ label: 'Attempt', meta })) }, demo[1]];
		await rows.row(demo[0].label).click();
		await rows.setRows(twice(['1', '2']));
		await rows.setRows([{ ...demo[0], details: [{ label: 'Other', meta: '3' }] }, demo[1]]);
		await rows.expectShown([opened(verify, ['Attempt', '1', 'Other', '3']), index]);
	});

	test('a blank label leaves a button without a name of its own, and a row has no aria-controls', async ({ page }) => {
		const rows = await TaskRowsDriver.openAtStart(page, 'reference');
		await rows.setRows([{ key: 'blank', label: ' ', status: 'running' }]);
		await expect(rows.rows).toHaveAccessibleName('');
		await expect(rows.rows).not.toHaveAttribute('aria-controls');
	});

	test('the row cuts off the focus outline of its button', async ({ page }) => {
		const rows = await TaskRowsDriver.openAtStart(page, 'reference');
		await page.keyboard.press('Tab');
		await expect(rows.rows.first()).toBeFocused();
		const outline = await rows.rows.first().evaluate((button: HTMLElement) => {
			const row = button.parentElement;
			const { outlineOffset, outlineStyle } = getComputedStyle(button);
			return { outlineOffset, outlineStyle, clipped: row !== null && getComputedStyle(row).overflow === 'hidden' && row.clientWidth === button.offsetWidth };
		});
		expect(outline).toEqual({ outlineOffset: '2px', outlineStyle: 'solid', clipped: true });
	});
});
