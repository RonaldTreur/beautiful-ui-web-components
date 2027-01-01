// The two menus of the last header of <bui-records-table>: what each row
// reports, where the menus open, how they follow their button and close, and
// data that changes while one is open. Runs on the catalog page in Chromium,
// Firefox and WebKit.

import { type Page, expect } from '@playwright/test';
import type { RecordsTableColumn } from '../../../packages/ui/src/components/records-table/index.ts';
import { type MenuName, RecordsTableDriver } from '../../drivers/records-table.ts';
import { animationsDone, framesDrawn } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { compactWidths, menuRows, ownWidths } from './expected.ts';
import { recordsTableInputs } from './inputs.ts';
import { box, expectUsablePlacement, framesStillRequested, installProbe, liveListeners, pressHandle, revealHeaderAtBottomRight, stageLocators, test } from './support.ts';

const { sixteen } = recordsTableInputs;
const menuNames = ['New property', 'Table options'] as const satisfies readonly MenuName[];
const aurora = 'Aurora Scoops — Reykjavík';

const open = (page: Page): Promise<RecordsTableDriver> => RecordsTableDriver.open(page, 'catalog');

const row = (table: RecordsTableDriver, menu: MenuName, name: string) => table.menu(menu).getByRole('button', { name, exact: true });

const widthsOf = (columns: readonly RecordsTableColumn[], width: (column: RecordsTableColumn) => number | undefined) =>
	Object.fromEntries(columns.map((column) => [column.key, width(column)]));

