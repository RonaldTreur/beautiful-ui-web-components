// Checks of <bui-search-list> that have no counterpart on the reference:
// accessible names, the host API, events across reconnection, theming
// (THEME-01), reduced motion and an automated accessibility check. They run on
// the catalog page in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiSearchList } from '../../../packages/ui/src/components/search-list/index.ts';
import { SearchListDriver, parseLoggedEvent } from '../../drivers/search-list.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { focusEventReplacement, replacementItems, sevenItems, unusualItems } from './dataset.ts';
import {
	blankExpected,
	catalogDemoExpected,
	copiedItemsExpected,
	liveSearchExpected,
	multilineExpected,
	arrivingExpected,
	paddedItemExpected,
	pressExpected,
	reconnectExpected,
	repeatedExpected,
	resultsListName,
	search02,
	search05,
	sevenItemsExpected,
	teardownExpected,
} from './expected.ts';

const themes = ['light', 'dark'] as const;

/** Resolves once every animation in the element's shadow tree has finished, so colours are final. */
async function animationsFinished(locator: Locator): Promise<void> {
	await locator.evaluate((element) => Promise.all(
		(element.shadowRoot?.getAnimations() ?? []).map((animation) => animation.finished),
	).then(() => undefined));
}

/** The labels the catalog's "Custom labels" example sets. */
const customLabels = {
	placeholder: 'Search tasks…',
	ariaLabel: 'Search tasks',
	emptyTitle: 'Nothing matches',
	emptyHint: 'Try a shorter word',
	clearLabel: 'Clear the task search',
	resultsLabel: 'Matching tasks',
};

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

/**
 * The background a located element is painted on: its own, or that of the
 * nearest ancestor with one, crossing shadow roots.
 */
async function paintedBackground(locator: Locator): Promise<string> {
	return locator.evaluate((element) => {
		for (let node: Element | null = element; node; node = node.parentElement ?? (node.getRootNode() as ShadowRoot).host ?? null) {
			const background = getComputedStyle(node).backgroundColor;
			if (background !== 'rgba(0, 0, 0, 0)' && background !== 'transparent') {
				return background;
			}
		}
		return 'transparent';
	});
}

