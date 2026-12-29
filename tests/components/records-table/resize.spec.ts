// TABLE-02 on <bui-records-table>: how a drag of a column edge ends, and that
// it leaves nothing on the document. prototype.spec.ts has the same cases for
// the prototype (decision 0008), and reference.spec.ts what upstream does. The
// keyboard's way to resize is here too. Runs in Chromium, Firefox and WebKit.

import { type Page, expect } from '@playwright/test';
import { RecordsTableDriver } from '../../drivers/records-table.ts';
import { framesDrawn } from '../../support/animations.ts';
import { ownWidths } from './expected.ts';
import { recordsTableInputs } from './inputs.ts';
import { box, documentStyles, elementStyles, framesStillRequested, installProbe, lastPointerId, liveListeners, test } from './support.ts';

const column = 'Last interaction';
const start = 190;

const eventOf = (last: number): readonly [string, object] =>
	['columns-resized', { widths: { company: 270, categories: 275, last, strength: 210, links: 175 } }];

async function open(page: Page): Promise<RecordsTableDriver> {
	await installProbe(page);
	const table = await RecordsTableDriver.open(page, 'catalog');
	await table.reveal(column);
	return table;
}

/** Presses the handle and moves by `travel`. Returns where the press was. */
async function startDrag(table: RecordsTableDriver, travel: number, button: 'left' | 'middle' = 'left'): Promise<{ x: number; y: number }> {
	const { x, y, height } = await box(table.handle(column));
	const point = { x: x + 3, y: y + height / 2 };
	await table.page.mouse.move(point.x, point.y);
	await table.page.mouse.down({ button });
	await table.page.mouse.move(point.x + travel, point.y, { steps: 4 });
	return point;
}

/** What a drag may change around the table, read before and after. */
async function surroundings(table: RecordsTableDriver) {
	const { page } = table;
	const cell = table.rows.nth(1).getByRole('cell').first();
	return { document: await documentStyles(page), listeners: await liveListeners(page), cell: await elementStyles(cell) };
}

