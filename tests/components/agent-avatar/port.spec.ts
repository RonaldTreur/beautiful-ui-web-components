// Checks of <bui-agent-avatar> that have no counterpart on the reference: its
// own host API, how it shares and lets go of the WebGL context, what it shows
// without one, accessibility and theming. They run on the catalog page in
// Chromium, Firefox and WebKit. docs/decisions/0035-agent-avatar.md records
// each difference from upstream that they pin.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiAgentAvatar } from '../../../packages/ui/src/components/agent-avatar/index.ts';
import { AgentAvatarDriver, bitmapOf, hasWebGL } from '../../drivers/agent-avatar.ts';
import { framesDrawn, runningMotion } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { trackDrawing } from './drawing.ts';
import { hop } from './expected.ts';

const themes = ['light', 'dark'] as const;

type Drawing = NonNullable<Window['drawing']>;

/** Reads from the page's record. */
function read<Value>(page: Page, value: (drawing: Drawing) => Value): Promise<Value> {
	return page.evaluate(`(${value.toString()})(window.drawing)`);
}

/** Leaves these avatars alone on the page: a stage of `count`, 48px each. */
async function stage(page: Page, count: number): Promise<Locator> {
	await AgentAvatarDriver.open(page, 'catalog');
	await page.evaluate((count) => {
		const main = document.querySelector('main');
		main?.replaceChildren(...Array.from({ length: count }, (_, index) => {
			const element = document.createElement('bui-agent-avatar');
			element.name = `Agent ${index}`;
			element.size = 48;
			return element;
		}));
	}, count);
	return page.locator('main bui-agent-avatar');
}

const image = (element: Locator): Locator => element.getByRole('img');

async function expectDrawn(element: Locator, drawn: boolean): Promise<void> {
	await expect.poll(async () => (await bitmapOf(image(element))).drawn).toBe(drawn);
}

/** How often each avatar was copied to its canvas, in document order. */
function copies(elements: Locator): Promise<number[]> {
	return elements.evaluateAll((elements) => elements.map((element) => {
		const canvas = element.shadowRoot?.querySelector('canvas');
		return canvas ? window.drawing?.copies.get(canvas) ?? 0 : -1;
	}));
}

/** Waits until nothing asks for a frame any more. */
async function expectNoFrames(page: Page): Promise<void> {
	await expect.poll(() => read(page, ({ waiting }) => waiting)).toBe(0);
	const before = await read(page, ({ frames }) => frames);
	await framesDrawn(page);
	await framesDrawn(page);
	expect(await read(page, ({ frames, waiting }) => ({ frames, waiting }))).toEqual({ frames: before, waiting: 0 });
}

