// Shared DiffTable scenarios. Each block runs on the React reference route and
// on the catalog page with the same actions, in Chromium, Firefox and WebKit.
// Where the port's approved behavior differs from the reference, each side is
// checked against its own value in expected.ts. What only one side has is in
// reference.spec.ts and port.spec.ts.

import { expect, test } from '@playwright/test';
import { DiffTableDriver, fixtureUrl, sides } from '../../drivers/diff-table.ts';
import { framesDrawn, runningMotion } from '../../support/animations.ts';
import { demo, long, stageTimes } from './dataset.ts';
import { type Shown, applied, diff01, diff02, diff03Port, diff03Reference, diff04 } from './expected.ts';

const presses = {
	'the pointer': (table: DiffTableDriver, row: string) => table.pressRow(row),
	'Space': async (table: DiffTableDriver, row: string) => {
		await table.control(row).focus();
		await table.page.keyboard.press('Space');
	},
	'Enter': async (table: DiffTableDriver, row: string) => {
		await table.control(row).focus();
		await table.page.keyboard.press('Enter');
	},
};

for (const side of sides) {
	test.describe(`DiffTable on the ${side}`, () => {
		test('refuses an unknown dataset or frame instead of falling back', async ({ page }) => {
			for (const search of ['dataset=nope', 'frame=nope']) {
				await page.goto(`${fixtureUrl(side).split('?')[0]}?${search}`);
				await expect(page.getByRole('alert')).toContainText('nope');
			}
		});

		test('DIFF-01 · plain, the removals after 180ms and the complete diff after 440ms', async ({ page }) => {
			const table = await DiffTableDriver.openAtStart(page, side);
			await expect(table.scope.getByText(demo.heading, { exact: true })).toBeVisible();
			await table.expectShown(diff01.plain);
			await table.advance(stageTimes.removals - 1);
			await table.expectShown(diff01.plain);
			await table.advance(1);
			await table.expectShown(diff01.removals);
			await table.advance(stageTimes.complete - stageTimes.removals - 1);
			await table.expectShown(diff01.removals);
			await table.advance(1);
			await table.expectShown(diff01.complete);
			await table.advance(5000);
			await table.expectShown(diff01.complete);
		});

		for (const [name, press] of Object.entries(presses)) {
			test(`DIFF-02 · each changed row toggles by ${name}, the counts follow, and what is included is applied`, async ({ page }) => {
				const table = await DiffTableDriver.openAtStart(page, side);
				await table.advance(stageTimes.complete);
				for (const { row, shown } of diff02.steps) {
					await press(table, row);
					await table.expectShown(shown);
					await expect(table.apply).toBeEnabled({ enabled: shown.button !== 'Apply 0 changes' });
				}
				// Two of the three, then the button.
				await press(table, 'Rocky Road');
				await table.expectShown(diff02.steps[0].shown);
				await table.apply.click();
				const after = applied(diff02.steps[0].shown, '2 edits applied');
				await table.expectShown(after);
				// Nothing can be toggled any more.
				await table.pressRow('Rocky Road');
				await table.pressRow('Pistachio');
				await table.expectShown(after);
			});
		}

		test('DIFF-02 · one applied change is one edit', async ({ page }) => {
			const table = await DiffTableDriver.open(page, side);
			await table.pressRow('Rocky Road');
			await table.pressRow('Pistachio');
			await table.apply.click();
			await table.expectShown(applied(diff02.steps[1].shown, '1 edit applied'));
		});

		test('DIFF-03 · with other keys and another mix the port counts the rows, and the reference its own', async ({ page }) => {
			const table = await DiffTableDriver.open(page, side, { dataset: 'mixed' });
			await table.expectShown(side === 'catalog' ? diff03Port : diff03Reference);
		});

		test('DIFF-04 · other texts and another order keep what is included', async ({ page }) => {
			const table = await DiffTableDriver.open(page, side);
			await table.pressRow('Rocky Road');
			await table.setRows([
				{ key: 'mint', name: 'Mint', category: 'Herbal', detail: 'fern-hill' },
				{ key: 'bubblegum', change: 'removed', name: 'Gum', category: 'Old', detail: 'kumo' },
				{ key: 'rocky', change: 'removed', name: 'Rocky', category: 'New', detail: 'aurora' },
				demo.rows[3],
			]);
			await table.expectShown(diff04);
		});

		for (const width of [375, 1280]) {
			test(`DIFF-05 · at ${width}px a long third text is cut off, and text that looks like HTML shows literally`, async ({ page }) => {
				await page.setViewportSize({ width, height: 800 });
				const table = await DiffTableDriver.open(page, side, { dataset: 'long' });
				await expect(table.scope.getByText(long.rows[1].name, { exact: true })).toBeVisible();
				const { x = 0, width: tableWidth = 0 } = await table.table.boundingBox() ?? {};
				for (const { detail } of [long.rows[0], long.rows[2]]) {
					const measured = await table.scope.getByText(detail, { exact: true }).evaluate((element) => ({
						cut: element.scrollWidth > element.clientWidth,
						right: element.getBoundingClientRect().right,
					}));
					expect(measured.cut).toBe(true);
					expect(measured.right).toBeLessThanOrEqual(x + tableWidth);
				}
				expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
			});
		}

		test('DIFF-06 · with reduced motion each step ends at once', async ({ browser }) => {
			const context = await browser.newContext({ reducedMotion: 'reduce' });
			const page = await context.newPage();
			const table = await DiffTableDriver.openAtStart(page, side);
			// Only motion at the cap of 0.01ms may be left after two frames. Nothing waits for longer motion to end.
			const expectAtOnce = async (expected: Shown): Promise<void> => {
				await framesDrawn(page);
				expect((await runningMotion(table.scope)).filter(({ duration }) => duration > 0.01)).toEqual([]);
				expect(await table.shown()).toEqual(expected);
			};
			await page.mouse.move(0, 0);
			await expectAtOnce(diff01.plain);
			await table.advance(stageTimes.removals);
			await expectAtOnce(diff01.removals);
			await table.advance(stageTimes.complete - stageTimes.removals);
			await expectAtOnce(diff01.complete);
			await table.control('Rocky Road').press('Enter');
			await expectAtOnce(diff02.steps[0].shown);
			await table.apply.press('Enter');
			await expectAtOnce(applied(diff02.steps[0].shown, '2 edits applied'));
			await context.close();
		});
	});
}
