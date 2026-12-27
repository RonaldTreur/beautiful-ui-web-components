// What only the port has: the host contract (the attributes, the methods and
// the event), how a drag ends, replacing data while the person edits, the
// menu's focus and keys, stable nodes, cleanup on detaching, theming
// (THEME-01) and an automated accessibility check. They run on the catalog
// page in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiFineTuneCard, FineTuneCardLabels } from '../../../packages/ui/src/components/fine-tune-card/index.ts';
import { FineTuneCardDriver } from '../../drivers/fine-tune-card.ts';
import { animationsDone } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { documentStyles, framesStillRequested, installProbe, lastPointerId, liveListeners } from '../records-table/support.ts';
import { demo } from './dataset.ts';
import { type ChangedDetail, start } from './expected.ts';

const themes = ['light', 'dark'] as const;
const [width, height, radius, opacity] = demo.fields;

const open = (page: Page): Promise<FineTuneCardDriver> => FineTuneCardDriver.open(page, 'catalog');

const withValues = (values: Record<string, number>): ChangedDetail => ({ ...start, values: { ...start.values, ...values } });

/** Sets properties as a host does. */
async function set(card: FineTuneCardDriver, values: Partial<Pick<BuiFineTuneCard, 'heading' | 'layout' | 'option'>>): Promise<void> {
	await card.element.evaluate((element: BuiFineTuneCard, values) => {
		Object.assign(element, values);
	}, values);
}

async function setValues(card: FineTuneCardDriver, values: Record<string, number>): Promise<void> {
	await card.element.evaluate((element: BuiFineTuneCard, values) => element.setValues(values), values);
}

async function setLabels(card: FineTuneCardDriver, labels: Partial<FineTuneCardLabels>): Promise<void> {
	await card.element.evaluate((element: BuiFineTuneCard, labels) => element.setLabels(labels), labels);
}

