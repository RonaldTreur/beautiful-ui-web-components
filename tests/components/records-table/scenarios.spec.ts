// Paired RecordsTable scenarios. Each test runs unchanged on the React
// reference and on the catalog page, and compares what the person sees with
// the outcome in expected.ts. Runs in Chromium, Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { RecordsTableDriver, sides } from '../../drivers/records-table.ts';
import { sixteenRows } from './dataset.ts';
import { columnPanels, compactWidths, menuRows, orders, ownWidths, summaryTexts } from './expected.ts';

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

		test('RECORDS-11 · the panel of each column shows its type, tool, inputs and prompt', async ({ page }) => {
			const table = await RecordsTableDriver.open(page, side);
			for (const [name, { type, tool, inputs, prompt }] of Object.entries(columnPanels)) {
				await table.openPanel(name);
				await expect(table.panel.getByText(name, { exact: true }).first()).toBeVisible();
				await expect(table.choice('Type')).toHaveText(type);
				await expect(table.choice('Tool')).toHaveText(tool);
				await expect(table.choice('Inputs')).toHaveText(inputs);
				await expect(table.panelSwitch('Grounding')).toHaveAttribute('aria-checked', 'false');
				if (prompt) {
					await expect(table.prompt).toHaveText(prompt);
				}
				await expect(table.action('Pin')).toHaveAttribute('aria-pressed', 'false');
				await table.closePanel();
			}
		});

		test('RECORDS-12 · sets a type, a tool, inputs, grounding, a pin and a setting, which the column keeps', async ({ page }) => {
			const table = await RecordsTableDriver.open(page, side);
			await table.openPanel('Categories');
			await table.choice('Type').press('Enter');
			await expect(table.option('Multi select')).toHaveAttribute('aria-checked', 'true');
			await table.option('File splitter').press('Enter');
			await expect(table.picker).toBeHidden();
			await expect(table.choice('Type')).toHaveText('File splitter');
			await table.choice('Tool').press('Enter');
			await table.option('Sprinkles Mini').press('Enter');
			await expect(table.picker).toBeHidden();
			await expect(table.choice('Tool')).toHaveText('Sprinkles Mini');

			// Several inputs can be checked, so this picker stays open.
			await table.choice('Inputs').press('Enter');
			await expect(table.picker.getByRole('menuitemcheckbox')).toHaveText(['Company', 'Last interaction', 'Connection strength', 'Links']);
			await table.option('Connection strength').press('Enter');
			await table.option('Links').press('Enter');
			await expect(table.option('Links')).toHaveAttribute('aria-checked', 'true');
			await expect(table.choice('Inputs')).toHaveText(/^\s*Company\s*Connection strength\s*\+1\s*$/);
			for (const name of ['Company', 'Connection strength', 'Links']) {
				await table.option(name).press('Enter');
			}
			await expect(table.choice('Inputs')).toHaveText('Select inputs');

			await table.panelSwitch('Grounding').press('Enter');
			await table.action('Pin').press('Enter');
			await table.action('More settings').press('Enter');
			await expect(table.panelSwitch('Allow empty results')).toHaveAttribute('aria-checked', 'true');
			await table.panelSwitch('Required value').press('Enter');

			await table.closePanel();
			await table.openPanel('Categories');
			await expect(table.choice('Type')).toHaveText('File splitter');
			await expect(table.choice('Tool')).toHaveText('Sprinkles Mini');
			await expect(table.choice('Inputs')).toHaveText('Select inputs');
			await expect(table.panelSwitch('Grounding')).toHaveAttribute('aria-checked', 'true');
			await expect(table.action('Unpin')).toHaveAttribute('aria-pressed', 'true');
			// "More settings" is closed again.
			await expect(table.panelSwitch('Required value')).toBeHidden();
			await table.action('More settings').press('Enter');
			await expect(table.panelSwitch('Required value')).toHaveAttribute('aria-checked', 'true');
		});

		test('RECORDS-13 · the help button shows what grounding does, and hides it', async ({ page }) => {
			const table = await RecordsTableDriver.open(page, side);
			await table.openPanel('Categories');
			const help = table.panel.getByRole('status').filter({ hasText: 'Grounding lets the model verify generated values against connected sources.' });
			await table.action('About grounding').press('Enter');
			await expect(help).toBeVisible();
			await table.action('About grounding').press('Enter');
			await expect(help).toHaveCount(0);
		});

		test('RECORDS-14 · "Go calculate" shows the cells as calculating, and one more row has its value every 110ms', async ({ page }) => {
			await page.clock.install();
			const table = await RecordsTableDriver.open(page, side);
			const values = await table.columnTexts('Links');
			await table.openPanel('Links');
			await page.clock.pauseAt(new Date(Date.now() + 60_000));
			await table.action('Go calculate').press('Enter');
			await expect(table.panel).toBeHidden();
			const after = (beats: number) => values.map((value, index) => index < beats ? value : 'Calculating…');
			for (let beats = 0; beats <= values.length; beats++) {
				await expect.poll(() => table.columnTexts('Links'), `after ${beats} beats`).toEqual(after(beats));
				await table.beat();
			}
			await expect.poll(() => table.columnTexts('Links')).toEqual(values);
		});

		test('RECORDS-15 · a new column scrolls into view with its panel open, and is hidden again from there', async ({ page }) => {
			const table = await RecordsTableDriver.open(page, side);
			await table.openMenu('New property');
			await expect(table.menu('New property').getByRole('button')).toHaveText(menuRows['New property']);
			await table.menu('New property').getByRole('button', { name: 'Collection' }).press('Enter');
			await expect(table.menu('New property')).toBeHidden();
			await expect(table.header('Competitors')).toBeInViewport();
			await expect(table.panel).toBeVisible();
			// Upstream adds this one column, whatever the type.
			await expect(table.choice('Type')).toHaveText('Text');
			await expect(table.choice('Tool')).toHaveText('Web search');
			await expect(table.prompt).toHaveText('Find competitors for Company');
			expect(await table.widths()).toEqual([...ownWidths.slice(0, 5), 240, 100]);
			await table.action('Hide from view').press('Enter');
			await expect(table.panel).toBeHidden();
			await expect(table.header('Competitors')).toHaveCount(0);
			expect(await table.widths()).toEqual(ownWidths);
		});

		test('RECORDS-16 · makes every column compact, and gives each its first width back', async ({ page }) => {
			const table = await RecordsTableDriver.open(page, side);
			await table.openMenu('Table options');
			await expect(table.menu('Table options').getByRole('button')).toHaveText(menuRows['Table options']);
			await page.mouse.click(2, 2);
			await expect(table.menu('Table options')).toBeHidden();
			await table.drag('Categories', 60);
			await table.drag('Links', -40);
			await expect.poll(() => table.widths()).toEqual([270, 335, 190, 210, 135, 100]);
			await table.pick('Table options', 'Compact columns');
			await expect.poll(() => table.widths()).toEqual(compactWidths);
			await table.pick('Table options', 'Reset column widths');
			await expect.poll(() => table.widths()).toEqual(ownWidths);
		});

		test('RECORDS-17 · clears a partial selection and a full one', async ({ page }) => {
			const table = await RecordsTableDriver.open(page, side);
			for (const selection of [{ row: aurora }, 'all'] as const) {
				await table.press(selection);
				await table.pick('Table options', 'Clear selection');
				await expect(table.scope.getByRole('checkbox', { checked: true })).toHaveCount(0);
			}
		});

		test('RECORDS-18 · "Add property" goes on to the menu for a new column', async ({ page }) => {
			const table = await RecordsTableDriver.open(page, side);
			await table.pick('Table options', 'Add property');
			await expect(table.menu('New property')).toBeVisible();
			// One menu or panel is open at a time.
			await table.menuButton('Table options').press('Enter');
			await expect(table.menu('Table options')).toBeVisible();
			await expect(table.menu('New property')).toBeHidden();
			await table.trigger('Links').press('Enter');
			await expect(table.panel).toBeVisible();
			await expect(table.menu('Table options')).toBeHidden();
			await table.menuButton('New property').press('Enter');
			await expect(table.menu('New property')).toBeVisible();
			await expect(table.prompt).toBeHidden();
		});
	});
}
