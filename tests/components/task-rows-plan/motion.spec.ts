// Paired TaskRowsPlan motion. Each test reads the animations and transitions
// that one action starts on the React reference and on the catalog page, and
// checks that the port's are the reference's: the same durations, delays and
// timing functions. Runs in Chromium, Firefox and WebKit.

import { type Browser, expect, test } from '@playwright/test';
import { TaskRowsPlanDriver, rowHeight, sides } from '../../drivers/task-rows-plan.ts';
import { type RunningMotion, animationsDone, holdNewMotion, runningMotion } from '../../support/animations.ts';
import { move, strong } from './expected.ts';

/** Without its target: the sides have their boxes at other places in their trees. Colors are not part of it. */
type Motion = Omit<RunningMotion, 'target'>;
const motion = (kind: string, duration: number, easing: string): Motion => ({ kind, duration, delay: 0, easing });

/** What runs on one side, without what repeats for ever, once each and sorted. */
async function motions(plan: TaskRowsPlanDriver): Promise<Motion[]> {
	const all = (await runningMotion(plan.scope))
		.filter(({ kind, duration }) => (kind === 'animation' && duration < 1000) || /transition (opacity|translate|grid-template-rows)$/.test(kind))
		.map(({ kind, duration, delay, easing }) => JSON.stringify({ kind, duration, delay, easing }));
	return [...new Set(all)].sort().map((text) => JSON.parse(text) as Motion);
}

/** What repeats for ever on one side, once each: the ring that turns and the shimmer. */
async function endless(plan: TaskRowsPlanDriver): Promise<Motion[]> {
	const all = (await runningMotion(plan.scope))
		.filter(({ kind, duration }) => kind === 'animation' && duration >= 1000)
		.map(({ kind, duration, delay, easing }) => JSON.stringify({ kind, duration, delay, easing }));
	return [...new Set(all)].sort().map((text) => JSON.parse(text) as Motion);
}

/**
 * From now on, pauses each animation a script starts with `animate()`, as
 * `holdNewMotion()` does for what a change to the page starts. Upstream changes
 * nothing in the page when a row starts to shrink, so nothing else would hold
 * that motion, and it ends after 180ms.
 */
async function holdScriptedMotion(plan: TaskRowsPlanDriver): Promise<void> {
	await plan.scope.evaluate(() => {
		const animate = Element.prototype.animate;
		Element.prototype.animate = function (...options) {
			const animation = animate.apply(this, options);
			(window.heldMotion ??= new WeakSet()).add(animation);
			animation.pause();
			return animation;
		};
	});
}

/** What `act` starts on each side, once `prepare` has run and its motion has ended. The page's clock is stopped. */
async function read(browser: Browser, prepare: (plan: TaskRowsPlanDriver) => Promise<void>, act: (plan: TaskRowsPlanDriver) => Promise<void>): Promise<[reference: Motion[], port: Motion[]]> {
	const result: Motion[][] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const plan = await TaskRowsPlanDriver.openAtRest(page, side);
		await prepare(plan);
		await animationsDone(page, { frames: false });
		await holdNewMotion(plan.scope);
		await holdScriptedMotion(plan);
		await act(plan);
		let found: Motion[] = [];
		await expect.poll(async () => {
			found = await motions(plan);
			return found.length;
		}).toBeGreaterThan(0);
		result.push(found);
		await page.close();
	}
	return [result[0], result[1]];
}

const startEditing = (plan: TaskRowsPlanDriver): Promise<void> => plan.press(plan.edit);

async function runUntilAsk(plan: TaskRowsPlanDriver): Promise<void> {
	await plan.press(plan.run);
	await plan.advanceSteps('sales', 'weekends', 'draft');
}

async function runToEnd(plan: TaskRowsPlanDriver): Promise<void> {
	await runUntilAsk(plan);
	await plan.press(plan.approve);
	await plan.advanceSteps('send', 'post');
	await expect(plan.foldLine).toBeVisible();
}

test.describe('TaskRowsPlan motion', () => {
	test('editing fades the handles in over 180ms while the "Add step" line opens, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, () => Promise.resolve(), startEditing);
		expect(port).toEqual(reference);
		expect(port).toEqual(expect.arrayContaining([motion('animation', 180, strong), motion('transition grid-template-rows', 180, move)]));
	});

	test('a run starts with a mark of 220ms and texts that cross over 200ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, () => Promise.resolve(), (plan) => plan.press(plan.run));
		expect(port).toEqual(reference);
		expect(port).toEqual([motion('animation', 220, strong), motion('transition opacity', 200, 'cubic-bezier(0.4, 0, 0.2, 1)')]);
	});

	test('the mark of a running step turns every 1.1 seconds and its text shimmers, the same on both sides', async ({ page }) => {
		const seen: Motion[][] = [];
		for (const side of sides) {
			await page.goto('about:blank');
			const plan = await TaskRowsPlanDriver.open(page, side);
			await plan.press(plan.run);
			await expect.poll(async () => (await endless(plan)).length).toBe(2);
			seen.push(await endless(plan));
		}
		expect(seen[1]).toEqual(seen[0]);
		expect(seen[1]).toContainEqual(motion('animation', 1100, 'linear'));
	});

	test('an approval opens and closes over 260ms, the same on both sides', async ({ browser }) => {
		const [open, portOpen] = await read(browser, async (plan) => {
			await plan.press(plan.run);
			await plan.advanceSteps('sales', 'weekends');
		}, (plan) => plan.advanceSteps('draft'));
		expect(portOpen).toEqual(open);
		expect(portOpen).toContainEqual(motion('transition grid-template-rows', 260, strong));
		const [close, portClose] = await read(browser, runUntilAsk, (plan) => plan.press(plan.approve));
		expect(portClose).toEqual(close);
		expect(portClose).toContainEqual(motion('transition grid-template-rows', 260, strong));
	});

	test('the card folds and opens over 260ms while its faces fade over 120ms and 220ms, the same on both sides', async ({ browser }) => {
		const faces = [motion('transition grid-template-rows', 260, strong), motion('transition opacity', 120, strong), motion('transition opacity', 220, strong)];
		const [open, portOpen] = await read(browser, runToEnd, (plan) => plan.press(plan.foldLine));
		expect(portOpen).toEqual(open);
		expect(portOpen).toEqual(expect.arrayContaining(faces));
		const [fold, portFold] = await read(browser, async (plan) => {
			await runToEnd(plan);
			await plan.press(plan.foldLine);
		}, (plan) => plan.press(plan.fold));
		expect(portFold).toEqual(fold);
		expect(portFold).toEqual(expect.arrayContaining(faces));
	});

	test('a row grows in, shrinks away and glides over 180ms, the same on both sides', async ({ browser }) => {
		const [grow, portGrow] = await read(browser, startEditing, (plan) => plan.press(plan.add));
		expect(portGrow).toEqual(grow);
		const [shrink, portShrink] = await read(browser, startEditing, (plan) => plan.press(plan.remove(2)));
		expect(portShrink).toEqual(shrink);
		expect(portShrink).toContainEqual(expect.objectContaining({ kind: 'animation', duration: 180 }));
		const [glide, portGlide] = await read(browser, startEditing, async (plan) => {
			const drag = await plan.grab(1);
			await drag.to(rowHeight + 10);
			await drag.release();
		});
		expect(portGlide).toEqual(glide);
		expect(portGlide).toContainEqual(motion('transition translate', 180, move));
	});
});
