// Paired AgentAvatar scenarios. Each test runs the same actions against the
// React reference route and the catalog page, in Chromium, Firefox and WebKit,
// and checks the same visible outcome on both. Where the port's approved
// behavior differs from the reference, the test checks each side against its
// own value in expected.ts.

import { type Page, expect, test } from '@playwright/test';
import { AgentAvatarDriver, type FixtureOptions, fixtureUrl, hasWebGL, sides } from '../../drivers/agent-avatar.ts';
import { framesDrawn, holdAnimationsAt, holdNewMotion, runningMotion } from '../../support/animations.ts';
import { avatarStates } from './dataset.ts';
import { trackDrawing } from './drawing.ts';
import { badgeFade, badges, blankNames, demoNames, hop, hopHeights, waits } from './expected.ts';

// Tall enough for the ten rows of `names`, as the port draws only what is in view.
test.use({ viewport: { width: 1280, height: 1500 }, deviceScaleFactor: 1 });

for (const side of sides) {
	const own = side === 'catalog' ? 'port' : 'reference';

	test.describe(`AgentAvatar scenarios on the ${side}`, () => {
		test('refuses an unknown option instead of falling back', async ({ page }) => {
			for (const [option, value] of [['dataset', 'nine'], ['frame', 'tiny'], ['state', 'asleep'], ['salt', '99']]) {
				await page.goto(fixtureUrl(side).replace(new RegExp(`${option}=\\w+`), `${option}=${value}`));
				await expect(page.getByRole('alert')).toContainText(`Unknown ${option} "${value}"`);
			}
		});

		test('AVATAR-01 · the accessible name of each avatar', async ({ page }) => {
			const demo = await AgentAvatarDriver.open(page, side, { state: 'waiting' });
			for (const [index, name] of demoNames[own].entries()) {
				await expect(demo.avatar(index)).toHaveAccessibleName(name);
			}
			const blank = await AgentAvatarDriver.open(page, side, { dataset: 'blank' });
			for (const [index, name] of blankNames[own].entries()) {
				await expect(blank.avatar(index)).toHaveAccessibleName(name);
			}
		});

		test('AVATAR-02 · each avatar has its size, and in each state its badge and its hop', async ({ page }) => {
			// The clock stands still, so the page does not draw the swirl meanwhile.
			const face = await AgentAvatarDriver.openAtStart(page, side);
			for (const state of avatarStates) {
				await face.setState(state);
				for (const [index, { size, state: shown }] of face.shown.entries()) {
					await expect.poll(async () => (await face.badge(index)).opacity).toBe(waits[shown] ? '1' : '0');
					const box = await face.avatar(index).boundingBox();
					expect([box?.width, box?.height]).toEqual([size, size]);
					const badge = await face.badge(index);
					const { x, y, size: badgeSize, ring } = badges[size];
					// Engines lay a box out on fractions of a pixel of their own.
					expect(Math.abs(badge.x - x), 'badge x').toBeLessThan(0.05);
					expect(Math.abs(badge.y - y), 'badge y').toBeLessThan(0.05);
					expect(badge).toMatchObject({ width: badgeSize, height: badgeSize, ring });
				}
				const running = (await runningMotion(face.scope)).filter(({ kind }) => kind === 'animation');
				expect(running, state).toEqual(face.shown.filter(({ state }) => waits[state]).map(() => hop));
			}
		});

		test('AVATAR-03 · the hop lifts the marble by 4% of its size at a quarter of the way, and the badge stays', async ({ page }) => {
			const face = await AgentAvatarDriver.openAtStart(page, side, { state: 'waiting' });
			const top = (): Promise<number> => face.avatar(2).evaluate((avatar) =>
				(avatar.querySelector('canvas')?.getBoundingClientRect().top ?? 0) - avatar.getBoundingClientRect().top);
			const { y } = await face.badge(2);
			for (const { at, height } of hopHeights) {
				await holdAnimationsAt(face.scope, at);
				expect(await top(), `${at}ms`).toBeCloseTo(-104 * height, 1);
				expect((await face.badge(2)).y).toBe(y);
			}
		});

		test('AVATAR-04 · the badge fades over 200ms', async ({ page }) => {
			const face = await AgentAvatarDriver.open(page, side);
			// The styles of the first frame are what the badge fades from.
			await framesDrawn(page);
			for (const state of ['waiting', 'idle'] as const) {
				await holdNewMotion(face.scope);
				await face.setState(state);
				await expect.poll(async () => (await runningMotion(face.scope)).filter(({ kind }) => kind !== 'animation'), state)
					.toEqual([badgeFade, badgeFade, badgeFade]);
				await face.scope.evaluate((scope) => {
					const roots = [scope, ...[...scope.querySelectorAll('*')].flatMap(({ shadowRoot }) => shadowRoot ?? [])];
					roots.flatMap((root) => root instanceof ShadowRoot ? root.getAnimations() : root.getAnimations({ subtree: true }))
						.filter((animation) => animation instanceof CSSTransition)
						.forEach((animation) => animation.finish());
				});
			}
		});

		test('AVATAR-05 · the same name and salt give the same marble, another salt another one', async ({ page }) => {
			test.skip(!await hasWebGL(page), 'This browser gives no WebGL context.');
			await page.emulateMedia({ reducedMotion: 'reduce' });
			// Upstream learns of reduced motion after its first render. While the clock runs, its first marbles can move before that.
			const face = await AgentAvatarDriver.openAtStart(page, side);
			await face.advance(1);
			const first = await face.bitmaps();
			expect(first.every(({ drawn }) => drawn)).toBe(true);
			await face.setSalt(7);
			await face.advance(1);
			const salted = await face.bitmaps();
			expect(salted.every(({ drawn }) => drawn)).toBe(true);
			expect(salted[2].data).not.toBe(first[2].data);
			// The roster has its own salt.
			expect(salted[4].data).toBe(first[4].data);
			await face.setSalt(0);
			await face.advance(1);
			expect((await face.bitmap(2)).data).toBe(first[2].data);

			// Names that show nothing have the marble of "agent".
			const blank = await AgentAvatarDriver.openAtStart(page, side, { dataset: 'blank' });
			await blank.advance(1);
			const [empty, spaces, agent] = await blank.bitmaps();
			expect(agent.drawn).toBe(true);
			expect(empty.data).toBe(agent.data);
			expect(spaces.data).toBe(agent.data);
		});

		test('AVATAR-06 · with reduced motion, turned on while the page is open, nothing moves, and the badge shows at once', async ({ page }) => {
			const face = await AgentAvatarDriver.open(page, side, { state: 'waiting' });
			expect((await runningMotion(face.scope)).length).toBeGreaterThan(0);
			await page.emulateMedia({ reducedMotion: 'reduce' });
			await expect.poll(() => runningMotion(face.scope)).toEqual([]);
			// With reduced motion upstream's transitions last 0.01ms. One still counts as
			// running, at its first value, in the frame that starts it.
			const moving = async (): Promise<unknown[]> => (await runningMotion(face.scope)).filter(({ duration }) => duration > 0.01);
			await face.setState('idle');
			await framesDrawn(page);
			expect(await moving()).toEqual([]);
			await expect.poll(async () => (await face.badge(0)).opacity).toBe('0');
			await face.setState('waiting');
			await framesDrawn(page);
			expect(await moving()).toEqual([]);
			await expect.poll(async () => (await face.badge(0)).opacity).toBe('1');
			if (await hasWebGL(page)) {
				await face.allDrawn();
				const before = await face.bitmaps();
				await framesDrawn(page);
				await framesDrawn(page);
				expect(await face.bitmaps()).toEqual(before);
			}
		});

		for (const [failure, options] of Object.entries({ 'no context': { webgl: false }, 'a shader that does not build': { shaders: false } })) {
			test(`AVATAR-10 · with ${failure} the gradient stays, and a new salt does not try again`, async ({ page }) => {
				test.skip(options.shaders === false && !await hasWebGL(page), 'This browser gives no WebGL context.');
				await trackDrawing(page, options);
				const face = await AgentAvatarDriver.open(page, side);
				const expectGradients = async (): Promise<void> => {
					await framesDrawn(page);
					await framesDrawn(page);
					expect((await face.bitmaps()).some(({ drawn }) => drawn)).toBe(false);
					expect(await face.gradients()).toEqual(face.shown.map(() => true));
					expect(await page.evaluate(() => window.drawing?.attempts)).toBe(1);
				};
				await expect.poll(() => page.evaluate(() => window.drawing?.attempts)).toBe(1);
				await expectGradients();
				await face.setSalt(7);
				await expectGradients();
			});
		}

		test('AVATAR-11 · an avatar out of view is not drawn while another is, and draws again when it is back', async ({ page }) => {
			test.skip(!await hasWebGL(page), 'This browser gives no WebGL context.');
			await trackDrawing(page);
			const face = await AgentAvatarDriver.open(page, side);
			await face.allDrawn();
			const copies = (index: number): Promise<number> => face.avatar(index).locator('canvas')
				.evaluate((canvas: HTMLCanvasElement) => window.drawing?.copies.get(canvas) ?? 0);
			await face.moveAway(0, true);
			await framesDrawn(page);
			await framesDrawn(page);
			const [away, other] = [await copies(0), await copies(1)];
			await expect.poll(() => copies(1)).toBeGreaterThan(other + 5);
			expect(await copies(0)).toBe(away);
			await face.moveAway(0, false);
			await expect.poll(() => copies(0)).toBeGreaterThan(away + 1);
			expect(await page.evaluate(() => window.drawing?.contexts.length)).toBe(1);
		});

		test.describe('on a dense screen', () => {
			test.use({ deviceScaleFactor: 3 });

			test('AVATAR-09 · the bitmap has two pixels for each CSS pixel, not three', async ({ page }) => {
				const face = await AgentAvatarDriver.open(page, side);
				expect((await face.bitmaps()).map(({ width }) => width)).toEqual(face.shown.map(({ size }) => size * 2));
			});
		});
	});
}

