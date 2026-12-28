// What only the port has: the host contract (the attribute, the method and the
// events), how a drag ends, moving a card by keyboard, the menus' focus, keys
// and place, replacing the chart while the person works, stable nodes, cleanup
// on detaching, theming (THEME-01) and an automated accessibility check. They
// run on the catalog page in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiFlowchart, FlowchartLabels } from '../../../packages/ui/src/components/flowchart/index.ts';
import { FlowchartDriver, type Geometry, conditionCard } from '../../drivers/flowchart.ts';
import { animationsDone, dropEndedAnimations, framesDrawn } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { comparePngs } from '../../support/pixels.ts';
import { box, documentStyles, framesStillRequested, installProbe, lastPointerId, liveListeners } from '../records-table/support.ts';
import { type Condition, type Flow, type Step, conditions, demo } from './dataset.ts';
import { canvasMargin, rowGap } from './expected.ts';

const themes = ['light', 'dark'] as const;
const trigger = 'New order created';
const [triggerStep, condStep] = demo.steps;
const [firstRow, secondRow] = conditions;

const open = (page: Page): Promise<FlowchartDriver> => FlowchartDriver.open(page, 'catalog');

/** A step card of the tests' own, below the demo's cards. */
const extra: Step = { id: 'extra', row: 2, x: 0.3, width: 200, title: 'Send a receipt', caption: 'By mail, to the address of the order that was just created' };

async function setLabels(chart: FlowchartDriver, labels: Partial<FlowchartLabels>): Promise<void> {
	await chart.element.evaluate((element: BuiFlowchart, labels) => element.setLabels(labels), labels);
}

/** Removes the element and puts it back in its place, in one step. */
async function putBack(chart: FlowchartDriver): Promise<void> {
	await chart.element.evaluate((element) => {
		const { parentElement } = element;
		element.remove();
		parentElement?.append(element);
	});
}

function expectEdge({ connectors }: Geometry, index: number, from: Geometry['cards'][number], to: Geometry['cards'][number]): void {
	const { start, end } = connectors[index];
	expect(start.x).toBeCloseTo(from.x + from.width / 2, 0);
	// The engines round a card's height by up to half a pixel.
	expect(Math.abs(start.y - (from.y + from.height))).toBeLessThan(0.6);
	expect(end.x).toBeCloseTo(to.x + to.width / 2, 0);
	expect(end.y).toBeCloseTo(to.y, 0);
}