test.describe('bui-agent-avatar host API', () => {
	test('input it does not know counts as the default, and removing an attribute reverts', async ({ page }) => {
		const elements = await stage(page, 1);
		const result = await elements.first().evaluate((element: BuiAgentAvatar) => {
			const box = element.shadowRoot?.querySelector<HTMLElement>('[role="img"]');
			// The gradient's colors and the start of the shadow depend on the salt.
			const marble = (): string => box?.getAttribute('style') ?? '';
			element.name = 'Flavor Lab';
			const plain = marble();
			element.setAttribute('salt', '2');
			const salted = marble();
			const salts = ['-1', '1.5', '2px', 'two', '', 'Infinity'].map((value) => {
				element.setAttribute('salt', value);
				return marble() === plain;
			});
			element.setAttribute('salt', '2');
			element.removeAttribute('salt');
			const reverted = marble() === plain;
			const width = (): number => element.getBoundingClientRect().width;
			const sizes = ['28', '30.5', '0', '-5', '12px', 'big', '', 'Infinity'].map((value) => {
				element.setAttribute('size', value);
				return width();
			});
			element.removeAttribute('size');
			element.setAttribute('state', 'asleep');
			return { differs: salted !== plain, salts, reverted, sizes, size: width(), name: box?.getAttribute('aria-label') };
		});
		expect(result).toEqual({
			differs: true,
			salts: [true, true, true, true, true, true],
			reverted: true,
			sizes: [28, 30.5, 44, 44, 44, 44, 44, 44],
			size: 44,
			name: 'Flavor Lab\'s avatar',
		});
	});

	test('the size follows the root font size, with the badge and its ring', async ({ page }) => {
		const face = await AgentAvatarDriver.open(page, 'catalog', { state: 'waiting' });
		await page.evaluate(() => document.documentElement.style.setProperty('font-size', '32px'));
		expect((await face.avatar(1).boundingBox())?.width).toBe(88);
		expect(await face.badge(1)).toMatchObject({ width: 14, height: 14, ring: '4px' });
	});

	test('below 28px the ring of the badge is 1.5px', async ({ page }) => {
		const face = await AgentAvatarDriver.open(page, 'catalog', { state: 'waiting' });
		await face.elements.first().evaluate((element: BuiAgentAvatar) => {
			element.size = 27;
		});
		expect(await face.badge(0)).toMatchObject({ width: 6, height: 6, ring: '1.5px' });
	});

	test('setLabels replaces the accessible names, reverts what is left out, refuses input of the wrong shape and works before connection', async ({ page }) => {
		const elements = await stage(page, 1);
		const element = elements.first();
		const set = (labels: Parameters<BuiAgentAvatar['setLabels']>[0]): Promise<void> =>
			element.evaluate((element: BuiAgentAvatar, labels) => element.setLabels(labels), labels);
		const change = (values: Partial<Pick<BuiAgentAvatar, 'name' | 'state'>>): Promise<void> =>
			element.evaluate((element: BuiAgentAvatar, values) => void Object.assign(element, values), values);

		await set({ idle: 'Portrait of {name}', working: '{name} works for {name}', blankName: 'Nobody' });
		// Replaced as text: "$&" is no pattern.
		await change({ name: 'A $& B' });
		await expect(image(element)).toHaveAccessibleName('Portrait of A $& B');
		await change({ state: 'working' });
		await expect(image(element)).toHaveAccessibleName('A $& B works for A $& B');
		await change({ state: 'waiting' });
		await expect(image(element)).toHaveAccessibleName('A $& B\'s avatar, waiting for you');
		await change({ name: ' \u200b ' });
		await expect(image(element)).toHaveAccessibleName('Nobody\'s avatar, waiting for you');

		const refused = await element.evaluate((element: BuiAgentAvatar) => [null, 'text', ['a'], { title: 'a' }, { idle: 3 }, { idle: ' \u200b ' }].map((input) => {
			try {
				element.setLabels(input as never);
				return 'accepted';
			} catch (error) {
				return error instanceof TypeError ? 'TypeError' : 'other';
			}
		}));
		expect(refused).toEqual(Array.from({ length: 6 }, () => 'TypeError'));
		await expect(image(element)).toHaveAccessibleName('Nobody\'s avatar, waiting for you');
		await set({});
		await expect(image(element)).toHaveAccessibleName('Agent\'s avatar, waiting for you');

		await page.evaluate(() => {
			const early = document.createElement('bui-agent-avatar');
			early.setLabels({ idle: 'Early {name}' });
			early.name = 'Bird';
			document.querySelector('main')?.append(early);
		});
		await expect(page.getByRole('img', { name: 'Early Bird' })).toBeVisible();
	});

	test('a change of state keeps the nodes and the swirl; a new name, salt or size keeps the nodes', async ({ page }) => {
		const face = await AgentAvatarDriver.openAtStart(page, 'catalog');
		const webgl = await hasWebGL(page);
		await face.advance(10);
		const canvas = face.avatar(2).locator('canvas');
		await mark(canvas, 'canvas');
		await mark(face.avatar(2), 'image');
		const before = await face.bitmap(2);
		for (const state of ['working', 'waiting', 'idle'] as const) {
			await face.setState(state);
			// Not cleared: the frame it had still shows.
			expect((await face.bitmap(2)).data).toBe(before.data);
		}
		const element = face.elements.nth(2);
		for (const [attribute, value] of [['name', 'Books'], ['salt', '3'], ['size', '64']]) {
			await element.evaluate((element, [attribute, value]) => element.setAttribute(attribute, value), [attribute, value]);
			await face.advance(1);
			expect((await face.bitmap(2)).drawn).toBe(webgl);
		}
		expect((await face.bitmap(2)).width).toBe(64 * Math.min(2, await page.evaluate(() => window.devicePixelRatio)));
		await expect(canvas).toHaveAttribute('data-test-mark', 'canvas');
		await expect(face.avatar(2)).toHaveAttribute('data-test-mark', 'image');
	});
});

