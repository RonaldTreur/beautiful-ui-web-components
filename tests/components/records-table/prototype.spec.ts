// TABLE-01 and TABLE-02 on the catalog prototype of RecordsTable
// (apps/catalog/prototypes/records-table/). The menu is a native popover in
// the table's shadow root, and the table sits in a scrolling host inside a
// transformed ancestor. Decision 0005 records what these cases settle.

import { type Page, expect } from '@playwright/test';
import { type RecordsColumn, type RecordsRow, cellTexts, sixteenRows } from './dataset.ts';
import { sixteenRowsExpected as expected } from './expected.ts';
import {
	type StageLocators,
	box,
	documentStyles,
	elementStyles,
	expectUsablePlacement,
	framesStillRequested,
	installProbe,
	lastPointerId,
	liveListeners,
	pressHandle,
	revealHeaderAtBottomRight,
	stageLocators,
	test,
} from './support.ts';

const url = '/apps/catalog/prototypes/records-table/';

async function openStage(page: Page, { rootFontSize }: { rootFontSize?: string } = {}): Promise<StageLocators> {
	await installProbe(page);
	await page.goto(url);
	if (rootFontSize) {
		await page.locator('html').evaluate((element, size) => {
			element.style.fontSize = size;
		}, rootFontSize);
	}
	const stage = stageLocators(page);
	await revealHeaderAtBottomRight(stage);
	return stage;
}

/** The table's input for these rows and columns, with the page's cell text. */
function tableData(rows: readonly RecordsRow[] = sixteenRows.rows, columns: readonly RecordsColumn[] = sixteenRows.columns) {
	return { label: sixteenRows.label, columns, rows: rows.map((row) => ({ id: row.id, cells: cellTexts(row) })) };
}

/** The columns with the column of `key` moved to the front. */
function columnFirst(key: string): RecordsColumn[] {
	return [...sixteenRows.columns].sort((a, b) => Number(b.key === key) - Number(a.key === key));
}

/** The header labels in order, as the accessibility tree shows them. */
async function headerOrder(page: Page): Promise<string[]> {
	return page.getByRole('columnheader').allTextContents().then((texts) => texts.map((text) => text.trim()));
}

/** Calls the table's setData() as a host would. */
async function supplyData(page: Page, data: ReturnType<typeof tableData>): Promise<void> {
	await page.locator('bui-records-table-prototype').evaluate((element, value) => {
		(element as HTMLElement & { setData(data: unknown): void }).setData(value);
	}, data);
}

/** Keeps the table's place, so a test can put the same instance back after removing it. */
async function rememberPlace(page: Page) {
	return page.locator('bui-records-table-prototype').evaluateHandle((element) => {
		const parent = element.parentNode;
		const next = element.nextSibling;
		return () => parent?.insertBefore(element, next);
	});
}

function menuOf(page: Page) {
	return page.getByRole('dialog', { name: expected.menuName });
}

function pinOf(page: Page) {
	return menuOf(page).getByRole('button', { name: expected.pinName, exact: true });
}

/**
 * TABLE-01: opens the menu by keyboard near the bottom and side of the
 * scrolling host inside the transformed stage, scrolls with it open, presses
 * Escape, reopens it and clicks the outside control.
 */
async function runTable01(page: Page, stage: StageLocators): Promise<void> {
	const { host, region, trigger, outside } = stage;
	const menu = menuOf(page);

	// Open by keyboard. Focus moves to the menu's first control.
	await trigger.focus();
	await page.keyboard.press('Enter');
	await expect(menu).toBeVisible();
	await expect(trigger).toHaveAttribute('aria-expanded', 'true');
	await expect(pinOf(page)).toBeFocused();
	await expectUsablePlacement(page, menu, trigger);
	// Near the bottom of the viewport there is no room below, so it opens above.
	const menuBox = await box(menu);
	expect(menuBox.y + menuBox.height).toBeLessThanOrEqual((await box(trigger)).y);

	// Scroll the host and the table's own region with the menu open. It
	// stays open, keeps focus and follows the trigger.
	const scrolls: [typeof host, 'scrollTop' | 'scrollLeft', number][] = [
		[host, 'scrollTop', 200],
		[region, 'scrollLeft', -100],
		[region, 'scrollTop', 60],
		[host, 'scrollTop', -200],
	];
	for (const [scroller, property, delta] of scrolls) {
		await scroller.evaluate((element, [name, by]) => {
			element[name] += by;
		}, [property, delta] as const);
		await expectUsablePlacement(page, menu, trigger);
		await expect(pinOf(page)).toBeFocused();
	}

	// Escape closes it and returns focus to the trigger.
	await page.keyboard.press('Escape');
	await expect(menu).toBeHidden();
	await expect(trigger).toBeFocused();
	await expect(trigger).toHaveAttribute('aria-expanded', 'false');

	// Reopen, then click a focusable control outside. The menu closes and
	// the control keeps the focus the click gave it.
	await page.keyboard.press('Enter');
	await expect(menu).toBeVisible();
	await expect(pinOf(page)).toBeFocused();
	await outside.click();
	await expect(menu).toBeHidden();
	await expect(outside).toBeFocused();
	await expect(trigger).toHaveAttribute('aria-expanded', 'false');
}