test.describe('bui-records-table · TABLE-02 column resize', () => {
	test('a drag resizes the column and touches the table alone, and reports its end once', async ({ page }) => {
		const table = await open(page);
		const before = await surroundings(table);
		const { x, y } = await startDrag(table, 60);
		await expect.poll(() => table.width(column)).toBe(start + 60);
		const during = await surroundings(table);
		expect(during.cell).toMatchObject({ cursor: 'col-resize', selectionBlocked: true });
		expect(during.document).toEqual(before.document);
		expect(during.listeners).toEqual(before.listeners);
		await table.expectEvents([]);

		await page.mouse.up();
		await table.expectEvents([eventOf(250)]);
		await page.mouse.move(x, y);
		expect(await surroundings(table)).toEqual(before);
		expect(await table.width(column)).toBe(start + 60);
	});

	test('a press that goes nowhere, and one with another button, report nothing', async ({ page }) => {
		const table = await open(page);
		await startDrag(table, 0);
		await page.mouse.up();
		await startDrag(table, 40, 'middle');
		await page.mouse.up({ button: 'middle' });
		expect(await table.width(column)).toBe(start);
		await table.expectEvents([]);
	});

	test('a cancelled drag keeps its width, reports it and stops following the pointer', async ({ page }) => {
		const table = await open(page);
		const before = await surroundings(table);
		const { x, y } = await startDrag(table, 40);
		await table.handle(column).dispatchEvent('pointercancel', { pointerId: await lastPointerId(page) });
		expect(await surroundings(table)).toEqual(before);
		await page.mouse.move(x + 90, y, { steps: 4 });
		await page.mouse.up();
		expect(await table.width(column)).toBe(start + 40);
		await table.expectEvents([eventOf(230)]);
	});

	test('losing the pointer capture ends the drag and keeps its width', async ({ page }) => {
		const table = await open(page);
		const before = await surroundings(table);
		const { x, y } = await startDrag(table, 40);
		// Firefox and WebKit fire lostpointercapture just before the next pointer event, so move after it.
		await table.handle(column).evaluate((handle, id) => handle.releasePointerCapture(id), await lastPointerId(page));
		await page.mouse.move(x + 90, y, { steps: 4 });
		expect(await surroundings(table)).toEqual(before);
		await page.mouse.up();
		expect(await table.width(column)).toBe(start + 40);
		await table.expectEvents([eventOf(230)]);
	});

	test('removing the element mid-drag leaves no cursor, selection style, listener or frame behind, and it resizes again', async ({ page }) => {
		const table = await open(page);
		const before = await surroundings(table);
		const { x, y } = await startDrag(table, 30);
		const element = await table.element.elementHandle();
		const parent = await table.element.evaluateHandle((element) => element.parentElement);
		await element?.evaluate((element) => element.remove());
		await expect(table.element).toHaveCount(0);
		expect(await documentStyles(page)).toEqual(before.document);
		expect(await liveListeners(page)).toEqual(before.listeners);
		await page.mouse.move(x + 90, y, { steps: 3 });
		await page.mouse.up();
		expect(await documentStyles(page)).toEqual(before.document);
		expect(await liveListeners(page)).toEqual(before.listeners);
		expect(await framesStillRequested(page)).toBe(false);

		// Put back, it shows no trace of the drag. Reported once more, it is one event.
		await parent.evaluate((parent, element) => element && parent?.append(element), element);
		expect((await surroundings(table)).cell).toEqual(before.cell);
		await table.expectEvents([]);
		await table.reveal(column);
		await startDrag(table, 20);
		await page.mouse.up();
		expect(await table.width(column)).toBe(start + 50);
		await table.expectEvents([eventOf(240)]);
	});

	test('the arrow keys resize, not below the minimum, and report once per key', async ({ page }) => {
		const table = await open(page);
		const handle = table.handle(column);
		await handle.focus();
		await page.keyboard.press('ArrowRight');
		await expect.poll(() => table.width(column)).toBe(200);
		await page.keyboard.press('Shift+ArrowRight');
		await expect.poll(() => table.width(column)).toBe(250);
		await page.keyboard.press('ArrowLeft');
		await expect.poll(() => table.width(column)).toBe(240);
		await expect(handle).toHaveAttribute('aria-valuenow', '240');
		for (const width of [190, 140, 120]) {
			await page.keyboard.press('Shift+ArrowLeft');
			await expect.poll(() => table.width(column)).toBe(width);
		}
		await expect(handle).toBeFocused();
		await table.expectEvents([200, 250, 240, 190, 140, 120].map(eventOf));
	});

	test('the last column\'s handle can be pressed at the end of the region, clear of the scrollbar', async ({ page }) => {
		const table = await open(page);
		await table.region.evaluate((region) => {
			region.scrollLeft = region.scrollWidth;
		});
		await framesDrawn(page);
		const { x, y, height } = await box(table.handle('Links'));
		await page.mouse.move(x + 3, y + height / 2);
		await page.mouse.down();
		await page.mouse.move(x + 33, y + height / 2, { steps: 3 });
		await page.mouse.up();
		expect(await table.width('Links')).toBe(205);
	});

	test('new rows and new columns leave a running drag alone, and it ends without an event when its column goes', async ({ page }) => {
		const table = await open(page);
		const { x, y } = await startDrag(table, 20);
		const { columns, rows } = recordsTableInputs.sixteen;
		await table.host((element, rows) => element.setRows(rows), rows.slice(0, 5));
		await table.host((element, columns) => element.setColumns(columns), [columns[0], columns[2], columns[1], columns[3], columns[4]]);
		await page.mouse.move(x + 50, y, { steps: 3 });
		await expect.poll(() => table.width(column)).toBe(start + 50);
		await table.host((element, columns) => element.setColumns(columns), columns.filter(({ label }) => label !== column));
		await page.mouse.move(x + 90, y, { steps: 3 });
		await page.mouse.up();
		await table.expectEvents([]);
		expect((await surroundings(table)).cell.selectionBlocked).toBe(false);
		// It comes back at its own width.
		await table.host((element, columns) => element.setColumns(columns), columns);
		expect(await table.widths()).toEqual(ownWidths);
	});
});
