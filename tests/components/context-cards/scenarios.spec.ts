// Paired ContextCards scenarios. Each test runs the same actions against the
// React reference route and the catalog page, in Chromium, Firefox and WebKit,
// and checks the same visible outcome on both. Where the port's approved
// behavior differs from the reference, the test checks each side against its
// own value in expected.ts, so a change on either side is noticed.

import { type Browser, type Page, expect, test } from '@playwright/test';
import { ContextCardsDriver, type DrawnText, type Side, fixtureUrl, sides } from '../../drivers/context-cards.ts';
import { animationsDone, framesDrawn, holdAnimationsAt, holdNewMotion } from '../../support/animations.ts';
import { contextCardsDatasets, contextCardsDatasetNames, demo, tones } from './dataset.ts';
import {
	cardStagger,
	cardTexts,
	chipStagger,
	chipsWait,
	defaultCount,
	entersAgainWithNewTitle,
	reducedChipOpacity,
	repeated,
} from './expected.ts';

const added = tones.chunks[2];

/** The opacity of every text that is exactly `text`. */
function opacityOf(drawn: DrawnText[], text: string): number[] {
	return drawn.filter((item) => item.text === text).map(({ opacity }) => opacity);
}

for (const side of sides) {
	const own = side === 'catalog' ? 'port' : 'reference';

	test.describe(`ContextCards scenarios on the ${side}`, () => {
		test('refuses an unknown dataset, frame or count instead of falling back', async ({ page }) => {
			for (const [option, value] of [['dataset', 'nine'], ['frame', 'tiny'], ['count', 'some']]) {
				await page.goto(fixtureUrl(side).replace(new RegExp(`${option}=[a-z]+`), `${option}=${value}`));
				await expect(page.getByRole('alert')).toContainText(`Unknown ${option} "${value}"`);
			}
		});

		for (const dataset of contextCardsDatasetNames) {
			test(`CARD-01 · ${dataset}: the heading, the count and every text of every card, in order and literally`, async ({ page }) => {
				const cards = await ContextCardsDriver.open(page, side, { dataset });
				const { heading, count, chunks } = contextCardsDatasets[dataset];
				expect((await cards.drawn()).map(({ text }) => text)).toEqual([heading, count, ...chunks.flatMap(cardTexts)]);
				expect(await page.evaluate(() => document.body.dataset.injected)).toBeUndefined();
			});
		}

		test('CARD-02 · the source chips are hidden for 700ms and then show', async ({ page }) => {
			const cards = await ContextCardsDriver.openAtStart(page, side);
			await cards.advance(chipsWait - 1);
			await animationsDone(page, { frames: false });
			const chipTexts = demo.chunks.flatMap(({ badge, source }) => [badge, source]);
			for (const [text, opacity] of await cards.opacities()) {
				expect(opacity, text).toBe(chipTexts.includes(text) ? 0 : 1);
			}
			await cards.advance(1);
			await animationsDone(page, { frames: false });
			for (const [text, opacity] of await cards.opacities()) {
				expect(opacity, text).toBe(1);
			}
		});

		test('CARD-03 · put back in the page, the entrance and the 700ms start again', async ({ page }) => {
			const cards = await ContextCardsDriver.openAtStart(page, side);
			await cards.advance(chipsWait);
			await animationsDone(page, { frames: false });
			await cards.reconnect();
			await holdAnimationsAt(cards.scope, 0);
			let drawn = await cards.drawn();
			expect(new Set(drawn.map(({ opacity }) => opacity))).toEqual(new Set([0]));
			await holdAnimationsAt(cards.scope, 2000);
			await cards.advance(chipsWait - 1);
			drawn = await cards.drawn();
			expect(opacityOf(drawn, demo.chunks[0].title)).toEqual([1]);
			expect(opacityOf(drawn, demo.chunks[0].source)).toEqual([0]);
			await cards.advance(1);
			await animationsDone(page, { frames: false });
			expect(opacityOf(await cards.drawn(), demo.chunks[0].source)).toEqual([1]);
		});

		test('CARD-04 · a chunk added after the chips have shown rises in with its chip showing, and the cards before it stay', async ({ page }) => {
			const cards = await ContextCardsDriver.openAtStart(page, side);
			await cards.advance(chipsWait);
			await animationsDone(page, { frames: false });
			await holdNewMotion(cards.scope);
			await cards.setChunks([...demo.chunks, added]);
			// One new animation: the card's, 100ms later for each card before it. Nothing moves the chip.
			const motion = await newMotion(cards);
			expect(motion).toEqual([{ kind: 'animation', delay: 2 * cardStagger, duration: 400 }]);
			const drawn = await cards.drawn();
			expect(opacityOf(drawn, demo.chunks[0].title)).toEqual([1]);
			expect(opacityOf(drawn, demo.chunks[1].source)).toEqual([1]);
			expect(opacityOf(drawn, added.source)).toEqual([0]);
			await holdAnimationsAt(cards.scope, 2000);
			expect(opacityOf(await cards.drawn(), added.source)).toEqual([1]);
		});

		test('CARD-05 · without a count', async ({ page }) => {
			const cards = await ContextCardsDriver.open(page, side, { count: 'none' });
			expect((await cards.drawn())[1].text).toBe(defaultCount[own]);
		});

		test('CARD-06 · two chunks with one title, when the chunk before them goes', async ({ page }) => {
			const cards = await ContextCardsDriver.open(page, side);
			await cards.setChunks(repeated.before);
			await cards.setChunks(repeated.after);
			const texts = (await cards.drawn()).map(({ text }) => text);
			expect(texts.filter((text) => /^(?:First|Second)\.$/.test(text)).sort()).toEqual(repeated.bodies[own]);
		});

		test('CARD-07 · a title that changes in place', async ({ page }) => {
			const cards = await ContextCardsDriver.openAtStart(page, side);
			await cards.advance(chipsWait);
			await animationsDone(page, { frames: false });
			await holdNewMotion(cards.scope);
			await cards.setChunks([{ ...demo.chunks[0], title: 'Renamed rule' }, demo.chunks[1]]);
			expect((await newMotion(cards)).length > 0).toBe(entersAgainWithNewTitle[own]);
			await holdAnimationsAt(cards.scope, 2000);
			expect(opacityOf(await cards.drawn(), 'Renamed rule')).toEqual([1]);
		});

		test('CARD-10 · with reduced motion', async ({ browser }) => {
			const context = await browser.newContext({ reducedMotion: 'reduce' });
			const page = await context.newPage();
			const cards = await ContextCardsDriver.openAtStart(page, side);
			await framesDrawn(page);
			await animationsDone(page, { frames: false });
			// WebKit calls an animation finished before it has drawn its end, and the opacity is then still that of the start.
			await framesDrawn(page);
			const { title, source } = demo.chunks[1];
			let drawn = await cards.drawn();
			expect(opacityOf(drawn, title)).toEqual([1]);
			expect(opacityOf(drawn, source)).toEqual([reducedChipOpacity[own]]);
			await cards.advance(chipsWait);
			await framesDrawn(page);
			await animationsDone(page, { frames: false });
			await framesDrawn(page);
			drawn = await cards.drawn();
			expect(new Set(drawn.map(({ opacity }) => opacity))).toEqual(new Set([1]));
			await context.close();
		});
	});
}