test.describe('AgentAvatar marbles', () => {
	/** Draws the same frames on both sides and compares every canvas, pixel by pixel. */
	async function expectSameMarbles(page: Page, options: FixtureOptions, act?: (face: AgentAvatarDriver) => Promise<void>): Promise<void> {
		const drawn: string[][] = [];
		for (const side of sides) {
			const face = await AgentAvatarDriver.openAtStart(side === 'reference' ? page : await page.context().newPage(), side, options);
			await face.advance(1);
			const first = await face.bitmaps();
			await face.advance(10);
			await act?.(face);
			const bitmaps = await face.bitmaps();
			expect(bitmaps.map(({ width, height }) => [width, height]), side).toEqual(face.shown.map(({ size }) => [size, size]));
			expect(bitmaps.every((bitmap) => bitmap.drawn), side).toBe(true);
			drawn.push([...first, ...bitmaps].map(({ data }) => data));
		}
		expect(drawn[1].map((data, index) => data === drawn[0][index])).toEqual(drawn[0].map(() => true));
	}

	test.beforeEach(async ({ page }) => {
		test.skip(!await hasWebGL(page), 'This browser gives no WebGL context.');
	});

	for (const salt of ['0', '7'] as const) {
		for (const state of ['idle', 'working'] as const) {
			test(`AVATAR-07 · ${state}, salt ${salt}: every name at every size has the reference's marble, at the start and ten frames on`, async ({ page }) => {
				await expectSameMarbles(page, { dataset: 'names', state, salt });
			});
		}

		test(`AVATAR-07 · at rest with reduced motion, salt ${salt}: every name at every size has the reference's marble`, async ({ page }) => {
			await page.emulateMedia({ reducedMotion: 'reduce' });
			page.context().on('page', (opened) => void opened.emulateMedia({ reducedMotion: 'reduce' }));
			await expectSameMarbles(page, { dataset: 'names', salt });
		});
	}

	test('AVATAR-08 · a change of state changes the speed, and the swirl goes on from where it is', async ({ page }) => {
		await expectSameMarbles(page, { dataset: 'demo' }, async (face) => {
			await face.setState('working');
			await face.advance(10);
			await face.setState('waiting');
			await face.advance(10);
		});
	});
});