test.describe('bui-agent-avatar drawing', () => {
	test.beforeEach(async ({ page }) => {
		test.skip(!await hasWebGL(page), 'This browser gives no WebGL context.');
		await trackDrawing(page);
	});

	test('twenty avatars all draw with one context, and a context the page made first stays alive', async ({ page }) => {
		await page.addInitScript(() => {
			(window as unknown as { own: unknown }).own = document.createElement('canvas').getContext('webgl');
		});
		// Each is drawn once, which twenty at a time in software cannot keep up with otherwise.
		await page.emulateMedia({ reducedMotion: 'reduce' });
		const elements = await stage(page, 20);
		for (const element of await elements.all()) {
			await expectDrawn(element, true);
		}
		expect(await read(page, ({ contexts }) => contexts.length)).toBe(2);
		expect(await read(page, ({ contexts }) => contexts.map((context) => context.isContextLost()))).toEqual([false, false]);
	});

	test('an avatar out of view, hidden or removed is not drawn; shown again, it draws', async ({ page }) => {
		const elements = await stage(page, 3);
		for (const element of await elements.all()) {
			await expectDrawn(element, true);
		}
		const [, second] = await elements.all();
		const ways: Record<string, [() => Promise<unknown>, () => Promise<unknown>]> = {
			'out of view': [
				// Its place on the line stays, so the others stay in view.
				() => second.evaluate((element: HTMLElement) => element.style.cssText = 'position: relative; top: 5000px'),
				() => second.evaluate((element: HTMLElement) => element.style.cssText = ''),
			],
			'hidden': [
				() => second.evaluate((element: HTMLElement) => element.toggleAttribute('hidden', true)),
				() => second.evaluate((element: HTMLElement) => element.toggleAttribute('hidden', false)),
			],
			'removed': [
				() => second.evaluate((element) => {
					(window as unknown as { removed: Element }).removed = element;
					element.replaceWith(document.createElement('i'));
				}),
				() => page.evaluate(() => document.querySelector('main > i')?.replaceWith((window as unknown as { removed: Element }).removed)),
			],
		};
		const canvas = await second.locator('canvas').evaluateHandle((canvas: HTMLCanvasElement) => canvas);
		const count = (): Promise<number> => canvas.evaluate((canvas) => window.drawing?.copies.get(canvas) ?? 0);
		for (const [way, [hide, show]] of Object.entries(ways)) {
			await hide();
			await framesDrawn(page);
			const [others] = await copies(elements);
			const before = await count();
			await expect.poll(async () => (await copies(elements))[0], way).toBeGreaterThan(others + 5);
			expect(await count(), way).toBe(before);
			await show();
			await expect.poll(count, way).toBeGreaterThan(before + 1);
		}
		expect(await read(page, ({ contexts }) => contexts.length)).toBe(1);
	});

	test('an avatar that starts out of view is not drawn, and makes no context', async ({ page }) => {
		const elements = await stage(page, 0);
		await expect.poll(() => read(page, ({ contexts }) => contexts.every((context) => context.isContextLost()))).toBe(true);
		const contexts = await read(page, (drawing) => drawing.contexts.length);
		await page.evaluate(() => {
			const element = document.createElement('bui-agent-avatar');
			element.style.marginTop = '5000px';
			document.querySelector('main')?.append(element);
		});
		await expectNoFrames(page);
		expect(await copies(elements)).toEqual([0]);
		expect(await read(page, (drawing) => drawing.contexts.length)).toBe(contexts);
		await elements.first().scrollIntoViewIfNeeded();
		await expectDrawn(elements.first(), true);
	});

	test('with every avatar removed, no frame is asked for and the context is released; back again, they draw', async ({ page }) => {
		const elements = await stage(page, 2);
		await expectDrawn(elements.first(), true);
		await page.evaluate(() => {
			const main = document.querySelector('main');
			(window as unknown as { kept: Element[] }).kept = [...main?.children ?? []];
			main?.replaceChildren();
		});
		await expectNoFrames(page);
		expect(await read(page, ({ contexts, watched, mediaListeners }) => ({
			alive: contexts.filter((context) => !context.isContextLost()).length, watched, mediaListeners,
		}))).toEqual({ alive: 0, watched: 0, mediaListeners: 0 });

		await page.evaluate(() => document.querySelector('main')?.append(...(window as unknown as { kept: Element[] }).kept));
		const [before] = await copies(elements);
		await expect.poll(async () => (await copies(elements))[0]).toBeGreaterThan(before + 1);
		expect(await read(page, ({ contexts }) => contexts.filter((context) => !context.isContextLost()).length)).toBe(1);
	});

	test('an avatar that is moved in the document keeps the context and its picture', async ({ page }) => {
		const elements = await stage(page, 1);
		await expectDrawn(elements.first(), true);
		const drawn = await elements.first().evaluate((element) => {
			document.querySelector('main')?.append(document.createElement('p'));
			document.querySelector('main > p')?.append(element);
			const canvas = element.shadowRoot?.querySelector('canvas');
			return canvas?.getContext('2d')?.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3];
		});
		expect(drawn).toBe(255);
		const [before] = await copies(elements);
		await expect.poll(async () => (await copies(elements))[0]).toBeGreaterThan(before + 1);
		expect(await read(page, ({ contexts }) => contexts.map((context) => context.isContextLost()))).toEqual([false]);
	});

	test('with reduced motion each marble is drawn once and no frame is asked for, until something changes', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		const elements = await stage(page, 2);
		await expectDrawn(elements.nth(1), true);
		await expectNoFrames(page);
		expect(await copies(elements)).toEqual([1, 1]);
		await elements.first().evaluate((element: BuiAgentAvatar) => {
			element.state = 'working';
		});
		await expectNoFrames(page);
		expect(await copies(elements)).toEqual([1, 1]);
		await elements.first().evaluate((element: BuiAgentAvatar) => {
			element.salt = 5;
		});
		await expect.poll(() => copies(elements)).toEqual([2, 1]);
		await expectNoFrames(page);

		// The preference is followed while the page is open.
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await expect.poll(async () => (await copies(elements))[1]).toBeGreaterThan(3);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await expectNoFrames(page);
	});

	test('a lost context shows the gradient, and a restored one the marble again', async ({ page }) => {
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		const elements = await stage(page, 2);
		await expectDrawn(elements.nth(1), true);
		await page.evaluate(() => window.drawing?.lose());
		for (const element of await elements.all()) {
			await expectDrawn(element, false);
		}
		await expectNoFrames(page);
		// Moved while the context is lost: it still shows the gradient.
		await elements.first().evaluate((element) => element.parentElement?.append(element));
		await expectDrawn(elements.nth(1), false);

		await page.evaluate(() => window.drawing?.restore());
		for (const element of await elements.all()) {
			await expectDrawn(element, true);
		}
		expect(await read(page, ({ contexts }) => contexts.length)).toBe(1);
		expect(errors).toEqual([]);
	});
});

