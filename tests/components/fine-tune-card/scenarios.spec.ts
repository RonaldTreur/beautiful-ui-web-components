// Shared FineTuneCard scenarios. Each block runs on the React reference route
// and on the catalog page with the same actions, in Chromium, Firefox and
// WebKit. Where the sides differ, each is checked against its own value
// (expected.ts, decision 0029). What only one side has is in
// reference.spec.ts and port.spec.ts.

import { expect, test } from '@playwright/test';
import { FineTuneCardDriver, fixtureUrl, sides } from '../../drivers/fine-tune-card.ts';
import { animationsDone } from '../../support/animations.ts';
import { installProbe, lastPointerId } from '../records-table/support.ts';
import { type ChangedDetail, referenceNoOption, start, tune01, tune03 } from './expected.ts';

for (const side of sides) {
	const port = side === 'catalog';
	const noOption = port ? null : referenceNoOption;

	/** `state` with other values, as this side reports it before an option is chosen. */
	const withValues = (values: Record<string, number>, state: ChangedDetail = start): ChangedDetail =>
		({ ...state, values: { ...state.values, ...values }, option: state.option ?? noOption });

	test.describe(`FineTuneCard on the ${side}`, () => {
		test('refuses an unknown dataset or frame instead of falling back', async ({ page }) => {
			for (const search of ['dataset=nope', 'frame=nope']) {
				await page.goto(`${fixtureUrl(side).split('?')[0]}?${search}`);
				await expect(page.getByRole('alert')).toContainText('nope');
			}
		});

		test('TUNE-01 · arrow keys change a field by one step, and by ten with Shift, up to its limits', async ({ page }) => {
			const card = await FineTuneCardDriver.open(page, side);
			await card.expectEdited(false);
			const expected: ChangedDetail[] = [];
			const values: Record<string, number> = {};
			for (const step of tune01) {
				await card.slider(step.label).focus();
				await page.keyboard.press(step.press);
				await card.expectValue(step.label, step.value);
				values[step.key] = step.value;
				if (!('same' in step) || !port) {
					expected.push(withValues(values));
				}
			}
			expect(await card.events()).toEqual(expected);
			await card.expectEdited(true);

			// Home, End and the Page keys do nothing.
			for (const key of ['Home', 'End', 'PageUp', 'PageDown']) {
				await page.keyboard.press(key);
			}
			await card.expectValue('Radius', 0);
			expect(await card.events()).toEqual(expected);
		});

		test('TUNE-02 · each layout and each option is chosen in turn, and chosen again', async ({ page }) => {
			const card = await FineTuneCardDriver.open(page, side);
			const expected: ChangedDetail[] = [];
			await card.expectLayout('row');
			for (const layout of ['col', 'grid', 'grid', 'row'] as const) {
				const same = expected.at(-1)?.layout === layout;
				await card.layout(layout).click();
				await card.expectLayout(layout);
				await card.expectEdited(layout !== 'row');
				if (!same || !port) {
					expected.push({ ...withValues({}), layout });
				}
			}
			await expect(card.trigger).toHaveText('Select type');
			for (const [option, label] of [['seasonal', 'Seasonal'], ['classic', 'Classic'], ['classic', 'Classic'], ['limited', 'Limited']]) {
				const same = expected.at(-1)?.option === option;
				await card.choose(label);
				await expect(card.trigger).toHaveText(label);
				await expect(card.rows).toHaveCount(0);
				await card.expectEdited(true);
				if (!same || !port) {
					expected.push({ ...withValues({}), option });
				}
			}
			expect(await card.events()).toEqual(expected);
		});

		for (const { name, typed, ...results } of tune03) {
			test(`TUNE-03 · typing ${name}`, async ({ page }) => {
				const card = await FineTuneCardDriver.open(page, side);
				const { value, events } = results[port ? 'port' : 'reference'];
				await card.input('W').selectText();
				if (typed === '') {
					await page.keyboard.press('Backspace');
				}
				await page.keyboard.type(typed);
				await page.keyboard.press('Tab');
				await card.expectValue('W', value);
				expect(await card.events()).toEqual(events.map((width) => withValues({ width })));
			});
		}

		test('TUNE-04 · a drag changes the value by one step for each 2px, in both directions to both limits', async ({ page }) => {
			const card = await FineTuneCardDriver.open(page, side);
			const move = await card.press('Radius');
			const reached: number[] = [];
			for (const [dx, value] of [[20, 38], [-10, 23], [-300, 0], [-310, 0], [400, 64], [410, 64], [30, 43]]) {
				await move(dx);
				await card.expectValue('Radius', value);
				// A move at a limit leaves the value: the reference still reports it.
				if (!port || reached.at(-1) !== value) {
					reached.push(value);
				}
			}
			await page.mouse.up();
			await move(0);
			await move(4);
			await card.expectValue('Radius', 43);
			expect(await card.events()).toEqual(reached.map((radius) => withValues({ radius })));
			await card.expectEdited(true);

			// Back to the start.
			const again = await card.press('Radius');
			await again(-30);
			await page.mouse.up();
			await card.expectValue('Radius', 28);
			await card.expectEdited(false);
		});

		test('TUNE-05 · a pointercancel ends a drag in the port; in the reference the value goes on following the pointer', async ({ page }) => {
			await installProbe(page);
			const card = await FineTuneCardDriver.open(page, side);
			const move = await card.press('Opacity');
			await move(-20);
			await card.expectValue('Opacity', 90);
			await card.slider('Opacity').dispatchEvent('pointercancel', { pointerId: await lastPointerId(page) });
			await move(-10);
			await card.expectValue('Opacity', port ? 90 : 95);
			await page.mouse.up();
		});

		test('TUNE-06 · after lost capture and a release elsewhere, the pointer over the label changes the value in the reference only', async ({ page }) => {
			await installProbe(page);
			const card = await FineTuneCardDriver.open(page, side);
			const move = await card.press('Opacity');
			await move(-20);
			await card.expectValue('Opacity', 90);
			await card.slider('Opacity').evaluate((slider, id) => slider.releasePointerCapture(id), await lastPointerId(page));
			await page.mouse.move(2, 2);
			await page.mouse.up();
			await move(-10);
			await card.expectValue('Opacity', port ? 90 : 95);
		});

		test('TUNE-07 · another button than the primary one drags in the reference only', async ({ page }) => {
			const card = await FineTuneCardDriver.open(page, side);
			// The middle button, as the right one opens a menu of the browser's.
			const move = await card.press('Opacity', 'middle');
			await move(-20);
			await page.mouse.up({ button: 'middle' });
			await card.expectValue('Opacity', port ? 100 : 90);
		});

		test('TUNE-08 · a press focuses the label, and a click then moves focus to the input in the reference only', async ({ page }) => {
			const card = await FineTuneCardDriver.open(page, side);
			await card.press('Opacity');
			await expect(card.slider('Opacity')).toBeFocused();
			await page.mouse.up();
			await expect(port ? card.slider('Opacity') : card.input('Opacity')).toBeFocused();
			// A press on the suffix goes to the input on both sides.
			await card.scope.getByText('%', { exact: true }).click();
			await expect(card.input('Opacity')).toBeFocused();
		});

		test('TUNE-09 · steps above 1, values below zero and text that looks like HTML', async ({ page }) => {
			const card = await FineTuneCardDriver.open(page, side, { dataset: 'mixed' });
			await expect(card.scope.getByText('Cone &amp; <b>cup</b>', { exact: true })).toBeVisible();
			await card.expectValue('Shift', -5);
			await card.expectValue('<i>N</i>', 2);
			await card.slider('Turn').press('ArrowUp');
			await card.expectValue('Turn', 105);
			await card.slider('Turn').press('Shift+ArrowDown');
			await card.expectValue('Turn', 0);
			await card.slider('Shift').press('Shift+ArrowUp');
			await card.expectValue('Shift', 5);
			// 2px is a whole step of 15.
			const move = await card.press('Turn');
			await move(4);
			await page.mouse.up();
			await card.expectValue('Turn', 30);
			// The suffix is not part of the slider's value.
			await expect(card.slider('Turn')).not.toHaveAttribute('aria-valuetext');
			await card.choose('<b>One</b>');
			await expect(card.trigger).toHaveText('<b>One</b>');
		});

		test('TUNE-10 · with reduced motion each step ends at once', async ({ browser }) => {
			const context = await browser.newContext({ reducedMotion: 'reduce' });
			const page = await context.newPage();
			const card = await FineTuneCardDriver.open(page, side);
			await card.layout('grid').click();
			await card.choose('Classic');
			await card.slider('W').press('ArrowUp');
			await animationsDone(page);
			await card.expectLayout('grid');
			await card.expectEdited(true);
			await card.expectValue('W', 325);
			// In seconds: upstream's cap of 0.01ms.
			expect(await card.layout('grid').evaluate((button) => parseFloat(getComputedStyle(button).transitionDuration))).toBe(0.00001);
			await context.close();
		});
	});
}
