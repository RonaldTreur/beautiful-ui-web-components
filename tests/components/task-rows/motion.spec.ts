// Paired TaskRows motion. Each test reads the animations and transitions that
// one step starts on the React reference and on the catalog page, and checks
// that the port's are the reference's: the same durations, delays and timing
// functions. One test samples where things are while a row opens. Runs in Chromium, Firefox and WebKit.

import { type Browser, expect, test } from '@playwright/test';
import { TaskRowsDriver, sides } from '../../drivers/task-rows.ts';
import { type RunningMotion, animationsDone, dropEndedAnimations, holdAnimationsAt, holdNewMotion, runningMotion } from '../../support/animations.ts';
import { demo, timeline, variants } from './dataset.ts';

const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';
const standard = 'cubic-bezier(0.4, 0, 0.2, 1)';

const motion = (kind: string, duration: number, easing: string, delay = 0): RunningMotion => ({ target: 'other', kind, duration, delay, easing });

const sorted = (motions: RunningMotion[]): RunningMotion[] => motions.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

/** The turning ring of the second row, which runs throughout. */
const ring = motion('animation', 1100, 'linear');
const badge = motion('animation', 300, strong);
const pill = motion('animation', 200, 'ease-out');
const toggling = [
	motion('transition grid-template-rows', 300, strong),
	motion('transition opacity', 300, strong),
	motion('transition transform', 300, standard),
];
const corners = ['bottom-left', 'bottom-right', 'top-left', 'top-right'].map((corner) => motion(`transition border-${corner}-radius`, 300, standard));
const lines = [motion('animation', 300, strong, 120), motion('animation', 300, strong, 220)];

/** What `act` starts on each side when the timeline stands at `at`, once the motion before it has ended. */
async function read(browser: Browser, at: number, act: (rows: TaskRowsDriver) => Promise<void>, options = {}): Promise<RunningMotion[][]> {
	const result: RunningMotion[][] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const rows = await TaskRowsDriver.openAtStart(page, side, options);
		await rows.advanceTo(at);
		await page.mouse.move(0, 0);
		await animationsDone(page, { frames: false });
		await holdNewMotion(rows.scope);
		await act(rows);
		result.push(await runningMotion(rows.scope));
		await page.close();
	}
	return result;
}

test.describe('TaskRows motion', () => {
	test('new rows rise in over 450ms, 80ms apart, with their badges, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, 0, async (rows) => {
			await rows.setRows([]);
			await rows.setRows(demo);
		});
		const expected = [0, 80, 160].map((delay) => motion('animation', 450, strong, delay)).concat(badge, ring);
		expect(reference).toEqual(sorted(expected));
		// The port's completed pill enters whenever it is new (decision 0027).
		expect(port).toEqual(sorted([...expected, pill]));
	});

	for (const variant of variants) {
		test(`${variant}: the timeline opens a row over 300ms and its lines rise in after it, the same on both sides`, async ({ browser }) => {
			const [reference, port] = await read(browser, timeline[0].at - 1, (rows) => rows.advanceTo(timeline[0].at), { variant });
			expect(port).toEqual(reference);
			expect(port).toEqual(sorted([ring, ...toggling, ...lines, ...(variant === 'list' ? [] : corners)]));
		});
	}

	for (const variant of variants) {
		test(`${variant}: 150ms after a row starts to open, its first line and the row below are in the same places on both sides, short of where they rest`, async ({ browser }) => {
			const samples = [];
			for (const side of sides) {
				const page = await browser.newPage();
				const rows = await TaskRowsDriver.openAtStart(page, side, { variant });
				await rows.advanceTo(timeline[0].at - 1);
				await page.mouse.move(0, 0);
				await animationsDone(page, { frames: false });
				// The entrances of the rows are over. Held, they would start again.
				await dropEndedAnimations(page);
				await holdNewMotion(rows.scope);
				await rows.advanceTo(timeline[0].at);
				expect(await holdAnimationsAt(rows.scope, 150)).toBeGreaterThan(0);
				const midway = await rows.placesWhileOpening();
				await holdAnimationsAt(rows.scope, 1000);
				samples.push({ midway, rested: await rows.placesWhileOpening() });
				await page.close();
			}
			const [reference, port] = samples;
			expect(port).toEqual(reference);
			// The moment sampled is one of motion: the row below has further to go, and the line has not risen all the way within its row.
			expect(port.midway.rowBelow).toBeLessThan(port.rested.rowBelow);
			expect(port.midway.line).toBeGreaterThan(port.rested.line);
		});
	}

	test('at 3900ms the row closes, and the failed badge and pill enter, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, timeline[1].at - 1, (rows) => rows.advanceTo(timeline[1].at));
		expect(port).toEqual(reference);
		expect(port).toEqual(sorted([ring, ...toggling, ...corners, badge, pill, motion('animation', 1200, 'linear')]));
	});

	test('at 5300ms the done badge and pill enter on the port, where the reference recolors the failed ones', async ({ browser }) => {
		const [reference, port] = await read(browser, timeline[2].at - 1, (rows) => rows.advanceTo(timeline[2].at));
		expect(reference).toEqual([ring]);
		expect(port).toEqual(sorted([ring, badge, pill]));
	});

	test('a press opens a row again with its lines, and closes it, the same on both sides', async ({ browser }) => {
		for (const opens of [1, 2]) {
			const [reference, port] = await read(browser, timeline[2].at, async (rows) => {
				await rows.row('Verified vendor records').focus();
				for (let press = 0; press < opens; press++) {
					await rows.page.keyboard.press('Enter');
				}
			});
			expect(port).toEqual(reference);
			if (opens === 1) {
				expect(port).toEqual(sorted([ring, ...toggling, ...corners, ...lines]));
			}
		}
	});

	test('the row under the pointer changes colour over 300ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, timeline[2].at, async (rows) => {
			await rows.row('Verified vendor records').hover();
			// A change to the tree, so the motion that started is held.
			await rows.scope.evaluate((element) => element.toggleAttribute('data-test-hovered'));
		});
		expect(port).toEqual(reference);
		expect(port).toEqual(sorted([ring, motion('transition background-color', 300, standard)]));
	});
});
