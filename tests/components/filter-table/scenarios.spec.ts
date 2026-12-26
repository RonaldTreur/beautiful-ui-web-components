// Paired FilterTable scenarios: each runs against the React reference route
// and the catalog page, in Chromium, Firefox and WebKit. Where the sides
// differ on purpose, expected.ts holds both results (decision 0022).

import { expect, test } from '@playwright/test';
import { FilterTableDriver, fixtureUrl, sides } from '../../drivers/filter-table.ts';
import { demo, unusual } from './dataset.ts';
import { columns, filter01, filter02, filter04 } from './expected.ts';

for (const side of sides) {
	test.describe(`FilterTable on the ${side}`, () => {
		test('FILTER-01 · each status chip shows the rows of its status in list order, and "All" restores every row', async ({ page }) => {
			const table = await FilterTableDriver.open(page, side);
			await expect(table.columnHeaders).toHaveText([...columns]);
			expect(await table.shownRows()).toEqual(filter01.rows);
			expect(await table.counts()).toEqual(filter01.counts);
			await table.expectSelected('All');
			for (const { press, tasks } of filter01.steps) {
				await table.chip(press).click();
				await table.expectSelected(press);
				await table.expectTasks(tasks);
				await expect(table.columnHeaders).toHaveText([...columns]);
			}
			await table.chip('All').click();
			await table.expectSelected('All');
			await table.expectTasks(filter01.all);
		});

		test('FILTER-02 · with another status distribution, each chip shows its rows', async ({ page }) => {
			const table = await FilterTableDriver.open(page, side, { dataset: 'distribution' });
			const counts = await table.counts();
			expect(counts).toEqual(filter02.counts[side === 'catalog' ? 'port' : 'reference']);
			for (const { press, tasks } of filter02.steps) {
				await table.chip(press).click();
				await table.expectTasks(tasks);
				if (side === 'catalog') {
					const [, count] = /(\d+)$/.exec(await table.chip(press).textContent() ?? '') ?? [];
					expect(Number(count), `the count of "${press}"`).toBe(tasks.length);
				}
			}
		});

		test('FILTER-03 · replacing the rows keeps the filter and the focus, and a row whose status changes comes or goes', async ({ page }) => {
			const table = await FilterTableDriver.open(page, side);
			await table.chip('To do').focus();
			await page.keyboard.press('Enter');
			await table.expectTasks(['Restock mango sorbet', 'Print summer menu']);

			// The first row is completed, the second is to do again, and a sixth is new.
			const [first, second, ...rest] = demo.rows;
			await table.setRows([
				{ ...first, status: 'done' },
				{ ...second, status: 'todo' },
				...rest,
				{ task: 'Wash the scoops', date: 'May 05', status: 'todo', owner: 'Maple Orbit' },
			]);
			await table.expectSelected('To do');
			await expect(table.chip('To do')).toBeFocused();
			await table.expectTasks(['Churn black sesame', 'Print summer menu', 'Wash the scoops']);

			// Without a row of the status, the header row shows alone.
			await table.setRows([{ ...first, status: 'done' }]);
			await table.expectTasks([]);
			await expect(table.columnHeaders).toHaveText([...columns]);
			await table.expectSelected('To do');
		});

		test('FILTER-04 · two rows of one task both show, blank texts are empty cells, and long texts are cut short', async ({ page }) => {
			const table = await FilterTableDriver.open(page, side, { dataset: 'unusual' });
			expect(await table.shownRows()).toEqual(filter04.rows);
			const long = unusual.rows[3];
			for (const text of [long.task, long.owner]) {
				const cut = table.region.getByText(text, { exact: true });
				await expect(cut).toHaveCSS('text-overflow', 'ellipsis');
				const [shown, whole, right] = await cut.evaluate((element) => [
					element.clientWidth,
					element.scrollWidth,
					element.getBoundingClientRect().right,
				]);
				const cellRight = await table.cells.filter({ hasText: text }).evaluate((cell) => cell.getBoundingClientRect().right);
				expect(whole).toBeGreaterThan(shown);
				expect(right).toBeLessThan(cellRight);
			}
		});

		test('FILTER-05 · the keyboard goes through the chips to the region, and Enter and Space select a chip', async ({ page }) => {
			const table = await FilterTableDriver.open(page, side);
			await table.chip('All').focus();
			for (const label of ['To do', 'In Progress', 'Completed'] as const) {
				await page.keyboard.press('Tab');
				await expect(table.chip(label)).toBeFocused();
			}
			await page.keyboard.press('Space');
			await table.expectTasks(['Order waffle cones']);
			// The region is a tab stop also when nothing in it scrolls.
			await page.keyboard.press('Tab');
			await expect(table.region).toBeFocused();
			await page.keyboard.press('Shift+Tab');
			await page.keyboard.press('Shift+Tab');
			await page.keyboard.press('Enter');
			await table.expectTasks(['Churn black sesame', 'Taste-test batch 42']);
			await table.expectSelected('In Progress');
		});

		test('FILTER-06 · in a narrow container the table keeps its width and scrolls, and replacing the rows keeps the place', async ({ page }) => {
			const table = await FilterTableDriver.open(page, side, { frame: 'constrained' });
			const size = await table.region.evaluate((region) => [region.clientWidth, region.scrollWidth]);
			expect(size).toEqual([240, 420]);
			await table.region.evaluate((region) => {
				region.scrollLeft = 90;
			});
			await table.setRows([...demo.rows].reverse());
			await table.expectTasks([...filter01.all].reverse());
			expect(await table.region.evaluate((region) => region.scrollLeft)).toBe(90);
		});

		test('an unknown dataset shows an alert instead of a fallback', async ({ page }) => {
			await page.goto(fixtureUrl(side).replace('dataset=demo', 'dataset=nope'));
			await expect(page.getByRole('alert')).toContainText('Unknown dataset "nope".');
		});
	});
}
