// Paired Flowchart motion. Each test reads the animations and transitions that
// one action starts on the React reference and on the catalog page, and checks
// that the port's are the reference's: the same durations and timing
// functions. Runs in Chromium, Firefox and WebKit.

import { type Browser, expect, test } from '@playwright/test';
import { FlowchartDriver, sides } from '../../drivers/flowchart.ts';
import { type RunningMotion, animationsDone, holdNewMotion, runningMotion } from '../../support/animations.ts';

const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';
const standard = 'cubic-bezier(0.4, 0, 0.2, 1)';
const trigger = 'New order created';

/** What `act` starts on each side, once `prepare` has run and its motion has ended. */
async function read(
	browser: Browser,
	act: (chart: FlowchartDriver) => Promise<void>,
	prepare?: (chart: FlowchartDriver) => Promise<void>,
): Promise<RunningMotion[][]> {
	const result: RunningMotion[][] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const chart = await FlowchartDriver.open(page, side);
		await prepare?.(chart);
		await animationsDone(page);
		await holdNewMotion(chart.scope);
		await act(chart);
		await expect.poll(async () => (await runningMotion(chart.scope)).length).toBeGreaterThan(0);
		result.push(await runningMotion(chart.scope));
		await page.close();
	}
	return result;
}

test.describe('Flowchart motion', () => {
	test('a selection changes the connector and the card over 150ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, (chart) => chart.page.keyboard.press('Enter'), (chart) => chart.step(trigger).focus());
		expect(port).toEqual(reference);
		expect(port).toContainEqual({ target: 'other', kind: 'transition stroke', duration: 150, delay: 0, easing: standard });
	});

	test('a menu pops in over 180ms, the same on both sides, and starts with its highlight in place', async ({ browser }) => {
		const pop = { target: 'other', kind: 'animation', duration: 180, delay: 0, easing: strong };
		const [reference, port] = await read(browser, (chart) => chart.page.keyboard.press('Enter'), (chart) => chart.chip('flavor').focus());
		expect(reference).toContainEqual(pop);
		expect(port).toContainEqual(pop);
		// In the reference the highlight still moves there, unseen: it shows under the mouse only.
		const moves = ['transition top', 'transition height'];
		expect(port.filter(({ kind }) => moves.includes(kind))).toEqual([]);
	});

	test('the highlight glides between rows over 220ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, (chart) => chart.option('scoops').hover(), async (chart) => {
			await chart.chip('flavor').click();
			await animationsDone(chart.page);
			await chart.option('flavor').hover();
		});
		expect(port).toEqual(reference);
		expect(port).toContainEqual({ target: 'other', kind: 'transition top', duration: 220, delay: 0, easing: strong });
	});
});
