// A row's collapse on both sides: what a press starts, and how tall the row is
// at a paused point of the 300ms. Runs in Chromium, Firefox and WebKit.

import { type Page, expect, test } from '@playwright/test';
import { FilterTableDriver, type RowBox, type Side, sides } from '../../drivers/filter-table.ts';
import { animationsDone, holdAnimationsAt, holdNewMotion, runningMotion } from '../../support/animations.ts';
import { demo } from './dataset.ts';
import { collapse } from './expected.ts';

/** Presses "To do", which collapses three of five rows, and reads every row 60ms into the motion. */
async function collapseAt60(page: Page, side: Side): Promise<{ motion: unknown[]; rows: RowBox[] }> {
	const table = await FilterTableDriver.open(page, side);
	await page.mouse.move(0, 0);
	await animationsDone(page);
	await holdNewMotion(table.region);
	await table.chip('To do').press('Enter');
	await expect.poll(async () => (await runningMotion(table.region)).length).toBe(6);
	const motion = await runningMotion(table.region);
	await holdAnimationsAt(table.region, 60);
	return { motion, rows: await table.rowBoxes() };
}

test('a filtered row collapses with upstream\'s timing, and is as tall and as faint as upstream\'s at 60ms', async ({ context }) => {
	const reference = await collapseAt60(await context.newPage(), 'reference');
	const port = await collapseAt60(await context.newPage(), 'catalog');
	const transition = { target: 'other', duration: collapse.duration, delay: 0, easing: collapse.easing };
	const expected = ['transition grid-template-rows', 'transition opacity'].flatMap((kind) =>
		Array.from({ length: 3 }, () => ({ ...transition, kind })));
	const byKind = (motion: unknown[]): unknown[] => [...motion].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
	expect(byKind(reference.motion)).toEqual(byKind(expected));
	expect(byKind(port.motion)).toEqual(byKind(expected));

	const full = reference.rows[0].height;
	expect(full).toBeGreaterThan(30);
	for (const [index, { height, opacity }] of port.rows.entries()) {
		expect(height).toBeCloseTo(reference.rows[index].height, 1);
		expect(opacity).toBeCloseTo(reference.rows[index].opacity, 2);
		const collapsing = demo.rows[index].status !== 'todo';
		expect(opacity > 0 && opacity < 1, `row ${index} is on its way`).toBe(collapsing);
		expect(height < full, `row ${index} is on its way`).toBe(collapsing);
	}
});

for (const side of sides) {
	test(`on the ${side}, a kept row whose status changes animates, and an added row does not`, async ({ page }) => {
		const table = await FilterTableDriver.open(page, side);
		await table.chip('To do').click();
		await page.mouse.move(0, 0);
		await animationsDone(page);
		await holdNewMotion(table.region);
		const [first, second, ...rest] = demo.rows;
		await table.setRows([
			{ ...first, status: 'done' },
			{ ...second, status: 'todo' },
			...rest,
			{ task: 'Wash the scoops', date: 'May 05', status: 'todo', owner: 'Maple Orbit' },
			{ task: 'Mop the floor', date: 'May 06', status: 'done', owner: 'Maple Orbit' },
		]);
		// Two transitions for the row that goes and two for the one that comes.
		await expect.poll(async () => (await runningMotion(table.region)).length).toBe(4);
		const added = (await table.rowBoxes()).slice(5);
		expect(added[0].height).toBeGreaterThan(30);
		expect(added.map(({ opacity }) => opacity)).toEqual([1, 0]);
		expect(added[1].height).toBe(0);
	});
}
