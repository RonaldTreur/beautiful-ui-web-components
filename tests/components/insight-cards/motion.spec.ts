// Paired InsightCards motion. Each test reads the transitions that one press
// starts on the React reference and on the catalog page, and checks that the
// port's are the reference's: the same durations and timing functions. Runs in
// Chromium, Firefox and WebKit.

import { type Locator, expect, test } from '@playwright/test';
import { InsightCardsDriver, sides } from '../../drivers/insight-cards.ts';
import { type RunningMotion, animationsDone, framesDrawn, holdNewMotion, runningMotion } from '../../support/animations.ts';
import { allocation, anomaly, insight02, insight03 } from './expected.ts';

const link = 'cubic-bezier(0.16, 1, 0.3, 1)';
const standard = 'cubic-bezier(0.4, 0, 0.2, 1)';

/** Presses without the pointer, which would start motion of its own, and reads what the press starts. */
async function pressed(cards: InsightCardsDriver, button: Locator): Promise<RunningMotion[]> {
	// The pointer leaves first, so the hover it ends has faded before the press.
	await cards.page.mouse.move(0, 0);
	await framesDrawn(cards.page);
	await animationsDone(cards.page, { frames: false });
	await holdNewMotion(cards.scope);
	await button.evaluate((element: HTMLButtonElement) => element.click());
	// The step that ran the press has ended, so what it started is held.
	return runningMotion(cards.scope);
}

/** Each kind of transition once: the engines report the sides of a color or a size apart. */
function kinds(motion: RunningMotion[]): string[] {
	return [...new Set(motion.map(({ target, kind, duration, easing }) => `${target} · ${kind} · ${duration} · ${easing}`))].sort();
}

test.describe('InsightCards motion', () => {
	test('a segment eases its opacity, its ring and its shine, the same on both sides', async ({ browser }) => {
		const read: string[][] = [];
		for (const side of sides) {
			const page = await browser.newPage();
			const cards = await InsightCardsDriver.open(page, side);
			await cards.goTo(allocation.followUp);
			read.push(kinds(await pressed(cards, cards.button(insight03[1].part))));
			await page.close();
		}
		expect(read[1]).toEqual(read[0]);
		const [vanilla, chocolate] = insight03;
		expect(read[1]).toEqual(expect.arrayContaining([
			`other · transition width · 500 · ${link}`,
			`other · transition opacity · 500 · ${link}`,
			...[vanilla, chocolate].flatMap(({ part, key }) => [
				`button ${part} · transition opacity · 300 · ${link}`,
				`button ${part} · transition box-shadow · 300 · ${link}`,
				`button ${key} · transition background-color · 150 · ${standard}`,
			]),
		]));
	});

	test('the metric toggle eases its surface and its ink, the same on both sides', async ({ browser }) => {
		const read: string[][] = [];
		for (const side of sides) {
			const page = await browser.newPage();
			const cards = await InsightCardsDriver.open(page, side);
			await cards.goTo(anomaly.followUp);
			read.push(kinds(await pressed(cards, cards.button(insight02.usage.button))));
			await page.close();
		}
		expect(read[1]).toEqual(read[0]);
		for (const name of ['Spend', 'Usage']) {
			for (const property of ['background-color', 'color', 'box-shadow']) {
				expect(read[1]).toContain(`button ${name} · transition ${property} · 150 · ${standard}`);
			}
		}
	});

	test('with reduced motion a segment is there at once', async ({ browser }) => {
		const page = await browser.newPage({ reducedMotion: 'reduce' });
		const cards = await InsightCardsDriver.open(page, 'catalog');
		await cards.goTo(allocation.followUp);
		const motion = await pressed(cards, cards.button(insight03[1].part));
		expect(motion.filter(({ duration }) => duration > 0.01)).toEqual([]);
		await cards.expectSelected(insight03[1]);
		await page.close();
	});
});
