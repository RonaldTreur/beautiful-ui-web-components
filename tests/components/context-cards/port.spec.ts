// What only the port has: the host contract, the list, stable nodes, cleanup on
// detaching, theming (THEME-01) and an automated accessibility check. They run
// on the catalog page in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiContextCards } from '../../../packages/ui/src/components/context-cards/index.ts';
import { ContextCardsDriver } from '../../drivers/context-cards.ts';
import { animationsDone, framesDrawn, holdAnimationsAt, holdNewMotion } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { type Chunk, demo, tones } from './dataset.ts';
import { cardTexts, chipsWait } from './expected.ts';

const themes = ['light', 'dark'] as const;

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

/** Waits until every chip shows and nothing moves. */
async function settled(cards: ContextCardsDriver): Promise<void> {
	await expect.poll(async () => (await cards.opacities()).every(([, opacity]) => opacity === 1)).toBe(true);
	await animationsDone(cards.page);
}

const texts = async (cards: ContextCardsDriver): Promise<string[]> => (await cards.drawn()).map(({ text }) => text);

const demoTexts = [demo.heading, demo.count, ...demo.chunks.flatMap(cardTexts)];

test.describe('bui-context-cards on the catalog page', () => {
	for (const theme of themes) {
		test(`an automated accessibility check passes in the ${theme} theme, with every tone and with a chip under the pointer`, async ({ page }) => {
			const cards = await ContextCardsDriver.open(page, 'catalog', { theme, dataset: 'tones' });
			await settled(cards);
			expect(await axeViolations(page)).toEqual([]);
			await cards.scope.getByText(tones.chunks[0].source, { exact: true }).hover();
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
		});
	}

	test('the cards are a list named by the heading, which is not a heading element, and nothing in it is a control', async ({ page }) => {
		const cards = await ContextCardsDriver.open(page, 'catalog');
		const list = cards.scope.getByRole('list');
		await expect(list).toHaveAccessibleName(demo.heading);
		await expect(list.getByRole('listitem')).toHaveCount(2);
		await expect(cards.scope.getByRole('heading')).toHaveCount(0);
		for (const role of ['button', 'link', 'img'] as const) {
			await expect(cards.scope.getByRole(role)).toHaveCount(0);
		}

		await cards.element.evaluate((element: BuiContextCards) => {
			element.heading = 'Sources used';
		});
		await expect(list).toHaveAccessibleName('Sources used');
		await cards.element.evaluate((element: BuiContextCards) => {
			element.heading = ' ';
		});
		await expect(list).toHaveAccessibleName('');
		await expect(list).not.toHaveAttribute('aria-labelledby');
		await cards.element.evaluate((element) => element.removeAttribute('heading'));
		await expect(list).toHaveAccessibleName('All chunks');
		expect((await texts(cards))[0]).toBe('All chunks');
	});

	test('the count is the number of chunks, unless the attribute gives a text', async ({ page }) => {
		const cards = await ContextCardsDriver.open(page, 'catalog', { count: 'none' });
		const count = async (): Promise<string> => (await texts(cards))[1];
		expect(await count()).toBe('2');
		await cards.setChunks(tones.chunks);
		expect(await count()).toBe('6');
		await cards.element.evaluate((element) => element.setAttribute('count', '6 of 32'));
		expect(await count()).toBe('6 of 32');
		await cards.setChunks(demo.chunks);
		expect(await count()).toBe('6 of 32');
		await cards.element.evaluate((element) => element.removeAttribute('count'));
		expect(await count()).toBe('2');
		// Without chunks the list goes, and the heading and the count stay.
		await cards.setChunks([]);
		expect(await texts(cards)).toEqual([demo.heading, '0']);
		await expect(cards.scope.getByRole('list')).toHaveCount(0);
		// That is also how an element starts, because there are no default chunks. A blank count is a count.
		await cards.element.evaluate((element) => element.replaceWith(document.createElement('bui-context-cards')));
		expect(await texts(cards)).toEqual(['All chunks', '0']);
		await cards.element.evaluate((element) => element.setAttribute('count', ''));
		expect(await texts(cards)).toEqual(['All chunks']);
	});

	test('a tone colors the badge, and accent is the default', async ({ page }) => {
		const cards = await ContextCardsDriver.open(page, 'catalog', { dataset: 'tones' });
		const tokens = ['--theme-bui-status-danger', '--theme-bui-status-success', '--theme-bui-status-warning', '--theme-bui-accent', '--theme-bui-accent'];
		const expected = await computeIn(page, tokens.map((token) => ({ property: 'background-color', value: themeValue(token, 'light') })));
		const items = cards.scope.getByRole('listitem');
		const colors = await Promise.all(tones.chunks.slice(0, 5).map(({ badge }, index) =>
			items.nth(index).getByText(badge, { exact: true }).evaluate((text) => {
				// The first background behind the text, however many boxes are between them.
				let color = 'rgba(0, 0, 0, 0)';
				for (let box: Element | null = text; box && color === 'rgba(0, 0, 0, 0)'; box = box.parentElement) {
					color = getComputedStyle(box).backgroundColor;
				}
				return color;
			})));
		expect(colors).toEqual(expected);
	});

	test('setChunks() refuses input of the wrong shape and keeps its state', async ({ page }) => {
		const cards = await ContextCardsDriver.open(page, 'catalog');
		const errors = await cards.element.evaluate((element: BuiContextCards, chunk) => {
			const values: unknown[] = [
				undefined,
				null,
				chunk,
				'chunks',
				[null],
				['chunk'],
				// eslint-disable-next-line no-sparse-arrays
				[chunk, , chunk],
				...['title', 'chars', 'body', 'source', 'badge'].flatMap((field) => [[{ ...chunk, [field]: undefined }], [chunk, { ...chunk, [field]: 290 }]]),
				[{ ...chunk, tone: 'blue' }],
				[{ ...chunk, tone: 'bg-red' }],
				[{ ...chunk, tone: '' }],
				[{ ...chunk, tone: null }],
			];
			return values.map((value) => {
				try {
					element.setChunks(value as never);
					return 'no error';
				} catch (error) {
					return error instanceof TypeError ? 'TypeError' : String(error);
				}
			});
		}, demo.chunks[0]);
		expect(errors).toEqual(errors.map(() => 'TypeError'));
		expect(await texts(cards)).toEqual(demoTexts);
	});

	test('the element keeps a copy, so later changes to the host\'s chunks do not show', async ({ page }) => {
		const cards = await ContextCardsDriver.open(page, 'catalog');
		await cards.element.evaluate((element: BuiContextCards, given) => {
			const chunks = given.map((chunk) => ({ ...chunk }));
			element.setChunks(chunks);
			chunks[0].title = 'Changed';
			chunks.pop();
			// Another render, with what the element holds itself.
			const parent = element.parentElement;
			element.remove();
			parent?.append(element);
		}, demo.chunks);
		expect(await texts(cards)).toEqual(demoTexts);
	});

	test('setChunks() and the attributes work before the element connects', async ({ page }) => {
		const cards = await ContextCardsDriver.open(page, 'catalog');
		await cards.element.evaluate((element, chunks) => {
			const next = document.createElement('bui-context-cards');
			next.heading = 'Made by a script';
			next.setChunks(chunks);
			element.replaceWith(next);
		}, tones.chunks.slice(0, 1));
		expect(await texts(cards)).toEqual(['Made by a script', '1', ...cardTexts(tones.chunks[0])]);
	});

	test('chunks are matched by index: a kept card is the same node, does not enter again and keeps a selection', async ({ page }) => {
		const cards = await ContextCardsDriver.open(page, 'catalog');
		await settled(cards);
		const items = cards.scope.getByRole('listitem');
		await mark(items.nth(0), 'first');
		await mark(items.nth(1), 'second');
		await items.nth(0).getByText(demo.chunks[0].body, { exact: true }).evaluate((body) => {
			const { firstChild } = body;
			if (firstChild) {
				getSelection()?.setBaseAndExtent(firstChild, 0, firstChild, 10);
				(window as unknown as { selected: Node }).selected = firstChild;
			}
		});
		await holdNewMotion(cards.scope);

		const changed: Chunk = { ...tones.chunks[3], title: 'Another title' };
		await cards.setChunks([{ ...demo.chunks[0], title: 'New title, same text' }, changed]);
		await expect(items.nth(0)).toHaveAttribute('data-test-mark', 'first');
		await expect(items.nth(1)).toHaveAttribute('data-test-mark', 'second');
		expect(await texts(cards)).toEqual([demo.heading, demo.count, 'New title, same text', ...cardTexts(demo.chunks[0]).slice(1), ...cardTexts(changed)]);
		// The node of the text is the one that was selected, so the selection in it stays.
		const same = await items.nth(0).getByText(demo.chunks[0].body, { exact: true }).evaluate((body) =>
			body.firstChild === (window as unknown as { selected: Node }).selected && body.firstChild.isConnected);
		expect(same).toBe(true);
		const held = (): Promise<number> => cards.element.evaluate((element) =>
			(element.shadowRoot?.getAnimations() ?? []).filter((animation) => window.heldMotion?.has(animation)).length);
		expect(await held()).toBe(0);

		// A longer list adds at the end. A shorter one removes only what is past its end.
		await cards.setChunks([...demo.chunks, tones.chunks[2]]);
		await expect(items).toHaveCount(3);
		expect(await held()).toBe(1);
		await expect(items.nth(1)).toHaveAttribute('data-test-mark', 'second');
		await cards.setChunks(demo.chunks.slice(0, 1));
		await expect(items).toHaveCount(1);
		await expect(items.nth(0)).toHaveAttribute('data-test-mark', 'first');
	});

	test('a chunk added before the chips have shown waits with them', async ({ page }) => {
		const cards = await ContextCardsDriver.openAtStart(page, 'catalog');
		await cards.advance(chipsWait - 100);
		await cards.setChunks([...demo.chunks, tones.chunks[2]]);
		await holdAnimationsAt(cards.scope, 2000);
		const chip = async (): Promise<number | undefined> =>
			(await cards.drawn()).find(({ text }) => text === tones.chunks[2].source)?.opacity;
		expect(await chip()).toBe(0);
		await cards.advance(100);
		await animationsDone(page, { frames: false });
		expect(await chip()).toBe(1);
	});

	test('the element fills the width of its container, up to 380px', async ({ page }) => {
		const wide = await ContextCardsDriver.open(page, 'catalog');
		expect((await wide.element.boundingBox())?.width).toBe(380);
		const narrow = await ContextCardsDriver.open(page, 'catalog', { frame: 'constrained' });
		expect((await narrow.element.boundingBox())?.width).toBe(240);
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await ContextCardsDriver.open(page, 'catalog', { theme });
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), surface: themeValue('--theme-bui-surface-card', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', surface: 'var(--global-bui-color-gray-209)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', surface: 'var(--global-bui-color-green-958)' },
			};
			const controls: string[] = [];
			for (const [name, { text, surface }] of Object.entries(instances)) {
				const container = region(page, name);
				const title = container.getByText(demo.chunks[0].title, { exact: true });
				const [color, background] = await computeIn(page, [{ property: 'color', value: text }, { property: 'background-color', value: surface }]);
				await expect(title, `${name}: text`).toHaveCSS('color', color);
				await expect(container.getByRole('listitem').first(), `${name}: card`).toHaveCSS('background-color', background);
				// The styled host's own font does not reach inside.
				await expect(title).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(title).toHaveCSS('font-size', '13px');
				controls.push(await container.getByRole('button', { name: 'Surrounding control' }).evaluate((element) => {
					const style = getComputedStyle(element);
					return [style.backgroundColor, style.color, style.fontFamily, style.fontStyle].join(' | ');
				}));
			}
			expect(new Set(controls).size).toBe(1);
		});
	}
});