test.describe('bui-agent-avatar without WebGL', () => {
	test('a shader that does not build leaves the gradient, for the life of the page, and holds no context', async ({ page }) => {
		test.skip(!await hasWebGL(page), 'This browser gives no WebGL context.');
		const errors: string[] = [];
		page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
		page.on('pageerror', (error) => errors.push(error.message));
		await trackDrawing(page, { shaders: false });
		const elements = await stage(page, 2);
		await expectNoFrames(page);
		await page.evaluate(() => document.querySelector('main')?.append(document.createElement('bui-agent-avatar')));
		await expectNoFrames(page);
		await expectDrawn(elements.nth(2), false);
		expect(await read(page, ({ contexts }) => contexts.map((context) => context.isContextLost()))).toEqual([true]);
		expect(errors).toEqual([]);
	});

	test('the gradient, the shadow, the hop, the badge and the accessible name are there, and no error is logged', async ({ page }) => {
		const errors: string[] = [];
		page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
		page.on('pageerror', (error) => errors.push(error.message));
		await trackDrawing(page, { webgl: false });
		const face = await AgentAvatarDriver.open(page, 'catalog', { state: 'waiting' });
		await expectNoFrames(page);
		expect((await face.bitmaps()).some(({ drawn }) => drawn)).toBe(false);
		await expect(face.avatar(0)).toHaveAccessibleName('Scoop Ops\'s avatar, waiting for you');
		await expect.poll(async () => (await face.badge(0)).opacity).toBe('1');
		// Three with the fixture's state, and one of the roster.
		expect(await runningMotion(face.scope)).toEqual([hop, hop, hop, hop]);
		// Pistachio, by upstream's arithmetic: the glass, the first ball and the shadow.
		const backgrounds = await face.avatar(0).evaluate((avatar) =>
			[...avatar.querySelectorAll('*')].map((element) => getComputedStyle(element).backgroundImage).filter((value) => value !== 'none'));
		const expected = await computeIn(page, [
			'radial-gradient(closest-side, oklch(0.7 0.15 145 / 0.4), transparent)',
			'radial-gradient(circle at 40% 35%, oklch(0.99 0.045 145), oklch(0.82 0.15 145))',
		].map((value) => ({ property: 'background-image', value })));
		expect(backgrounds).toEqual(expected);
		expect(errors).toEqual([]);
	});
});

