// What only the port has: the host contract (attributes, methods, events),
// reaching everything by keyboard, replacing the data while the person works,
// stable nodes, cleanup on detaching, theming (THEME-01) and an automated
// accessibility check. resize.spec.ts has the drag. They run on the catalog
// page in Chromium, Firefox and WebKit.

import { type Page, expect, test } from '@playwright/test';
import type { BuiRecordsTable, RecordsTableColumn, RecordsTableRow } from '../../../packages/ui/src/components/records-table/index.ts';
import { RecordsTableDriver } from '../../drivers/records-table.ts';
import { animationsDone, framesDrawn } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { orders, ownWidths } from './expected.ts';
import { recordsTableInputs } from './inputs.ts';

const aurora = 'Aurora Scoops — Reykjavík';
const andes = 'Andes Snow Creamery — Quito';
const { sixteen, sixty } = recordsTableInputs;

const open = (page: Page, dataset: keyof typeof recordsTableInputs = 'sixteen'): Promise<RecordsTableDriver> =>
	RecordsTableDriver.open(page, 'catalog', { dataset });

/** The names of the rows, in the order shown. */
const names = async (table: RecordsTableDriver): Promise<string[]> => (await table.shownRows()).map((row) => row.replace(/^\d+ /, ''));

const scrollPlace = (table: RecordsTableDriver) => table.region.evaluate(({ scrollLeft, scrollTop }) => ({ scrollLeft, scrollTop }));