test.describe('bui-flowchart on the catalog page', () => {
	for (const theme of themes) {
		for (const dataset of ['demo', 'rows'] as const) {
			test(`an automated accessibility check passes in the ${theme} theme with ${dataset}: at rest, selected, moving and with a menu open`, async ({ page }) => {
				const chart = await FlowchartDriver.open(page, 'catalog', { theme, dataset });
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
				const step = chart.scope.locator('[aria-pressed]').first();
				await step.press('Enter');
				await page.keyboard.press('Tab');
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
				// The menu with tags, and with a row under the highlight.
				await chart.chip('Rocky Road').click();
				await chart.option('Pistachio').hover();
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
			});
		}
	}

	test('every control has a role, a name and a state', async ({ page }) => {
		const chart = await open(page);
		await chart.step(trigger).press('Enter');
		await chart.chip('Rocky Road').click();
		await expect(chart.scope).toMatchAriaSnapshot(`
			- group "Workflow":
			  - text: Trigger
			  - button "New order created Trigger when a new order is created" [pressed]
			  - button "Move New order created. Use the arrow keys"
			  - text: If / Else If order
			  - button "flavor"
			  - text: is
			  - button "Rocky Road" [expanded]
			  - text: and order
			  - button "topping"
			  - text: is
			  - button "Brown butter bourbon brittle crunch"
			  - button "Move If / Else. Use the arrow keys"
			- menu "Options":
			  - menuitemradio "Rocky Road Classic" [checked]
			  - menuitemradio "Mint Chip Classic"
			  - menuitemradio "Pistachio Seasonal"
			  - menuitemradio "Bubblegum Retro"
		`);
		await expect(chart.chip('flavor')).toHaveAttribute('aria-haspopup', 'menu');
	});

	test('each event fires once with its detail, after the change shows, and gives each listener a snapshot', async ({ page }) => {
		const chart = await open(page);
		await chart.element.evaluate((element: BuiFlowchart) => {
			const seen: unknown[] = [];
			Object.assign(window, { seen });
			for (const type of ['step-selected', 'step-moved', 'condition-changed'] as const) {
				document.addEventListener(type, (event) => {
					const { detail, bubbles, composed, cancelable, target } = event as CustomEvent<Record<string, unknown>>;
					const root = element.shadowRoot;
					seen.push({
						type, detail: structuredClone(detail), bubbles, composed, cancelable, own: target === element,
						selected: element.getAttribute('selected'),
						pressed: root?.querySelector('[aria-pressed="true"]') !== null,
						chips: [...root?.querySelectorAll('[aria-haspopup]') ?? []].map((chip) => chip.textContent).slice(0, 2),
					});
					for (const key of Object.keys(detail)) {
						detail[key] = 'changed';
					}
				});
			}
		});
		await chart.step(trigger).click();
		await chart.drag(trigger, 20, 10);
		await chart.chip('Rocky Road').click();
		await chart.option('Mint Chip').click();
		await chart.step(trigger).click();
		const shared = { bubbles: true, composed: true, cancelable: false, own: true };
		const chips = ['flavor', 'Rocky Road'];
		const picked = ['flavor', 'Mint Chip'];
		expect(await page.evaluate(() => (window as unknown as { seen: unknown[] }).seen)).toEqual([
			{ ...shared, type: 'step-selected', detail: { id: 'trigger' }, selected: 'trigger', pressed: true, chips },
			{ ...shared, type: 'step-moved', detail: { id: 'trigger', dx: 20, dy: 10 }, selected: 'trigger', pressed: true, chips },
			{ ...shared, type: 'condition-changed', detail: { stepId: 'cond', rowId: 'first', field: 'value', value: 'Mint Chip' }, selected: 'trigger', pressed: true, chips: picked },
			{ ...shared, type: 'step-selected', detail: { id: null }, selected: null, pressed: false, chips: picked },
		]);
		// What the listener wrote did not reach the element: the next drag starts at the offset it has.
		await chart.drag(trigger, 5, 0);
		expect((await chart.events()).at(-1)).toEqual(['step-moved', { id: 'trigger', dx: 25, dy: 10 }]);
	});

	test('a host write shows and fires nothing, and only a step card can be selected', async ({ page }) => {
		const chart = await open(page);
		const step = chart.step(trigger);
		const lit = async (): Promise<boolean> => (await chart.connectorColors())[0] === await chart.accent();
		const select = (selected: string): Promise<void> => chart.element.evaluate((element: BuiFlowchart, selected) => {
			element.selected = selected;
		}, selected);
		await select('trigger');
		await expect(step).toHaveAttribute('aria-pressed', 'true');
		await expect.poll(lit).toBe(true);
		for (const id of ['cond', 'nope']) {
			await select(id);
			await expect(step).toHaveAttribute('aria-pressed', 'false');
			await expect.poll(lit).toBe(false);
		}
		// A step that is added later can be the one the attribute names.
		await chart.element.evaluate((element) => element.setAttribute('selected', 'extra'));
		await chart.setFlow({ steps: [...demo.steps, { ...extra, dx: 12, dy: 4 }], edges: demo.edges });
		await expect(chart.step('Send a receipt')).toHaveAttribute('aria-pressed', 'true');
		await chart.element.evaluate((element) => element.removeAttribute('selected'));
		await expect(chart.step('Send a receipt')).toHaveAttribute('aria-pressed', 'false');
		expect(await chart.events()).toEqual([]);
	});

	test('picking the current option and a drag back to its start fire nothing', async ({ page }) => {
		const chart = await open(page);
		await chart.chip('flavor').click();
		await chart.option('flavor').click();
		await expect(chart.options).toHaveCount(0);
		await expect(chart.chip('flavor')).toBeFocused();
		const move = await chart.press(trigger);
		await move(20, 0);
		await move(0, 0);
		await page.mouse.up();
		expect(await chart.events()).toEqual([]);
	});

	test('the methods refuse what they do not take with a TypeError and keep their state', async ({ page }) => {
		const chart = await open(page);
		await chart.drag(trigger, 20, 0);
		const before = await chart.geometry([trigger, conditionCard]);
		const accepted = await chart.element.evaluate((element: BuiFlowchart, { steps, edges, row }) => {
			const [step, cond] = steps;
			const withStep = (wrong: object): object => ({ steps: [{ ...step, ...wrong }, cond], edges });
			const withRow = (wrong: object): object => ({ steps: [step, { ...cond, conditions: [{ ...row, ...wrong }] }], edges });
			const withField = (wrong: object): object => withRow({ value: { ...row.value, ...wrong } });
			const flows: unknown[] = [
				undefined, null, [], 'a', {}, { steps }, { edges }, { steps: {}, edges }, { steps, edges: {} }, { steps: [null], edges: [] }, { steps, edges: ['a'] },
				...[
					{ id: '' }, { id: 1 }, { id: 'cond' }, { row: 0.5 }, { row: '0' }, { row: NaN }, { x: -0.1 }, { x: 1.1 }, { x: '0' }, { width: 0 }, { width: -1 },
					{ width: Infinity }, { kind: 1 }, { hue: 1 }, { title: null }, { caption: 1 }, { conditions: {} }, { conditions: [null] }, { dx: NaN }, { dy: '1' },
				].map(withStep),
				...[
					{ id: '' }, { id: 1 }, { lead: 1 }, { source: undefined }, { operator: null }, { property: undefined }, { value: 'a' }, { valueBelow: 'yes' },
				].map(withRow),
				...[
					{ value: 1 }, { options: undefined }, { options: ['a'] }, { options: [{ name: ' \u200b' }] }, { options: [{ name: '' }] }, { options: [{ name: 'a', tag: 1 }] },
					{ options: [{ name: 'a' }, { name: 'a' }] }, { menuWidth: 0 }, { menuWidth: '1' }, { menuAlign: 'center' },
				].map(withField),
				// A row id is unique across the chart.
				{ steps: [{ ...step, conditions: [row] }, { ...cond, conditions: [row] }], edges },
				{ steps, edges: [{ from: 'trigger', to: 'nope' }] }, { steps, edges: [{ from: 'nope', to: 'cond' }] }, { steps, edges: [{ from: 'trigger' }] }, { steps, edges: [...edges, ...edges] },
			];
			const labels: unknown[] = [undefined, null, [], { nope: 'A' }, { menu: ' ' }, { menu: 1 }];
			const refuses = (call: () => void): boolean => {
				try {
					call();
					return false;
				} catch (error) {
					return error instanceof TypeError;
				}
			};
			return [
				...flows.filter((flow) => !refuses(() => element.setFlow(flow as Flow))),
				...labels.filter((label) => !refuses(() => element.setLabels(label as object))),
			].map((input) => JSON.stringify(input));
		}, { ...demo, row: firstRow });
		expect(accepted).toEqual([]);
		expect(await chart.geometry([trigger, conditionCard])).toEqual(before);
		await expect(chart.chips).toHaveCount(4);
		await expect(chart.scope.getByRole('group', { name: 'Workflow' })).toBeVisible();
	});

	test('the methods work before the element connects, and it keeps copies', async ({ page }) => {
		await open(page);
		await page.getByRole('main').evaluate((main) => {
			const element = document.createElement('bui-flowchart');
			const step = { id: 'a', row: 3, x: 0.5, width: 200, title: '$& {title}' };
			const flow = { steps: [step], edges: [] };
			element.setFlow(flow);
			element.setLabels({ canvas: 'Plan' });
			step.title = 'Changed';
			flow.steps.push({ ...step, id: 'b' });
			main.append(element);
		});
		const plan = page.getByRole('group', { name: 'Plan' });
		await expect(plan.getByRole('button')).toHaveCount(2);
		await expect(plan.getByRole('button', { name: '$& {title}', exact: true })).toBeVisible();
		await expect(plan.getByRole('button', { name: 'Move $& {title}. Use the arrow keys', exact: true })).toBeAttached();
	});

	test('blank texts and a value that no option has: the card and the chip still have names', async ({ page }) => {
		const chart = await open(page);
		const named = (row: Condition, value: string): Condition => ({ ...row, value: { ...row.value, value } });
		await chart.setFlow({
			steps: [
				{ ...triggerStep, title: ' ', kind: ' ', hue: undefined },
				{ ...condStep, title: 'Flavor check', conditions: [named(firstRow, 'Sold out'), named(secondRow, ' ')] },
				{ ...condStep, id: 'last', row: 2, kind: undefined, conditions: [] },
			],
			edges: [],
		});
		await expect(chart.step('Untitled step')).toBeVisible();
		await expect(chart.mover('Untitled step')).toHaveCount(2);
		await expect(chart.mover('Flavor check')).toBeAttached();
		await expect(chart.scope.getByText('Trigger', { exact: true })).toBeHidden();
		await expect(chart.chip('Options')).toBeVisible();
		await chart.chip('Sold out').click();
		await expect(chart.scope.getByRole('menuitemradio', { checked: true })).toHaveCount(0);
		await expect(chart.option('Rocky Road')).toBeFocused();
		await page.keyboard.press('Escape');
		await setLabels(chart, { blankStep: 'No name', moveStep: 'Shift {title}', menu: 'Choices' });
		await expect(chart.step('No name')).toBeVisible();
		await expect(chart.scope.getByRole('button', { name: 'Shift No name', exact: true })).toHaveCount(2);
		await expect(chart.chip('Choices')).toBeVisible();
	});

	test('the move control shows on keyboard focus only, and moves the card by 8px within the limits of a drag', async ({ page }) => {
		const chart = await open(page);
		const mover = chart.mover(trigger);
		await expect(mover).toHaveCSS('opacity', '0');
		await chart.step(trigger).focus();
		await page.keyboard.press('Tab');
		await expect(mover).toBeFocused();
		await expect(mover).toHaveCSS('opacity', '1');
		const [start] = (await chart.geometry([trigger])).cards;
		for (const key of ['ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowUp']) {
			await page.keyboard.press(key);
		}
		const steps = [[8, 0], [8, 8], [8, 16], [0, 16], [-8, 16], [-8, 8]];
		expect(await chart.events()).toEqual(steps.map(([dx, dy]) => ['step-moved', { id: 'trigger', dx, dy }]));
		const [moved] = (await chart.geometry([trigger])).cards;
		expect([moved.x - start.x, moved.y - start.y]).toEqual([-8, 8]);

		// To the top left corner. At the limit a key moves nothing and fires nothing.
		await page.getByRole('button', { name: 'Clear the log' }).click();
		await mover.focus();
		for (let press = 0; press < 12; press++) {
			await page.keyboard.press('ArrowLeft');
			await page.keyboard.press('ArrowUp');
		}
		const limited = await chart.geometry([trigger, conditionCard]);
		expect(limited.cards[0].x).toBeCloseTo(canvasMargin, 1);
		expect(limited.cards[0].y).toBeCloseTo(canvasMargin + 30, 1);
		expectEdge(limited, 0, limited.cards[0], limited.cards[1]);
		const events = await chart.events();
		expect(events.at(-1)).toEqual(['step-moved', { id: 'trigger', dx: -70, dy: -16 }]);
		expect(new Set(events.map((event) => JSON.stringify(event))).size).toBe(events.length);
		// Other keys, and the arrows elsewhere, move nothing.
		await page.keyboard.press('Home');
		await chart.step(trigger).press('ArrowRight');
		expect(await chart.events()).toHaveLength(events.length);
	});

	for (const end of ['release', 'pointercancel', 'lost capture', 'removal', 'setFlow()'] as const) {
		test(`a drag that ends by ${end} leaves nothing behind, and the card drags and selects as before`, async ({ page }) => {
			await installProbe(page);
			const chart = await open(page);
			const step = chart.step(trigger);
			const listeners = await liveListeners(page);
			const styles = await documentStyles(page);
			const move = await chart.press(trigger);
			await move(20, 10);
			// No listener on the window or the document takes part in a drag.
			expect(await liveListeners(page)).toEqual(listeners);
			const reached = await chart.geometry([trigger]);
			const id = await lastPointerId(page);
			if (end === 'pointercancel') {
				await step.dispatchEvent('pointercancel', { pointerId: id });
				expect(await step.evaluate((element, id) => element.hasPointerCapture(id), id)).toBe(false);
			} else if (end === 'lost capture') {
				await step.evaluate((element, id) => element.releasePointerCapture(id), id);
			} else if (end === 'removal') {
				await putBack(chart);
			} else if (end === 'setFlow()') {
				await chart.setFlow(demo);
			}
			if (end !== 'release') {
				await move(30, 10);
			}
			await page.mouse.up();
			await move(0, 0);
			await move(6, 6);
			expect(await chart.geometry([trigger])).toEqual(reached);
			await expect(step).toHaveAttribute('aria-pressed', 'false');
			expect(await page.evaluate(() => getSelection()?.type)).toBe('None');
			expect(await liveListeners(page)).toEqual(listeners);
			expect(await documentStyles(page)).toEqual(styles);
			expect(await framesStillRequested(page)).toBe(false);

			const first = ['step-moved', { id: 'trigger', dx: 20, dy: 10 }];
			const silent = end === 'removal' || end === 'setFlow()';
			expect(await chart.events()).toEqual(silent ? [] : [first]);
			await chart.drag(trigger, -5, 0);
			await step.click();
			await expect(step).toHaveAttribute('aria-pressed', 'true');
			expect(await chart.events()).toEqual([...silent ? [] : [first], ['step-moved', { id: 'trigger', dx: 15, dy: 10 }], ['step-selected', { id: 'trigger' }]]);
		});
	}

	test('a drag ends when the primary button goes up while another is down, and a second pointer does not join it', async ({ page }) => {
		await installProbe(page);
		const chart = await open(page);
		const move = await chart.press(trigger);
		await move(10, 0);
		const id = await lastPointerId(page);
		for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
			await chart.step(trigger).dispatchEvent(type, { pointerId: id + 1, buttons: 1, clientX: 5, bubbles: true });
		}
		await move(12, 0);
		await page.mouse.down({ button: 'middle' });
		await page.mouse.up();
		await move(40, 0);
		expect(await chart.events()).toEqual([['step-moved', { id: 'trigger', dx: 12, dy: 0 }]]);
		await page.mouse.up({ button: 'middle' });
	});

	test('a press focuses the step card without moving focus elsewhere, and a press on a source chip leaves focus where it is', async ({ page }) => {
		const chart = await open(page);
		await chart.step(trigger).click();
		await expect(chart.step(trigger)).toBeFocused();
		await chart.scope.getByText('order', { exact: true }).last().click();
		await expect(chart.step(trigger)).toBeFocused();
		await chart.chip('flavor').click();
		await chart.scope.getByText('order', { exact: true }).last().click();
		await expect(chart.option('flavor')).toBeFocused();
	});

	test('a menu by keyboard: opens on the checked row, moves around the ends, picks and closes', async ({ page }) => {
		const chart = await open(page);
		const chip = chart.chip('topping');
		await chip.focus();
		await page.keyboard.press('Enter');
		await expect(chart.option('topping')).toBeFocused();
		for (const [key, name] of [['ArrowUp', 'flavor'], ['ArrowUp', 'scoops'], ['ArrowDown', 'flavor'], ['ArrowDown', 'topping'], ['ArrowDown', 'size']]) {
			await page.keyboard.press(key);
			await expect(chart.option(name)).toBeFocused();
		}
		await page.keyboard.press('Enter');
		await expect(chart.options).toHaveCount(0);
		await expect(chart.chip('size')).toBeFocused();
		await page.keyboard.press('Space');
		await expect(chart.option('size')).toBeFocused();
		await expect(chart.option('size')).toHaveAttribute('aria-checked', 'true');
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Space');
		await expect(chart.chip('scoops')).toBeFocused();
		for (const key of ['Escape', 'Tab']) {
			await page.keyboard.press('Enter');
			await expect(chart.option('scoops')).toBeFocused();
			await page.keyboard.press(key);
			await expect(chart.options).toHaveCount(0);
			await expect(chart.chip('scoops')).toBeFocused();
		}
		const changed = (value: string): unknown => ['condition-changed', { stepId: 'cond', rowId: 'second', field: 'property', value }];
		expect(await chart.events()).toEqual([changed('size'), changed('scoops')]);
	});

	test('a held Enter opens a menu once, and Escape is used up only while one is open', async ({ page }) => {
		const chart = await open(page);
		await page.evaluate(() => {
			document.addEventListener('keydown', (event) => {
				if (event.key === 'Escape') {
					document.title = `Escape ${event.defaultPrevented}`;
				}
			});
		});
		await chart.chip('flavor').focus();
		await page.keyboard.down('Enter');
		await page.keyboard.down('Enter');
		await page.keyboard.down('Enter');
		await page.keyboard.up('Enter');
		await expect(chart.option('flavor')).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(page).toHaveTitle('Escape true');
		await page.keyboard.press('Escape');
		await expect(page).toHaveTitle('Escape false');
	});

	test('a menu is not cut off with its card at the top of the canvas', async ({ page }) => {
		const chart = await open(page);
		await chart.drag(conditionCard, 0, -900);
		await chart.chip('Rocky Road').click();
		await animationsDone(page);
		const chip = await box(chart.chip('Rocky Road'));
		const menu = await chart.menuBox();
		expect(menu.y + menu.height).toBeCloseTo(chip.y - 6, 0);
		expect(menu.x + menu.width).toBeCloseTo(chip.x + chip.width, 0);
		await chart.option('Rocky Road').click({ position: { x: 4, y: 4 } });
		await expect(chart.options).toHaveCount(0);
	});

	test('a menu opens below its chip without room above, in a scrolling, transformed container, and follows the chip', async ({ page, browserName }) => {
		await open(page);
		const stage = page.getByRole('region', { name: 'Overlay stage' });
		const scroller = stage.getByRole('group', { name: 'Scrolling box' });
		const chip = stage.getByRole('button', { name: 'topping', exact: true });
		// The chip near the top of the viewport.
		await chip.evaluate((element) => window.scrollBy(0, element.getBoundingClientRect().top - 100));
		await chip.click();
		await animationsDone(page);
		const last = stage.getByRole('menuitemradio', { name: 'scoops' });
		const first = stage.getByRole('menuitemradio', { name: 'flavor' });
		const at = await box(chip);
		expect((await box(first)).y).toBeCloseTo(at.y + at.height + 6 + 4, 0);
		expect((await box(first)).x).toBeCloseTo(at.x + 4, 0);
		// Below the edge of the scrolling box, and still on top there.
		await expect(last).toBeInViewport({ ratio: 1 });
		await scroller.evaluate((element) => element.scrollBy(0, 30));
		if (browserName !== 'webkit') {
			// WebKit's scroll anchoring scrolls the page back by as much (decision 0033).
			await expect.poll(async () => (await box(chip)).y).toBeCloseTo(at.y - 30, 0);
		}
		await expect.poll(async () => (await box(first)).y - (await box(chip)).y).toBeCloseTo(at.height + 10, 0);
		await last.click();
		await expect(stage.getByRole('button', { name: 'scoops', exact: true })).toBeFocused();
	});

	test('a menu taller than the viewport scrolls inside it', async ({ page }) => {
		const chart = await open(page);
		await page.setViewportSize({ width: 375, height: 300 });
		const options = Array.from({ length: 20 }, (_, index) => ({ name: `Flavor ${index}` }));
		await chart.setFlow({ steps: [{ ...condStep, conditions: [{ ...firstRow, property: { value: 'Flavor 19', options, menuWidth: 900 } }] }], edges: [] });
		await chart.chip('Flavor 19').click();
		await animationsDone(page);
		const menu = await chart.menuBox();
		expect(menu.y).toBeCloseTo(8, 0);
		expect(menu.height).toBeCloseTo(284, 0);
		expect(menu.width).toBeLessThanOrEqual(359);
		await expect(chart.option('Flavor 19')).toBeInViewport({ ratio: 1 });
	});

	test('setFlow() adds and removes steps and edges, and keeps the nodes and the offsets of what stays', async ({ page }) => {
		const chart = await open(page);
		await chart.drag(trigger, 20, 5);
		await chart.drag(conditionCard, -10, 0);
		const marked: Array<[Locator, string]> = [[chart.step(trigger), 'step'], [chart.chip('flavor'), 'first'], [chart.chip('topping'), 'second']];
		for (const [locator, name] of marked) {
			await mark(locator, name);
		}
		const before = await chart.geometry([trigger, conditionCard]);
		// Another order, a new card at its measured height, a new edge, and one step with an offset of the host's.
		await chart.setFlow({
			steps: [extra, { ...condStep, conditions: [secondRow, firstRow], dx: 4 }, triggerStep],
			edges: [{ from: 'cond', to: 'extra' }, ...demo.edges],
		});
		const after = await chart.geometry([trigger, conditionCard, 'Send a receipt']);
		const [first, second, third] = after.cards;
		expect(first).toEqual(before.cards[0]);
		expect(second.x - before.cards[1].x).toBeCloseTo(14, 1);
		expect(third.height).toBeGreaterThan(56);
		// The engines round a card's height by up to half a pixel.
		expect(Math.abs(third.y - (second.y + second.height) - rowGap)).toBeLessThan(0.6);
		expectEdge(after, 0, second, third);
		expectEdge(after, 1, first, second);
		await expect(chart.chips.nth(0)).toHaveText('topping');
		for (const [locator, name] of marked) {
			await expect(locator).toHaveAttribute('data-test-mark', name);
		}

		await chart.setFlow({ steps: [condStep, extra], edges: [{ from: 'cond', to: 'extra' }] });
		const fewer = await chart.geometry([conditionCard, 'Send a receipt']);
		expect(fewer.connectors).toHaveLength(1);
		expectEdge(fewer, 0, fewer.cards[0], fewer.cards[1]);
		await expect(chart.step(trigger)).toHaveCount(0);
		await expect(chart.chip('flavor')).toHaveAttribute('data-test-mark', 'first');
		// A step that comes back starts at its place.
		await chart.setFlow(demo);
		const back = await chart.geometry([trigger]);
		expect(back.cards[0].x).toBeCloseTo((back.canvas.width - 300) / 2, 1);
		expect(await chart.events()).toHaveLength(2);
	});

	test('a condition row that moves to another card keeps its nodes, its focus and its icon', async ({ page }) => {
		const chart = await open(page);
		const chip = chart.chip('topping');
		await mark(chip, 'second');
		await chip.focus();
		await chart.setFlow({
			steps: [triggerStep, { ...condStep, conditions: [firstRow] }, { ...condStep, id: 'other', row: 2, conditions: [secondRow] }],
			edges: [],
		});
		await expect(chip).toHaveAttribute('data-test-mark', 'second');
		await expect(chip).toBeFocused();
		await chip.click();
		await chart.option('size').click();
		expect(await chart.events()).toEqual([['condition-changed', { stepId: 'other', rowId: 'second', field: 'property', value: 'size' }]]);
	});

	test('when the control that has focus goes, focus moves to the next card, or the previous one', async ({ page }) => {
		const chart = await open(page);
		const all: Flow = { steps: [triggerStep, condStep, extra], edges: [] };
		await chart.setFlow(all);
		// Its row goes, and its card stays.
		await chart.chip('topping').focus();
		await chart.setFlow({ ...all, steps: [triggerStep, { ...condStep, conditions: [firstRow] }, extra] });
		await expect(chart.step('Send a receipt')).toBeFocused();
		// Its card goes.
		await chart.chip('flavor').focus();
		await chart.setFlow({ ...all, steps: [triggerStep, extra] });
		await expect(chart.step('Send a receipt')).toBeFocused();
		// The last card goes: the previous one.
		await chart.setFlow({ ...all, steps: [triggerStep] });
		await expect(chart.step(trigger)).toBeFocused();
		// The step becomes a condition card, without a row and then with one.
		await chart.setFlow({ steps: [{ ...triggerStep, conditions: [] }], edges: [] });
		await expect(chart.mover(trigger)).toBeFocused();
		await chart.setFlow({ steps: [condStep, extra], edges: [] });
		await expect(chart.chip('flavor')).toBeFocused();
		// Without focus inside, an update takes none.
		await chart.chip('flavor').blur();
		await chart.setFlow(demo);
		expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
	});

	test('an open menu stays while its step, row and field do, and otherwise closes', async ({ page }) => {
		const chart = await open(page);
		await chart.chip('flavor').click();
		await page.keyboard.press('ArrowDown');
		await expect(chart.option('topping')).toBeFocused();
		await mark(chart.option('topping'), 'option');
		const withOptions = (names: string[]): Flow => ({
			steps: [extra, { ...condStep, conditions: [{ ...firstRow, property: { value: 'size', options: names.map((name) => ({ name })) } }] }],
			edges: [],
		});
		await chart.setFlow(withOptions(['size', 'topping', 'color']));
		await setLabels(chart, {});
		await expect(chart.options).toHaveText(['size', 'topping', 'color'].map((name) => new RegExp(name)));
		await expect(chart.option('topping')).toBeFocused();
		await expect(chart.option('topping')).toHaveAttribute('data-test-mark', 'option');
		await expect(chart.option('size')).toHaveAttribute('aria-checked', 'true');
		// The row that has focus goes.
		await chart.setFlow(withOptions(['color', 'size']));
		await expect(chart.option('size')).toBeFocused();
		// Every option goes, and they come back.
		await chart.setFlow(withOptions([]));
		await expect(chart.options).toHaveCount(0);
		await expect(chart.chip('size')).toBeFocused();
		await expect(chart.chip('size')).toHaveAttribute('aria-expanded', 'true');
		await chart.setFlow(withOptions(['color', 'size']));
		await expect(chart.option('size')).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(chart.chip('size')).toBeFocused();
		// Without options it does not open.
		await chart.setFlow(withOptions([]));
		await page.keyboard.press('Enter');
		await expect(chart.chip('size')).toHaveAttribute('aria-expanded', 'false');

		await chart.setFlow(demo);
		await chart.chip('topping').click();
		await chart.setFlow({ steps: [triggerStep, { ...condStep, conditions: [firstRow] }], edges: [] });
		await expect(chart.options).toHaveCount(0);
		await expect(chart.step(trigger)).toBeFocused();
		expect(await chart.events()).toEqual([]);
	});

	test('a value below has a line of its own, also when it is short', async ({ page }) => {
		const chart = await open(page);
		const short: Condition = { ...secondRow, property: { value: 'size', options: [] }, value: { value: '1', options: [] } };
		await chart.setFlow({ steps: [{ ...condStep, conditions: [short] }], edges: [] });
		const [property, value] = [await box(chart.chip('size')), await box(chart.chip('1'))];
		expect(value.y).toBeGreaterThanOrEqual(property.y + property.height);
		// Under the source chip, which is left of the property.
		expect(value.x).toBeLessThan(property.x);
	});

	test('an icon the host replaces shows in its card or its row', async ({ page }) => {
		const chart = await open(page);
		for (const slot of ['icon-trigger', 'source-icon-second']) {
			await chart.element.evaluate((element, slot) => {
				const icon = document.createElement('img');
				icon.alt = `New ${slot}`;
				icon.slot = slot;
				icon.src = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"/>';
				element.querySelector(`[slot='${slot}']`)?.replaceWith(icon);
			}, slot);
		}
		const [card, tile] = [await box(chart.step(trigger)), await box(chart.scope.getByAltText('New icon-trigger'))];
		expect(tile.width).toBeCloseTo(16, 0);
		expect(tile.x).toBeGreaterThan(card.x);
		expect(tile.y).toBeGreaterThan(card.y);
		expect(tile.y + tile.height).toBeLessThan(card.y + card.height);
		// On the line of its own row, left of the property.
		const [chip, source] = [await box(chart.chip('topping')), await box(chart.scope.getByAltText('New source-icon-second'))];
		expect(source.width).toBeCloseTo(12, 0);
		expect(source.x).toBeLessThan(chip.x);
		expect(source.y).toBeGreaterThan(chip.y);
		expect(source.y + source.height).toBeLessThan(chip.y + chip.height);
	});

	test('the highlight stays on the focused option when the options change order', async ({ page }) => {
		const chart = await open(page);
		await chart.chip('flavor').focus();
		await page.keyboard.press('Enter');
		await expect(chart.option('flavor')).toBeFocused();
		const property = { ...firstRow.property, options: [...firstRow.property.options].reverse() };
		await chart.setFlow({ ...demo, steps: [triggerStep, { ...condStep, conditions: [{ ...firstRow, property }, secondRow] }] });
		await expect(chart.option('flavor')).toBeFocused();
		// It looks as it does once focus has gone to another option and come back.
		const menu = chart.scope.getByRole('menu', { name: 'Options' });
		const shoot = async () => {
			await animationsDone(page);
			await dropEndedAnimations(page);
			// A new layer each time, so that the whole menu is drawn afresh. Where Chromium draws
			// only a part again, it anti-aliases the corners of the focus ring a shade apart.
			for (const layer of ['auto', 'transform']) {
				await menu.evaluate((element, layer) => element.style.setProperty('will-change', layer), layer);
				await framesDrawn(page);
			}
			return menu.screenshot();
		};
		const reordered = await shoot();
		await page.keyboard.press('ArrowUp');
		await expect(chart.option('flavor')).not.toBeFocused();
		await page.keyboard.press('ArrowDown');
		await expect(chart.option('flavor')).toBeFocused();
		expect((await comparePngs(page, reordered, await shoot())).differing).toBe(0);
	});

	test('an empty chart takes a step and gives it up again', async ({ page }) => {
		const chart = await open(page);
		await chart.setFlow({ steps: [], edges: [] });
		await expect(chart.scope.getByRole('group', { name: 'Workflow' }).getByRole('button')).toHaveCount(0);
		await chart.setFlow({ steps: [{ ...extra, row: -3 }], edges: [] });
		await expect(chart.step('Send a receipt')).toBeVisible();
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await FlowchartDriver.open(page, 'catalog', { theme });
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), field: themeValue('--theme-bui-surface-field', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', field: 'var(--global-bui-color-gray-293)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', field: 'var(--global-bui-color-white)' },
			};
			const controls: string[] = [];
			for (const [name, { text, field }] of Object.entries(instances)) {
				const container = page.getByRole('region', { name, exact: true });
				const title = container.getByText(trigger, { exact: true });
				const [color, background] = await computeIn(page, [{ property: 'color', value: text }, { property: 'background-color', value: field }]);
				await expect(title, `${name}: text`).toHaveCSS('color', color);
				await expect(container.getByRole('button', { name: 'flavor', exact: true }), `${name}: chip`).toHaveCSS('background-color', background);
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

	test('detaching with a menu open leaves no timer, frame, observer or listener, and reconnecting gives one event per action', async ({ page }) => {
		await trackPending(page);
		await installProbe(page);
		const chart = await open(page);
		await animationsDone(page);
		const documentListeners = await liveListeners(page);
		const before = await pending(page);
		await chart.drag(trigger, 20, 0);
		const moved = await chart.geometry([trigger, conditionCard]);
		await chart.chip('flavor').click();
		// Without the other charts, whatever is pending is the fixture's.
		await page.evaluate(() => {
			for (const other of document.querySelectorAll('bui-flowchart:not([data-example="fixture"])')) {
				other.remove();
			}
			const element = document.querySelector('bui-flowchart');
			const home = element?.parentElement;
			element?.remove();
			Object.assign(window, { putBack: () => element && home?.append(element) });
		});
		expect(await pending(page)).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });
		expect(await liveListeners(page)).toEqual(documentListeners);
		await page.evaluate(() => (window as unknown as { putBack: () => void }).putBack());
		const after = await pending(page);
		expect(after.listeners).toBeGreaterThan(0);
		expect(before.listeners % after.listeners).toBe(0);
		// The canvas and two cards.
		expect(after.observed).toBe(3);

		expect(await chart.geometry([trigger, conditionCard])).toEqual(moved);
		await expect(chart.options).toHaveCount(0);
		await expect(chart.chip('flavor')).toHaveAttribute('aria-expanded', 'false');
		await page.getByRole('button', { name: 'Clear the log' }).click();
		await chart.drag(trigger, -5, 0);
		await chart.step(trigger).click();
		await chart.chip('flavor').click();
		await chart.option('size').click();
		expect((await chart.events()).map(([type]) => type)).toEqual(['step-moved', 'step-selected', 'condition-changed']);
	});
});