test.describe('bui-search-list on the catalog page', () => {
	test('the field, the results and the clear button have accessible names', async ({ page }) => {
		const search = await SearchListDriver.open(page, 'catalog');
		const results = search.scope.getByRole('list', { name: resultsListName, exact: true });
		await expect(results.getByRole('listitem')).toHaveCount(sevenItemsExpected.initialResults.length);
		await expect(results.getByRole('button')).toHaveText(sevenItemsExpected.initialResults);

		await search.field.fill(search05.query);
		await expect(search.clearButton).toBeVisible();
	});

	for (const theme of themes) {
		test(`an automated accessibility check passes in the ${theme} theme`, async ({ page }) => {
			const search = await SearchListDriver.open(page, 'catalog', { theme });
			// Show the clear button and the results that remain.
			await search.field.fill(search05.query);
			await search.expectResults(search05.resultsBefore);
			await animationsFinished(search.element);
			expect(await axeViolations(page)).toEqual([]);

			// And the empty message, whose hint uses the muted ink for contrast.
			await search.field.fill(search02.unmatched);
			await expect(search.emptyTitle).toBeVisible();
			await animationsFinished(search.element);
			expect(await axeViolations(page)).toEqual([]);
		});
	}

	test('setLabels overrides every visible string and accessible name, and a later call starts from the defaults', async ({ page }) => {
		await SearchListDriver.open(page, 'catalog');
		const example = region(page, 'Custom labels');
		const field = example.getByRole('textbox', { name: customLabels.ariaLabel, exact: true });
		await expect(field).toHaveAttribute('placeholder', customLabels.placeholder);
		await expect(example.getByRole('list', { name: customLabels.resultsLabel, exact: true })).toBeVisible();

		await field.fill('plan');
		await expect(example.getByRole('button', { name: customLabels.clearLabel, exact: true })).toBeVisible();
		await field.fill(search02.unmatched);
		await expect(example.getByText(customLabels.emptyTitle, { exact: true })).toBeVisible();
		await expect(example.getByText(customLabels.emptyHint, { exact: true })).toBeVisible();

		const events: string[] = [];
		await page.exposeFunction('recordEvent', (type: string) => events.push(type));
		await example.locator('bui-search-list').evaluate((element: BuiSearchList) => {
			const record = (event: Event) => (window as unknown as { recordEvent: (type: string) => void }).recordEvent(event.type);
			element.addEventListener('query-changed', record);
			element.addEventListener('result-selected', record);
			element.setLabels({ emptyTitle: 'Still nothing' });
		});
		const defaults = sevenItems.labels;
		await expect(example.getByText('Still nothing', { exact: true })).toBeVisible();
		await expect(example.getByText(defaults.emptyHint, { exact: true })).toBeVisible();
		const defaultField = example.getByRole('textbox', { name: defaults.ariaLabel, exact: true });
		await expect(defaultField).toHaveAttribute('placeholder', defaults.placeholder);
		await expect(defaultField).toHaveValue(search02.unmatched);
		await expect(example.getByRole('button', { name: sevenItemsExpected.clearButtonName, exact: true })).toBeVisible();
		expect(events, 'changing labels dispatches no event').toEqual([]);
	});

	test('setItems and setLabels refuse input of the wrong shape and keep their state', async ({ page }) => {
		const search = await SearchListDriver.open(page, 'catalog');
		const errors = await search.element.evaluate((element: BuiSearchList, length) => {
			const attempts: Array<() => void> = [
				() => element.setItems('Forecast' as unknown as string[]),
				() => element.setItems([1] as unknown as string[]),
				() => element.setItems(null as unknown as string[]),
				() => element.setLabels(null as unknown as object),
				() => element.setLabels({ placholder: 'Typo' } as unknown as object),
				() => element.setLabels({ placeholder: 3 } as unknown as object),
				() => element.setItems(new Array<string>(length)),
			];
			return attempts.map((attempt) => {
				try {
					attempt();
					return 'no error';
				} catch (error) {
					return error instanceof TypeError ? 'TypeError' : String(error);
				}
			});
		}, unusualItems.sparseLength);
		expect(errors).toEqual(Array(7).fill('TypeError'));
		await search.expectResults(sevenItemsExpected.initialResults);
		await expect(search.field).toHaveAttribute('placeholder', sevenItems.labels.placeholder);
	});

	test('setItems keeps a copy, so later changes to the host\'s array do not show', async ({ page }) => {
		const search = await SearchListDriver.open(page, 'catalog');
		await search.element.evaluate((element: BuiSearchList, given) => {
			const items: string[] = [...given];
			element.setItems(items);
			items.push('Added later');
			items[0] = 'Changed later';
		}, copiedItemsExpected.items);
		await search.expectResults(copiedItemsExpected.results);
	});

	test('an item that shows nothing, invisible characters included, is named by blankResultLabel and reports itself as given', async ({ page }) => {
		const search = await SearchListDriver.open(page, 'catalog');
		await search.replaceItems(unusualItems.blank);
		await search.expectResults(blankExpected.results);

		await search.element.evaluate(
			(element: BuiSearchList, labels) => element.setLabels(labels),
			{ ...sevenItems.labels, blankResultLabel: blankExpected.renamed },
		);
		await search.expectResults(blankExpected.resultsAfterRenaming);

		await search.result(blankExpected.resultsAfterRenaming[blankExpected.chosen], blankExpected.chosen).click();
		expect(await search.events()).toEqual(blankExpected.events);
	});

	test('a line break in an item, padded or not, reads as one space in its name, the field, the query and matching', async ({ page }) => {
		const search = await SearchListDriver.open(page, 'catalog');
		await search.replaceItems(unusualItems.multiline);
		await search.expectResults(multilineExpected.results);

		await search.result(multilineExpected.choose).click();
		await expect(search.field).toHaveValue(multilineExpected.field);
		await search.expectResults(multilineExpected.resultsAfterChoosing);
		expect(await search.events()).toEqual(multilineExpected.events);

		await search.field.fill(multilineExpected.typed);
		await search.expectResults(multilineExpected.resultsAfterTyping);

		const { padded } = multilineExpected;
		await search.field.fill('');
		const logged = (await search.events()).length;
		await search.result(padded.choose).click();
		await expect(search.field).toHaveValue(padded.field);
		await search.expectResults(padded.resultsAfterChoosing);
		expect((await search.events()).slice(logged)).toEqual(padded.events);

		await search.field.fill(padded.typed);
		await search.expectResults(padded.resultsAfterTyping);
	});

	test('a replacement that removes the focused result moves focus to the field before the result goes, so a host sees no lost focus', async ({ page }) => {
		const errors: Error[] = [];
		page.on('pageerror', (error) => errors.push(error));
		const search = await SearchListDriver.open(page, 'catalog');
		await search.replaceItems(focusEventReplacement.before);
		await search.result(focusEventReplacement.focused).focus();

		// A host that replaces the items when focus leaves the element. Focus never
		// leaves it here, so this does not run.
		await search.element.evaluate((element: BuiSearchList, items) => {
			element.addEventListener('focusout', () => element.setItems(items), { once: true });
		}, focusEventReplacement.fromFocusEvent);
		await search.replaceItems(focusEventReplacement.replacement);

		await search.expectResults(focusEventReplacement.replacement);
		expect(await search.focusPlace()).toBe('field');
		expect(errors).toEqual([]);
	});

	test('items set from a focus event during an update apply once that update has finished', async ({ page }) => {
		const errors: Error[] = [];
		page.on('pageerror', (error) => errors.push(error));
		const search = await SearchListDriver.open(page, 'catalog');
		await search.replaceItems(focusEventReplacement.before);
		await search.result(focusEventReplacement.focused).focus();

		// The move of focus to the field dispatches focusout inside the shadow
		// root while the update runs. Setting items from there re-enters it.
		await search.element.evaluate((element: BuiSearchList, items) => {
			element.shadowRoot?.addEventListener('focusout', () => element.setItems(items), { once: true });
		}, focusEventReplacement.fromFocusEvent);
		await search.replaceItems(focusEventReplacement.replacement);

		await search.expectResults(focusEventReplacement.fromFocusEvent);
		expect(await search.focusPlace()).toBe('field');
		expect(errors).toEqual([]);
	});

	test('a parent that removes the element when a result is chosen gets the whole choice in one event', async ({ page }) => {
		const errors: Error[] = [];
		page.on('pageerror', (error) => errors.push(error));
		await SearchListDriver.open(page, 'catalog');
		await page.evaluate((items) => {
			const picker = document.createElement('section');
			picker.setAttribute('aria-label', 'Picker');
			const element = document.createElement('bui-search-list');
			element.setItems(items);
			picker.append(element);
			document.querySelector('main')?.append(picker);
			const received: string[] = [];
			Reflect.set(window, 'pickerEvents', received);
			picker.addEventListener('query-changed', (event) => {
				if (event instanceof CustomEvent) {
					received.push(`query-changed ${JSON.stringify(event.detail)}`);
				}
			});
			picker.addEventListener('result-selected', (event) => {
				if (event instanceof CustomEvent) {
					received.push(`result-selected ${JSON.stringify(event.detail)}`);
					element.remove();
				}
			});
		}, sevenItems.items);
		const picker = region(page, 'Picker');
		await picker.getByRole('button', { name: teardownExpected.choose, exact: true }).click();

		await expect(picker.getByRole('textbox')).toHaveCount(0);
		const received = await page.evaluate(() => Reflect.get(window, 'pickerEvents') as string[]);
		expect(received.map(parseLoggedEvent)).toEqual(teardownExpected.events);
		expect(errors).toEqual([]);
	});

	test('a live-search host that sets filtered items on every query finds the chosen record by index', async ({ page }) => {
		const errors: Error[] = [];
		page.on('pageerror', (error) => errors.push(error));
		await SearchListDriver.open(page, 'catalog');
		await page.evaluate((records) => {
			const host = document.createElement('section');
			host.setAttribute('aria-label', 'Live search');
			const element = document.createElement('bui-search-list');
			let supplied = [...records];
			const refresh = (query: string): void => {
				supplied = records.filter((record) => record.toLowerCase().includes(query.toLowerCase()));
				element.setItems(supplied);
			};
			const received: string[] = [];
			const chosen: string[] = [];
			Reflect.set(window, 'liveSearch', { received, chosen });
			host.addEventListener('query-changed', (event) => {
				if (event instanceof CustomEvent) {
					received.push(`query-changed ${JSON.stringify(event.detail)}`);
					refresh(event.detail.query);
				}
			});
			host.addEventListener('result-selected', (event) => {
				if (event instanceof CustomEvent) {
					received.push(`result-selected ${JSON.stringify(event.detail)}`);
					chosen.push(supplied[event.detail.index]);
					refresh(event.detail.query);
				}
			});
			element.setItems(supplied);
			host.append(element);
			document.querySelector('main')?.append(host);
		}, unusualItems.liveSearch);
		const host = region(page, 'Live search');
		const results = host.getByRole('list', { name: resultsListName }).getByRole('button');
		await expect(results).toHaveText(liveSearchExpected.results);
		await host.getByRole('button', { name: liveSearchExpected.choose, exact: true }).click();

		await expect(results).toHaveText(liveSearchExpected.resultsAfterChoosing);
		const { received, chosen } = await page.evaluate(() => Reflect.get(window, 'liveSearch') as { received: string[]; chosen: string[] });
		expect(chosen, 'the record at the reported index of the array the host last supplied').toEqual([liveSearchExpected.record]);
		expect(received.map(parseLoggedEvent)).toEqual(liveSearchExpected.events);
		expect(errors).toEqual([]);
	});

	test('an item padded with a long run of spaces is matched without stalling', async ({ page }) => {
		const search = await SearchListDriver.open(page, 'catalog');
		await search.field.fill(paddedItemExpected.query);
		const { before, spaces, after } = unusualItems.padded;
		const elapsed = await search.element.evaluate((element: BuiSearchList, item) => {
			const start = performance.now();
			element.setItems([item]);
			return performance.now() - start;
		}, `${before}${' '.repeat(spaces)}${after}`);

		await expect(search.element.getByRole('list', { name: resultsListName }).getByRole('button')).toHaveCount(paddedItemExpected.results);
		expect(elapsed).toBeLessThan(paddedItemExpected.withinMs);
	});

	test('a pointer click that ends on another result than its press chooses nothing, and the keyboard and a fresh click still choose', async ({ page }) => {
		const search = await SearchListDriver.open(page, 'catalog');
		const { press, replacement, resultsAfter, underPointer, abandoned } = pressExpected;

		// What a browser dispatches when the results move under a held press:
		// the press on one result, the click on the one now in its place.
		await search.result(press).dispatchEvent('pointerdown');
		await search.replaceItems(replacementItems[replacement]);
		await search.expectResults(resultsAfter);
		await search.result(underPointer).dispatchEvent('pointerup');
		await search.result(underPointer).dispatchEvent('click', { detail: 1 });
		await expect(search.field).toHaveValue('');
		expect(await search.events()).toEqual([]);

		// A press left without a click does not stop the keyboard choosing another result.
		await search.result(abandoned).dispatchEvent('pointerdown');
		await search.result(underPointer).focus();
		await page.keyboard.press('Enter');
		await expect(search.field).toHaveValue(underPointer);
		expect(await search.events()).toEqual(pressExpected.eventsForChoosing);
	});

	test('the catalog\'s replacement demo, followed as written, keeps a focused result and moves focus from a dropped one', async ({ page }) => {
		const search = await SearchListDriver.open(page, 'catalog');
		const demo = region(page, catalogDemoExpected.section);
		const status = demo.getByRole('status');
		const { maxShiftTabs, focus, waitMs } = catalogDemoExpected;
		const steps: ReadonlyArray<{ button: string; results: readonly string[]; focusAfter: string }> = [
			{ button: catalogDemoExpected.keep, results: catalogDemoExpected.resultsAfterKeeping, focusAfter: `result ${focus}` },
			{ button: catalogDemoExpected.drop, results: catalogDemoExpected.resultsAfterDropping, focusAfter: catalogDemoExpected.focusAfterDropping },
		];
		for (const [index, { button, results, focusAfter }] of steps.entries()) {
			if (index > 0) {
				await search.replaceItems(sevenItems.items);
			}
			// As a keyboard reader: press the button, then Shift+Tab back to the result.
			await demo.getByRole('button', { name: button, exact: true }).focus();
			await page.keyboard.press('Enter');
			for (let key = 0; key < maxShiftTabs && await search.focusPlace() !== `result ${focus}`; key++) {
				await page.keyboard.press('Shift+Tab');
			}
			expect(await search.focusPlace(), `at most ${maxShiftTabs} Shift+Tab presses reach ${focus}`).toBe(`result ${focus}`);
			await expect(status).toHaveText(`Replaced: ${button}.`, { timeout: waitMs * 2 });
			await search.expectResults(results);
			expect(await search.focusPlace()).toBe(focusAfter);
		}
	});

	test('a press released outside the element does not stop a later click choosing', async ({ page }) => {
		const search = await SearchListDriver.open(page, 'catalog');
		const { abandoned, press } = pressExpected;
		const box = await search.result(abandoned).boundingBox();
		if (!box) {
			throw new Error(`${abandoned} has no box.`);
		}
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		await page.mouse.down();
		await page.mouse.move(1, 1, { steps: 4 });
		await page.mouse.up();
		// A click with no press of its own, as assistive technology may send.
		await search.result(press).dispatchEvent('click', { detail: 1 });
		await expect(search.field).toHaveValue(press);
	});

	test('data set before connection renders, and after detaching and reconnecting twice one action dispatches one event', async ({ page }) => {
		const search = await SearchListDriver.open(page, 'catalog');

		// A new element, given items and labels before it is in the document.
		await page.evaluate((items) => {
			const container = document.createElement('section');
			container.setAttribute('aria-label', 'Early data');
			const element = document.createElement('bui-search-list');
			element.setItems(items);
			element.setLabels({ ariaLabel: 'Early search' });
			container.append(element);
			document.querySelector('main')?.append(container);
		}, replacementItems.dropsCompare);
		const fresh = region(page, 'Early data');
		await expect(fresh.getByRole('list', { name: resultsListName }).getByRole('button')).toHaveText(replacementItems.dropsCompare);
		await expect(fresh.getByRole('textbox', { name: 'Early search' })).toBeVisible();

		// The fixture, detached, given new items while detached, and reconnected twice.
		await search.element.evaluate((element: BuiSearchList, items) => {
			const parent = element.parentElement;
			if (!parent) {
				throw new Error('The fixture has no parent.');
			}
			element.remove();
			element.setItems(items);
			parent.append(element);
			element.remove();
			parent.append(element);
		}, replacementItems[reconnectExpected.items]);
		await search.expectResults(reconnectExpected.results);

		await search.field.pressSequentially(reconnectExpected.type);
		await search.result(reconnectExpected.choose).click();
		expect(await search.events()).toEqual(reconnectExpected.events);
	});

	test('a removed copy of a repeated item moves focus to the field, and each copy reports its own index', async ({ page }) => {
		const search = await SearchListDriver.open(page, 'catalog', { dataset: 'repeated' });
		await search.result(repeatedExpected.repeated, 1).focus();
		await search.replaceItems(replacementItems.repeatedOnce);
		await search.expectResults(repeatedExpected.resultsAfterOneCopy);
		expect(await search.focusPlace()).toBe('field');

		await search.replaceItems(replacementItems.repeatedKept);
		await search.result(repeatedExpected.repeated, 1).click();
		expect(await search.events()).toEqual(repeatedExpected.eventsForSecondCopy);
	});

	test('results fade in over 200ms, as upstream\'s do', async ({ page }) => {
		const search = await SearchListDriver.open(page, 'catalog');
		await search.field.fill(search05.query);
		const durations = await search.result(search05.resultsBefore[0]).evaluate((button) => button.getAnimations()
			.filter((animation) => animation instanceof CSSAnimation)
			.map((animation) => animation.effect?.getComputedTiming().duration));
		expect(durations).toEqual([200]);
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await SearchListDriver.open(page, 'catalog', { theme });
			const instances = {
				'Unthemed': {
					surface: themeValue('--theme-bui-surface-card', theme),
					text: themeValue('--theme-bui-text-default', theme),
				},
				'Container override': {
					surface: 'var(--global-bui-color-gray-209)',
					text: 'var(--global-bui-color-blue-788)',
				},
				'Instance override': {
					surface: 'var(--global-bui-color-green-958)',
					text: themeValue('--theme-bui-text-default', theme),
				},
			};
			const controls: string[] = [];
			for (const [name, tokens] of Object.entries(instances)) {
				const container = region(page, name);
				const field = container.getByRole('textbox', { name: sevenItems.labels.ariaLabel });
				const result = container.getByRole('button', { name: sevenItems.items[0], exact: true });
				const [surface, text] = await computeIn(page, [
					{ property: 'background-color', value: tokens.surface },
					{ property: 'color', value: tokens.text },
				]);
				expect(await paintedBackground(field), `${name}: card surface`).toBe(surface);
				await expect(result, `${name}: result text`).toHaveCSS('color', text);
				// The styled host's own font family and size do not reach inside.
				await expect(result).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(result).toHaveCSS('font-size', '13px');
				const control = container.getByRole('button', { name: 'Surrounding control' });
				controls.push(await control.evaluate((element) => {
					const style = getComputedStyle(element);
					return [style.backgroundColor, style.color, style.fontFamily, style.fontStyle].join(' | ');
				}));
			}
			// The overrides leave the surrounding controls as the host styled them.
			expect(new Set(controls).size).toBe(1);
		});
	}
});

