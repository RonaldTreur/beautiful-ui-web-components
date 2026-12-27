// Paired DiffTable motion. Each test reads the animations and transitions that
// one step starts on the React reference and on the catalog page, and checks
// that the port's are the reference's: the same durations and timing
// functions. Runs in Chromium, Firefox and WebKit.

import { type Browser, expect, test } from '@playwright/test';
import { DiffTableDriver, sides } from '../../drivers/diff-table.ts';
import { type RunningMotion, animationsDone, holdNewMotion, runningMotion } from '../../support/animations.ts';
import { stageTimes } from './dataset.ts';

const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';
const standard = 'cubic-bezier(0.4, 0, 0.2, 1)';

/** What `act` starts on each side at `stage`, once the motion before it has ended. */
async function read(browser: Browser, stage: number, act: (table: DiffTableDriver) => Promise<void>): Promise<RunningMotion[][]> {
	const result: RunningMotion[][] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const table = await DiffTableDriver.openAtStart(page, side);
		await table.advance(stage);
		await page.mouse.move(0, 0);
		await animationsDone(page, { frames: false });
		await holdNewMotion(table.scope);
		await act(table);
		result.push(await runningMotion(table.scope));
		await page.close();
	}
	return result;
}

const motion = (kind: string, duration: number, easing: string): RunningMotion => ({ target: 'other', kind, duration, delay: 0, easing });

/**
 * Colors differ on purpose where the port's inks do, and so does which of them
 * change, and upstream fades the pill (decision 0026). `text` leaves those out.
 */
const withoutText = (motions: RunningMotion[]): RunningMotion[] => motions.filter(({ kind, duration }) =>
	!(duration === 200 && kind.startsWith('transition ') && kind.includes('color')) && !(duration === 200 && kind === 'transition opacity'));

test.describe('DiffTable motion', () => {
	test('the removals tint over 150ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, stageTimes.removals - 1, async (table) => {
			await table.advance(1);
		});
		expect(withoutText(port)).toEqual(withoutText(reference));
		expect(withoutText(port)).toEqual([motion('transition background-color', 150, standard), motion('transition background-color', 150, standard)]);
	});

	test('the added row unfolds over 200ms and the footer enters over 180ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, stageTimes.complete - 1, async (table) => {
			await table.advance(1);
		});
		expect(port).toEqual(reference);
		expect(port).toEqual([
			motion('animation', 180, strong),
			motion('transition grid-template-rows', 200, strong),
			motion('transition opacity', 200, strong),
		]);
	});

	test('a toggle recolors the row and its mark over 150ms, the same on both sides', async ({ browser }) => {
		for (const row of ['Rocky Road', 'Pistachio']) {
			const [reference, port] = await read(browser, stageTimes.complete, async (table) => {
				await table.control(row).focus();
				await table.page.keyboard.press('Enter');
			});
			expect(withoutText(port)).toEqual(withoutText(reference));
			expect(withoutText(port)).toEqual(expect.arrayContaining([
				motion('transition background-color', 150, standard),
				motion('transition color', 150, standard),
				motion('transition transform', 150, standard),
			]));
		}
	});

	test('the applied message enters over 180ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, stageTimes.complete, async (table) => {
			await table.apply.focus();
			await table.page.keyboard.press('Enter');
		});
		expect(port).toEqual(reference);
		expect(port).toEqual([motion('animation', 180, strong)]);
	});
});