/** The animations and transitions `holdNewMotion()` has paused. */
async function newMotion(cards: ContextCardsDriver): Promise<Array<{ kind: string; delay: number; duration: number }>> {
	return cards.scope.evaluate((scope) => {
		const roots = [scope, ...[...scope.querySelectorAll('*')].flatMap((element) => element.shadowRoot ?? [])];
		return roots.flatMap((root) => root instanceof ShadowRoot ? root.getAnimations() : root.getAnimations({ subtree: true }))
			.filter((animation) => window.heldMotion?.has(animation))
			.map((animation) => ({
				kind: animation instanceof CSSTransition ? `transition ${animation.transitionProperty}` : 'animation',
				delay: Number(animation.effect?.getTiming().delay),
				duration: Number(animation.effect?.getTiming().duration),
			}));
	});
}

/** Runs the same steps on both sides at once, each in a context of its own, because a context has one clock. */
async function onBothSides<Result>(browser: Browser, width: number, steps: (page: Page, side: Side) => Promise<Result>): Promise<{ reference: Result; port: Result }> {
	const [reference, port] = await Promise.all(sides.map(async (side) => {
		const context = await browser.newContext({ viewport: { width, height: 1200 } });
		const result = await steps(await context.newPage(), side);
		await context.close();
		return result;
	}));
	return { reference, port };
}