test('detaching leaves no timer, frame, observer or listener, and reconnecting starts one timer', async ({ page }) => {
	await trackPending(page);
	const cards = await ContextCardsDriver.open(page, 'catalog');
	const results = await cards.element.evaluate((element) => {
		// Only the fixture, so what is left is this one's.
		document.querySelectorAll('bui-context-cards').forEach((other) => other !== element && other.remove());
		const parent = element.parentElement;
		const work = [];
		for (let round = 0; round < 2; round++) {
			element.remove();
			work.push(window.pendingWork?.());
			parent?.append(element);
			work.push(window.pendingWork?.());
		}
		element.remove();
		work.push(window.pendingWork?.());
		parent?.append(element);
		return work;
	});
	const none = { timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 };
	expect(results).toEqual([none, { ...none, timeouts: 1 }, none, { ...none, timeouts: 1 }, none]);
	// The timer of the last connection still runs, and shows the chips.
	await settled(cards);
	expect(await pending(page)).toMatchObject({ timeouts: 0 });
});

test('with reduced motion nothing waits or keeps running, a card added later included', async ({ browser }) => {
	const context = await browser.newContext({ reducedMotion: 'reduce' });
	const page = await context.newPage();
	const cards = await ContextCardsDriver.openAtStart(page, 'catalog', { dataset: 'tones' });
	await cards.setChunks([...tones.chunks, demo.chunks[0]]);
	await framesDrawn(page);
	expect(new Set((await cards.opacities()).map(([, opacity]) => opacity))).toEqual(new Set([1]));
	expect(await cards.element.evaluate((element) =>
		(element.shadowRoot?.getAnimations() ?? []).filter((animation) => animation.playState === 'running').length)).toBe(0);
	await context.close();
});
