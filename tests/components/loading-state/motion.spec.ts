// Paired LoadingState motion. Each test reads what animates on the React
// reference and on the catalog page and checks that the port's motion is the
// reference's: the same durations, delays and timing functions, and, with
// every animation held at one moment, the same cells lit. Runs in Chromium,
// Firefox and WebKit.
//
// CSS animations run on the document timeline, which Playwright's clock does
// not stop. So the grid is compared with its animations paused at a known time.

import { type Page, expect, test } from '@playwright/test';
import { type FixtureOptions, LoadingStateDriver, sides } from '../../drivers/loading-state.ts';
import { type RunningMotion, animationsDone, holdAnimationsAt, holdNewMotion, runningMotion } from '../../support/animations.ts';
import { type LoadingStateDatasetName } from './dataset.ts';
import { cardEntrance, gridMotion, opacitiesAt300, sampleTime } from './expected.ts';

/** Each side's page with the fixture open, reference first. */
async function openBoth(page: Page, options: FixtureOptions): Promise<LoadingStateDriver[]> {
	const drivers: LoadingStateDriver[] = [];
	for (const side of sides) {
		drivers.push(await LoadingStateDriver.open(side === 'reference' ? page : await page.context().newPage(), side, options));
	}
	return drivers;
}

/** The opacity and the roundness of each cell of the grid beside the label, in reading order. */
async function cells(loading: LoadingStateDriver): Promise<Array<{ opacity: number; round: boolean }>> {
	return (await loading.cells()).map(({ opacity, round }) => ({ opacity, round }));
}

const grids: ReadonlyArray<{ dataset: LoadingStateDatasetName; pattern: 'drive' | 'dots' | 'orbit'; round: boolean }> = [
	{ dataset: 'drive', pattern: 'drive', round: false },
	{ dataset: 'dots', pattern: 'dots', round: true },
	{ dataset: 'orbit', pattern: 'orbit', round: false },
	// A variant neither side knows is the drive loader.
	{ dataset: 'unknown', pattern: 'drive', round: false },
	// So is the grid beside the label of the surfer variant.
	{ dataset: 'surfer', pattern: 'drive', round: false },
];

test.describe('LoadingState motion', () => {
	for (const { dataset, pattern, round } of grids) {
		test(`${dataset}: the cells and the label animate as the reference's do, and show the same moment 300ms in`, async ({ page }) => {
			const [reference, port] = await openBoth(page, { dataset });
			const read: RunningMotion[][] = [];
			for (const loading of [reference, port]) {
				// The surfer's card has an entrance, which ends.
				await animationsDone(loading.page);
				read.push(await runningMotion(loading.scope));
			}
			expect(read[0]).toEqual(gridMotion(pattern));
			expect(read[1]).toEqual(read[0]);

			const expected = opacitiesAt300[pattern === 'orbit' ? 'orbit' : 'drive'];
			for (const loading of [reference, port]) {
				await holdAnimationsAt(loading.scope, sampleTime);
				const shown = await cells(loading);
				expect(shown.map((cell) => cell.round), loading.side).toEqual(expected.map(() => round));
				// Engines round a cell that is on its way up or down a hundredth apart.
				expect(shown.map((cell, index) => Math.abs(cell.opacity - expected[index]) <= 0.011), loading.side).toEqual(expected.map(() => true));
			}
		});
	}

	test('the video card pops in over 200ms when the surfer variant appears', async ({ page }) => {
		const [reference, port] = await openBoth(page, { dataset: 'drive' });
		const read: RunningMotion[][] = [];
		for (const loading of [reference, port]) {
			await holdNewMotion(loading.scope);
			await loading.setVariant('surfer');
			await expect(loading.video).toBeVisible();
			read.push(await runningMotion(loading.scope));
		}
		// The drive grid and the shimmer run on, and the card's entrance is new.
		const expected = [...gridMotion('drive'), cardEntrance].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
		expect(read[0]).toEqual(expected);
		expect(read[1]).toEqual(read[0]);
	});

	test('the fallback\'s own grid is the drive loader, on both sides', async ({ page }) => {
		const [reference, port] = await openBoth(page, { dataset: 'surfer', video: 'missing' });
		for (const loading of [reference, port]) {
			await expect(loading.video).toBeHidden();
			// Two drive grids: beside the label and in the fallback.
			const cells = gridMotion('drive').filter(({ easing }) => easing === 'ease-in-out');
			const running = (await runningMotion(loading.scope)).filter(({ easing }) => easing === 'ease-in-out');
			expect(running, loading.side).toEqual([...cells, ...cells].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
		}
	});
});

test.describe('LoadingState motion with reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });

	for (const dataset of ['drive', 'dots', 'orbit'] as const) {
		test(`${dataset}: nothing runs and the grid rests dim on both sides, while the time counts`, async ({ page }) => {
			for (const side of sides) {
				const loading = await LoadingStateDriver.openAtStart(side === 'reference' ? page : await page.context().newPage(), side, { dataset });
				// Upstream's cells each wait for their turn first: 770ms at most.
				await loading.page.waitForTimeout(900);
				expect(await runningMotion(loading.scope), side).toEqual([]);
				const resting = dataset === 'orbit' ? [0.15, 0.15, 0.15, 0.15, 0.07, 0.15, 0.15, 0.15, 0.15] : Array.from({ length: 9 }, () => 0.15);
				expect(await cells(loading), side).toEqual(resting.map((opacity) => ({ opacity, round: dataset === 'dots' })));
				await loading.advance(1_200);
				await expect(loading.time).toHaveText('1.2s');
			}
		});
	}
});