test.describe('bui-records-table on the catalog page', () => {
	for (const theme of ['light', 'dark'] as const) {
		test(`an automated accessibility check passes in the ${theme} theme: at rest, selected, hovered and with other data`, async ({ page }) => {
			const table = await RecordsTableDriver.open(page, 'catalog', { theme });
			expect(await axeViolations(page)).toEqual([]);
			await table.press({ row: aurora });
			await table.host((element) => element.setColumnWidths({ categories: 120 }));
			await table.rows.nth(3).hover();
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
			await RecordsTableDriver.open(page, 'catalog', { theme, dataset: 'mixed' });
			expect(await axeViolations(page)).toEqual([]);
		});
	}

	test.describe('selection', () => {
		test('by pointer, each press reports once, in the order shown', async ({ page }) => {
			const table = await open(page);
			await table.press({ row: aurora });
			await table.press({ row: andes });
			await expect(table.selectAll).toHaveJSProperty('indeterminate', true);
			await table.press('all');
			await expect(table.selectAll).toBeChecked();
			await expect(table.selectAll).toHaveJSProperty('indeterminate', false);
			await table.press('all');
			const inOrder = orders.atStart.map((name) => sixteen.rows.find(({ cells: { company } }) => 'text' in company && company.text === name)?.id);
			await table.expectEvents([
				['selection-changed', { ids: ['aurora'] }],
				['selection-changed', { ids: ['andes-snow', 'aurora'] }],
				['selection-changed', { ids: inOrder }],
				['selection-changed', { ids: [] }],
			]);
		});

		test('by keyboard, a checkbox shows when it has focus and reports once', async ({ page }) => {
			const table = await open(page);
			await page.mouse.move(0, 0);
			await table.selectAll.focus();
			await page.keyboard.press('Space');
			await page.keyboard.press('Space');
			const checkbox = table.checkbox(andes);
			const opacity = () => checkbox.evaluate((input) => getComputedStyle(input.parentElement ?? input).opacity);
			expect(await opacity()).toBe('0');
			await table.menuButton('Table options').focus();
			await page.keyboard.press('Tab');
			await expect(checkbox).toBeFocused();
			expect(await opacity()).toBe('1');
			await page.keyboard.press('Space');
			await expect(checkbox).toBeChecked();
			await expect(page.getByRole('log', { name: 'Events' }).getByRole('listitem')).toHaveCount(3);
			await expect(page.getByRole('log', { name: 'Events' }).getByRole('listitem').last()).toHaveText('selection-changed {"ids":["andes-snow"]}');
		});

		test('the host selects without an event, and unknown and gone ids are dropped', async ({ page }) => {
			const table = await open(page);
			await table.host((element) => element.setSelection(['lumen', 'nobody', 'aurora']));
			await expect(table.checkbox(aurora)).toBeChecked();
			expect(await table.host((element) => element.selection)).toEqual(['aurora', 'lumen']);
			// The getter gives a copy.
			expect(await table.host((element) => {
				element.selection.pop();
				return element.selection;
			})).toEqual(['aurora', 'lumen']);
			await table.host((element, rows) => element.setRows(rows), sixteen.rows.filter(({ id }) => id !== 'aurora'));
			expect(await table.host((element) => element.selection)).toEqual(['lumen']);
			await table.host((element, rows) => element.setRows(rows), sixteen.rows);
			await expect(table.checkbox(aurora)).not.toBeChecked();
			await table.expectEvents([]);
		});
	});

	test.describe('sorting', () => {
		test('a press sets both attributes, marks the header and reports once', async ({ page }) => {
			const table = await open(page);
			await table.sortButton('Connection strength').press('Enter');
			await expect(table.element).toHaveAttribute('sort-key', 'strength');
			await expect(table.header('Connection strength')).toHaveAttribute('aria-sort', 'ascending');
			await table.sortButton('Connection strength').press('Enter');
			await expect(table.element).toHaveAttribute('sort-direction', 'descending');
			await expect(table.header('Connection strength')).toHaveAttribute('aria-sort', 'descending');
			await expect(table.header('Company')).not.toHaveAttribute('aria-sort');
			await expect(table.sortButton('Connection strength')).toBeFocused();
			await table.expectEvents([
				['sort-changed', { key: 'strength', direction: 'ascending' }],
				['sort-changed', { key: 'strength', direction: 'descending' }],
			]);
		});

		test('the host sorts without an event, and an unknown key keeps the order given', async ({ page }) => {
			const table = await open(page);
			await table.element.evaluate((element) => {
				element.setAttribute('sort-key', 'last');
				element.setAttribute('sort-direction', 'descending');
			});
			await table.expectOrder(orders.lastDescending);
			await table.host((element) => {
				element.sortKey = 'nothing';
			});
			expect(await names(table)).toEqual(sixteen.rows.map(({ cells: { company } }) => 'text' in company ? company.text : ''));
			await table.expectEvents([]);
		});

		test('numbers sort by value, and the primary column can have a sort button', async ({ page }) => {
			const table = await open(page, 'mixed');
			await table.sortButton('Weight').press('Enter');
			// 9, 20 and 100. As text, 100 would come first.
			await expect.poll(async () => (await names(table))[0]).toBe('Crate 10');
			await expect.poll(async () => (await names(table))[2]).toBe('Untitled');
			await table.sortButton('Shipment').press('Enter');
			await expect(table.header('Shipment')).toHaveAttribute('aria-sort', 'ascending');
			// The blank name sorts by the text the host gave, which is none.
			await expect.poll(async () => (await names(table))[0]).toBe('Untitled');
		});
	});

	test.describe('cells', () => {
		test('blank, unsafe, repeated and unknown data have a safe look', async ({ page }) => {
			const table = await open(page, 'mixed');
			const texts = (index: number) => table.rows.nth(index).getByRole('cell').allTextContents();
			expect((await texts(0)).slice(5)).toEqual(['Handle with care', '']);
			// The first cell holds the number, the initial and the name.
			expect(await texts(1)).toEqual(['2UUntitled', 'unsafe address', '—', '100 kg', '—', '—', '']);
			await expect(table.rows.nth(1).getByRole('link', { name: 'Untitled' })).toBeVisible();
			await expect(table.rows.nth(1).getByRole('checkbox', { name: 'Select Untitled' })).toBeAttached();
			await expect(table.rows.nth(1).getByRole('link')).toHaveCount(1);
			await expect(table.rows.nth(0).getByRole('listitem')).toHaveText(['Cones', 'Cones', 'Spoons']);
			await expect(table.summaries).toHaveText(['3 count', '—', 'Add calculation', '129 kg', '—', '—', '']);
		});

		test('a link without an address is blank, and one with an unsafe address keeps its text', async ({ page }) => {
			const table = await open(page);
			await table.host((element) => element.setRows([undefined, 42, 'javascript:void(0)'].map((href, index) =>
				({ id: String(index), cells: { links: { text: 'site', href } } }) as RecordsTableRow)));
			for (const [index, text] of ['—', '—', 'site'].entries()) {
				await expect(table.rows.nth(index).getByRole('cell').nth(4)).toHaveText(text);
			}
			await expect(table.rows.getByRole('link')).toHaveCount(0);
		});

		test('assistive technology gets every tag, also those without room', async ({ page }) => {
			const table = await open(page);
			await table.host((element) => element.setColumnWidths({ categories: 120 }));
			const maple = table.row('Maple Orbit');
			await expect(maple.getByRole('listitem')).toHaveText(['B2B', 'Wholesale', 'Seasonal']);
			expect(await table.shownTags('Maple Orbit')).toEqual(['B2B', '+2']);
		});

		test('a cell that changes its kind or its data shows the new one', async ({ page }) => {
			const table = await open(page);
			const row = (cells: RecordsTableRow['cells']): RecordsTableRow[] => [{ id: 'aurora', cells: { company: { text: 'Aurora' }, ...cells } }];
			const cell = table.rows.first().getByRole('cell').nth(1);
			await table.host((element, rows) => element.setRows(rows), row({ categories: { tags: [{ text: 'One' }, { text: 'Two' }] } }));
			await expect(cell).toHaveText(/^OneTwo/);
			await table.host((element, rows) => element.setRows(rows), row({ categories: { tags: [] } }));
			await expect(cell).toHaveText('—');
			await table.host((element, rows) => element.setRows(rows), row({ categories: { text: 'Plain' } }));
			await expect(cell).toHaveText('—');
			await table.host((element, columns) => element.setColumns(columns), sixteen.columns.map((column): RecordsTableColumn =>
				column.key === 'categories' ? { key: 'categories', label: 'Categories', kind: 'text' } : column));
			await expect(cell).toHaveText('Plain');
			await expect(table.rows.first().getByRole('link')).toHaveCount(0);
		});

		test('no rows leaves the headers and the summary row, and nothing is selected', async ({ page }) => {
			const table = await open(page, 'empty');
			await expect(table.rows).toHaveCount(0);
			await expect(table.summaries.first()).toHaveText('0 count');
			await expect(table.selectAll).not.toBeChecked();
			await table.press('all');
			await expect(table.selectAll).not.toBeChecked();
		});
	});

	test.describe('summaries and labels', () => {
		test('"Add calculation" asks the host, whose summary takes its place and its focus goes to the region', async ({ page }) => {
			const table = await open(page);
			await table.scope.getByRole('button', { name: 'Add calculation' }).press('Enter');
			await table.expectEvents([['summary-requested', { key: 'categories' }]]);
			await table.host((element) => element.setSummaries({ categories: { text: '9 kinds', tone: 'positive' }, company: { text: 'All of them' } }));
			await expect(table.summaries).toHaveText(['All of them', '9 kinds', '—', '—', '—', '']);
			await expect(table.region).toBeFocused();
		});

		test('labels name every control, and one left out reverts', async ({ page }) => {
			const table = await open(page);
			await table.host((element) => element.setLabels({ region: '$& {label}', selectRow: 'Pick {name}', sortBy: 'Order {label}', resizeColumn: 'Size {label}', rowCount: 'Rows: {count}', addCalculation: 'Sum' }));
			await expect(table.scope.getByRole('region', { name: '$& Companies', exact: true })).toBeVisible();
			await expect(table.scope.getByRole('checkbox', { name: `Pick ${aurora}`, exact: true })).toBeAttached();
			await expect(table.scope.getByRole('checkbox', { name: 'Select all', exact: true })).toBeAttached();
			await expect(table.scope.getByRole('button', { name: 'Order Last interaction', exact: true })).toBeAttached();
			await expect(table.scope.getByRole('separator', { name: 'Size Links', exact: true })).toBeAttached();
			await expect(table.summaries.first()).toHaveText('Rows: 16');
			await expect(table.scope.getByRole('button', { name: 'Sum', exact: true })).toBeVisible();
			await table.host((element) => {
				element.setLabels({});
				element.removeAttribute('label');
			});
			await expect(table.scope.getByRole('region', { name: 'Records table. Scroll horizontally and vertically to view all columns and records.', exact: true })).toBeVisible();
		});
	});

	test.describe('input the element refuses', () => {
		test('throws a TypeError and keeps the state it had', async ({ page }) => {
			const table = await open(page);
			const before = await table.shownRows();
			const refused = await table.element.evaluate((element: BuiRecordsTable, columns) => {
				const [primary, ...others] = columns;
				const text = { key: 'x', label: 'X', kind: 'text' };
				const calls: Record<string, () => void> = {
					'no columns': () => element.setColumns([]),
					'a column that is no object': () => element.setColumns([primary, null as never]),
					'an empty key': () => element.setColumns([primary, { ...text, key: '' } as never]),
					'a repeated key': () => element.setColumns([primary, primary]),
					'a blank label': () => element.setColumns([primary, { ...text, label: ' ' } as never]),
					'an unknown kind': () => element.setColumns([primary, { ...text, kind: 'chart' } as never]),
					'an unknown icon': () => element.setColumns([primary, { ...text, icon: 'star' } as never]),
					'no primary column': () => element.setColumns(others),
					'a second primary column': () => element.setColumns([primary, { ...text, kind: 'primary' } as never]),
					'a width below the minimum': () => element.setColumns([primary, { ...text, width: 90 } as never]),
					'rows that are no list': () => element.setRows({} as never),
					'an empty id': () => element.setRows([{ id: '', cells: {} }]),
					'a repeated id': () => element.setRows([{ id: 'a', cells: {} }, { id: 'a', cells: {} }]),
					'a selection that is no list': () => element.setSelection('aurora' as never),
					'a width that is no number': () => element.setColumnWidths({ last: Number.NaN }),
					'summaries that are no object': () => element.setSummaries(null as never),
					'an unknown label': () => element.setLabels({ title: 'x' } as never),
					'a blank label text': () => element.setLabels({ untitled: ' ' }),
				};
				return Object.entries(calls).filter(([, call]) => {
					try {
						call();
						return true;
					} catch (error) {
						return !(error instanceof TypeError);
					}
				}).map(([name]) => name);
			}, sixteen.columns);
			expect(refused, 'calls that did not throw a TypeError').toEqual([]);
			expect(await table.shownRows()).toEqual(before);
			expect(await table.widths()).toEqual(ownWidths);
		});

		test('keeps copies, and a listener cannot change the state through a detail', async ({ page }) => {
			const table = await open(page);
			const seen = await table.element.evaluateHandle((element: BuiRecordsTable) => {
				const rows = [{ id: 'a', cells: { company: { text: 'First' } } }];
				element.setRows(rows);
				rows[0].cells.company.text = 'Changed';
				element.sortKey = '';
				element.addEventListener('selection-changed', ({ detail }) => detail.ids.push('b'));
				element.addEventListener('columns-resized', ({ detail }) => {
					detail.widths.company = 1;
				});
				const seen: Array<[boolean, boolean, boolean]> = [];
				document.addEventListener('selection-changed', (event) => seen.push([event.bubbles, event.composed, event.cancelable]), { once: true });
				return seen;
			});
			await table.press({ row: 'First' });
			expect(await seen.jsonValue()).toEqual([[true, true, false]]);
			expect(await table.host((element) => element.selection)).toEqual(['a']);
			await table.handle('Company').press('ArrowRight');
			expect(await table.width('Company')).toBe(280);
			expect(await names(table)).toEqual(['First']);
		});
	});

	test.describe('widths', () => {
		test('waits for a width when it connects without one, and shares it then', async ({ page }) => {
			await page.setViewportSize({ width: 1500, height: 720 });
			await open(page);
			await page.evaluate(({ columns, rows }) => {
				const box = document.createElement('section');
				box.ariaLabel = 'Late';
				box.style.display = 'none';
				const element = document.createElement('bui-records-table');
				box.append(element);
				document.body.append(box);
				element.setColumns(columns);
				element.setRows(rows);
			}, sixteen);
			await framesDrawn(page);
			const box = page.locator('section[aria-label="Late"]');
			const headers = box.getByRole('row').first();
			const widthsAt = async (width: string): Promise<number[]> => {
				await box.evaluate((box, width) => {
					box.style.cssText = `width: ${width}`;
				}, width);
				await framesDrawn(page);
				return headers.getByRole('columnheader').or(headers.getByRole('cell'))
					.evaluateAll((cells) => cells.map((cell) => cell.getBoundingClientRect().width));
			};
			const first = await widthsAt('1400px');
			// Inside the border, and without the scrollbar where it takes room.
			const room = await box.getByRole('region').evaluate((region) => region.clientWidth);
			// Fixed: another width of the container changes nothing.
			const later = await widthsAt('700px');
			expect(first).toHaveLength(ownWidths.length);
			expect(first.reduce((sum, width) => sum + width, 0)).toBeCloseTo(room, 0);
			for (const [index, width] of first.entries()) {
				expect(width / ownWidths[index]).toBeCloseTo(room / 1220, 1);
				expect(later[index]).toBeCloseTo(width, 1);
			}
		});

		test('widths the host sets replace the measuring, and stay at or above the minimum', async ({ page }) => {
			await page.setViewportSize({ width: 1500, height: 720 });
			const table = await open(page);
			await table.element.evaluate((old: BuiRecordsTable, { columns }) => {
				const element = document.createElement('bui-records-table');
				element.setColumnWidths({ company: 100, last: 333 });
				element.setColumns(columns);
				old.replaceWith(element);
			}, sixteen);
			await expect.poll(() => table.widths()).toEqual([180, 275, 333, 210, 175, 100]);
			await table.host((element) => element.setColumnWidths({ links: 10, nobody: 40 }));
			await expect.poll(() => table.widths()).toEqual([180, 275, 333, 210, 120, 100]);
			await table.expectEvents([]);
		});

		test('new columns keep the widths of those that stay and start at their own', async ({ page }) => {
			const table = await open(page);
			await table.host((element) => element.setColumnWidths({ last: 300 }));
			await table.host((element, columns) => element.setColumns(columns), [
				...sixteen.columns.map((column) => column.key === 'last' ? { ...column, width: 150 } : column),
				{ key: 'more', label: 'More', kind: 'text', width: 140 } as const,
			]);
			await expect.poll(() => table.widths()).toEqual([270, 275, 300, 210, 175, 140, 100]);
		});
	});

	test.describe('replacing data while the person works', () => {
		test('rows and columns keep their nodes, wherever they move', async ({ page }) => {
			const table = await open(page);
			await mark(table.row(aurora), 'row');
			await mark(table.row(aurora).getByRole('cell').nth(2), 'cell');
			await mark(table.row(aurora).getByRole('listitem').first(), 'tag');
			await mark(table.header('Links'), 'header');
			await table.sortButton('Last interaction').press('Enter');
			await table.host((element, rows) => element.setRows(rows), [...sixteen.rows].reverse().map((row) =>
				row.id === 'aurora' ? { ...row, cells: { ...row.cells, last: { text: 'today' } } } : row));
			const [first, second, ...others] = sixteen.columns;
			await table.host((element, columns) => element.setColumns(columns), [first, ...others, second]);
			await expect(table.row(aurora)).toHaveAttribute('data-test-mark', 'row');
			await expect(table.row(aurora).getByRole('cell').nth(1)).toHaveText('today');
			await expect(table.row(aurora).getByRole('cell').nth(1)).toHaveAttribute('data-test-mark', 'cell');
			await expect(table.row(aurora).getByRole('listitem').first()).toHaveAttribute('data-test-mark', 'tag');
			await expect(table.header('Links')).toHaveAttribute('data-test-mark', 'header');
		});

		test('a cell keeps its node when its column becomes the first, and the focus does not pass to another column\'s link', async ({ page }) => {
			const table = await open(page);
			await table.press({ row: aurora });
			await mark(table.row(aurora).getByRole('cell').nth(4), 'links');
			await table.scope.getByRole('link', { name: aurora }).focus();
			await table.host((element, columns) => element.setColumns(columns), [
				{ key: 'links', label: 'Links', kind: 'primary' },
				{ key: 'last', label: 'Last interaction', kind: 'text' },
			] satisfies RecordsTableColumn[]);
			const row = table.row('aurora-scoops.example.com');
			await expect(row.getByRole('cell').first()).toHaveAttribute('data-test-mark', 'links');
			await expect(row.getByRole('cell')).toHaveCount(3);
			await expect(row.getByRole('checkbox')).toBeChecked();
			await expect(table.region).toBeFocused();
			// And back, as one of the others.
			await table.host((element, columns) => element.setColumns(columns), sixteen.columns);
			await expect(table.row(aurora).getByRole('cell').nth(4)).toHaveAttribute('data-test-mark', 'links');
			await expect(table.checkbox(aurora)).toBeChecked();
		});

		test('the focus and the scroll position survive every update', async ({ page }) => {
			const table = await open(page, 'sixty');
			const focused = table.scope.getByRole('link', { name: 'olive-snow.example.com' });
			await focused.focus();
			await framesDrawn(page);
			const place = await scrollPlace(table);
			expect(place.scrollTop).toBeGreaterThan(0);
			// Counts how often the link loses its focus.
			await focused.evaluate((link) => link.addEventListener('blur', () => link.setAttribute('data-blurred', '')));
			await table.host((element, rows) => element.setRows(rows), [...sixty.rows].reverse());
			await table.host((element, columns) => element.setColumns(columns), [sixty.columns[0], sixty.columns[4], sixty.columns[1], sixty.columns[2], sixty.columns[3]]);
			await table.host((element) => element.setSummaries({}));
			await table.host((element) => {
				element.sortKey = 'last';
			});
			await framesDrawn(page);
			await expect(focused).toBeFocused();
			await expect(focused).not.toHaveAttribute('data-blurred');
			expect(await scrollPlace(table)).toEqual(place);
		});

		test('focus moves to the region when its row, its column or its link goes', async ({ page }) => {
			const table = await open(page);
			await table.checkbox(aurora).focus();
			await table.host((element, rows) => element.setRows(rows), sixteen.rows.filter(({ id }) => id !== 'aurora'));
			await expect(table.region).toBeFocused();
			await table.sortButton('Last interaction').focus();
			await table.host((element, columns) => element.setColumns(columns), sixteen.columns.filter(({ key }) => key !== 'last'));
			await expect(table.region).toBeFocused();
			await table.scope.getByRole('link', { name: 'Kumo Creamery — Tokyo' }).focus();
			await table.host((element, rows) => element.setRows(rows), sixteen.rows.map(({ id, cells }) => ({ id, cells: { ...cells, company: { text: 'No address' } } })));
			await expect(table.region).toBeFocused();
			// An update takes no focus that is elsewhere.
			await page.getByRole('button', { name: 'Clear the log' }).focus();
			await table.host((element) => element.setRows([]));
			await expect(page.getByRole('button', { name: 'Clear the log' })).toBeFocused();
		});
	});

	test('a row takes no tint where no pointer hovers', async ({ browser, browserName }) => {
		test.skip(browserName !== 'chromium', 'Only Chromium emulates a device without hover.');
		const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 800, height: 800 } });
		const page = await context.newPage();
		const table = await open(page);
		const cell = table.row(aurora).getByRole('cell').nth(1);
		const background = () => cell.evaluate((cell) => getComputedStyle(cell).backgroundColor);
		const atRest = await background();
		await cell.hover();
		await animationsDone(page);
		expect(await background()).toBe(atRest);
		await context.close();
	});

	test('what takes focus is not behind the first column', async ({ page }) => {
		const table = await open(page);
		await table.region.evaluate((region) => {
			region.scrollLeft = region.scrollWidth;
		});
		await table.sortButton('Last interaction').focus();
		await framesDrawn(page);
		const [company, button] = await Promise.all([table.header('Company').boundingBox(), table.sortButton('Last interaction').boundingBox()]);
		expect(button?.x).toBeGreaterThanOrEqual((company?.x ?? Infinity) + (company?.width ?? 0));
	});

	test('detaching leaves nothing behind, and put back each action reports once', async ({ page }) => {
		await trackPending(page);
		const table = await open(page);
		await page.evaluate(() => {
			for (const other of document.querySelectorAll('bui-records-table:not([data-example="fixture"])')) {
				other.remove();
			}
		});
		const before = await pending(page);
		const parent = await table.element.evaluateHandle((element) => {
			const { parentElement } = element;
			element.remove();
			return { element, parentElement };
		});
		expect(await pending(page)).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });
		// Changes while it is detached show when it is back.
		await parent.evaluate(({ element, parentElement }, rows) => {
			(element as BuiRecordsTable).setRows(rows);
			parentElement?.append(element);
		}, sixteen.rows.slice(0, 3));
		await expect(table.rows).toHaveCount(3);
		expect(await pending(page)).toEqual(before);
		await table.press({ row: aurora });
		await table.sortButton('Last interaction').press('Enter');
		await table.expectEvents([
			['selection-changed', { ids: ['aurora'] }],
			['sort-changed', { key: 'last', direction: 'ascending' }],
		]);
	});

	test('THEME-01 · follows the theme around it, an override on a container and one on the element', async ({ page }) => {
		const table = await open(page);
		const [light, dark] = [
			await computeIn(page, [{ property: 'color', value: themeValue('--theme-bui-text-default', 'light') }]),
			await computeIn(page, [{ property: 'color', value: themeValue('--theme-bui-text-default', 'dark') }]),
		];
		const ink = () => table.row(aurora).getByRole('cell').nth(2).evaluate((cell) => getComputedStyle(cell).color);
		expect(await ink()).toBe(light[0]);
		await table.element.evaluate((element) => element.setAttribute('data-theme', 'dark'));
		expect(await ink()).toBe(dark[0]);
		await table.element.evaluate((element) => {
			element.removeAttribute('data-theme');
			element.style.setProperty('--theme-bui-text-default', 'rgb(1 2 3)');
		});
		expect(await ink()).toBe('rgb(1, 2, 3)');
	});
});