test.describe('what the menus do', () => {
	for (const theme of ['light', 'dark'] as const) {
		for (const name of menuNames) {
			test(`an automated accessibility check passes in the ${theme} theme with "${name}" open`, async ({ page }) => {
				const table = await RecordsTableDriver.open(page, 'catalog', { theme });
				await table.openMenu(name);
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
			});
		}
	}

	test('a type is reported once by its key, and the element adds no column', async ({ page }) => {
		const table = await open(page);
		// Heard before the fixture's host, which adds a column.
		await table.host((element) => element.parentElement?.addEventListener('column-add-requested', (event) => {
			event.stopPropagation();
			element.dataset.seen = `${element.dataset.seen ?? ''}${JSON.stringify((event as CustomEvent).detail)}`;
		}, { capture: true }));
		await table.pick('New property', 'Single select');
		await expect(table.menuButton('New property')).toBeFocused();
		await expect(table.element).toHaveAttribute('data-seen', '{"type":"single-select"}');
		await expect(table.region.getByRole('columnheader')).toHaveCount(5);
	});

	test('a press with the pointer picks a row and returns focus to the button', async ({ page }) => {
		const table = await open(page);
		await table.menuButton('Table options').click();
		await expect(row(table, 'Table options', 'Add property')).toBeFocused();
		await row(table, 'Table options', 'Compact columns').click();
		await expect(table.menu('Table options')).toBeHidden();
		await expect(table.menuButton('Table options')).toBeFocused();
		await expect.poll(() => table.widths()).toEqual(compactWidths);
	});

	test('the fixture calculates the column it added', async ({ page }) => {
		await page.clock.install();
		const table = await open(page);
		await table.pick('New property', 'Text');
		await page.clock.pauseAt(new Date(Date.now() + 60_000));
		await table.action('Go calculate').press('Enter');
		const cell = table.rows.first().getByRole('cell').nth(5);
		await expect(cell).toHaveText('Calculating…');
		await page.clock.runFor(110 * 16);
		await expect(cell).toHaveText('Frost & Ladle, Cirrus Scoops');
		await expect(table.summaries.nth(5)).toHaveText('16 filled');
	});

	test('widths are reported when one changed, and a column takes its compactWidth, or its minWidth without one', async ({ page }) => {
		const table = await open(page);
		const columns = sixteen.columns.map(({ compactWidth, ...column }) => ({
			...column,
			// One without it, and one that asks for less than its minWidth.
			...column.key === 'last' ? {} : { compactWidth: column.key === 'links' ? 60 : compactWidth },
		}));
		await table.host((element, columns) => element.setColumns(columns), columns);
		await table.pick('Table options', 'Reset column widths');
		await expect(table.menuButton('Table options')).toBeFocused();
		await table.expectEvents([]);
		const compact = { company: 220, categories: 220, last: 120, strength: 180, links: 120 };
		await table.pick('Table options', 'Compact columns');
		await expect(table.menuButton('Table options')).toBeFocused();
		expect(await table.widths()).toEqual([...Object.values(compact), 100]);
		await table.pick('Table options', 'Compact columns');
		await table.expectEvents([['columns-resized', { widths: compact }]]);
		await table.pick('Table options', 'Reset column widths');
		await table.expectEvents([
			['columns-resized', { widths: compact }],
			['columns-resized', { widths: widthsOf(columns, ({ width }) => width) }],
		]);
	});

	test('a reset gives the widths first fixed, from the layout or from the host, and a later column its own', async ({ page }) => {
		await page.setViewportSize({ width: 1500, height: 720 });
		const table = await RecordsTableDriver.open(page, 'catalog', { width: 'wide' });
		const first = await table.widths();
		expect(first[0]).toBeGreaterThan(ownWidths[0]);
		await table.host((element, columns) => {
			element.setColumnWidths({ company: 200, categories: 400 });
			element.setColumns([...columns, { key: 'later', label: 'Later', kind: 'text', width: 150 }]);
			element.setColumnWidths({ later: 300 });
		}, sixteen.columns);
		await table.pick('Table options', 'Reset column widths');
		const widths = await table.widths();
		expect(widths.toSpliced(5, 1)).toEqual(first);
		expect(widths[5]).toBe(150);

		// A new element whose host sets widths before its columns.
		await table.host((element, columns) => {
			const other = document.createElement('bui-records-table');
			other.setColumnWidths({ company: 300 });
			other.setColumnWidths({ links: 250 });
			other.setColumns(columns);
			element.replaceWith(other);
			// The first width of a column counts, whatever the host declares or sets later.
			other.setColumns(columns.map((column) => column.key === 'categories' ? { ...column, width: 350 } : column));
			other.setColumnWidths({ company: 500, categories: 500 });
		}, sixteen.columns);
		await table.pick('Table options', 'Reset column widths');
		expect(await table.widths()).toEqual([300, ...ownWidths.slice(1, 4), 250, 100]);
	});

	test('"Clear selection" reports once for a partial and a full selection, and not without one', async ({ page }) => {
		const table = await open(page);
		await table.pick('Table options', 'Clear selection');
		await expect(table.menuButton('Table options')).toBeFocused();
		await table.expectEvents([]);
		for (const ids of [['aurora'], sixteen.rows.map(({ id }) => id)]) {
			await page.getByRole('button', { name: 'Clear the log' }).click();
			await table.host((element, ids) => element.setSelection(ids), ids);
			await table.pick('Table options', 'Clear selection');
			await table.expectEvents([['selection-changed', { ids: [] }]]);
			await expect(table.checkbox(aurora)).not.toBeChecked();
		}
	});

	test('"Add property" opens the other menu at the "New property" button', async ({ page }) => {
		const table = await open(page);
		await table.pick('Table options', 'Add property');
		await expect(row(table, 'New property', 'Text')).toBeFocused();
		await expect(table.menuButton('Table options')).toHaveAttribute('aria-expanded', 'false');
		await expect(table.menuButton('New property')).toHaveAttribute('aria-expanded', 'true');
		await expectUsablePlacement(page, table.menu('New property'), table.menuButton('New property'));
		await page.keyboard.press('Escape');
		await expect(table.menuButton('New property')).toBeFocused();
		await table.expectEvents([]);
	});

	test('labels name the buttons, the menus and the rows', async ({ page }) => {
		const table = await open(page);
		await table.openMenu('Table options');
		await table.host((element) => element.setLabels({
			newColumn: 'Neu', tableOptions: 'Optionen', addColumn: 'Dazu', compactColumns: 'Schmal', resetWidths: 'Zurück', clearSelection: 'Leeren',
		}));
		await expect(table.scope.getByRole('dialog', { name: 'Optionen' }).getByRole('button')).toHaveText(['Dazu', 'Schmal', 'Zurück', 'Leeren']);
		await expect(table.scope.getByRole('button', { name: 'Neu', exact: true })).toBeVisible();
	});

	test('a compactWidth that is not a positive number is refused', async ({ page }) => {
		const table = await open(page);
		const thrown = await table.host((element, columns) => [0, -1, Number.NaN, Number.POSITIVE_INFINITY, '200' as unknown as number].map((compactWidth) => {
			try {
				element.setColumns([{ ...columns[0], compactWidth }]);
				return 'nothing';
			} catch (error) {
				return (error as Error).name;
			}
		}), sixteen.columns);
		expect(thrown).toEqual(thrown.map(() => 'TypeError'));
		await expect(table.header('Links')).toBeAttached();
	});
});

