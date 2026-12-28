// Upstream behavior that only the reference has, observed on its production
// build. Decision 0034 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { type Locator, expect, test } from '@playwright/test';
import { InsightCardsDriver } from '../../drivers/insight-cards.ts';
import { box } from '../records-table/support.ts';
import { allocation, anomaly, compare, insight02 } from './expected.ts';

/** What a canvas shows, as one string. */
const drawing = (canvas: Locator): Promise<string> => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());

test.describe('InsightCards reference: what the port fixes or drops', () => {
	test('the chart keeps the line of the first metric when the toggle shows the other', async ({ page }) => {
		const cards = await InsightCardsDriver.open(page, 'reference');
		await cards.goTo(anomaly.followUp);
		const canvas = cards.scope.locator('canvas');
		// The points lie by the seconds since the chart was mounted, so the clock stands still here.
		const before = await drawing(canvas);
		await cards.button(insight02.usage.button).click();
		await page.mouse.move(0, 0);
		await cards.drawn();
		await expect(cards.scope.getByText(insight02.usage.caption)).toBeVisible();
		// It draws again and again, and always the same.
		expect(await drawing(canvas)).toBe(before);
	});

	test('the cursor lies to the right of the point it stands for', async ({ page }) => {
		const cards = await InsightCardsDriver.open(page, 'reference');
		await cards.goTo(anomaly.followUp);
		await cards.pointAt(4 / 7);
		await expect(cards.cursor).toBeAttached();
		const [stage, cursor] = [await box(cards.stage), await box(cards.cursor)];
		// Its line has point 4 at 4 / 7 - 0.05 (visual.spec.ts compares the lines).
		expect((cursor.x - stage.x) / stage.width).toBeCloseTo(4 / 7, 2);
	});

	test('the charts have no name and no text for assistive technology', async ({ page }) => {
		const cards = await InsightCardsDriver.open(page, 'reference');
		for (const followUp of [compare.followUp, anomaly.followUp]) {
			await cards.goTo(followUp);
			await expect(cards.scope.locator('canvas')).toHaveCount(1);
			for (const image of await cards.stage.getByRole('img').all()) {
				await expect(image).toHaveAccessibleName('');
			}
			await expect(cards.scope.getByRole('table')).toHaveCount(0);
		}
	});

	test('the chart asks for an animation frame again and again', async ({ page }) => {
		const cards = await InsightCardsDriver.open(page, 'reference');
		await cards.goTo(compare.followUp);
		const frames = await page.evaluate(() => {
			const { requestAnimationFrame } = window;
			const counter = { frames: 0 };
			window.requestAnimationFrame = (callback) => {
				counter.frames++;
				return requestAnimationFrame(callback);
			};
			return Object.assign(window, { counter }).counter.frames;
		});
		await cards.drawn();
		expect(await page.evaluate(() => (window as unknown as { counter: { frames: number } }).counter.frames)).toBeGreaterThan(frames + 50);
	});

	test('without reduced motion the line morphs in after the page shows', async ({ page }) => {
		const cards = await InsightCardsDriver.open(page, 'reference');
		await cards.next.click();
		await page.clock.runFor(200);
		const early = await drawing(cards.scope.locator('canvas'));
		await cards.drawn();
		const settled = await drawing(cards.scope.locator('canvas'));
		expect(early).not.toBe(settled);
		await cards.drawn();
		expect(await drawing(cards.scope.locator('canvas'))).toBe(settled);
	});

	test('a comparison has a row of toggles over its chart, without a name and without effect on its lines', async ({ page }) => {
		const cards = await InsightCardsDriver.open(page, 'reference');
		await cards.goTo(compare.followUp);
		await expect(cards.stage.getByRole('button')).toHaveCount(2);
		for (const toggle of await cards.stage.getByRole('button').all()) {
			await expect(toggle).toHaveAccessibleName('');
		}
		const canvas = cards.scope.locator('canvas');
		const before = await drawing(canvas);
		await cards.stage.getByRole('button').first().click();
		await cards.drawn();
		expect(await drawing(canvas)).toBe(before);
	});

	test('the legend runs out of a narrow card', async ({ page }) => {
		await page.setViewportSize({ width: 375, height: 800 });
		const cards = await InsightCardsDriver.open(page, 'reference');
		await cards.goTo(allocation.followUp);
		const [bar, last] = [await box(cards.bar), await box(cards.button(/^MINT/))];
		expect(last.x + last.width).toBeGreaterThan(bar.x + bar.width);
	});
});
