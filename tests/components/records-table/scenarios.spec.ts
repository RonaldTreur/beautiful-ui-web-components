// Paired RecordsTable scenarios. Each test runs unchanged on the React
// reference and on the catalog page, and compares what the person sees with
// the outcome in expected.ts. Runs in Chromium, Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { RecordsTableDriver, sides } from '../../drivers/records-table.ts';
import { sixteenRows } from './dataset.ts';
import { orders, ownWidths, summaryTexts } from './expected.ts';

const aurora = 'Aurora Scoops — Reykjavík';
const maple = 'Maple Orbit — Montréal';

for (const side of sides) {
	test.describe(`RecordsTable scenarios on the ${side}`, () => {
		test('RECORDS-01 · sorts by two columns in both directions and numbers the rows as shown', async ({ page }) => {
			const table = await RecordsTableDriver.open(page, side);
			await table.expectOrder(orders.atStart);
			await table.reveal('Last interaction');
			await table.sortButton('Last interaction').click();
			await table.expectOrder(orders.lastAscending);
			await table.sortButton('Last interaction').click();
			await table.expectOrder(orders.lastDescending);
			await table.reveal('Connection strength');
			await table.sortButton('Connection strength').click();
			await table.expectOrder(orders.strengthAscending);
			await table.sortButton('Connection strength').click();
			await table.expectOrder(orders.strengthDescending);
			// Another column starts ascending again.
			await table.sortButton('Last interaction').press('Enter');
			await table.expectOrder(orders.lastAscending);
			await table.sortButton('Last interaction').press('Space');
			await table.expectOrder(orders.lastDescending);
		});

		test('RECORDS-02 · resizes a column to a wider width and to its minimum', async ({ page }) => {
			const table = await RecordsTableDriver.open(page, side);
			expect(await table.widths()).toEqual(ownWidths);
			await table.drag('Last interaction', 60);
			await expect.poll(() => table.width('Last interaction')).toBe(250);
			await table.drag('Last interaction', -200);
			await expect.poll(() => table.width('Last interaction')).toBe(120);
			// The first column has a minimum of its own.
			await table.region.evaluate((region) => {
				region.scrollLeft = 0;
			});
			await table.drag('Company', -160);
			await expect.poll(() => table.width('Company')).toBe(180);
			expect(await table.widths()).toEqual([180, 275, 120, 210, 175, 100]);
		});

		test('RECORDS-03 · selects a row, all rows and none', async ({ page }) => {
			const table = await RecordsTableDriver.open(page, side);
			await table.press({ row: aurora });
			await expect(table.checkbox(aurora)).toBeChecked();
			await expect(table.selectAll).not.toBeChecked();
			await table.press('all');
			await expect(table.selectAll).toBeChecked();
			await expect(table.scope.getByRole('checkbox', { checked: true })).toHaveCount(17);
			await table.press({ row: aurora });
			await expect(table.selectAll).not.toBeChecked();
			await expect(table.scope.getByRole('checkbox', { checked: true })).toHaveCount(15);
			await table.press('all');
			await table.press('all');
			await expect(table.scope.getByRole('checkbox', { checked: true })).toHaveCount(0);
		});

		test('RECORDS-04 · a selection stays with its row when the order changes', async ({ page }) => {
			const table = await RecordsTableDriver.open(page, side);
			await table.press({ row: aurora });
			await table.reveal('Last interaction');
			await table.sortButton('Last interaction').click();
			await table.expectOrder(orders.lastAscending);
			await expect(table.checkbox(aurora)).toBeChecked();
		});

		test('RECORDS-05 · the tags that show follow the width of their column', async ({ page }) => {
			const table = await RecordsTableDriver.open(page, side);
			const { tags } = sixteenRows.rows.find(({ name }) => name === maple) ?? { tags: [] };
			expect(await table.shownTags(maple)).toEqual(tags);
			await table.drag('Categories', -100);
			await expect.poll(() => table.shownTags(maple)).toEqual([tags[0], '+2']);
			await table.drag('Categories', 35);
			await expect.poll(() => table.shownTags(maple)).toEqual([tags[0], tags[1], '+1']);
			await table.drag('Categories', 65);
			await expect.poll(() => table.shownTags(maple)).toEqual(tags);
		});

		test('RECORDS-06 · links a name and a website, each in its own way, and sums up the columns', async ({ page }) => {
			const table = await RecordsTableDriver.open(page, side);
			const address = /^https:\/\/aurora-scoops\.example\.com\/?$/;
			const name = table.scope.getByRole('link', { name: aurora });
			await expect(name).toHaveAttribute('href', address);
			await expect(name).not.toHaveAttribute('target');
			const website = table.scope.getByRole('link', { name: 'aurora-scoops.example.com' });
			await expect(website).toHaveAttribute('href', address);
			await expect(website).toHaveAttribute('target', '_blank');
			await expect(website).toHaveAttribute('rel', 'noreferrer');
			await expect(table.summaries).toHaveText(summaryTexts);
		});

		test('RECORDS-07 · the headers, the summary row and the first column stay in view', async ({ page, browserName }) => {
			const table = await RecordsTableDriver.open(page, side, { dataset: 'sixty' });
			await expect(table.rows).toHaveCount(60);
			const places = async () => {
				const [header, name, count] = await Promise.all([table.header('Company'), table.rows.nth(0).getByRole('cell').first(), table.summaries.first()]
					.map((cell) => cell.boundingBox()));
				return { headerX: header?.x, headerY: header?.y, nameX: name?.x, countX: count?.x, countY: count?.y };
			};
			const before = await places();
			await table.region.evaluate((region) => region.scrollTo(300, 500));
			await expect.poll(() => table.region.evaluate((region) => region.scrollTop)).toBe(500);
			// The names of the reference scroll away in Firefox and WebKit (decision 0038, R21).
			const namesStay = side === 'catalog' || browserName === 'chromium';
			expect(await places()).toEqual(namesStay ? before : { ...before, nameX: (before.nameX ?? 0) - 300 });
		});

		test('RECORDS-08 · shares a wider container between its columns', async ({ page }) => {
			await page.setViewportSize({ width: 1500, height: 720 });
			const table = await RecordsTableDriver.open(page, side, { width: 'wide' });
			const [room, widths] = [await table.region.evaluate((region) => region.clientWidth), await table.widths()];
			expect(widths.reduce((sum, width) => sum + width, 0)).toBeCloseTo(room, 0);
			for (const [index, own] of ownWidths.slice(0, 5).entries()) {
				expect(widths[index]).toBeGreaterThan(own);
			}
		});

		test('RECORDS-09 · with fill, takes the height of its container', async ({ page }) => {
			const table = await RecordsTableDriver.open(page, side, { fill: true });
			await expect.poll(() => table.region.evaluate((region) => region.getBoundingClientRect().height)).toBe(320);
		});

		test('RECORDS-10 · reduced motion reaches the same state at once', async ({ browser }) => {
			const context = await browser.newContext({ reducedMotion: 'reduce' });
			const page = await context.newPage();
			const table = await RecordsTableDriver.open(page, side);
			await table.reveal('Last interaction');
			await table.sortButton('Last interaction').click();
			await table.expectOrder(orders.lastAscending);
			const durations = await table.row(aurora).getByRole('cell').first().evaluate((cell) => getComputedStyle(cell).transitionDuration);
			expect(durations.split(', ').every((duration) => Number.parseFloat(duration) < 0.001)).toBe(true);
			await context.close();
		});
	});
}
