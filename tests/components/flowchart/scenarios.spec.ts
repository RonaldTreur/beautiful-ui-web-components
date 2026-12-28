// Shared Flowchart scenarios. Each block runs on the React reference route and
// on the catalog page with the same actions, in Chromium, Firefox and WebKit.
// Where the sides differ, each is checked against its own value (decision
// 0033). What only one side has is in reference.spec.ts and port.spec.ts.

import { type Page, expect, test } from '@playwright/test';
import { type Box, FlowchartDriver, type Geometry, conditionCard, fixtureUrl, sides } from '../../drivers/flowchart.ts';
import { animationsDone } from '../../support/animations.ts';
import { installProbe, lastPointerId } from '../records-table/support.ts';
import { demo, rows } from './dataset.ts';
import { canvasMargin, canvasPadding, chips, rowGap } from './expected.ts';

const trigger = 'New order created';
const cards = [trigger, conditionCard];
const [longTitle, otherTitle] = rows.steps.map(({ title }) => title ?? '');

/** Checks that the connector runs from the bottom middle of the first card to the top middle of the second. */
function expectJoined({ cards: [from, to], connectors }: Geometry): void {
	expect(connectors).toHaveLength(1);
	const [{ start, end }] = connectors;
	expect(start.x).toBeCloseTo(from.x + from.width / 2, 0);
	expect(start.y).toBeCloseTo(from.y + from.height, 0);
	expect(end.x).toBeCloseTo(to.x + to.width / 2, 0);
	expect(end.y).toBeCloseTo(to.y, 0);
}

/** Checks a distance to within the half pixel by which the engines round a card's height. */
function expectDistance(actual: number, expected: number): void {
	expect(Math.abs(actual - expected), `${actual}, expected ${expected}`).toBeLessThan(0.6);
}

function expectNear(actual: Pick<Box, 'x' | 'y'>, expected: Pick<Box, 'x' | 'y'>): void {
	expect(Math.abs(actual.x - expected.x), `x: ${actual.x}, expected ${expected.x}`).toBeLessThan(0.6);
	expect(Math.abs(actual.y - expected.y), `y: ${actual.y}, expected ${expected.y}`).toBeLessThan(0.6);
}

/** Which of `texts` the card on top at a point of the page shows. */
async function cardAt(page: Page, { x, y }: { x: number; y: number }, texts: readonly string[]): Promise<string | undefined> {
	const shown = await page.evaluate(({ x, y }) => {
		let node = document.elementFromPoint(x, y);
		while (node?.shadowRoot) {
			node = node.shadowRoot.elementFromPoint(x, y);
		}
		while (node && getComputedStyle(node).borderTopLeftRadius !== '18px') {
			node = node.parentElement;
		}
		return node?.textContent ?? '';
	}, { x, y });
	return texts.find((text) => shown.includes(text));
}