test.describe('ContextCards on both sides at one paused moment', () => {
	/** The same texts in the same places, equally opaque. Firefox places a scaled text up to 0.1px apart. */
	const expectSamePlaces = (port: DrawnText[], reference: DrawnText[]): void => {
		expect(port.map(({ text, opacity }) => [text, opacity])).toEqual(reference.map(({ text, opacity }) => [text, opacity]));
		for (const [index, { text, x, y, width }] of port.entries()) {
			for (const [name, own, upstreams] of [['x', x, reference[index].x], ['y', y, reference[index].y], ['width', width, reference[index].width]] as const) {
				expect(Math.abs(own - upstreams), `${text}: ${name}`).toBeLessThan(0.15);
			}
		}
	};

	test('CARD-08 · 250ms into the entrance each card is as far along as upstream\'s', async ({ browser }) => {
		const { reference, port } = await onBothSides(browser, 1280, async (page, side) => {
			const cards = await ContextCardsDriver.openAtStart(page, side, { dataset: 'tones' });
			await holdAnimationsAt(cards.scope, 250);
			return cards.drawn();
		});
		expectSamePlaces(port, reference);
		// The first three cards are on their way, each behind the one before it. The others wait.
		const titles = tones.chunks.slice(0, 5).map(({ title }) => port.find(({ text }) => text === title)?.opacity ?? -1);
		expect(titles[0]).toBeGreaterThan(titles[1]);
		expect(titles[1]).toBeGreaterThan(titles[2]);
		expect(titles[2]).toBeGreaterThan(0);
		expect(titles.slice(3)).toEqual([0, 0]);
	});

	test('CARD-09 · 200ms after the chips begin to show each is as far along as upstream\'s', async ({ browser }) => {
		const { reference, port } = await onBothSides(browser, 1280, async (page, side) => {
			const cards = await ContextCardsDriver.openAtStart(page, side, { dataset: 'tones' });
			await animationsDone(page, { frames: false });
			await holdNewMotion(cards.scope);
			await cards.advance(chipsWait);
			const chips = (await newMotion(cards)).filter(({ kind }) => kind === 'transition opacity');
			expect(chips.map(({ delay, duration }) => [delay, duration])).toEqual(tones.chunks.map((_, index) => [index * chipStagger, 300]));
			await cards.scope.evaluate((scope) => {
				const roots = [scope, ...[...scope.querySelectorAll('*')].flatMap((element) => element.shadowRoot ?? [])];
				for (const animation of roots.flatMap((root) => root instanceof ShadowRoot ? root.getAnimations() : root.getAnimations({ subtree: true }))) {
					if (animation instanceof CSSTransition) {
						animation.currentTime = 200;
					}
				}
			});
			return cards.drawn();
		});
		expectSamePlaces(port, reference);
		const sources = tones.chunks.slice(0, 5).map(({ source }) => port.find(({ text }) => text === source)?.opacity ?? -1);
		expect(sources[0]).toBeGreaterThan(sources[1]);
		expect(sources[1]).toBeGreaterThan(sources[2]);
		expect(sources[2]).toBeGreaterThan(0);
		expect(sources.slice(3)).toEqual([0, 0]);
	});

	for (const width of [375, 1280]) {
		test(`CARD-11 · long texts at ${width}px: what upstream loses stays readable, and the rest matches`, async ({ browser }) => {
			const { reference, port } = await onBothSides(browser, width, async (page, side) => {
				const cards = await ContextCardsDriver.open(page, side, { dataset: 'long' });
				await holdAnimationsAt(cards.scope, 2000);
				return cards.drawn();
			});
			/** The texts of the card at `index`. */
			const card = (drawn: DrawnText[], index: number) => {
				const [title, chars, body, badge, source] = drawn.slice(2 + index * 5, 7 + index * 5);
				return { title, chars, body, badge, source };
			};
			const place = ({ x, width, visible }: DrawnText) => ({ x, width, visible });

			// Match: a long title is cut short beside a size that shows in full.
			expect(place(card(port, 0).title)).toEqual(place(card(reference, 0).title));
			expect(place(card(port, 0).chars)).toEqual(place(card(reference, 0).chars));

			// Fix: a count of several words wraps out of its badge beside a long heading, which wraps on both sides.
			expect(reference[1].spill.y).toBeGreaterThan(0);
			expect(port[1].spill).toEqual({ x: 0, y: 0 });
			expect([reference[0].spill, port[0].spill]).toEqual([{ x: 0, y: 0 }, { x: 0, y: 0 }]);

			// Fix: a long size leaves no room for the title, and the card cuts it off.
			expect(card(reference, 1).title.visible).toBe(0);
			expect(card(reference, 1).chars.visible).toBeLessThan(1);
			expect(card(port, 1).title.visible).toBe(1);
			expect(card(port, 1).chars.visible).toBeGreaterThan(0.4);

			// Fix: the card cuts off a word wider than itself.
			expect(card(reference, 2).body.visible).toBeLessThan(1);
			expect(card(port, 2).body.visible).toBe(1);

			// Fix: a long source wraps out of its chip, and a badge of four letters spills out of its square.
			expect(card(reference, 3).source.spill.y).toBeGreaterThan(0);
			expect(card(reference, 3).badge.spill.x).toBeGreaterThan(card(port, 3).badge.spill.x);
			expect(card(port, 3).source.spill).toEqual({ x: 0, y: 0 });
			expect(card(port, 3).source.visible).toBeGreaterThan(0.4);
			expect(card(port, 3).badge.spill.x).toBeLessThanOrEqual(1);

			// Fix: with every text long, each still shows a part of itself, inside its box.
			for (const [name, text] of Object.entries(card(port, 4))) {
				expect(text.visible, name).toBeGreaterThan(0.1);
				expect(text.spill.y, name).toBe(0);
			}
		});
	}
});
