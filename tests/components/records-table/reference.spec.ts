// What upstream's RecordsTable does in the TABLE-01 and TABLE-02 scenarios, on
// the React reference route (apps/reference/records-table/). These tests keep
// the observations. They are not the approved behavior: decision 0008 marks
// each one match, fix or drop, and prototype.spec.ts holds what the port does.

import { type Page, expect } from '@playwright/test';
import { RecordsTableDriver } from '../../drivers/records-table.ts';
import { animationsDone } from '../../support/animations.ts';
import { sixteenRowsExpected as expected } from './expected.ts';
import {
	type StageLocators,
	box,
	documentStyles,
	installProbe,
	lastPointerId,
	liveListeners,
	placementProblems,
	pressHandle,
	revealHeaderAtBottomRight,
	settleAnimations,
	stageLocators,
	test,
} from './support.ts';

async function openStage(page: Page): Promise<StageLocators> {
	await installProbe(page);
	await page.goto('/reference/records-table/');
	const stage = stageLocators(page);
	await revealHeaderAtBottomRight(stage);
	return stage;
}

// Upstream's column menu has no role. Its prompt field is unique to it.
const promptOf = (page: Page) => page.getByRole('textbox', { name: expected.referencePromptName });

test.describe('RecordsTable reference · observed column menu', () => {
	test('opens from the keyboard, keeps focus on the header and opens off-screen inside a transformed ancestor', async ({ page }) => {
		const { trigger } = await openStage(page);
		await trigger.focus();
		await page.keyboard.press('Enter');

		await expect(promptOf(page)).toBeAttached();
		await expect(trigger).toBeFocused();
		// position: fixed resolves against the transformed stage, so the menu is
		// offset by the stage's own position and lands outside the viewport.
		await expect(promptOf(page)).not.toBeInViewport();
	});

	test('ignores Escape, stays put when the host scrolls and closes when the table scrolls', async ({ page }) => {
		const { trigger, host, region } = await openStage(page);
		await trigger.focus();
		await page.keyboard.press('Enter');
		const prompt = promptOf(page);
		await expect(prompt).toBeAttached();

		await page.keyboard.press('Escape');
		await expect(prompt).toBeAttached();
		await settleAnimations(page);

		const promptBefore = await box(prompt);
		const triggerBefore = await box(trigger);
		await host.evaluate((element) => {
			element.scrollTop -= 50;
		});
		await expect.poll(async () => (await box(trigger)).y).not.toBe(triggerBefore.y);
		expect(await box(prompt)).toEqual(promptBefore);

		await region.evaluate((element) => {
			element.scrollLeft -= 30;
		});
		await expect(prompt).toHaveCount(0);
	});

	test('closes on an outside click, which focuses the outside control, and stays open when its trigger is clicked', async ({ page }) => {
		const { trigger, outside } = await openStage(page);
		await trigger.focus();
		await page.keyboard.press('Enter');
		await expect(promptOf(page)).toBeAttached();

		await outside.click();
		await expect(promptOf(page)).toHaveCount(0);
		await expect(outside).toBeFocused();

		// pointerdown closes it, then the click opens it again.
		await trigger.click();
		await expect(promptOf(page)).toBeAttached();
		await trigger.click();
		await expect(promptOf(page)).toBeAttached();
		expect(await placementProblems(page, promptOf(page), trigger)).not.toEqual([]);
	});
});

