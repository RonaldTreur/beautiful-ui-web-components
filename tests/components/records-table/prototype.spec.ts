// TABLE-01 and TABLE-02 on the catalog prototype of RecordsTable
// (apps/catalog/prototypes/records-table/). The menu is a native popover in
// the table's shadow root, and the table sits in a scrolling host inside a
// transformed ancestor. The table gets its data once, before its first
// render, so nothing here replaces it. Decision 0008 records what these cases
// settle.

import { type Page, expect } from '@playwright/test';
import { framesDrawn } from '../../support/animations.ts';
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

const url = '/catalog/prototypes/records-table/';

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
 * Checks that the menu shows. The prototype hides it until the next frame has
 * placed it, and WebKit on the CI runners can take seconds to draw that frame,
 * so this waits for the frame first (decision 0020).
 */
async function expectMenuShown(page: Page): Promise<void> {
	await framesDrawn(page);
	await expect(menuOf(page)).toBeVisible();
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
	await expectMenuShown(page);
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
	await expectMenuShown(page);
	await expect(pinOf(page)).toBeFocused();
	await outside.click();
	await expect(menu).toBeHidden();
	await expect(outside).toBeFocused();
	await expect(trigger).toHaveAttribute('aria-expanded', 'false');

	// Reopen, move focus to the scrolling host and scroll it with the menu
	// open. Escape still closes the menu and returns focus to the trigger.
	// WebKit under the test driver does not scroll a focused box by arrow key,
	// so the scroll is a wheel over the host's top corner, clear of the menu.
	await trigger.focus();
	await page.keyboard.press('Enter');
	await expectMenuShown(page);
	await expect(pinOf(page)).toBeFocused();
	await host.focus();
	const scrollTop = () => host.evaluate((element) => element.scrollTop);
	const before = await scrollTop();
	const hostBox = await box(host);
	await page.mouse.move(hostBox.x + 30, hostBox.y + 30);
	await page.mouse.wheel(0, -100);
	await expect.poll(scrollTop).not.toBe(before);
	await expect(host).toBeFocused();
	await expect(menu).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(menu).toBeHidden();
	await expect(trigger).toBeFocused();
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

	test('the trigger toggles the menu, and the menu acts on its column', async ({ page }) => {
		const { trigger } = await openStage(page);
		const menu = menuOf(page);

		await trigger.click();
		await expectMenuShown(page);
		await pinOf(page).click();
		await expect(menu.getByRole('button', { name: expected.unpinName, exact: true })).toHaveAttribute('aria-pressed', 'true');
		await expect(menu).toBeVisible();

		await trigger.click();
		await expect(menu).toBeHidden();
		await trigger.click();
		await expectMenuShown(page);
		await expect(menu.getByRole('button', { name: expected.unpinName, exact: true })).toBeVisible();
	});

	test('takes its colours from the theme around the host', async ({ page }) => {
		const { trigger } = await openStage(page);
		const menu = menuOf(page);
		const companyHeader = page.getByRole('columnheader', { name: 'Company' });
		const background = (locator: typeof menu) => locator.evaluate((element) => getComputedStyle(element).backgroundColor);

		await trigger.click();
		await expectMenuShown(page);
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
		await expectMenuShown(page);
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

	test('pressing the handle closes an open menu', async ({ page }) => {
		const { trigger, handle } = await openStage(page);
		const menu = menuOf(page);
		await trigger.click();
		await expectMenuShown(page);

		await pressHandle(page, handle);
		await expect(menu).toBeHidden();
		await expect(trigger).toHaveAttribute('aria-expanded', 'false');
		await page.mouse.up();
	});

	test('losing pointer capture ends the drag and keeps its width', async ({ page }) => {
		const { resizedHeader, handle, firstCell } = await openStage(page);
		const cellBefore = await elementStyles(firstCell);

		const start = await pressHandle(page, handle);
		await page.mouse.move(start.x + 40, start.y, { steps: 4 });
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth + 40);
		// Releasing the capture fires lostpointercapture at the handle. Firefox
		// and WebKit fire it just before the next pointer event, so move first.
		const pointerId = await lastPointerId(page);
		await handle.evaluate((element, id) => element.releasePointerCapture(id), pointerId);
		await page.mouse.move(start.x + 90, start.y, { steps: 4 });

		expect(await elementStyles(firstCell)).toEqual(cellBefore);
		expect(await width(resizedHeader)).toBe(expected.startWidth + 40);
		await page.mouse.up();
		expect(await width(resizedHeader)).toBe(expected.startWidth + 40);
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
