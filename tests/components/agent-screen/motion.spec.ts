// Paired AgentScreen motion. Each test reads the animations and transitions
// that one action starts on the React reference and on the catalog page, and
// checks that the port's are the reference's: the same durations and timing
// functions. Runs in Chromium, Firefox and WebKit.

import { type Browser, type Locator, expect, test } from '@playwright/test';
import { AgentScreenDriver, type FixtureOptions, type Point, sides } from '../../drivers/agent-screen.ts';
import { type RunningMotion, animationsDone, holdAnimationsAt, holdNewMotion, runningMotion } from '../../support/animations.ts';

const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';
const standard = 'cubic-bezier(0.4, 0, 0.2, 1)';

const animation = (duration: number, easing: string) => ({ target: 'other', kind: 'animation', duration, delay: 0, easing });
const transition = (property: string) => ({ target: 'other', kind: `transition ${property}`, duration: 150, delay: 0, easing: standard });

/** What `get` reads on each side of the motion that `act` starts, once the entrance has ended. That motion is held. */
async function onBothSides<Value>(
	browser: Browser,
	act: (screen: AgentScreenDriver) => Promise<void>,
	get: (screen: AgentScreenDriver) => Promise<Value>,
	options?: FixtureOptions,
): Promise<Value[]> {
	const result: Value[] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const screen = await AgentScreenDriver.open(page, side, options);
		if (side === 'catalog') {
			// The other examples have motion of their own.
			await page.evaluate(() => document.querySelectorAll('bui-agent-screen:not([data-example="fixture"])').forEach((element) => element.remove()));
		}
		await page.mouse.move(0, 0);
		await animationsDone(page);
		const body = page.locator('body');
		await holdNewMotion(body);
		await act(screen);
		result.push(await get(screen));
		await page.close();
	}
	return result;
}

/** The motion on each side. The viewer of the reference is outside its fixture, so the whole page is read. */
const read = (browser: Browser, act: (screen: AgentScreenDriver) => Promise<void>, options?: FixtureOptions): Promise<RunningMotion[][]> =>
	onBothSides(browser, act, (screen) => runningMotion(screen.page.locator('body')), options);

/** Where a control is on each side `at` milliseconds into the motion, and where it ends, from the top left of the caption, which stands still, or of the page. */
const places = (browser: Browser, at: number, act: (screen: AgentScreenDriver) => Promise<void>, control: (screen: AgentScreenDriver) => Locator, origin?: 'page'): Promise<Array<{ midway: Point; end: Point }>> =>
	onBothSides(browser, act, async (screen) => {
		const place = async (time: number): Promise<Point> => {
			await holdAnimationsAt(screen.page.locator('body'), time);
			const box = await control(screen).boundingBox();
			const from = origin === 'page' ? { x: 0, y: 0 } : await screen.caption.boundingBox();
			if (!box || !from) {
				throw new Error('The control or the caption has no box.');
			}
			return { x: box.x - from.x, y: box.y - from.y };
		};
		return { midway: await place(at), end: await place(10_000) };
	});

/** Checks that the control is at one place on both sides, midway and at the end, and that it moves between them. */
function expectSamePath([reference, port]: Array<{ midway: Point; end: Point }>): void {
	for (const moment of ['midway', 'end'] as const) {
		expect(port[moment].x, `${moment}: x`).toBeCloseTo(reference[moment].x, 1);
		expect(port[moment].y, `${moment}: y`).toBeCloseTo(reference[moment].y, 1);
	}
	expect(Math.hypot(port.midway.x - port.end.x, port.midway.y - port.end.y)).toBeGreaterThan(0.2);
}

const hoverCard = async (screen: AgentScreenDriver): Promise<void> => {
	const { x, y } = await screen.cardBox();
	// `holdNewMotion()` looks for motion when the tree changes, and `:hover` changes nothing there.
	// Without this mark the transitions run on, and on a slow machine they end before they are read.
	await screen.page.evaluate(() => {
		document.addEventListener('mouseover', () => document.body.toggleAttribute('data-test-hovered', true), { once: true, capture: true });
	});
	await screen.page.mouse.move(x + 20, y + 20);
	await expect.poll(async () => (await runningMotion(screen.page.locator('body'))).length).toBeGreaterThan(3);
};

test.describe('AgentScreen motion', () => {
	test('60ms into the card\'s entrance, its button is at the same place on both sides', async ({ browser }) => {
		expectSamePath(await places(browser, 60, (screen) => screen.reconnect(), (screen) => screen.openButton));
	});

	test('40ms into the viewer\'s entrance, its Collapse button is at the same place on both sides', async ({ browser }) => {
		expectSamePath(await places(browser, 40, async (screen) => {
			await screen.openButton.press('Enter');
			await expect(screen.viewer).toBeVisible();
		}, (screen) => screen.collapse, 'page'));
	});

	test('75ms after the pointer reaches the card, the Open button is at the same place on both sides', async ({ browser }) => {
		expectSamePath(await places(browser, 75, hoverCard, (screen) => screen.openButton));
	});

	test('the card fades up over 380ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, (screen) => screen.reconnect());
		expect(port).toEqual(reference);
		expect(port).toEqual([animation(380, strong)]);
	});

	test('the backdrop fades in over 180ms and the panel pops in over 240ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, async (screen) => {
			await screen.openButton.press('Enter');
			await expect(screen.viewer).toBeVisible();
		});
		const entrances = (motion: RunningMotion[]) => motion.filter(({ kind }) => kind === 'animation');
		expect(entrances(port)).toEqual(entrances(reference));
		expect(entrances(port)).toEqual([animation(180, 'ease-out'), animation(240, strong)]);
	});

	test('the connecting spinner turns in 1100ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, async () => undefined, { dataset: 'loading' });
		expect(port).toEqual(reference);
		expect(port).toEqual([animation(1100, 'linear')]);
	});

	test('the dot of the badge pulses in 1100ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, async (screen) => {
			await screen.openViewer();
			await screen.teach.click();
			await expect(screen.time).toBeVisible();
		});
		const pulses = (motion: RunningMotion[]) => motion.filter(({ duration }) => duration === 1100);
		expect(pulses(port)).toEqual(pulses(reference));
		expect(pulses(port)).toEqual([animation(1100, 'ease-in-out')]);
	});

	test('the shadow, the layer and the Open button follow the pointer over 150ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, hoverCard);
		expect(port).toEqual(reference);
		expect(port).toEqual(['background-color', 'box-shadow', 'opacity', 'translate'].map(transition));
	});
});
