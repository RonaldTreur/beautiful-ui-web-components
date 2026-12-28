// Upstream behavior that only the reference has, observed on its production
// build. Decision 0033 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { FlowchartDriver } from '../../drivers/flowchart.ts';
import { installProbe, lastPointerId } from '../records-table/support.ts';

const trigger = 'New order created';

test.describe('Flowchart reference: what the port fixes', () => {
	test('the open menu takes no focus, has no roles, and ignores Escape and the arrows', async ({ page }) => {
		const chart = await FlowchartDriver.open(page, 'reference');
		const chip = chart.chip('flavor');
		await chip.focus();
		await page.keyboard.press('Enter');
		for (const key of ['ArrowDown', 'Escape']) {
			await page.keyboard.press(key);
			await expect(chip).toBeFocused();
			await expect(chip).toHaveAttribute('aria-expanded', 'true');
		}
		await expect(chart.scope.getByRole('menu')).toHaveCount(0);
		await chart.option('size').press('Enter');
		await expect(chart.chip('size')).toBeVisible();
		await expect(page.locator('body')).toBeFocused();
	});

	test('the canvas cuts off a menu that opens near its top', async ({ page }) => {
		const chart = await FlowchartDriver.open(page, 'reference');
		await chart.drag('If', 0, -900);
		await chart.chip('flavor').click();
		await expect(chart.option('flavor')).toBeAttached();
		const top = (await chart.menuBox()).y;
		const canvasTop = await chart.scope.evaluate((scope) => [...scope.querySelectorAll('div')].find((element) => getComputedStyle(element).overflow === 'hidden')?.getBoundingClientRect().top ?? 0);
		expect(top).toBeLessThan(canvasTop - 50);
	});

	test('after lost capture and a release elsewhere, the card follows a pointer that is not pressed', async ({ page }) => {
		await installProbe(page);
		const chart = await FlowchartDriver.open(page, 'reference');
		const move = await chart.press(trigger);
		await move(20, 0);
		const [before] = (await chart.geometry([trigger])).cards;
		await chart.step(trigger).evaluate((step, id) => {
			for (let node: Element | null = step; node; node = node.parentElement) {
				if (node.hasPointerCapture(id)) {
					node.releasePointerCapture(id);
				}
			}
		}, await lastPointerId(page));
		await page.mouse.move(2, 2);
		await page.mouse.up();
		await move(30, 0);
		const [after] = (await chart.geometry([trigger])).cards;
		expect(after.x - before.x).toBeCloseTo(10, 0);
	});
});