for (const side of sides) {
	const port = side === 'catalog';

	test.describe(`Flowchart on the ${side}`, () => {
		test('refuses an unknown dataset or frame instead of falling back', async ({ page }) => {
			for (const search of ['dataset=nope', 'frame=nope']) {
				await page.goto(`${fixtureUrl(side).split('?')[0]}?${search}`);
				await expect(page.getByRole('alert')).toContainText('nope');
			}
		});

		test('FLOW-01 · cards lie in rows, and the connector joins them', async ({ page }) => {
			const chart = await FlowchartDriver.open(page, side);
			const geometry = await chart.geometry(cards);
			const [first, second] = geometry.cards;
			expectJoined(geometry);
			// The pills are 30px above the cards.
			expectDistance(first.y, canvasPadding + 30);
			expectDistance(second.y - (first.y + first.height), rowGap + 30);
			expectDistance(geometry.canvas.height - (second.y + second.height), canvasPadding);
			expect([first.width, second.width]).toEqual(demo.steps.map(({ width }) => width));
		});

		test('FLOW-02 · a row is as tall as its tallest card, a gap in the row numbers takes no space, and text stays text', async ({ page }) => {
			const chart = await FlowchartDriver.open(page, side, { dataset: 'rows' });
			const geometry = await chart.geometry([longTitle, conditionCard, otherTitle]);
			const [first, second, other] = geometry.cards;
			expectJoined(geometry);
			// Without a pill the card starts at the top of its row.
			expectDistance(first.y, canvasPadding);
			expectDistance(other.y, canvasPadding + 30);
			expect(other.y + other.height).toBeLessThan(first.y + first.height + 10);
			const bottom = Math.max(first.y + first.height, other.y + other.height);
			expectDistance(second.y - bottom, rowGap + 30);
			await expect(chart.scope.getByText(longTitle, { exact: true })).toBeVisible();
		});

		test('FLOW-03 · each card is dragged, the connector follows it, and it stays 8px inside the canvas', async ({ page }) => {
			const chart = await FlowchartDriver.open(page, side);
			const start = await chart.geometry(cards);
			for (const [index, card] of cards.entries()) {
				const before = (await chart.geometry(cards)).cards[index];
				await chart.drag(card, index === 0 ? 30 : -25, 12);
				const moved = await chart.geometry(cards);
				expectNear(moved.cards[index], { x: before.x + (index === 0 ? 30 : -25), y: before.y + 12 });
				expectJoined(moved);

				const pill = 30;
				for (const [dx, dy] of [[-900, -900], [900, 900]]) {
					await chart.drag(card, dx, dy);
					const limited = await chart.geometry(cards);
					const { width, height } = limited.cards[index];
					expect(limited.canvas).toEqual(start.canvas);
					expectNear(limited.cards[index], dx < 0
						? { x: canvasMargin, y: canvasMargin + pill }
						: { x: start.canvas.width - width - canvasMargin, y: start.canvas.height - height - canvasMargin });
					expectJoined(limited);
				}
			}
		});

		test('FLOW-04 · a drag starts after 3px, and follows the pointer from where it was pressed', async ({ page }) => {
			const chart = await FlowchartDriver.open(page, side);
			const [start] = (await chart.geometry([trigger])).cards;
			const move = await chart.press(trigger);
			await move(2, 0);
			expectNear((await chart.geometry([trigger])).cards[0], start);
			await move(3, 0);
			expectNear((await chart.geometry([trigger])).cards[0], { x: start.x + 3, y: start.y });
			// Past the limit and back.
			await move(-600, 0);
			await move(-10, 5);
			expectNear((await chart.geometry([trigger])).cards[0], { x: start.x - 10, y: start.y + 5 });
			// Closer than 3px to the start it is still a drag.
			await move(1, 0);
			expectNear((await chart.geometry([trigger])).cards[0], { x: start.x + 1, y: start.y });
			await page.mouse.up();
			await move(40, 40);
			expectNear((await chart.geometry([trigger])).cards[0], { x: start.x + 1, y: start.y });
		});

		test('FLOW-05 · the layout follows the canvas from 1280px to 375px and back, and a moved card keeps its offset', async ({ page }) => {
			await page.setViewportSize({ width: 1280, height: 800 });
			const chart = await FlowchartDriver.open(page, side);
			const wide = await chart.geometry(cards);
			await page.setViewportSize({ width: 375, height: 800 });
			await expect.poll(async () => (await chart.geometry(cards)).canvas.width).toBeLessThan(300);
			await animationsDone(page);
			const narrow = await chart.geometry(cards);
			expectJoined(narrow);
			for (const { width } of narrow.cards) {
				// 92% of the canvas.
				expect(width).toBeCloseTo(narrow.canvas.width * 0.92, 0);
			}
			await page.setViewportSize({ width: 1280, height: 800 });
			await expect.poll(async () => (await chart.geometry(cards)).connectors).toEqual(wide.connectors);

			// Moved as far to the right as it goes, the card is partly outside the narrow canvas, and it comes back.
			await chart.drag(trigger, 900, 0);
			const moved = await chart.geometry(cards);
			await page.setViewportSize({ width: 375, height: 800 });
			await expect.poll(async () => (await chart.geometry(cards)).canvas.width).toBeLessThan(300);
			await animationsDone(page);
			const cut = await chart.geometry(cards);
			expectJoined(cut);
			expect(cut.cards[0].x + cut.cards[0].width).toBeGreaterThan(cut.canvas.width + 50);
			await page.setViewportSize({ width: 1280, height: 800 });
			await expect.poll(async () => (await chart.geometry(cards)).connectors).toEqual(moved.connectors);
		});

		test('FLOW-06 · a step card is selected and cleared with the keyboard, and the connector takes the accent color', async ({ page }) => {
			const chart = await FlowchartDriver.open(page, side);
			const accent = await chart.accent();
			const [rest] = await chart.connectorColors();
			expect(rest).not.toBe(accent);
			await chart.step(trigger).focus();
			for (const [key, selected] of [['Enter', true], ['Space', false], ['Space', true]] as const) {
				await page.keyboard.press(key);
				await expect(chart.step(trigger)).toHaveAttribute('aria-pressed', String(selected));
				await expect.poll(() => chart.connectorColors()).toEqual([selected ? accent : rest]);
			}
		});

		test('FLOW-07 · a press without movement selects in the port only, and a drag selects on neither side', async ({ page }) => {
			const chart = await FlowchartDriver.open(page, side);
			const step = chart.step(trigger);
			await chart.press(trigger);
			await page.mouse.up();
			await expect(step).toHaveAttribute('aria-pressed', String(port));
			await expect.poll(async () => (await chart.connectorColors())[0] === await chart.accent()).toBe(port);
			// 2px is not a drag.
			await chart.drag(trigger, 2, 0);
			await expect(step).toHaveAttribute('aria-pressed', 'false');
			for (const dx of [20, -20]) {
				await chart.drag(trigger, dx, 0);
				await expect(step).toHaveAttribute('aria-pressed', 'false');
			}
			// The first press after a drag.
			await step.click();
			await expect(step).toHaveAttribute('aria-pressed', String(port));
			// A condition card and a pill select nothing, and leave the selection.
			await chart.press(conditionCard);
			await page.mouse.up();
			await chart.scope.getByText('Trigger', { exact: true }).click();
			await expect(step).toHaveAttribute('aria-pressed', String(port));
		});

		for (const { row, field, value, pick, width, align } of chips) {
			test(`FLOW-08 · the ${field} chip of the ${row} row opens its menu, and shows what is picked`, async ({ page }) => {
				const chart = await FlowchartDriver.open(page, side);
				const chip = chart.chip(value);
				const index = chips.findIndex((other) => other.value === value);
				await chip.click();
				await expect(chip).toHaveAttribute('aria-expanded', 'true');
				await animationsDone(page);
				await expect(chart.options).toHaveCount(4);
				const menu = await chart.menuBox();
				const anchor = await chip.boundingBox();
				expect(menu.width).toBe(width);
				expect(menu.y + menu.height).toBeCloseTo((anchor?.y ?? 0) - 6, 0);
				expect(align === 'left' ? menu.x : menu.x + menu.width)
					.toBeCloseTo(align === 'left' ? anchor?.x ?? 0 : (anchor?.x ?? 0) + (anchor?.width ?? 0), 0);
				await chart.option(pick).click();
				await expect(chart.options).toHaveCount(0);
				await expect(chart.chips.nth(index)).toHaveText(pick);
				await expect(chart.chips.nth(index)).toHaveAttribute('aria-expanded', 'false');
				await expect(chart.chips).toHaveText(chips.map((other) => other.value === value ? pick : other.value));
			});
		}

		test('FLOW-09 · a second chip closes the first, its own chip and a press outside close it, and a press on a source chip does not', async ({ page }) => {
			const chart = await FlowchartDriver.open(page, side);
			const [flavor, topping] = [chart.chip('flavor'), chart.chip('topping')];
			await flavor.click();
			await topping.click();
			await expect(flavor).toHaveAttribute('aria-expanded', 'false');
			await expect(topping).toHaveAttribute('aria-expanded', 'true');
			await expect(chart.options).toHaveCount(4);
			await topping.click();
			await expect(chart.options).toHaveCount(0);

			await flavor.click();
			await chart.scope.getByText('order', { exact: true }).last().click();
			await expect(flavor).toHaveAttribute('aria-expanded', 'true');
			await chart.press(trigger);
			await page.mouse.up();
			await expect(chart.options).toHaveCount(0);
			await flavor.click();
			await page.mouse.click(2, 2);
			await expect(chart.options).toHaveCount(0);
		});

		test('FLOW-10 · the dots of a condition row and its words drag the card, and its chips do not', async ({ page }) => {
			const chart = await FlowchartDriver.open(page, side);
			const dragFrom = async (x: number, y: number): Promise<Box> => {
				await page.mouse.move(x, y);
				await page.mouse.down();
				await page.mouse.move(x - 10, y);
				await page.mouse.up();
				return (await chart.geometry([conditionCard])).cards[0];
			};
			const [start] = (await chart.geometry([conditionCard])).cards;
			const word = await chart.scope.getByText('and', { exact: true }).boundingBox();
			const source = await chart.scope.getByText('order', { exact: true }).last().boundingBox();
			const chip = await chart.chip('topping').boundingBox();
			if (!word || !source || !chip) {
				throw new Error('The condition row has no box.');
			}
			const y = word.y + word.height / 2;
			expectNear(await dragFrom(source.x + 4, y), start);
			expectNear(await dragFrom(chip.x + 4, y), start);
			await page.mouse.click(2, 2);
			// The dots are 16px before the first word.
			expectNear(await dragFrom(word.x - 11, y), { x: start.x - 10, y: start.y });
		});

		test('FLOW-11 · a pointercancel ends a drag in the port; in the reference the card goes on following the pointer', async ({ page }) => {
			await installProbe(page);
			const chart = await FlowchartDriver.open(page, side);
			const [start] = (await chart.geometry([trigger])).cards;
			const move = await chart.press(trigger);
			await move(20, 0);
			await chart.step(trigger).dispatchEvent('pointercancel', { pointerId: await lastPointerId(page) });
			await move(30, 0);
			expectNear((await chart.geometry([trigger])).cards[0], { x: start.x + (port ? 20 : 30), y: start.y });
			await page.mouse.up();
		});

		test('FLOW-12 · another button than the primary one drags in the reference only', async ({ page }) => {
			const chart = await FlowchartDriver.open(page, side);
			const [start] = (await chart.geometry([trigger])).cards;
			const move = await chart.press(trigger, 'middle');
			await move(20, 0);
			await page.mouse.up({ button: 'middle' });
			expectNear((await chart.geometry([trigger])).cards[0], { x: start.x + (port ? 0 : 20), y: start.y });
		});

		test('FLOW-13 · a dragged card is in front until the selection changes', async ({ page }) => {
			const chart = await FlowchartDriver.open(page, side);
			await chart.drag(trigger, 0, 120);
			const [first] = (await chart.geometry([trigger])).cards;
			const canvas = await chart.scope.evaluate((scope) => {
				const root: Element | ShadowRoot = scope.querySelector('bui-flowchart')?.shadowRoot ?? scope;
				const path = [...root.querySelectorAll('path')].find((path) => getComputedStyle(path).strokeWidth === '1.25px');
				const { x, y } = path?.ownerSVGElement?.getBoundingClientRect() ?? new DOMRect();
				return { x, y };
			});
			// Near the bottom of the first card, where the second one lies too.
			const point = { x: canvas.x + first.x + first.width - 20, y: canvas.y + first.y + first.height - 6 };
			expect(await cardAt(page, point, cards)).toBe(trigger);
			await chart.step(trigger).focus();
			await page.keyboard.press('Enter');
			await expect(chart.step(trigger)).toHaveAttribute('aria-pressed', 'true');
			expect(await cardAt(page, point, cards)).toBe(conditionCard);
		});

		test('FLOW-14 · with reduced motion each step ends at once', async ({ browser }) => {
			const context = await browser.newContext({ reducedMotion: 'reduce' });
			const page = await context.newPage();
			const chart = await FlowchartDriver.open(page, side);
			await chart.step(trigger).press('Enter');
			await chart.chip('flavor').click();
			await chart.option('size').click();
			await animationsDone(page);
			await expect(chart.chip('size')).toBeVisible();
			expect(await chart.connectorColors()).toEqual([await chart.accent()]);
			// In seconds: upstream's cap of 0.01ms.
			expect(await chart.step(trigger).evaluate((step) => parseFloat(getComputedStyle(step).transitionDuration))).toBe(0.00001);
			await context.close();
		});
	});
}