test.describe('data that changes while a menu is open', () => {
	for (const [name, focused] of [['New property', 'JSON'], ['Table options', 'Compact columns']] as const) {
		test(`leaves "${name}" and its focus alone`, async ({ page }) => {
			const table = await open(page);
			await table.openMenu(name);
			await row(table, name, focused).focus();
			await table.host((element, { rows, columns }) => {
				element.setRows(rows.slice(0, 5));
				element.setSummaries({});
				element.setPendingCells('links', ['aurora']);
				element.setColumns([columns[0], ...columns.slice(1).reverse(), { key: 'later', label: 'Later', kind: 'text' }]);
				element.setColumns(columns.slice(0, 4));
			}, sixteen);
			await expect(row(table, name, focused)).toBeFocused();
			await expectUsablePlacement(page, table.menu(name), table.menuButton(name));
		});
	}

	test('setColumnTypes() keeps the rows that stay, and moves focus when its row goes', async ({ page }) => {
		const table = await open(page);
		const { types } = sixteen;
		await table.openMenu('New property');
		await row(table, 'New property', 'JSON').focus();
		const node = await row(table, 'New property', 'JSON').elementHandle();
		await table.host((element, types) => element.setColumnTypes(types), [...types].reverse());
		await expect(table.menu('New property').getByRole('button')).toHaveText([...menuRows['New property']].reverse());
		await expect(row(table, 'New property', 'JSON')).toBeFocused();
		expect(await row(table, 'New property', 'JSON').evaluate((row, before) => row === before, node)).toBe(true);
		await table.host((element, types) => element.setColumnTypes(types), types.filter(({ key }) => key !== 'json'));
		await expect(row(table, 'New property', 'Text')).toBeFocused();
		await table.host((element) => element.setColumnTypes([]));
		await expect(table.menu('New property')).toBeHidden();
		await expect(table.menuButton('New property')).toBeHidden();
		await expect(table.region).toBeFocused();
	});

	test('without types there is no way to add a column', async ({ page }) => {
		const table = await open(page);
		await table.openMenu('Table options');
		await expect(row(table, 'Table options', 'Add property')).toBeFocused();
		await table.host((element) => element.setColumnTypes([]));
		await expect(table.menuButton('New property')).toBeHidden();
		await expect(table.menu('Table options').getByRole('button')).toHaveText(menuRows['Table options'].slice(1));
		await expect(row(table, 'Table options', 'Compact columns')).toBeFocused();
		await page.keyboard.press('ArrowUp');
		await expect(row(table, 'Table options', 'Clear selection')).toBeFocused();
		await table.host((element, types) => element.setColumnTypes(types), sixteen.types);
		await expect(table.menuButton('New property')).toBeVisible();
	});
});

async function openStage(page: Page, rootFontSize?: string) {
	await installProbe(page);
	await page.goto('/catalog/records-table.html?view=stage');
	await page.locator('body[data-ready]').waitFor({ state: 'attached' });
	if (rootFontSize) {
		await page.locator('html').evaluate((element, size) => {
			element.style.fontSize = size;
		}, rootFontSize);
	}
	const stage = stageLocators(page);
	await revealHeaderAtBottomRight(stage);
	const of = (name: MenuName) => ({
		button: page.getByRole('button', { name, exact: true }),
		menu: page.getByRole('dialog', { name, exact: true }),
	});
	return { ...stage, of };
}

