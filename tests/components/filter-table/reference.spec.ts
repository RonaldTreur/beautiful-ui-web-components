// Upstream behavior that only the reference has, observed on its production
// build. Decision 0022 triages each one; these tests keep the observations
// true. Runs in Chromium, Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { FilterTableDriver } from '../../drivers/filter-table.ts';
import { axeViolations } from '../../support/axe.ts';
import { demo, unusual } from './dataset.ts';

test.describe('FilterTable reference: what the port fixes', () => {
	test('the counts do not follow the rows', async ({ page }) => {
		const table = await FilterTableDriver.open(page, 'reference');
		await table.setRows([]);
		await table.expectTasks([]);
		expect(await table.counts()).toEqual([5, 2, 2, 1]);
	});

	test('rows are matched by task, so replacing two rows of one task leaves a stale row behind', async ({ page }) => {
		const table = await FilterTableDriver.open(page, 'reference', { dataset: 'unusual' });
		await table.expectTasks(unusual.rows.map(({ task }) => task));
		await table.setRows(demo.rows);
		// Six rows for five: one "Weekly check" of the old list stays.
		const tasks = (await table.shownRows()).map(([task]) => task);
		expect(tasks).toHaveLength(6);
		expect(tasks.filter((task) => task === 'Weekly check')).toHaveLength(1);
	});

	test('a status outside the three throws while rendering, and nothing is left', async ({ page }) => {
		const table = await FilterTableDriver.open(page, 'reference');
		await page.evaluate((row) => {
			try {
				window.filterTableFixture?.setRows([{ ...row, status: 'paused' as 'todo' }]);
			} catch {
				// React reports it here or on the window.
			}
		}, demo.rows[0]);
		await expect(table.chips).toHaveCount(0);
	});

	test('a collapsed row is not hidden from assistive technology, and nothing has a table role or names the chips', async ({ page }) => {
		const table = await FilterTableDriver.open(page, 'reference');
		await table.chip('Completed').click();
		await table.expectTasks(['Order waffle cones']);
		const collapsed = table.region.getByText('Restock mango sorbet', { exact: true });
		expect(await collapsed.evaluate((element) => element.closest('[inert], [aria-hidden="true"], [hidden]'))).toBeNull();
		await expect(table.scope.getByRole('table')).toHaveCount(0);
		await expect(table.scope.getByRole('columnheader')).toHaveCount(0);
		await expect(table.scope.getByRole('group')).toHaveCount(0);
	});

	for (const theme of ['light', 'dark'] as const) {
		test(`the automated check refuses the contrast of the pills in the ${theme} theme`, async ({ page }) => {
			await FilterTableDriver.open(page, 'reference', { theme });
			const contrast = (await axeViolations(page)).find(({ rule }) => rule === 'color-contrast');
			// Every pill. The check passes over the counts, which are one character each.
			expect(contrast?.targets).toHaveLength(5);
		});
	}
});

test.describe('FilterTable reference with reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });

	test('a row\'s collapse is cut to 0.01ms', async ({ page }) => {
		const table = await FilterTableDriver.open(page, 'reference');
		const durations = (await table.rowBoxes()).flatMap(({ transitionDuration }) => transitionDuration.split(',').map((value) => parseFloat(value)));
		// In seconds.
		expect(new Set(durations)).toEqual(new Set([0.00001]));
	});
});
