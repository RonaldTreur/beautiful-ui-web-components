// TABLE-01 on <bui-records-table>: where the panel of a column opens, how it
// follows its header and how it closes, in the stage of the catalog page: a
// scrolling host inside a transformed ancestor. Decision 0008 settles these
// cases, and reference.spec.ts has what upstream does. Runs in Chromium,
// Firefox and WebKit.

import { type Page, expect } from '@playwright/test';
import { framesDrawn } from '../../support/animations.ts';
import { sixteenRowsExpected as expected } from './expected.ts';
import {
	type StageLocators,
	box,
	expectUsablePlacement,
	framesStillRequested,
	installProbe,
	liveListeners,
	pressHandle,
	revealHeaderAtBottomRight,
	stageLocators,
	test,
} from './support.ts';

async function openStage(page: Page, { rootFontSize }: { rootFontSize?: string } = {}): Promise<StageLocators> {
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
	return stage;
}

const panelOf = (page: Page) => page.getByRole('dialog', { name: expected.menuName });

/** The panel's first control. */
const typeOf = (page: Page) => panelOf(page).getByRole('button', { name: /^Type/ });

async function expectPanelShown(page: Page): Promise<void> {
	await framesDrawn(page);
	await expect(panelOf(page)).toBeVisible();
}

/**
 * Opens the panel by keyboard near the bottom and side of the scrolling host
 * inside the transformed stage, scrolls with it open, presses Escape, reopens
 * it and clicks the outside control.
 */
async function runTable01(page: Page, { host, region, header, trigger, outside }: StageLocators): Promise<void> {
	const panel = panelOf(page);

	// Open by keyboard. Focus moves to the panel's first control.
	// At 375px the first column is wider than the region, and Firefox would
	// scroll the header out of it for the focus.
	await trigger.evaluate((button) => button.focus({ preventScroll: true }));
	await page.keyboard.press('Enter');
	await expectPanelShown(page);
	await expect(trigger).toHaveAttribute('aria-expanded', 'true');
	await expect(typeOf(page)).toBeFocused();
	await expectUsablePlacement(page, panel, header);
	// Near the bottom of the viewport there is no room below, so it opens above.
	const panelBox = await box(panel);
	expect(panelBox.y + panelBox.height).toBeLessThanOrEqual((await box(header)).y);

	// Scroll the host and the table's own region with the panel open. It
	// stays open, keeps focus and follows the header. At 375px the panel needs
	// most of the height, so further up it would fit on neither side.
	const scrolls: Array<[typeof host, 'scrollTop' | 'scrollLeft', number]> = [
		[host, 'scrollTop', 100],
		[region, 'scrollLeft', -100],
		[region, 'scrollTop', 60],
		[host, 'scrollTop', -100],
	];
	for (const [scroller, property, delta] of scrolls) {
		await scroller.evaluate((element, [name, by]) => {
			element[name] += by;
		}, [property, delta] as const);
		await expectUsablePlacement(page, panel, header);
		await expect(typeOf(page)).toBeFocused();
	}

	// Escape closes it and returns focus to the header.
	await page.keyboard.press('Escape');
	await expect(panel).toBeHidden();
	await expect(trigger).toBeFocused();
	await expect(trigger).toHaveAttribute('aria-expanded', 'false');

	// Reopen, then click a focusable control outside. The panel closes and
	// the control keeps the focus the click gave it.
	await page.keyboard.press('Enter');
	await expectPanelShown(page);
	await expect(typeOf(page)).toBeFocused();
	await outside.click();
	await expect(panel).toBeHidden();
	await expect(outside).toBeFocused();
	await expect(trigger).toHaveAttribute('aria-expanded', 'false');

	// Reopen, move focus to the scrolling host and scroll it with the panel
	// open. Escape still closes the panel and returns focus to the header.
	// WebKit under the test driver does not scroll a focused box by arrow key,
	// so the scroll is a wheel in the gap between the header and the panel. At
	// 375px the panel covers the rest of the host.
	await trigger.focus();
	await page.keyboard.press('Enter');
	await expectPanelShown(page);
	await expect(typeOf(page)).toBeFocused();
	await host.focus();
	const scrollTop = () => host.evaluate((element) => element.scrollTop);
	const before = await scrollTop();
	const headerBox = await box(header);
	await page.mouse.move(headerBox.x + 30, headerBox.y - 3);
	await page.mouse.wheel(0, -100);
	await expect.poll(scrollTop).not.toBe(before);
	await expect(host).toBeFocused();
	await expect(panel).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(panel).toBeHidden();
	await expect(trigger).toBeFocused();
}