test.describe('RecordsTable prototype · TABLE-01 column menu', () => {
	test('opens by keyboard near the edges, follows scrolling, and closes by Escape and outside click', async ({ page }) => {
		await runTable01(page, await openStage(page));
	});

	test.describe('at 375px wide with a 20px root font', () => {
		test.use({ viewport: { width: 375, height: 720 } });

		test('fits the menu inside the viewport and passes the same steps', async ({ page }) => {
			const stage = await openStage(page, { rootFontSize: '20px' });
			await runTable01(page, stage);

			// 20rem is 400px here: the menu is limited to the viewport less both margins.
			await stage.trigger.press('Enter');
			const menuBox = await box(menuOf(page));
			expect(menuBox.width).toBeLessThanOrEqual(375 - 2 * 16);
		});
	});

	test('replacing the data keeps a focused trigger and changes only what differs', async ({ page }) => {
		const { trigger } = await openStage(page);
		await trigger.focus();

		const renamed = sixteenRows.rows.map((row, index) => index === 0 ? { ...row, name: 'Aurora Scoops — Akureyri' } : row);
		await supplyData(page, tableData(renamed));
		await expect(page.getByRole('cell', { name: 'Aurora Scoops — Akureyri', exact: true })).toBeVisible();
		await expect(page.getByRole('cell', { name: expected.firstCell, exact: true })).toHaveCount(0);
		await expect(trigger).toBeFocused();

		// Reversed, without the old first row: the rows follow the new order.
		const reordered = sixteenRows.rows.slice(1).reverse();
		await supplyData(page, tableData(reordered));
		await expect(page.getByRole('row').nth(1).getByRole('cell').first()).toHaveText(reordered[0].name);
		await expect(page.getByRole('row')).toHaveCount(reordered.length + 1);
		await expect(trigger).toBeFocused();
	});

	test('replacing the data with a new column order keeps the focused trigger', async ({ page }) => {
		const { trigger } = await openStage(page);
		await trigger.focus();

		const linksFirst = columnFirst('links');
		await supplyData(page, tableData(sixteenRows.rows, linksFirst));
		expect(await headerOrder(page)).toEqual(linksFirst.map((column) => column.label));
		await expect(trigger).toBeFocused();

		await supplyData(page, tableData(sixteenRows.rows, [...linksFirst].reverse()));
		expect(await headerOrder(page)).toEqual([...linksFirst].reverse().map((column) => column.label));
		await expect(trigger).toBeFocused();
	});

	test('a focus listener that replaces the data while an update closes the menu wins', async ({ page }) => {
		const { trigger } = await openStage(page);
		const menu = menuOf(page);
		await trigger.focus();
		await page.keyboard.press('Enter');
		await expect(pinOf(page)).toBeFocused();

		// The older update removes the menu, which closes it and returns focus to
		// the trigger. The host's focus listener supplies newer data then.
		const rename = (name: string) => sixteenRows.rows.map((row, index) => index === 0 ? { ...row, name } : row);
		const latest = { ...tableData(rename('Latest company')), label: 'Latest' };
		const older = { ...tableData(rename('Older company'), sixteenRows.columns.map((column) => ({ ...column, menu: false }))), label: 'Older' };
		await page.locator('bui-records-table-prototype').evaluate((element, [newer, stale]) => {
			const table = element as HTMLElement & { setData(data: unknown): void };
			const button = table.shadowRoot?.querySelector('button[aria-haspopup]');
			button?.addEventListener('focus', () => table.setData(newer), { once: true });
			table.setData(stale);
		}, [latest, older] as const);

		await expect(page.getByRole('region', { name: 'Latest', exact: true })).toBeVisible();
		await expect(page.getByRole('cell', { name: 'Latest company', exact: true })).toBeVisible();
		await expect(page.getByRole('cell', { name: 'Older company', exact: true })).toHaveCount(0);
		await expect(trigger).toBeVisible();
		await expect(menu).toBeHidden();
		await expect(trigger).toHaveAttribute('aria-expanded', 'false');

		// The trigger still opens the menu for its column.
		await trigger.click();
		await expect(menu).toBeVisible();
		await expect(trigger).toHaveAttribute('aria-expanded', 'true');
	});

	test('a focusout listener that replaces the data while an update removes the focused trigger wins', async ({ page }) => {
		const { trigger } = await openStage(page);
		await trigger.focus();

		// Removing the focused trigger fires focusout in Chromium, in the middle
		// of the update, and the event leaves the shadow root. Firefox and WebKit
		// fire nothing, as the spec says. A host listener supplies newer data then.
		const latest = { ...tableData(), label: 'Latest' };
		const older = { ...tableData(sixteenRows.rows, sixteenRows.columns.map((column) => ({ ...column, menu: false }))), label: 'Older' };
		const listenerRan = await page.locator('bui-records-table-prototype').evaluate((element, [newer, stale]) => {
			const table = element as HTMLElement & { setData(data: unknown): void };
			let ran = false;
			table.addEventListener('focusout', () => {
				ran = true;
				table.setData(newer);
			}, { once: true });
			table.setData(stale);
			return ran;
		}, [latest, older] as const);

		// The data supplied last is what the table shows, with its controls.
		await expect(page.getByRole('region', { name: listenerRan ? 'Latest' : 'Older', exact: true })).toBeVisible();
		await expect(trigger).toHaveCount(listenerRan ? 1 : 0);
		if (listenerRan) {
			await trigger.click();
			await expect(menuOf(page)).toBeVisible();
		}
	});

	test('a focus listener that replaces the data with no menu either leaves a closed, consistent menu', async ({ page }) => {
		const { trigger } = await openStage(page);
		const menu = menuOf(page);
		await trigger.focus();
		await page.keyboard.press('Enter');
		await expect(pinOf(page)).toBeFocused();

		const noMenu = sixteenRows.columns.map((column) => ({ ...column, menu: false }));
		const latest = { ...tableData(sixteenRows.rows, noMenu), label: 'Latest' };
		const older = { ...tableData(sixteenRows.rows, noMenu), label: 'Older' };
		await page.locator('bui-records-table-prototype').evaluate((element, [newer, stale]) => {
			const table = element as HTMLElement & { setData(data: unknown): void };
			const button = table.shadowRoot?.querySelector('button[aria-haspopup]');
			button?.addEventListener('focus', () => table.setData(newer), { once: true });
			table.setData(stale);
		}, [latest, older] as const);

		await expect(page.getByRole('region', { name: 'Latest', exact: true })).toBeVisible();
		await expect(menu).toBeHidden();
		await expect(page.getByRole('button', { name: expected.menuTriggerName, exact: true })).toHaveCount(0);
		expect(await framesStillRequested(page)).toBe(false);
	});

	test('replacing the data keeps an open menu, and closes it when its column loses the menu', async ({ page }) => {
		const { trigger } = await openStage(page);
		const menu = menuOf(page);
		await trigger.focus();
		await page.keyboard.press('Enter');
		await expect(pinOf(page)).toBeFocused();

		await supplyData(page, tableData(sixteenRows.rows.slice(0, 12)));
		await expect(menu).toBeVisible();
		await expect(pinOf(page)).toBeFocused();
		await expect(trigger).toHaveAttribute('aria-expanded', 'true');
		await expectUsablePlacement(page, menu, trigger);

		const withoutMenu = sixteenRows.columns.map((column) => ({ ...column, menu: false }));
		await supplyData(page, tableData(sixteenRows.rows, withoutMenu));
		await expect(menu).toBeHidden();
		await expect(page.getByRole('button', { name: expected.menuTriggerName, exact: true })).toHaveCount(0);
		expect(await framesStillRequested(page)).toBe(false);
	});

	test('a resize press that closes the menu survives a focus listener removing the table', async ({ page }) => {
		const { trigger, handle } = await openStage(page);
		const documentBefore = await documentStyles(page);
		const listenersBefore = await liveListeners(page);
		await trigger.focus();
		await page.keyboard.press('Enter');
		await expect(pinOf(page)).toBeFocused();

		// Closing the menu returns focus to the trigger. A host listener removes the table then.
		await trigger.evaluate((element) => {
			element.addEventListener('focus', () => (element.getRootNode() as ShadowRoot).host.remove(), { once: true });
		});
		await pressHandle(page, handle);
		await expect(page.getByRole('table')).toHaveCount(0);
		await page.mouse.up();
		expect(await documentStyles(page)).toEqual(documentBefore);
		expect(await liveListeners(page)).toEqual(listenersBefore);
		expect(await framesStillRequested(page)).toBe(false);
	});

	test('a state-preserving move keeps the menu state consistent', async ({ page }) => {
		const stage = await openStage(page);
		const { trigger } = stage;
		const menu = menuOf(page);
		await trigger.click();
		await expect(menu).toBeVisible();

		const moved = await page.locator('bui-records-table-prototype').evaluate((element) => {
			const parent = element.parentElement as (HTMLElement & { moveBefore?: (node: Node, child: Node | null) => void }) | null;
			if (!parent?.moveBefore) {
				return false;
			}
			parent.moveBefore(element, parent.firstChild);
			return true;
		});
		test.skip(!moved, 'This engine has no moveBefore().');

		await revealHeaderAtBottomRight(stage);
		if (await menu.isVisible()) {
			// Kept open: still expanded and still following the trigger.
			await expect(trigger).toHaveAttribute('aria-expanded', 'true');
			await expectUsablePlacement(page, menu, trigger);
		} else {
			// Closed by the move: the state says so too.
			await expect(trigger).toHaveAttribute('aria-expanded', 'false');
			expect(await framesStillRequested(page)).toBe(false);
		}
	});

	test('the trigger toggles the menu, and the menu acts on its column', async ({ page }) => {
		const { trigger } = await openStage(page);
		const menu = menuOf(page);

		await trigger.click();
		await expect(menu).toBeVisible();
		await pinOf(page).click();
		await expect(menu.getByRole('button', { name: expected.unpinName, exact: true })).toHaveAttribute('aria-pressed', 'true');
		await expect(menu).toBeVisible();

		await trigger.click();
		await expect(menu).toBeHidden();
		await trigger.click();
		await expect(menu.getByRole('button', { name: expected.unpinName, exact: true })).toBeVisible();
	});

	test('takes its colours from the theme around the host', async ({ page }) => {
		const { trigger } = await openStage(page);
		const menu = menuOf(page);
		const companyHeader = page.getByRole('columnheader', { name: 'Company' });
		const background = (locator: typeof menu) => locator.evaluate((element) => getComputedStyle(element).backgroundColor);

		await trigger.click();
		await expect(menu).toBeVisible();
		const light = await background(menu);
		expect(light).toBe(await background(companyHeader));

		// The menu is in the top layer but inherits through the DOM, so a theme
		// set on an ancestor of the host reaches it.
		await page.locator('html').evaluate((element) => element.setAttribute('data-theme', 'dark'));
		await expect.poll(() => background(menu)).not.toBe(light);
		expect(await background(menu)).toBe(await background(companyHeader));
	});

	test('removing the table while the menu is open leaves no menu and no work behind', async ({ page }) => {
		const { trigger, remove } = await openStage(page);
		const menu = menuOf(page);
		const listenersBefore = await liveListeners(page);

		await trigger.click();
		await expect(menu).toBeVisible();
		// A pointer click outside would close the menu first, so the removal is
		// dispatched without moving the mouse.
		await remove.dispatchEvent('click');
		await expect(page.getByRole('table')).toHaveCount(0);
		await expect(menu).toHaveCount(0);
		expect(await framesStillRequested(page)).toBe(false);
		expect(await liveListeners(page)).toEqual(listenersBefore);
	});
});