test.describe('RecordsTable reference · observed column resize', () => {
	const width = async (header: StageLocators['resizedHeader']) => (await header.boundingBox())?.width;
	const dragStyles = { inlineCursor: 'col-resize', inlineUserSelect: 'none', cursor: 'col-resize', selectionBlocked: true };

	test('a drag styles <body> and listens on window until release', async ({ page }) => {
		const { resizedHeader, handle } = await openStage(page);
		const documentBefore = await documentStyles(page);
		const listenersBefore = await liveListeners(page);
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth);

		const start = await pressHandle(page, handle);
		await page.mouse.move(start.x + 60, start.y, { steps: 5 });
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth + 60);
		expect(await documentStyles(page)).toEqual(dragStyles);
		expect(await liveListeners(page)).toEqual([
			...listenersBefore,
			'window pointercancel ×1',
			'window pointermove ×1',
			'window pointerup ×1',
		].sort());

		await page.mouse.up();
		expect(await documentStyles(page)).toEqual(documentBefore);
		expect(await liveListeners(page)).toEqual(listenersBefore);

		const again = await pressHandle(page, handle);
		await page.mouse.move(again.x - 300, again.y, { steps: 5 });
		await page.mouse.up();
		await expect.poll(() => width(resizedHeader)).toBe(expected.minWidth);
	});

	test('pointercancel ends the drag and keeps its width', async ({ page }) => {
		const { resizedHeader, handle } = await openStage(page);
		const documentBefore = await documentStyles(page);
		const listenersBefore = await liveListeners(page);

		const start = await pressHandle(page, handle);
		await page.mouse.move(start.x + 40, start.y, { steps: 4 });
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth + 40);
		await handle.dispatchEvent('pointercancel', { pointerId: await lastPointerId(page) });

		expect(await documentStyles(page)).toEqual(documentBefore);
		expect(await liveListeners(page)).toEqual(listenersBefore);
		await page.mouse.move(start.x + 90, start.y, { steps: 4 });
		await page.mouse.up();
		expect(await width(resizedHeader)).toBe(expected.startWidth + 40);
	});

	test('removing the table mid-drag leaves <body> styled and the window listening until release', async ({ page }) => {
		const { resizedHeader, handle, remove } = await openStage(page);
		const documentBefore = await documentStyles(page);
		const listenersBefore = await liveListeners(page);

		const start = await pressHandle(page, handle);
		await page.mouse.move(start.x + 30, start.y, { steps: 3 });
		await expect.poll(() => width(resizedHeader)).toBe(expected.startWidth + 30);
		await remove.dispatchEvent('click');
		await expect(page.getByRole('table')).toHaveCount(0);

		expect(await documentStyles(page)).toEqual(dragStyles);
		expect(await liveListeners(page)).not.toEqual(listenersBefore);
		await page.mouse.move(start.x + 90, start.y, { steps: 3 });
		await page.mouse.up();
		// The listeners outlive the table, so the release reaches them and they
		// restore <body>. Until a release reaches window, the page stays styled.
		expect(await documentStyles(page)).toEqual(documentBefore);
		expect(await liveListeners(page)).toEqual(listenersBefore);
	});
});

// Decision 0034 marks each of these match, fix or drop.
test.describe('RecordsTable reference · observed grid', () => {
	const name = 'Aurora Scoops — Reykjavík';

	test('the keyboard reaches no row checkbox and no handle, and the region and the sort control have no role of their own', async ({ page }) => {
		const table = await RecordsTableDriver.open(page, 'reference');
		await page.mouse.move(0, 0);
		await expect(table.checkbox(name)).toHaveCount(0);
		await expect(table.handle('Company')).not.toHaveAttribute('tabindex');
		await expect(table.region).not.toHaveAttribute('role');
		await expect(table.header('Last interaction')).not.toHaveAttribute('aria-sort');
		const isInButton = await table.sortButton('Last interaction').evaluate((control) => control.parentElement?.closest('button') !== null);
		expect(isInButton).toBe(true);
	});

	test('a partial selection leaves the checkbox for all rows unchecked, and not indeterminate', async ({ page }) => {
		const table = await RecordsTableDriver.open(page, 'reference');
		await table.press({ row: name });
		await expect(table.selectAll).not.toBeChecked();
		await expect(table.selectAll).toHaveJSProperty('indeterminate', false);
	});

	test('a name without a website is a link to nowhere', async ({ page }) => {
		const table = await RecordsTableDriver.open(page, 'reference');
		await expect(table.scope.getByRole('link', { name: 'Andes Snow Creamery — Quito' })).toHaveAttribute('href', '#');
	});

	test('the next header covers the half of a handle that overhangs it', async ({ page }) => {
		const table = await RecordsTableDriver.open(page, 'reference');
		await table.reveal('Last interaction');
		const hits = await table.handle('Last interaction').evaluate((handle) => {
			const { left, right, top } = handle.getBoundingClientRect();
			return [left + 3, right - 3].map((x) => document.elementFromPoint(x, top + 10) === handle);
		});
		expect(hits).toEqual([true, false]);
	});

	test('a row takes its tint also where no pointer hovers: a later rule wins over the one that turns it off', async ({ browser, browserName }) => {
		test.skip(browserName !== 'chromium', 'Only Chromium emulates a device without hover.');
		const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 800, height: 800 } });
		const page = await context.newPage();
		const table = await RecordsTableDriver.open(page, 'reference');
		const cell = table.row(name).getByRole('cell').nth(1);
		const background = () => cell.evaluate((cell) => getComputedStyle(cell).backgroundColor);
		const atRest = await background();
		await cell.hover();
		await animationsDone(page);
		expect(await page.evaluate(() => matchMedia('(hover: none)').matches)).toBe(true);
		expect(await background()).not.toBe(atRest);
		await context.close();
	});
});
