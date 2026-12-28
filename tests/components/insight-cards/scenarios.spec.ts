// Paired InsightCards scenarios. Each runs unchanged against the React
// reference and the catalog page, in Chromium, Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { InsightCardsDriver, sides } from '../../drivers/insight-cards.ts';
import { allocation, anomaly, compare, insight01, insight02, insight03, insight04 } from './expected.ts';

for (const side of sides) {
	test.describe(`InsightCards on the ${side}`, () => {
		test('INSIGHT-01 · paging goes forward and back, past both ends', async ({ page }) => {
			const cards = await InsightCardsDriver.open(page, side);
			const expectPage = async (index: number): Promise<void> => {
				await expect(cards.prose).toHaveText(insight01[index].prose);
				await expect(cards.button(insight01[index].followUp)).toBeVisible();
			};
			await expectPage(0);
			await expect(cards.scope.getByText('3', { exact: true })).toBeVisible();
			for (const index of [1, 2, 0, 1]) {
				await cards.next.click();
				await expectPage(index);
			}
			for (const index of [0, 2, 1, 0]) {
				await cards.previous.press('Enter');
				await expectPage(index);
			}
			await expect(cards.previous).toBeFocused();
		});

		test('INSIGHT-02 · the toggle switches the metric, its caption and its labels, and paging away switches it back', async ({ page }) => {
			const cards = await InsightCardsDriver.open(page, side);
			await cards.goTo(anomaly.followUp);
			for (const [shown, other] of [['spend', 'usage'], ['usage', 'spend']] as const) {
				await cards.button(insight02[shown].button).click();
				await expect(cards.button(insight02[shown].button)).toHaveAttribute('aria-pressed', 'true');
				await expect(cards.button(insight02[other].button)).toHaveAttribute('aria-pressed', 'false');
				await expect(cards.scope.getByText(insight02[shown].caption)).toBeVisible();
				for (const [index, label] of insight02[shown].labels.entries()) {
					await cards.pointAt(Math.min(index / 7, 0.99));
					await expect(cards.tooltip).toHaveText(label);
					// The caption gives the label too.
					await expect(cards.scope.getByText(insight02[shown].caption)).toBeHidden();
				}
				await page.mouse.move(0, 0);
				await expect(cards.scope.getByText(insight02[shown].caption)).toBeVisible();
			}
			await cards.next.click();
			await cards.previous.click();
			await expect(cards.button(insight02.spend.button)).toHaveAttribute('aria-pressed', 'true');
		});

		test('INSIGHT-03 · each segment is selected from the bar and from the legend', async ({ page }) => {
			const cards = await InsightCardsDriver.open(page, side);
			await cards.goTo(allocation.followUp);
			await cards.expectSelected(insight03[0]);
			for (const segment of [...insight03].reverse()) {
				await cards.button(segment.part).click();
				await cards.expectSelected(segment);
			}
			for (const segment of [...insight03].reverse()) {
				await cards.button(segment.key).press('Space');
				await cards.expectSelected(segment);
			}
		});

		test('INSIGHT-04 · a pointer over the comparison shows the labels of the nearest point, and leaving, release and cancel hide them', async ({ page }) => {
			const cards = await InsightCardsDriver.open(page, side);
			await cards.goTo(compare.followUp);
			await expect(cards.tooltip).toBeHidden();
			for (const [index, mint] of insight04.mint.entries()) {
				await cards.pointAt(Math.min(index / 7, 0.999));
				await expect(cards.tooltip).toHaveText(`${mint}${insight04.pistachio[index]}`);
				await expect(cards.cursor).not.toBeHidden();
			}
			await page.mouse.move(0, 0);
			await expect(cards.tooltip).toBeHidden();

			await cards.pointAt(3 / 7);
			await expect(cards.tooltip).toBeVisible();
			await page.mouse.down();
			await expect(cards.tooltip).toBeVisible();
			await page.mouse.up();
			await expect(cards.tooltip).toBeHidden();

			await cards.pointAt(4 / 7);
			await expect(cards.tooltip).toBeVisible();
			await cards.stage.locator('canvas, [role="img"]').dispatchEvent('pointercancel', { bubbles: true, composed: true });
			await expect(cards.tooltip).toBeHidden();
			await expect(cards.cursor).toBeHidden();
		});
	});
}