test.describe('Flowchart geometry, side by side', () => {
	for (const width of [1280, 375]) {
		for (const dataset of ['demo', 'rows'] as const) {
			test(`the port's cards and connectors lie where the reference's do: ${dataset} at ${width}px, moved too`, async ({ browser }) => {
				const texts = dataset === 'demo' ? cards : [longTitle, conditionCard, otherTitle];
				const read = async (side: typeof sides[number]): Promise<Geometry[]> => {
					const page = await browser.newPage({ viewport: { width, height: 900 } });
					const chart = await FlowchartDriver.open(page, side, { dataset });
					const result = [await chart.geometry(texts)];
					for (const [dx, dy] of [[7, 40], [-300, 9]]) {
						await chart.drag(texts[0], dx, dy);
						result.push(await chart.geometry(texts));
					}
					await page.close();
					return result;
				};
				const [reference, port] = [await read('reference'), await read('catalog')];
				const numbers = (states: Geometry[]): number[] => states.flatMap(({ canvas, cards, connectors }) => [
					canvas.width, canvas.height,
					...cards.flatMap(({ x, y, width, height }) => [x, y, width, height]),
					...connectors.flatMap(({ path }) => path.match(/-?[\d.]+/g)?.map(Number) ?? []),
				]);
				const [expected, actual] = [numbers(reference), numbers(port)];
				expect(actual).toHaveLength(expected.length);
				// The engines round a card's height, and with it the rows, by up to half a pixel.
				const apart = actual.map((value, index) => Math.abs(value - expected[index]));
				expect(Math.max(...apart)).toBeLessThan(0.6);
			});
		}
	}
});