test.describe('where the menus are, in the stage', () => {
	for (const [size, viewport, rootFontSize] of [['the default size', undefined, undefined], ['375px with a 20px root font', { width: 375, height: 720 }, '20px']] as const) {
		test.describe(`at ${size}`, () => {
			test.use(viewport ? { viewport } : {});

			for (const name of menuNames) {
				test(`"${name}" opens by keyboard near the edges, follows its button, and closes with Escape and a press outside`, async ({ page }) => {
					const { host, region, outside, of } = await openStage(page, rootFontSize);
					const { button, menu } = of(name);
					const first = menu.getByRole('button').first();
					const last = menu.getByRole('button').last();
					await button.focus();
					await page.keyboard.press('Enter');
					await expect(first).toBeFocused();
					await expect(button).toHaveAttribute('aria-expanded', 'true');
					await expectUsablePlacement(page, menu, button);
					await animationsDone(page);
					// No room below, near the bottom of the viewport.
					const [menuBox, buttonBox] = [await box(menu), await box(button)];
					expect(menuBox.y + menuBox.height).toBeLessThanOrEqual(buttonBox.y);
					const edge = page.viewportSize()?.width ?? 0;
					if (name === 'New property') {
						expect(menuBox.x).toBeCloseTo(Math.min(buttonBox.x, edge - 16 - menuBox.width), 0);
					} else {
						expect(menuBox.x + menuBox.width).toBeCloseTo(Math.min(buttonBox.x + buttonBox.width, edge - 8), 0);
					}
					await page.keyboard.press('ArrowUp');
					await expect(last).toBeFocused();
					await page.keyboard.press('ArrowDown');
					await expect(first).toBeFocused();

					for (const [scroller, property, delta] of [[host, 'scrollTop', 100], [region, 'scrollLeft', -40], [region, 'scrollTop', 60], [host, 'scrollTop', -100]] as const) {
						await scroller.evaluate((element, [name, by]) => {
							element[name] += by;
						}, [property, delta] as const);
						await expectUsablePlacement(page, menu, button);
						await expect(first).toBeFocused();
					}

					// From wherever focus is.
					await host.focus();
					await expect(menu).toBeVisible();
					await page.keyboard.press('Escape');
					await expect(menu).toBeHidden();
					await expect(button).toBeFocused();
					await expect(button).toHaveAttribute('aria-expanded', 'false');

					await page.keyboard.press('Enter');
					await expect(first).toBeFocused();
					await outside.click();
					await expect(menu).toBeHidden();
					await expect(outside).toBeFocused();
				});
			}
		});
	}

	test('on a low viewport a menu keeps its margins and scrolls inside', async ({ page }) => {
		await page.setViewportSize({ width: 375, height: 300 });
		const { of } = await openStage(page);
		const { button, menu } = of('New property');
		await button.press('Enter');
		await expect.poll(async () => {
			const { y, height } = await box(menu);
			return y >= 15.5 && y + height <= 284.5;
		}).toBe(true);
		await page.keyboard.press('ArrowUp');
		await expect(menu.getByRole('button').last()).toBeInViewport({ ratio: 1 });
	});

	test('the button toggles its menu, and one menu or panel is open at a time', async ({ page }) => {
		const { trigger, of } = await openStage(page);
		const [types, table] = menuNames.map(of);
		const panel = page.getByRole('dialog', { name: 'Links' });
		for (const { button, menu } of [types, table]) {
			await button.click();
			await expect(menu).toBeVisible();
			await button.click();
			await expect(menu).toBeHidden();
		}
		await types.button.press('Enter');
		await table.button.press('Enter');
		await expect(table.menu).toBeVisible();
		await expect(types.menu).toBeHidden();
		await trigger.press('Enter');
		await expect(panel).toBeVisible();
		await expect(table.menu).toBeHidden();
		await types.button.press('Enter');
		await expect(types.menu).toBeVisible();
		await expect(panel).toBeHidden();
		await expect(types.menu.getByRole('button').first()).toBeFocused();
	});

	test('starting a resize closes a menu', async ({ page }) => {
		const { handle, of } = await openStage(page);
		const { button, menu } = of('New property');
		await button.press('Enter');
		await expect(menu).toBeVisible();
		await handle.press('ArrowRight');
		await expect(menu).toBeHidden();
		await button.press('Enter');
		await pressHandle(page, handle);
		await expect(menu).toBeHidden();
		await page.mouse.up();
	});

	for (const name of menuNames) {
		test(`removing the table with "${name}" open leaves no menu and no work behind`, async ({ page }) => {
			const { remove, of } = await openStage(page);
			const listenersBefore = await liveListeners(page);
			const { button, menu } = of(name);
			await button.press('Enter');
			await expect(menu).toBeVisible();
			await framesDrawn(page);
			await remove.dispatchEvent('click');
			await expect(page.getByRole('table')).toHaveCount(0);
			await expect(menu).toHaveCount(0);
			expect(await framesStillRequested(page)).toBe(false);
			expect(await liveListeners(page)).toEqual(listenersBefore);
		});
	}
});

test('detaching with a menu open leaves nothing pending, and put back each press reports once', async ({ page }) => {
	await trackPending(page);
	const table = await open(page);
	await page.evaluate(() => {
		for (const other of document.querySelectorAll('bui-records-table:not([data-example="fixture"])')) {
			other.remove();
		}
	});
	await table.openMenu('New property');
	const place = await table.element.evaluateHandle((element) => {
		const { parentElement } = element;
		element.remove();
		return { element, parentElement };
	});
	expect(await pending(page)).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });
	await place.evaluate(({ element, parentElement }) => parentElement?.append(element));
	await expect(table.menu('New property')).toBeHidden();
	await table.pick('New property', 'JSON');
	await table.expectEvents([['column-add-requested', { type: 'json' }]]);
});

test('with reduced motion a menu is there at once', async ({ browser }) => {
	const context = await browser.newContext({ reducedMotion: 'reduce' });
	const page = await context.newPage();
	const table = await open(page);
	await table.openMenu('Table options');
	const duration = await table.menu('Table options').evaluate((menu) => getComputedStyle(menu).animationDuration);
	expect(Number.parseFloat(duration)).toBeLessThan(0.001);
	await expect(row(table, 'Table options', 'Add property')).toBeFocused();
	await context.close();
});