test.describe('bui-fine-tune-card on the catalog page', () => {
	for (const theme of themes) {
		for (const dataset of ['demo', 'mixed'] as const) {
			test(`an automated accessibility check passes in the ${theme} theme with ${dataset}: at rest, changed, focused and with the menu open`, async ({ page }) => {
				const card = await FineTuneCardDriver.open(page, 'catalog', { theme, dataset });
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
				// Every card on the page, on the overridden surfaces too, with a focused label on the changed field's tint.
				const main = page.getByRole('main');
				for (const slider of await main.getByRole('slider').all()) {
					await slider.press(await slider.getAttribute('aria-valuenow') === await slider.getAttribute('aria-valuemax') ? 'ArrowDown' : 'ArrowUp');
				}
				// The page's log scrolls once it is long, which is not the card's.
				await page.getByRole('button', { name: 'Clear the log' }).click();
				await main.getByRole('slider').last().focus();
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
				await card.slider(dataset === 'demo' ? 'W' : 'Shift').press('ArrowUp');
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
				await card.openMenu();
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
			});
		}
	}

	test('every control has a role, a name and a state', async ({ page }) => {
		const card = await open(page);
		await card.slider('W').press('ArrowUp');
		await card.layout('col').click();
		await card.choose('Classic');
		await card.openMenu();
		await expect(card.scope).toMatchAriaSnapshot(`
			- text: Flavor card Edited
			- paragraph: Layout
			- button "row layout"
			- button "col layout" [pressed]
			- button "grid layout"
			- slider "W"
			- textbox "W value": "325"
			- slider "H"
			- textbox "H value": "96"
			- slider "Radius"
			- textbox "Radius value": "28"
			- slider "Opacity"
			- textbox "Opacity value": "100"
			- text: "% Type"
			- button "Classic" [expanded]
			- button "Seasonal"
			- button "Classic"
			- button "Limited"
		`);
		await expect(card.slider('W')).toHaveAttribute('aria-valuemin', '40');
		await expect(card.slider('W')).toHaveAttribute('aria-valuemax', '999');
		await expect(card.row('Classic')).toHaveAttribute('aria-current', 'true');
		await expect(card.row('Seasonal')).not.toHaveAttribute('aria-current');
	});

	test('the event bubbles, crosses the shadow root, comes after the card shows the change and gives each listener a snapshot', async ({ page }) => {
		const card = await open(page);
		const seen = await card.element.evaluate((element: BuiFineTuneCard) => {
			const seen: unknown[] = [];
			document.addEventListener('fine-tune-changed', (event) => {
				const { detail, bubbles, composed, cancelable, target } = event as CustomEvent<ChangedDetail>;
				const pressed = element.shadowRoot?.querySelector('[aria-pressed="true"]')?.getAttribute('aria-label');
				seen.push({ detail: structuredClone(detail), bubbles, composed, cancelable, own: target === element, pressed, layout: element.layout });
				detail.values.width = 1;
				detail.layout = 'row';
				detail.option = 'limited';
			});
			for (const name of ['grid layout', 'col layout']) {
				element.shadowRoot?.querySelector<HTMLElement>(`[aria-label="${name}"]`)?.click();
			}
			return seen;
		});
		const shared = { bubbles: true, composed: true, cancelable: false, own: true };
		expect(seen).toEqual([
			{ ...shared, detail: { ...start, layout: 'grid' }, pressed: 'grid layout', layout: 'grid' },
			{ ...shared, detail: { ...start, layout: 'col' }, pressed: 'col layout', layout: 'col' },
		]);
		await card.expectValue('W', 324);
		await expect(card.trigger).toHaveText('Select type');
	});

	test('a host write shows, fires nothing, and falls back for a value it does not know', async ({ page }) => {
		const card = await open(page);
		await set(card, { heading: 'Sign', layout: 'grid', option: 'limited' });
		await expect(card.scope.getByText('Sign', { exact: true })).toBeVisible();
		await card.expectLayout('grid');
		await expect(card.trigger).toHaveText('Limited');
		await card.expectEdited(true);

		await set(card, { layout: 'diagonal', option: 'nope' });
		await card.expectLayout('row');
		await expect(card.trigger).toHaveText('Select type');
		await card.expectEdited(false);
		// The person's own choice is the first change that is reported, and the attributes follow it.
		await card.choose('Seasonal');
		await card.layout('col').click();
		expect(await card.events()).toEqual([{ ...start, option: 'seasonal' }, { ...start, layout: 'col', option: 'seasonal' }]);
		await expect(card.element).toHaveAttribute('option', 'seasonal');
		await expect(card.element).toHaveAttribute('layout', 'col');

		await card.element.evaluate((element) => {
			element.removeAttribute('layout');
			element.removeAttribute('option');
		});
		await card.expectLayout('row');
		await card.expectEdited(false);
		// The option an attribute names can come later.
		await set(card, { option: 'late' });
		await card.setOptions([...demo.options, { key: 'late', label: 'Late' }]);
		await expect(card.trigger).toHaveText('Late');
	});

	test('setValues() rounds, limits and leaves other fields; setFields() starts over', async ({ page }) => {
		const card = await open(page);
		await setValues(card, { width: 100.6, height: 5, opacity: 400 });
		await card.expectValue('W', 101);
		await card.expectValue('H', 24);
		await card.expectValue('Radius', 28);
		await card.expectValue('Opacity', 100);
		await card.expectEdited(true);
		await setValues(card, { width: 324, height: 96 });
		await card.expectEdited(false);
		await setValues(card, { radius: 1 });
		await card.setFields([{ ...radius, value: 7 }, width]);
		await card.expectValue('Radius', 7);
		await card.expectValue('W', 324);
		await expect(card.scope.getByRole('slider')).toHaveCount(2);
		await card.expectEdited(false);
		await card.setFields([]);
		await expect(card.scope.getByRole('slider')).toHaveCount(0);
		expect(await card.events()).toEqual([]);
	});

	test('every method refuses what it does not take with a TypeError and keeps its state', async ({ page }) => {
		const card = await open(page);
		await card.slider('W').press('ArrowUp');
		const accepted = await card.element.evaluate((element: BuiFineTuneCard) => {
			const field = { key: 'a', label: 'A', value: 1, min: 0, max: 2 };
			const calls: Record<string, () => void> = {};
			const refuse = (method: 'setFields' | 'setValues' | 'setOptions' | 'setLabels', inputs: unknown[]): void => inputs.forEach((input, index) => {
				calls[`${method} ${index}`] = () => (element[method] as (input: unknown) => void)(input);
			});
			refuse('setFields', [
				undefined, null, {}, 'a', [null], ['a'], [[]],
				...[
					{ key: '' }, { key: 1 }, { label: '' }, { label: ' \u200b' }, { label: 1 }, { value: NaN }, { value: '1' }, { min: -Infinity }, { max: Infinity },
					{ min: 3, max: 2, value: 3 }, { value: 3 }, { value: -1 }, { step: 0 }, { step: -1 }, { step: NaN }, { suffix: 1 },
				].map((wrong) => [{ ...field, ...wrong }]),
				[field, { ...field, label: 'B' }],
			]);
			refuse('setValues', [undefined, null, [], 1, { nope: 1 }, { width: NaN }, { width: '1' }, { width: 50, nope: 1 }]);
			refuse('setOptions', [undefined, {}, [null], [{ key: '', label: 'A' }], [{ key: 'a', label: ' ' }], [{ key: 'a' }], [{ key: 'a', label: 'A' }, { key: 'a', label: 'B' }]]);
			refuse('setLabels', [undefined, null, [], { nope: 'A' }, { type: ' ' }, { type: 1 }]);
			return Object.entries(calls).filter(([, call]) => {
				try {
					call();
					return true;
				} catch (error) {
					return !(error instanceof TypeError);
				}
			}).map(([name]) => name);
		});
		expect(accepted).toEqual([]);
		await card.expectValue('W', 325);
		await card.expectValue('Opacity', 100);
		await card.openMenu();
		await expect(card.rows).toHaveText(['Seasonal', 'Classic', 'Limited']);
		await expect(card.scope.getByText('Type', { exact: true })).toBeVisible();
	});

	test('the methods work before the element connects, and it keeps copies', async ({ page }) => {
		await open(page);
		await page.getByRole('main').evaluate((main) => {
			const element = document.createElement('bui-fine-tune-card');
			const fields = [{ key: 'a', label: 'Alpha', value: 1, min: 0, max: 20 }];
			const options = [{ key: 'x', label: 'Ex' }];
			element.setFields(fields);
			element.setValues({ a: 2 });
			element.setOptions(options);
			element.setLabels({ fieldValue: '$& {label}' });
			fields[0].max = 2;
			options[0].label = 'Changed';
			main.append(element);
		});
		await page.getByRole('slider', { name: 'Alpha', exact: true }).press('ArrowUp');
		await expect(page.getByRole('textbox', { name: '$& Alpha', exact: true })).toHaveValue('3');
		await page.locator('bui-fine-tune-card').last().getByRole('button', { name: 'Select type' }).click();
		await expect(page.getByRole('button', { name: 'Ex', exact: true })).toBeVisible();
	});

	test('Enter commits a draft and keeps focus, and a number that rounds to the same value fires nothing', async ({ page }) => {
		const card = await open(page);
		const input = card.input('W');
		await input.fill('200');
		await expect(card.slider('W')).toHaveAttribute('aria-valuenow', '324');
		expect(await card.events()).toEqual([]);
		await page.keyboard.press('Enter');
		await card.expectValue('W', 200);
		await expect(input).toBeFocused();
		await input.fill('200.4');
		await page.keyboard.press('Enter');
		await expect(input).toHaveValue('200');
		await input.blur();
		expect(await card.events()).toEqual([withValues({ width: 200 })]);
		// A press on a field's label takes focus, so a draft elsewhere is committed before the drag starts.
		await input.fill('300');
		const move = await card.press('H');
		await move(2);
		await page.mouse.up();
		expect((await card.events()).slice(1)).toEqual([withValues({ width: 300 }), withValues({ width: 300, height: 97 })]);
	});

	test('replacing data with a draft in a field: only what the host names is replaced', async ({ page }) => {
		const card = await open(page);
		const input = card.input('W');
		await input.fill('12');
		await setValues(card, { height: 50 });
		await setLabels(card, { fieldValue: '{label} value' });
		await set(card, { heading: 'Sign', layout: 'col', option: 'classic' });
		await card.setOptions(demo.options.slice(1));
		await expect(input).toHaveValue('12');
		await expect(input).toBeFocused();
		await setValues(card, { width: 500 });
		await expect(input).toHaveValue('500');
		await expect(input).toBeFocused();

		await input.fill('77');
		await card.setFields([height, width]);
		await expect(input).toHaveValue('324');
		await expect(input).toBeFocused();
		await input.fill('88');
		await card.setFields([height]);
		await expect(card.layout('row')).toBeFocused();
		expect(await card.events()).toEqual([]);
	});

	test('replacing data during a drag: only what the host names ends it', async ({ page }) => {
		const card = await open(page);
		let move = await card.press('Opacity');
		await move(-10);
		await setValues(card, { width: 500 });
		await setLabels(card, {});
		await set(card, { layout: 'grid', option: 'classic' });
		await card.setOptions(demo.options);
		await move(-20);
		await card.expectValue('Opacity', 90);
		await setValues(card, { opacity: 50 });
		await move(-40);
		await card.expectValue('Opacity', 50);
		await page.mouse.up();

		move = await card.press('Opacity');
		await move(-10);
		await card.expectValue('Opacity', 45);
		await card.setFields(demo.fields);
		await move(-40);
		await page.mouse.up();
		await card.expectValue('Opacity', 100);
		// The pointer went on over the field beside it. The press selects no text there, which WebKit on Linux would give focus.
		expect(await page.evaluate(() => getSelection()?.type)).toBe('None');
		await expect(card.slider('Opacity')).toBeFocused();
		expect((await card.events()).map(({ values }) => values.opacity)).toEqual([95, 90, 45]);
	});

	for (const end of ['release', 'pointercancel', 'lost capture', 'another button', 'removal'] as const) {
		test(`a drag that ends by ${end} leaves nothing behind, and the label drags again`, async ({ page }) => {
			await installProbe(page);
			const card = await open(page);
			const slider = card.slider('Opacity');
			const listeners = await liveListeners(page);
			const styles = await documentStyles(page);
			const move = await card.press('Opacity', end === 'another button' ? 'middle' : 'left');
			await move(-20);
			// No listener on the window or the document takes part in a drag.
			expect(await liveListeners(page)).toEqual(listeners);
			const value = end === 'another button' ? 100 : 90;
			await card.expectValue('Opacity', value);
			if (end === 'pointercancel') {
				await slider.dispatchEvent('pointercancel', { pointerId: await lastPointerId(page) });
				expect(await slider.evaluate((element, id) => element.hasPointerCapture(id), await lastPointerId(page))).toBe(false);
			} else if (end === 'lost capture') {
				await slider.evaluate((element, id) => element.releasePointerCapture(id), await lastPointerId(page));
			} else if (end === 'removal') {
				await card.element.evaluate((element) => {
					const { parentElement } = element;
					element.remove();
					parentElement?.append(element);
				});
			}
			if (end !== 'release') {
				await move(-30);
			}
			await page.mouse.up({ button: end === 'another button' ? 'middle' : 'left' });
			await move(0);
			await move(-6);
			await card.expectValue('Opacity', value);
			expect(await liveListeners(page)).toEqual(listeners);
			expect(await documentStyles(page)).toEqual(styles);
			expect(await framesStillRequested(page)).toBe(false);

			const again = await card.press('Opacity');
			await again(-10);
			await page.mouse.up();
			await card.expectValue('Opacity', value - 5);
			expect((await card.events()).map(({ values }) => values.opacity)).toEqual(value === 100 ? [95] : [90, 85]);
		});
	}

	test('a drag ends when the primary button goes up while another is down, and a second pointer does not join it', async ({ page }) => {
		await installProbe(page);
		const card = await open(page);
		const move = await card.press('Opacity');
		await move(-10);
		const id = await lastPointerId(page);
		for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
			await card.slider('Opacity').dispatchEvent(type, { pointerId: id + 1, buttons: 1, clientX: 5, bubbles: true });
		}
		await card.expectValue('Opacity', 95);
		await page.mouse.down({ button: 'middle' });
		await page.mouse.up();
		await move(-30);
		await card.expectValue('Opacity', 95);
		await page.mouse.up({ button: 'middle' });
	});

	test('the menu by keyboard: opens on the selected row or the first, moves around the ends, chooses and closes', async ({ page }) => {
		const card = await open(page);
		await card.trigger.focus();
		await page.keyboard.press('Enter');
		await expect(card.row('Seasonal')).toBeFocused();
		for (const [key, label] of [['ArrowUp', 'Limited'], ['ArrowDown', 'Seasonal'], ['ArrowDown', 'Classic'], ['ArrowUp', 'Seasonal'], ['ArrowDown', 'Classic']]) {
			await page.keyboard.press(key);
			await expect(card.row(label)).toBeFocused();
		}
		await page.keyboard.press('Enter');
		await expect(card.trigger).toHaveAttribute('aria-expanded', 'false');
		await expect(card.trigger).toBeFocused();
		await expect(card.trigger).toHaveText('Classic');

		await page.keyboard.press('Space');
		await expect(card.row('Classic')).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Space');
		await expect(card.trigger).toBeFocused();
		await expect(card.trigger).toHaveText('Limited');
		await expect(card.rows).toHaveCount(0);

		await page.keyboard.press('Enter');
		await page.keyboard.press('ArrowUp');
		await page.keyboard.press('Escape');
		await expect(card.rows).toHaveCount(0);
		await expect(card.trigger).toBeFocused();
		await expect(card.trigger).toHaveText('Limited');
		expect((await card.events()).map(({ option }) => option)).toEqual(['classic', 'limited']);
	});

	test('a held Enter opens the menu once, and Escape is used up only while it is open', async ({ page }) => {
		const card = await open(page);
		await page.evaluate(() => {
			document.addEventListener('keydown', (event) => {
				if (event.key === 'Escape') {
					document.title = `Escape ${event.defaultPrevented}`;
				}
			});
		});
		await card.trigger.focus();
		await page.keyboard.down('Enter');
		await page.keyboard.down('Enter');
		await page.keyboard.down('Enter');
		await page.keyboard.up('Enter');
		await expect(card.row('Seasonal')).toBeFocused();
		expect(await card.events()).toEqual([]);
		await page.keyboard.press('Escape');
		await expect(page).toHaveTitle('Escape true');
		await page.keyboard.press('Escape');
		await expect(page).toHaveTitle('Escape false');
	});

	test('the menu by pointer: opens above its button, and closes by the button, a choice and a press outside', async ({ page }) => {
		await installProbe(page);
		const card = await open(page);
		const listeners = await liveListeners(page);
		await card.openMenu();
		await expect(card.row('Seasonal')).toBeFocused();
		await animationsDone(page);
		const [last, button] = [await card.row('Limited').boundingBox(), await card.trigger.boundingBox()];
		expect((last?.y ?? 0) + (last?.height ?? 0)).toBeLessThan(button?.y ?? 0);
		await card.trigger.click();
		await expect(card.trigger).toHaveAttribute('aria-expanded', 'false');
		await expect(card.trigger).toBeFocused();

		await card.choose('Classic');
		await expect(card.trigger).toBeFocused();

		// A press inside the card counts as outside the menu, and so does one on the page.
		await card.openMenu();
		await card.input('W').click();
		await expect(card.rows).toHaveCount(0);
		await expect(card.input('W')).toBeFocused();
		await card.openMenu();
		await page.mouse.click(2, 2);
		await expect(card.rows).toHaveCount(0);
		expect(await liveListeners(page)).toEqual(listeners);
		expect(await card.events()).toHaveLength(1);
	});

	test('an open menu survives updates, and a focused row that goes gives focus to the button', async ({ page }) => {
		const card = await open(page);
		await card.openMenu();
		await page.keyboard.press('ArrowDown');
		const [seasonal, classic, limited] = demo.options;
		await card.setOptions([limited, classic, seasonal, { key: 'new', label: 'New' }]);
		await setLabels(card, { placeholder: 'Pick one' });
		await setValues(card, { width: 50 });
		await set(card, { layout: 'grid' });
		await expect(card.rows).toHaveText(['Limited', 'Classic', 'Seasonal', 'New']);
		await expect(card.row('Classic')).toBeFocused();
		await expect(card.trigger).toHaveText('Pick one');
		await card.setOptions([limited, seasonal]);
		await expect(card.rows).toHaveText(['Limited', 'Seasonal']);
		await expect(card.trigger).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await expect(card.row('Limited')).toBeFocused();
		// Without options the row of the menu goes, and focus with it.
		await card.setOptions([]);
		await expect(card.trigger).toBeHidden();
		await expect(card.scope.getByText('Type', { exact: true })).toBeHidden();
		await expect(card.layout('row')).toBeFocused();
		await card.setOptions(demo.options);
		await expect(card.trigger).toHaveAttribute('aria-expanded', 'false');
	});

	test('a field and an option keep their nodes while their key stays, wherever they move', async ({ page }) => {
		const card = await open(page);
		await card.openMenu();
		const marked: Array<[Locator, string]> = [
			[card.slider('W'), 'slider'], [card.input('W'), 'input'], [card.row('Classic'), 'row'], [card.layout('col'), 'layout'],
		];
		for (const [locator, name] of marked) {
			await mark(locator, name);
		}
		await card.setFields([opacity, { ...width, max: 400 }]);
		await card.setOptions([demo.options[1], demo.options[0]]);
		await card.layout('col').press('Enter');
		await setValues(card, { width: 41 });
		for (const [locator, name] of marked) {
			await expect(locator).toHaveAttribute('data-test-mark', name);
		}
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await FineTuneCardDriver.open(page, 'catalog', { theme });
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), field: themeValue('--theme-bui-surface-inset', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', field: 'var(--global-bui-color-gray-243)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', field: 'var(--global-bui-color-white)' },
			};
			const controls: string[] = [];
			for (const [name, { text, field }] of Object.entries(instances)) {
				const container = page.getByRole('region', { name, exact: true });
				const title = container.getByText(demo.heading, { exact: true });
				const [color, background] = await computeIn(page, [{ property: 'color', value: text }, { property: 'background-color', value: field }]);
				await expect(title, `${name}: text`).toHaveCSS('color', color);
				await expect(container.getByRole('button', { name: 'Select type' }), `${name}: surface`).toHaveCSS('background-color', background);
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

	test('detaching with the menu open leaves no timer, frame, observer or listener, and reconnecting gives one event per press', async ({ page }) => {
		await trackPending(page);
		await installProbe(page);
		const card = await open(page);
		await animationsDone(page);
		const documentListeners = await liveListeners(page);
		const before = await pending(page);
		await card.slider('W').press('ArrowUp');
		await card.openMenu();
		await page.evaluate(() => {
			const element = document.querySelector('bui-fine-tune-card[data-example="fixture"]');
			const home = element?.parentElement;
			element?.remove();
			Object.assign(window, { putBack: () => element && home?.append(element) });
		});
		const after = await pending(page);
		expect({ ...after, listeners: 0 }).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });
		expect(before.listeners - after.listeners).toBe(16);
		expect(await liveListeners(page)).toEqual(documentListeners);

		await page.evaluate(() => (window as unknown as { putBack: () => void }).putBack());
		expect((await pending(page)).listeners).toBe(before.listeners);
		await card.expectValue('W', 325);
		await expect(card.trigger).toHaveAttribute('aria-expanded', 'false');
		await card.layout('grid').click();
		await card.slider('W').press('ArrowUp');
		await card.choose('Classic');
		expect(await card.events()).toHaveLength(4);

		// A draft does not outlive the element's place in the page.
		await card.input('H').fill('abc');
		await page.evaluate(() => {
			document.querySelector('bui-fine-tune-card[data-example="fixture"]')?.remove();
			(window as unknown as { putBack: () => void }).putBack();
		});
		await card.expectValue('H', 96);
	});
});