interface Point {
	x: number;
	y: number;
}

/** The centre of a located element. */
async function centre(locator: Locator): Promise<Point> {
	const box = await locator.boundingBox();
	if (!box) {
		throw new Error(`${locator} has no box.`);
	}
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Holds a touch at `point` while `whileHeld` runs, then lifts it there. It
 * lifts at once, so the press stays a tap and does not become a long press.
 */
async function holdTouch(page: Page, point: Point, whileHeld: () => Promise<void>): Promise<void> {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
	await whileHeld();
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	await cdp.detach();
}

/** Where the hosted element's result named `name` is. Its host's root may be closed, so locators cannot reach it. */
async function hostedResultCentre(page: Page, name: string): Promise<Point> {
	return page.evaluate((wanted) => {
		const { element } = Reflect.get(window, 'hosted') as { element: HTMLElement };
		const result = [...element.shadowRoot?.querySelectorAll('button') ?? []].find((button) => button.textContent === wanted);
		const box = result?.getBoundingClientRect();
		if (!box) {
			throw new Error(`No result named ${wanted}.`);
		}
		return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	}, name);
}

test.describe('bui-search-list under touch', () => {
	test.use({ hasTouch: true });
	test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium lets a test hold a touch while the page changes.');

	test('a replacement between touch and release chooses nothing, and the next tap chooses the result under it', async ({ page }) => {
		const search = await SearchListDriver.open(page, 'catalog');
		const { press, replacement, resultsAfter, underPointer } = pressExpected;
		const point = await centre(search.result(press));

		await holdTouch(page, point, () => search.replaceItems(replacementItems[replacement]));
		await search.expectResults(resultsAfter);
		await expect(search.field).toHaveValue('');
		expect(await search.events()).toEqual([]);

		await page.touchscreen.tap(point.x, point.y);

		await expect(search.field).toHaveValue(underPointer);
		expect(await search.events()).toEqual(pressExpected.eventsForChoosing);
	});

	test('a mouse click elsewhere while a touch is held does not let the touch choose the result moved under it', async ({ page }) => {
		const search = await SearchListDriver.open(page, 'catalog');
		const { press, replacement, resultsAfter, underPointer } = pressExpected;
		const point = await centre(search.result(press));
		const elsewhere = await centre(page.getByRole('heading', { name: 'Events', exact: true }));

		await holdTouch(page, point, async () => {
			await search.replaceItems(replacementItems[replacement]);
			await page.mouse.click(elsewhere.x, elsewhere.y);
		});
		await search.expectResults(resultsAfter);
		await expect(search.field).toHaveValue('');
		expect(await search.events()).toEqual([]);

		await page.touchscreen.tap(point.x, point.y);
		await expect(search.field).toHaveValue(underPointer);
		expect(await search.events()).toEqual(pressExpected.eventsForChoosing);
	});

	test('a result that arrives under a touch which began on no result is not chosen', async ({ page }) => {
		const search = await SearchListDriver.open(page, 'catalog', { dataset: 'empty' });
		const field = await search.field.boundingBox();
		if (!field) {
			throw new Error('The field has no box.');
		}
		// Below the field, where the first result appears.
		const point = { x: field.x + field.width / 2, y: field.y + field.height + arrivingExpected.belowField };

		await holdTouch(page, point, () => search.replaceItems(replacementItems[arrivingExpected.items]));
		await search.expectResults(replacementItems[arrivingExpected.items]);
		await expect(search.field).toHaveValue('');
		expect(await search.events()).toEqual([]);

		await page.touchscreen.tap(point.x, point.y);
		await expect(search.field).toHaveValue(arrivingExpected.first);
		expect(await search.events()).toEqual(arrivingExpected.eventsForChoosing);
	});

	for (const mode of ['open', 'closed'] as const) {
		test(`inside a host's ${mode} shadow root, a replacement between touch and release chooses nothing`, async ({ page }) => {
			await SearchListDriver.open(page, 'catalog');
			await page.evaluate(({ mode: rootMode, items }) => {
				const host = document.createElement('section');
				host.setAttribute('aria-label', 'Hosted');
				const root = host.attachShadow({ mode: rootMode });
				const element = document.createElement('bui-search-list');
				element.setItems(items);
				root.append(element);
				const events: string[] = [];
				element.addEventListener('result-selected', (event) => events.push(`result-selected ${JSON.stringify(event.detail)}`));
				Reflect.set(window, 'hosted', { element, events });
				document.querySelector('main')?.prepend(host);
			}, { mode, items: sevenItems.items });
			const { press, replacement, underPointer } = pressExpected;
			const hostedEvents = async (): Promise<unknown[]> => (await page.evaluate(() => (Reflect.get(window, 'hosted') as { events: string[] }).events)).map(parseLoggedEvent);
			const point = await hostedResultCentre(page, press);

			await holdTouch(page, point, () => page.evaluate((items) => {
				(Reflect.get(window, 'hosted') as { element: BuiSearchList }).element.setItems(items);
			}, replacementItems[replacement]));
			await expect.poll(() => hostedResultCentre(page, underPointer)).toEqual(point);
			expect(await hostedEvents()).toEqual([]);

			await page.touchscreen.tap(point.x, point.y);
			await expect.poll(hostedEvents).toEqual(pressExpected.eventsForChoosing);
		});
	}
});

test.describe('bui-search-list with reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });

	test('reaches the same usable state without waiting for motion', async ({ page }) => {
		const search = await SearchListDriver.open(page, 'catalog');
		await search.field.fill(search05.query);
		const result = search.result(search05.resultsBefore[1]);
		// Only the keyframe animation: under reduced motion base.css gives every property a 0.01ms transition.
		const durations = await result.evaluate((button) => button.getAnimations()
			.filter((animation) => animation instanceof CSSAnimation)
			.map((animation) => Number(animation.effect?.getComputedTiming().duration)));
		expect(durations).toHaveLength(1);
		// 0.01ms, which Firefox reports a hair under.
		expect(durations[0]).toBeLessThanOrEqual(0.01);
		await expect(result).toHaveCSS('opacity', '1');

		// The highlight reaches the row at once, without settling transitions.
		const rows = search05.resultsBefore.map((name) => search.result(name));
		await rows[1].hover();
		await expect.poll(() => search.highlightedResults(rows, { settle: false }), { timeout: 1000 }).toEqual([1]);

		await result.click();
		await expect(search.field).toHaveValue(search05.resultsBefore[1]);
		await search.expectResults([search05.resultsBefore[1]]);
	});

	test('a highlighted result does not stay highlighted after the element is detached and reattached', async ({ page }) => {
		const search = await SearchListDriver.open(page, 'catalog');
		const rows = sevenItemsExpected.initialResults.map((name) => search.result(name));
		await page.mouse.move(0, 0);
		await rows[1].focus();
		await expect.poll(() => search.highlightedResults(rows)).toEqual([1]);

		await search.element.evaluate((element) => {
			const parent = element.parentElement;
			element.remove();
			parent?.append(element);
		});
		expect(await search.focusPlace()).toBe('page');
		await expect.poll(() => search.highlightedResults(rows)).toEqual([]);

		await rows[2].hover();
		await expect.poll(() => search.highlightedResults(rows)).toEqual([2]);
	});
});