test.describe('bui-records-table · TABLE-01 column panel', () => {
	test('opens by keyboard near the edges, follows scrolling, and closes by Escape and outside click', async ({ page }) => {
		await runTable01(page, await openStage(page));
	});

	test.describe('at 375px wide with a 20px root font', () => {
		test.use({ viewport: { width: 375, height: 720 } });

		test('fits the panel inside the viewport and passes the same steps', async ({ page }) => {
			const stage = await openStage(page, { rootFontSize: '20px' });
			await runTable01(page, stage);

			// 20rem is 400px here: the panel is limited to the viewport less both margins.
			await stage.trigger.press('Enter');
			const { x, width } = await box(panelOf(page));
			expect(x).toBeGreaterThanOrEqual(15);
			expect(width).toBeLessThanOrEqual(375 - 2 * 16);
		});
	});

	test('on a low viewport the panel keeps its margins and scrolls inside', async ({ page }) => {
		await page.setViewportSize({ width: 375, height: 400 });
		const { trigger } = await openStage(page, { rootFontSize: '20px' });
		await trigger.press('Enter');
		await expectPanelShown(page);
		await expect.poll(async () => {
			const { y, height } = await box(panelOf(page));
			return y >= 15.5 && y + height <= 384.5;
		}).toBe(true);
		const more = panelOf(page).getByRole('button', { name: 'More settings' });
		await more.focus();
		await expect(more).toBeInViewport();
	});

	test('the header toggles the panel, which acts on its column', async ({ page }) => {
		const { trigger } = await openStage(page);
		const panel = panelOf(page);

		await trigger.click();
		await expectPanelShown(page);
		await panel.getByRole('button', { name: expected.pinName, exact: true }).click();
		await expect(panel.getByRole('button', { name: expected.unpinName, exact: true })).toHaveAttribute('aria-pressed', 'true');
		await expect(panel).toBeVisible();

		await trigger.click();
		await expect(panel).toBeHidden();
		await trigger.click();
		await expectPanelShown(page);
		await expect(panel.getByRole('button', { name: expected.unpinName, exact: true })).toBeVisible();
	});

	test('takes its colours from the theme around the host', async ({ page }) => {
		const { trigger } = await openStage(page);
		const panel = panelOf(page);
		const companyHeader = page.getByRole('columnheader', { name: 'Company' });
		const background = (locator: typeof panel) => locator.evaluate((element) => getComputedStyle(element).backgroundColor);

		await trigger.click();
		await expectPanelShown(page);
		const light = await background(panel);
		expect(light).toBe(await background(companyHeader));

		// The panel is in the top layer but inherits through the DOM, so a theme
		// set on an ancestor of the host reaches it.
		await page.locator('html').evaluate((element) => element.setAttribute('data-theme', 'dark'));
		await expect.poll(() => background(panel)).not.toBe(light);
		await expect.poll(async () => await background(panel) === await background(companyHeader)).toBe(true);
	});

	test('pressing a resize handle closes the panel', async ({ page }) => {
		const { trigger, handle } = await openStage(page);
		await trigger.focus();
		await page.keyboard.press('Enter');
		await expectPanelShown(page);
		await pressHandle(page, handle);
		await expect(panelOf(page)).toBeHidden();
		await page.mouse.up();
	});

	test('removing the table with the panel and a picker open leaves neither, and no work behind', async ({ page }) => {
		const { trigger, remove } = await openStage(page);
		const listenersBefore = await liveListeners(page);

		await trigger.click();
		await expectPanelShown(page);
		await typeOf(page).click();
		await expect(page.getByRole('menu')).toBeVisible();
		// A pointer click outside would close the panel first, so the removal is
		// dispatched without moving the mouse.
		await remove.dispatchEvent('click');
		await expect(page.getByRole('table')).toHaveCount(0);
		await expect(panelOf(page)).toHaveCount(0);
		expect(await framesStillRequested(page)).toBe(false);
		expect(await liveListeners(page)).toEqual(listenersBefore);
	});
});
