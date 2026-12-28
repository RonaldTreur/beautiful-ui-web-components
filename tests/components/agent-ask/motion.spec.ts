// Paired AgentAsk motion. Each test reads the animations and transitions that
// one action starts on the React reference and on the catalog page, and checks
// that the port's are the reference's: the same durations, delays and timing
// functions. Runs in Chromium, Firefox and WebKit.

import { type Browser, expect, test } from '@playwright/test';
import { AgentAskDriver, sides } from '../../drivers/agent-ask.ts';
import { type RunningMotion, animationsDone, holdNewMotion, runningMotion } from '../../support/animations.ts';
import { figma, linear, stripe, timing } from './expected.ts';

const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';

/** Without its target: the sides have their boxes at other places in their trees. Colors under a pointer or a focus are not part of it. */
type Motion = Omit<RunningMotion, 'target'>;
const motion = (kind: string, duration: number, easing: string, delay = 0): Motion => ({ kind, duration, delay, easing });

/** What runs on one side, without what repeats for ever, sorted. */
async function motions(ask: AgentAskDriver): Promise<Motion[]> {
	return (await runningMotion(ask.scope))
		.filter(({ kind }) => kind === 'animation' || /transition (transform|opacity|width|height|border.*radius)$/.test(kind))
		.map(({ kind, duration, delay, easing }) => ({ kind, duration, delay, easing }))
		.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

/**
 * What `act` starts on each side, once `prepare` has run and its motion has
 * ended. The page's clock is stopped: each transition ends in a timer, which
 * on a slow machine could run before the motion is read.
 */
async function read(browser: Browser, prepare: (ask: AgentAskDriver) => Promise<void>, act: (ask: AgentAskDriver) => Promise<void>): Promise<[reference: Motion[], port: Motion[]]> {
	const result: Motion[][] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const ask = await AgentAskDriver.openAtRest(page, side);
		await prepare(ask);
		await animationsDone(page, { frames: false });
		await holdNewMotion(ask.scope);
		await act(ask);
		await expect.poll(async () => (await motions(ask)).length).toBeGreaterThan(0);
		result.push(await motions(ask));
		await page.close();
	}
	return [result[0], result[1]];
}

const nothing = (): Promise<void> => Promise.resolve();

test.describe('AgentAsk motion', () => {
	test('the fan opens over 220ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, nothing, (ask) => ask.pointAt(figma.title, 5));
		expect(port).toEqual(reference);
		expect(port).toContainEqual(motion('transition transform', 220, strong));
	});

	test('folding eases the size over 180ms and unfolding over 280ms, while the faces fade, the same on both sides', async ({ browser }) => {
		const [fold, portFold] = await read(browser, nothing, (ask) => ask.press(ask.fold));
		expect(portFold).toEqual(fold);
		expect(portFold).toEqual(expect.arrayContaining([
			motion('transition width', 180, strong),
			motion('transition height', 180, strong),
			motion('animation', 120, 'ease-out'),
			motion('animation', 240, strong, 60),
		]));
		const [unfold, portUnfold] = await read(browser, async (ask) => {
			await ask.press(ask.fold);
			await ask.advance(timing.fold);
			await expect(ask.pill).toBeVisible();
		}, (ask) => ask.press(ask.pill));
		expect(portUnfold).toEqual(unfold);
		expect(portUnfold).toContainEqual(motion('transition width', 280, strong));
	});

	test('the exit takes 120ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, nothing, (ask) => ask.press(ask.notNow));
		const exit = (list: Motion[]): Motion[] => list.filter(({ easing }) => easing === 'ease-in');
		expect(exit(port)).toEqual(exit(reference));
		expect(exit(port)).toEqual([motion('transition opacity', 120, 'ease-in'), motion('transition transform', 120, 'ease-in')]);
	});

	test('the next card arrives over 280ms with its chip after it, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, nothing, async (ask) => {
			await ask.press(ask.notNow);
			await ask.advance(timing.exit);
			await expect(ask.accept(stripe.action)).toBeVisible();
		});
		// Upstream also plays the chip's entrance in the waiting cards, where the front card covers it (decision 0032).
		const arrival = (list: Motion[]): Motion[] => list.filter(({ kind }, index) => kind === 'animation' && JSON.stringify(list[index - 1]) !== JSON.stringify(list[index]));
		expect(arrival(port)).toEqual(arrival(reference));
		expect(arrival(port)).toEqual(expect.arrayContaining([motion('animation', 280, strong), motion('animation', 300, strong, 160)]));
	});

	test('a card that comes forward lifts over 140ms and then drops over 240ms with the old one, the same on both sides', async ({ browser }) => {
		const flips = (list: Motion[]): Motion[] => list.filter(({ kind, duration }) => kind === 'animation' && (duration === 140 || duration === 240));
		for (const side of sides) {
			const page = await browser.newPage();
			const ask = await AgentAskDriver.open(page, side);
			// Every call of animate(), because the lift is over when the drop starts.
			await page.evaluate(() => {
				const calls: string[] = [];
				Object.assign(window, { calls });
				const { animate } = Element.prototype;
				Element.prototype.animate = function (keyframes, options) {
					const { duration, easing, fill } = options as KeyframeAnimationOptions;
					calls.push(`${String(duration)} ${easing?.replaceAll(/,\s*/g, ', ')} ${fill ?? 'none'}`);
					return animate.call(this, keyframes, options);
				};
			});
			await ask.press(ask.cover(linear.title));
			await ask.expectAsks(linear, [stripe, figma]);
			await expect.poll(async () => flips(await motions(ask))).toEqual([]);
			expect(await page.evaluate(() => (window as unknown as { calls: string[] }).calls), side).toEqual([
				'140 ease-out forwards', `240 ${strong} none`, `240 ${strong} none`,
			]);
			await page.close();
		}
	});

	test('working and done run the same motion on both sides', async ({ browser }) => {
		// Upstream also fades the buttons of the waiting cards, which the front card covers (decision 0032).
		const line = (list: Motion[]): Motion[] => list.filter(({ kind }) => kind === 'animation');
		const [working, portWorking] = await read(browser, nothing, (ask) => ask.press(ask.accept(figma.action)));
		expect(line(portWorking)).toEqual(line(working));
		expect(portWorking).toEqual(expect.arrayContaining([motion('animation', 1200, 'ease-in-out'), motion('animation', 1800, 'linear')]));
		const [done, portDone] = await read(browser, (ask) => ask.press(ask.accept(figma.action)), async (ask) => {
			await ask.advance(timing.working);
			await expect(ask.text(figma.doneText)).toBeVisible();
		});
		expect(line(portDone)).toEqual(line(done));
		expect(portDone).toContainEqual(motion('animation', 260, strong));
	});

	test('with reduced motion nothing in the port waits', async ({ browser }) => {
		const page = await browser.newPage({ reducedMotion: 'reduce' });
		const ask = await AgentAskDriver.open(page, 'catalog');
		const settled = async (): Promise<void> => {
			expect((await motions(ask)).filter(({ duration, delay }) => duration > 1 || delay > 1)).toEqual([]);
		};
		await ask.press(ask.notNow);
		expect(await ask.focusPlace()).toBe(`button ${stripe.action}`);
		await settled();
		await ask.press(ask.cover(linear.title));
		expect(await ask.focusPlace()).toBe(`button ${linear.action}`);
		await settled();
		await ask.press(ask.fold);
		await expect(ask.card(linear.title)).toHaveCount(0, { timeout: 1 });
		await settled();
		await page.close();
	});
});