test.describe('RecordsTable prototype · TABLE-02 column resize', () => {
	const width = async (header: StageLocators['resizedHeader']) => (await header.boundingBox())?.width;

	test('a drag resizes the column down to its minimum without touching the document', async ({ page }) => {
		const { resizedHeader, handle, firstCell } = await openStage(page);
		const documentBefore = await documentStyles(page);
		const cellBefore = await elementStyles(firstCell);
		const listenersBefore = await liveListeners(page);
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth);

		const start = await pressHandle(page, handle);
		await page.mouse.move(start.x + 60, start.y, { steps: 5 });
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth + 60);
		// During the drag only the table shows the resize cursor and blocks
		// text selection. The document and its listeners are untouched.
		expect(await elementStyles(firstCell)).toMatchObject({ cursor: 'col-resize', selectionBlocked: true });
		expect(await documentStyles(page)).toEqual(documentBefore);
		expect(await liveListeners(page)).toEqual(listenersBefore);
		await page.mouse.up();
		expect(await width(resizedHeader)).toBe(expected.startWidth + 60);
		expect(await elementStyles(firstCell)).toEqual(cellBefore);

		const again = await pressHandle(page, handle);
		await page.mouse.move(again.x - 300, again.y, { steps: 5 });
		await page.mouse.up();
		await expect.poll(() => width(resizedHeader)).toBe(expected.minWidth);
		expect(await elementStyles(firstCell)).toEqual(cellBefore);
		expect(await documentStyles(page)).toEqual(documentBefore);
		expect(await liveListeners(page)).toEqual(listenersBefore);
	});

	test('replacing the data mid-drag keeps the drag and the width it reached', async ({ page }) => {
		const { resizedHeader, handle } = await openStage(page);

		const start = await pressHandle(page, handle);
		await page.mouse.move(start.x + 30, start.y, { steps: 3 });
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth + 30);

		// A new starting width for a surviving column does not reset it.
		const wider = sixteenRows.columns.map((column) => column.resizable ? { ...column, width: 300 } : column);
		await supplyData(page, tableData(sixteenRows.rows.slice(0, 10), wider));
		expect(await width(resizedHeader)).toBe(expected.startWidth + 30);
		await page.mouse.move(start.x + 60, start.y, { steps: 3 });
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth + 60);
		await page.mouse.up();
		expect(await width(resizedHeader)).toBe(expected.startWidth + 60);
	});

	for (const moveFirst of [false, true]) {
		test(`replacing the data with a new column order ${moveFirst ? 'mid-drag' : 'before the first move'} keeps the drag and ends it on release`, async ({ page }) => {
			const { resizedHeader, handle, firstCell } = await openStage(page);
			const cellBefore = await elementStyles(firstCell);

			const start = await pressHandle(page, handle);
			let reached = expected.startWidth;
			if (moveFirst) {
				await page.mouse.move(start.x + 25, start.y, { steps: 3 });
				reached += 25;
				await expect.poll(() => width(resizedHeader)).toBe(reached);
			}
			const strengthFirst = columnFirst('strength');
			await supplyData(page, tableData(sixteenRows.rows, strengthFirst));
			expect(await headerOrder(page)).toEqual(strengthFirst.map((column) => column.label));

			// The handle keeps the pointer: the drag follows it, also outside the table.
			await page.mouse.move(start.x + 45, start.y, { steps: 3 });
			await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth + 45);
			await page.mouse.move(400, 100, { steps: 3 });
			await page.mouse.up();
			const released = await width(resizedHeader);
			expect(await elementStyles(firstCell)).toEqual(cellBefore);
			await page.mouse.move(200, 100, { steps: 3 });
			expect(await width(resizedHeader)).toBe(released);
		});
	}

	test('a new column order that would move both the focused trigger and the dragged handle ends the drag', async ({ page }) => {
		const { trigger, resizedHeader, handle, firstCell } = await openStage(page);
		const cellBefore = await elementStyles(firstCell);
		await trigger.focus();

		const start = await pressHandle(page, handle);
		await page.mouse.move(start.x + 20, start.y, { steps: 3 });
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth + 20);

		// Links and Connection strength swap sides: one of them must move.
		const swapped = [...sixteenRows.columns].reverse();
		await supplyData(page, tableData(sixteenRows.rows, swapped));
		await expect(trigger).toBeFocused();
		expect(await elementStyles(firstCell)).toEqual(cellBefore);
		await page.mouse.move(start.x + 80, start.y, { steps: 3 });
		await page.mouse.up();
		expect(await width(resizedHeader)).toBe(expected.startWidth + 20);
	});

	test('a focusout listener that restores removed columns mid-update keeps their width and pin', async ({ page }) => {
		const { trigger, resizedHeader, handle } = await openStage(page);
		const start = await pressHandle(page, handle);
		await page.mouse.move(start.x + 40, start.y, { steps: 3 });
		await page.mouse.up();
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth + 40);
		// By keyboard: WebKit does not focus a clicked button.
		await trigger.focus();
		await page.keyboard.press('Enter');
		await expect(pinOf(page)).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(menuOf(page).getByRole('button', { name: expected.unpinName, exact: true })).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(trigger).toBeFocused();

		// The older update drops Links and Connection strength, which removes the
		// focused trigger. In Chromium that fires focusout mid-update, and the
		// listener puts both columns back. Firefox and WebKit fire nothing.
		const latest = { ...tableData(), label: 'Latest' };
		const older = { ...tableData(sixteenRows.rows, sixteenRows.columns.filter((column) => !column.menu && !column.resizable)), label: 'Older' };
		const listenerRan = await page.locator('bui-records-table-prototype').evaluate((element, [newer, stale]) => {
			const table = element as HTMLElement & { setData(data: unknown): void };
			let ran = false;
			table.addEventListener('focusout', () => {
				ran = true;
				table.setData(newer);
			}, { once: true });
			table.setData(stale);
			return ran;
		}, [latest, older] as const);
		test.skip(!listenerRan, 'This engine fires no focusout when a focused node is removed.');

		await expect(page.getByRole('region', { name: 'Latest', exact: true })).toBeVisible();
		expect(await width(resizedHeader)).toBe(expected.startWidth + 40);
		await trigger.click();
		await expect(menuOf(page).getByRole('button', { name: expected.unpinName, exact: true })).toHaveAttribute('aria-pressed', 'true');
	});

	test('a minimum width raised and lowered mid-drag never moves the column against the pointer', async ({ page }) => {
		const { resizedHeader, handle } = await openStage(page);
		const start = await pressHandle(page, handle);
		await page.mouse.move(start.x + 25, start.y, { steps: 3 });
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth + 25);

		const withMinimum = (minWidth: number) => sixteenRows.columns.map((column) => column.resizable ? { ...column, minWidth, width: Math.max(minWidth, column.width) } : column);
		await supplyData(page, tableData(sixteenRows.rows, withMinimum(300)));
		expect(await width(resizedHeader)).toBe(300);
		await supplyData(page, tableData(sixteenRows.rows, withMinimum(expected.minWidth)));
		expect(await width(resizedHeader)).toBe(300);

		// The drag goes on from the width the update gave it.
		await page.mouse.move(start.x + 35, start.y, { steps: 2 });
		await expect.poll(() => width(resizedHeader)).toBe(310);
		await page.mouse.move(start.x + 15, start.y, { steps: 2 });
		await expect.poll(() => width(resizedHeader)).toBe(290);
		await page.mouse.up();
		expect(await width(resizedHeader)).toBe(290);
	});

	test('an update that leaves the dragged width alone keeps measuring from the press', async ({ page }) => {
		const { resizedHeader, handle } = await openStage(page);
		const start = await pressHandle(page, handle);
		// 30px past the minimum: the column stops at 120px.
		const pastMinimum = expected.minWidth - expected.startWidth - 30;
		await page.mouse.move(start.x + pastMinimum, start.y, { steps: 3 });
		await expect.poll(() => width(resizedHeader)).toBe(expected.minWidth);

		await supplyData(page, tableData());
		// The pointer is still 20px past the point where the minimum began.
		await page.mouse.move(start.x + pastMinimum + 10, start.y, { steps: 2 });
		expect(await width(resizedHeader)).toBe(expected.minWidth);
		await page.mouse.move(start.x + pastMinimum + 40, start.y, { steps: 2 });
		await expect.poll(() => width(resizedHeader)).toBe(expected.minWidth + 10);
		await page.mouse.up();
	});

	test('a release outside the viewport ends the drag at its last width, also when only a buttonless move reports it', async ({ page }) => {
		const { resizedHeader, handle, firstCell } = await openStage(page);
		const documentBefore = await documentStyles(page);
		const cellBefore = await elementStyles(firstCell);
		const listenersBefore = await liveListeners(page);
		const viewport = page.viewportSize() ?? { width: 1280, height: 720 };

		const start = await pressHandle(page, handle);
		await page.mouse.move(start.x + 40, start.y, { steps: 3 });
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth + 40);
		await page.mouse.move(viewport.width + 40, 100, { steps: 3 });
		// The width the last move with the button held gave the column.
		const held = await width(resizedHeader);
		// Firefox delivers no pointerup for this release. Its next captured move
		// inside the viewport has no button down.
		await page.mouse.up();
		await page.mouse.move(start.x + 85, 100, { steps: 3 });
		expect(await width(resizedHeader)).toBe(held);
		expect(await elementStyles(firstCell)).toEqual(cellBefore);
		expect(await documentStyles(page)).toEqual(documentBefore);
		expect(await liveListeners(page)).toEqual(listenersBefore);

		// Nothing follows the pointer any more.
		await page.mouse.move(start.x + 140, 100, { steps: 3 });
		expect(await width(resizedHeader)).toBe(held);
	});

	test('leaving the viewport with the button held and coming back continues the drag', async ({ page }) => {
		const { resizedHeader, handle, firstCell } = await openStage(page);
		const cellBefore = await elementStyles(firstCell);
		const viewport = page.viewportSize() ?? { width: 1280, height: 720 };

		const start = await pressHandle(page, handle);
		await page.mouse.move(start.x + 40, start.y, { steps: 3 });
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth + 40);
		// Firefox reports this exit as a move with no button down, outside the viewport.
		await page.mouse.move(viewport.width + 40, 100, { steps: 3 });
		await page.mouse.move(start.x + 85, 100, { steps: 3 });
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth + 85);
		expect((await elementStyles(firstCell)).cursor).toBe('col-resize');
		await page.mouse.up();
		expect(await width(resizedHeader)).toBe(expected.startWidth + 85);
		expect(await elementStyles(firstCell)).toEqual(cellBefore);
	});

	test('a cancelled drag keeps its width and stops following the pointer', async ({ page }) => {
		const { resizedHeader, handle, firstCell } = await openStage(page);
		const documentBefore = await documentStyles(page);
		const cellBefore = await elementStyles(firstCell);
		const listenersBefore = await liveListeners(page);

		const start = await pressHandle(page, handle);
		await page.mouse.move(start.x + 40, start.y, { steps: 4 });
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth + 40);
		// A pointercancel, as the browser sends when it takes over the gesture.
		await handle.dispatchEvent('pointercancel', { pointerId: await lastPointerId(page) });

		expect(await elementStyles(firstCell)).toEqual(cellBefore);
		await page.mouse.move(start.x + 90, start.y, { steps: 4 });
		await page.mouse.up();
		expect(await width(resizedHeader)).toBe(expected.startWidth + 40);
		expect(await documentStyles(page)).toEqual(documentBefore);
		expect(await liveListeners(page)).toEqual(listenersBefore);
	});

	test('removing the table mid-drag leaves no cursor, selection style, listener or frame behind', async ({ page }) => {
		const stage = await openStage(page);
		const { resizedHeader, handle, remove, firstCell } = stage;
		const documentBefore = await documentStyles(page);
		const cellBefore = await elementStyles(firstCell);
		const listenersBefore = await liveListeners(page);
		const putBack = await rememberPlace(page);

		const start = await pressHandle(page, handle);
		await page.mouse.move(start.x + 30, start.y, { steps: 3 });
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth + 30);
		// The mouse button is held, so the removal is dispatched without it.
		await remove.dispatchEvent('click');
		await expect(page.getByRole('table')).toHaveCount(0);

		expect(await documentStyles(page)).toEqual(documentBefore);
		expect(await liveListeners(page)).toEqual(listenersBefore);
		await page.mouse.move(start.x + 90, start.y, { steps: 3 });
		await page.mouse.up();
		expect(await documentStyles(page)).toEqual(documentBefore);
		expect(await liveListeners(page)).toEqual(listenersBefore);
		expect(await framesStillRequested(page)).toBe(false);

		// The same instance, put back, shows no trace of the drag and resizes again.
		await putBack.evaluate((restore) => restore());
		await expect(page.getByRole('table')).toHaveCount(1);
		expect(await elementStyles(firstCell)).toEqual(cellBefore);
		await revealHeaderAtBottomRight(stage);
		const again = await pressHandle(page, handle);
		await page.mouse.move(again.x + 20, again.y, { steps: 3 });
		await page.mouse.up();
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth + 50);
		expect(await elementStyles(firstCell)).toEqual(cellBefore);
	});
});
