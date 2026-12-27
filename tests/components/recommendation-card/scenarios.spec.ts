// Shared RecommendationCard scenarios. Each block runs on the React reference
// route and on the catalog page with the same actions and the same expected
// outcomes (expected.ts), in Chromium, Firefox and WebKit. What only one side
// has is in reference.spec.ts and port.spec.ts.

import { expect, test } from '@playwright/test';
import { RecommendationCardDriver, fixtureUrl, sides } from '../../drivers/recommendation-card.ts';
import { animationsDone } from '../../support/animations.ts';
import { demo, long } from './dataset.ts';
import { type Shown, acceptedLabel, recommend01, recommend02 } from './expected.ts';

const shorts = { high: 'Reorder from Cone King', review: 'Switch to Vanilla Madagascar', none: 'Full restock' };

async function openDrawer(card: RecommendationCardDriver): Promise<void> {
	await card.alternatives.click();
	await expect(card.alternatives).toHaveAttribute('aria-expanded', 'true');
	await animationsDone(card.page);
}

for (const side of sides) {
	test.describe(`RecommendationCard on the ${side}`, () => {
		test('refuses an unknown dataset or frame instead of falling back', async ({ page }) => {
			for (const search of ['dataset=nope', 'frame=nope']) {
				await page.goto(`${fixtureUrl(side).split('?')[0]}?${search}`);
				await expect(page.getByRole('alert')).toContainText('nope');
			}
		});

		test('RECOMMEND-01 · the drawer opens, each alternative is picked in turn and accepted', async ({ page }) => {
			const card = await RecommendationCardDriver.open(page, side);
			await expect(card.scope.getByText(demo.heading, { exact: true })).toBeVisible();
			await expect(card.alternatives).toHaveAttribute('aria-expanded', 'false');
			await card.expectShown(recommend01.high);
			await openDrawer(card);
			await card.expectShown(recommend01.high);

			for (const key of ['review', 'none', 'high'] as const) {
				await card.entry(shorts[key]).click();
				await card.expectShown(recommend01[key]);
				// Picking leaves the drawer open.
				await expect(card.alternatives).toHaveAttribute('aria-expanded', 'true');
				await card.primary.click();
				await card.expectShown({ ...recommend01[key], button: acceptedLabel });
				// The button stays enabled, and another press changes nothing.
				await expect(card.primary).toBeEnabled();
				await card.primary.click();
				await card.expectShown({ ...recommend01[key], button: acceptedLabel });
			}

			await card.alternatives.click();
			await expect(card.alternatives).toHaveAttribute('aria-expanded', 'false');
			await card.expectShown({ ...recommend01.high, button: acceptedLabel });
		});

		test('RECOMMEND-02 · every part of a body shows, and text that looks like HTML shows literally', async ({ page }) => {
			const card = await RecommendationCardDriver.open(page, side, { dataset: 'parts' });
			await expect(card.scope.getByText('Which <b>supplier</b> &amp; when?', { exact: true })).toBeVisible();
			await card.expectShown(recommend02);
		});

		test('RECOMMEND-03 · other texts under the keys that were there show at once, and a drawer stays open', async ({ page }) => {
			const card = await RecommendationCardDriver.open(page, side);
			await openDrawer(card);
			const options = demo.options.map((option) => ({ ...option, body: 'Changed.', short: `Now ${option.key}`, label: 'Changed', signal: 1, tone: 'danger' as const, cta: 'Go' }));
			await card.setOptions(options);
			const expected: Shown = {
				body: 'Changed.',
				meter: ['danger', 'unlit', 'unlit'],
				label: 'Changed',
				button: 'Go',
				entries: ['Now review', 'Now none'].map((short) => ({ short, label: 'Changed', meter: ['danger', 'unlit', 'unlit'] })),
			};
			await card.expectShown(expected);
			await expect(card.alternatives).toHaveAttribute('aria-expanded', 'true');
		});

		test('RECOMMEND-04 · after each change of its text the primary button rests at the text\'s width and a pixel', async ({ page }) => {
			const card = await RecommendationCardDriver.open(page, side);
			await openDrawer(card);
			const steps = [
				() => card.entry(shorts.none).click(),
				() => card.primary.click(),
				() => card.entry(shorts.review).click(),
			];
			const widths = new Set<number>();
			for (const step of steps) {
				await step();
				await page.mouse.move(0, 0);
				await animationsDone(page);
				const { box, text } = await card.primaryWidths();
				expect(box).toBeCloseTo(text + 1, 1);
				widths.add(text);
			}
			// Three texts of three widths.
			expect(widths.size).toBe(3);
		});

		test('RECOMMEND-05 · a font that arrives late does not change the width the button has', async ({ page }) => {
			const { card, loadFonts } = await RecommendationCardDriver.openWithoutFonts(page, side);
			await animationsDone(page);
			const before = await card.primaryWidths();
			expect(before.box).toBeCloseTo(before.text + 1, 1);
			await loadFonts();
			await animationsDone(page);
			expect((await card.primaryWidths()).box).toBeCloseTo(before.box, 1);
			// The next text is measured in the font.
			await card.primary.click();
			await page.mouse.move(0, 0);
			await animationsDone(page);
			const after = await card.primaryWidths();
			expect(after.box).toBeCloseTo(after.text + 1, 1);
		});

		for (const width of [375, 1280]) {
			test(`RECOMMEND-06 · at ${width}px a long entry is cut off and its label stays whole`, async ({ page }) => {
				await page.setViewportSize({ width, height: 800 });
				const card = await RecommendationCardDriver.open(page, side, { dataset: 'long' });
				await openDrawer(card);
				const { short, label } = long.options[1];
				const entry = card.entry(short);
				const { x = 0, width: entryWidth = 0 } = await entry.boundingBox() ?? {};
				for (const [text, cut] of [[short, true], [label, false]] as const) {
					const measured = await entry.getByText(text, { exact: true }).evaluate((element) => ({
						cut: element.scrollWidth > element.clientWidth,
						right: element.getBoundingClientRect().right,
					}));
					expect(measured.cut).toBe(cut);
					expect(measured.right).toBeLessThanOrEqual(x + entryWidth);
				}
				// The page does not scroll sideways for it.
				expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
			});
		}

		test('RECOMMEND-07 · with reduced motion each step ends at once', async ({ browser }) => {
			const context = await browser.newContext({ reducedMotion: 'reduce' });
			const page = await context.newPage();
			const card = await RecommendationCardDriver.open(page, side);
			await openDrawer(card);
			await card.entry(shorts.review).click();
			await animationsDone(page);
			expect(await card.shown()).toEqual(recommend01.review);
			const { box, text } = await card.primaryWidths();
			expect(box).toBeCloseTo(text + 1, 1);
			// In seconds: upstream's cap of 0.01ms.
			expect(await card.primary.evaluate((button) => parseFloat(getComputedStyle(button).transitionDuration))).toBe(0.00001);
			await context.close();
		});
	});
}