test.describe('bui-agent-avatar on detaching', () => {
	test('nothing is left behind, and reconnecting asks for one frame at a time', async ({ page }) => {
		await trackPending(page);
		await trackDrawing(page);
		const elements = await stage(page, 1);
		await framesDrawn(page);
		const counts = async () => ({ ...await pending(page), ...await read(page, ({ watched, mediaListeners }) => ({ watched, mediaListeners })) });
		const nothing = { timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0, watched: 0, mediaListeners: 0 };
		await page.evaluate(() => {
			const main = document.querySelector('main');
			const element = main?.firstElementChild;
			(window as unknown as { kept?: Element | null }).kept = element;
			element?.remove();
		});
		await expect.poll(counts).toEqual(nothing);
		await page.evaluate(() => {
			const main = document.querySelector('main');
			const { kept } = window as unknown as { kept: Element };
			main?.append(kept);
			kept.remove();
			main?.append(kept);
		});
		await framesDrawn(page);
		const { frames, ...rest } = await counts();
		expect(frames).toBeLessThanOrEqual(1);
		expect(rest).toEqual({ timeouts: 0, intervals: 0, observed: 0, listeners: 0, watched: 1, mediaListeners: 1 });
		await elements.first().evaluate((element) => element.remove());
		await expect.poll(counts).toEqual(nothing);
	});
});

test.describe('bui-agent-avatar on the catalog page', () => {
	for (const theme of themes) {
		test(`an automated accessibility check passes in the ${theme} theme`, async ({ page }) => {
			for (const dataset of ['demo', 'blank'] as const) {
				await AgentAvatarDriver.open(page, 'catalog', { theme, dataset, state: 'waiting' });
				expect(await axeViolations(page), dataset).toEqual([]);
			}
		});

		test(`THEME-01 · three instances in a styled host each use their own ring in the ${theme} theme`, async ({ page }) => {
			await AgentAvatarDriver.open(page, 'catalog', { theme });
			const rings = {
				'Unthemed': themeValue('--theme-bui-surface-card', theme),
				'Container override': 'var(--global-bui-color-gray-209)',
				'Instance override': 'var(--global-bui-color-green-958)',
			};
			for (const [name, color] of Object.entries(rings)) {
				const avatar = page.getByRole('region', { name, exact: true }).getByRole('img');
				const [shadow, fill] = await computeIn(page, [
					{ property: 'box-shadow', value: `0 0 0 0.125rem ${color}` },
					{ property: 'background-color', value: themeValue('--theme-bui-status-warning', theme) },
				]);
				const badge = await avatar.evaluate((avatar) => [...avatar.querySelectorAll('*')].map((element) => getComputedStyle(element))
					.filter(({ boxShadow }) => boxShadow !== 'none').map(({ boxShadow, backgroundColor }) => [boxShadow, backgroundColor]));
				expect(badge, name).toEqual([[shadow, fill]]);
			}
		});
	}

	test('the roster has its names as text and hides its avatars from assistive technology', async ({ page }) => {
		await AgentAvatarDriver.open(page, 'catalog');
		const list = page.getByRole('list', { name: 'Roster' });
		await expect(list.getByRole('listitem')).toHaveText(['Scoop Ops · Idle', 'Flavor Lab · Idle', 'Books · Waiting for you', 'Freezer Watch · Working', 'Weekend Planner · Idle']);
		await expect(list.locator('bui-agent-avatar')).toHaveCount(5);
		await expect(list.getByRole('img')).toHaveCount(0);
	});

	test('the page controls set the state and the salt, and the avatars take no focus', async ({ page }) => {
		await AgentAvatarDriver.open(page, 'catalog');
		await page.getByRole('combobox', { name: 'State' }).selectOption('working');
		await expect(page).toHaveURL(/state=working/);
		await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		const fixture = page.getByRole('region', { name: 'AgentAvatar fixture' });
		await expect(fixture.getByRole('img').first()).toHaveAccessibleName('Scoop Ops\'s avatar, working');
		await page.getByRole('combobox', { name: 'Salt' }).selectOption('7');
		await expect(page).toHaveURL(/salt=7/);
		await expect(fixture.locator('bui-agent-avatar').first()).toHaveAttribute('salt', '7');
		expect(await page.locator('bui-agent-avatar').evaluateAll((elements) => elements.every((element) => {
			(element as HTMLElement).focus();
			return document.activeElement !== element;
		}))).toBe(true);
	});
});
