// What only the port has: the host contract (`working`, `variant`, `query`,
// the methods, the slot and the events), what can be reached while the trace
// is closed, its focus rules, stable nodes, cleanup on detaching, reduced
// motion, theming (THEME-01) and an automated accessibility check. They run on
// the catalog page in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiThinkingState } from '../../../packages/ui/src/components/thinking-state/index.ts';
import { ThinkingStateDriver } from '../../drivers/thinking-state.ts';
import { animationsDone, framesDrawn, shadowAnimationsFinished } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { tabReachesLinks } from '../../support/keyboard.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { coding, search, steps, unusualData } from './dataset.ts';
import { rowToggled, settled, sourceLinks, timelines, times } from './expected.ts';

const themes = ['light', 'dark'] as const;
const [stepsTimeline, , searchTimeline, codingTimeline] = timelines;

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

/** The header of an example: its first button. */
function headerIn(container: Locator): Locator {
	return container.getByRole('button').first();
}

/** What a listener the page adds sees of each event, read back later. */
interface Seen {
	type: string;
	detail: unknown;
	bubbles: boolean;
	composed: boolean;
	cancelable: boolean;
	/** The header's label and the `working` property, as they were inside the listener. */
	label: string;
	working: boolean;
}

/** Records every `settled` and `row-toggled` that reaches the document, with what the element showed at that moment. */
async function watchEvents(thinking: ThinkingStateDriver): Promise<() => Promise<Seen[]>> {
	await thinking.page.evaluate(() => {
		const seen: unknown[] = [];
		(window as unknown as { seen: unknown[] }).seen = seen;
		for (const type of ['settled', 'row-toggled'] as const) {
			document.addEventListener(type, (event) => {
				const element = event.composedPath().find((target) => target instanceof HTMLElement && target.localName === 'bui-thinking-state') as HTMLElement & { working: boolean };
				seen.push({
					type: event.type,
					detail: event instanceof CustomEvent ? structuredClone(event.detail) : undefined,
					bubbles: event.bubbles,
					composed: event.composed,
					cancelable: event.cancelable,
					label: element.shadowRoot?.querySelector('[role="status"]')?.textContent ?? '',
					working: element.working,
				});
			});
		}
	});
	return () => thinking.page.evaluate(() => (window as unknown as { seen: Seen[] }).seen);
}

test.describe('bui-thinking-state on the catalog page', () => {
	for (const theme of themes) {
		test(`an automated accessibility check passes in the ${theme} theme, with every trace open and with the fixture closed`, async ({ page }) => {
			// The page's clock is real here: axe waits on timers of its own. The
			// host's timeline takes its 5800ms, and then only the header moves the trace.
			const thinking = await ThinkingStateDriver.open(page, 'catalog', { theme, dataset: 'coding' });
			await thinking.expectEvents([settled]);
			await expect(thinking.header).toHaveAttribute('aria-expanded', 'false', { timeout: 10_000 });
			// Open: the settled fixture with a pressed row, a working trace, a search with its more line, and the unusual rows.
			await thinking.header.click();
			await thinking.tool('Edit').click();
			for (const name of ['Settled', 'Custom labels', 'Repeated rows, line counts', 'Links that are not links, blank rows']) {
				await headerIn(region(page, name)).click();
			}
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);

			await thinking.header.click();
			await thinking.expectOpen(false);
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
		});
	}

	test('every control has an accessible name', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog', { dataset: 'coding' });
		// The header is named by its label, in each state.
		await expect(thinking.header).toHaveAccessibleName(codingTimeline.done);
		await thinking.advance(times.settles - 1);
		await expect(thinking.header).toHaveAccessibleName(codingTimeline.active);
		await thinking.advance(1);
		await expect(thinking.header).toHaveAccessibleName(codingTimeline.done);
		for (const name of ['Read flavors.ts', 'Edit ChurnSchedule.tsx +74 −41', 'Run npm run freeze']) {
			await expect(thinking.scope.getByRole('button', { name, exact: true })).toBeVisible();
		}

		const unusual = region(page, 'Links that are not links, blank rows');
		await headerIn(unusual).click();
		for (const control of await unusual.getByRole('button').or(unusual.getByRole('link')).all()) {
			await expect(control).toHaveAccessibleName(/\S/);
		}
	});

	test('while the trace is closed its rows cannot be reached by keyboard or pointer; open, Tab goes through them', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog', { dataset: 'coding' });
		await thinking.advance(times.closes);
		await thinking.expectOpen(false);
		for (const name of ['Read', 'Edit', 'Run']) {
			await thinking.expectUnreachable(thinking.tool(name));
		}
		await thinking.header.focus();
		await page.keyboard.press('Tab');
		expect(await thinking.focusPlace()).toBe('elsewhere');
		await thinking.expectEvents([settled]);

		await thinking.header.focus();
		await page.keyboard.press('Space');
		await thinking.expectOpen(true);
		await page.keyboard.press('Tab');
		expect(await thinking.focusPlace()).toBe('button Read flavors.ts');
		await page.keyboard.press('Tab');
		expect(await thinking.focusPlace()).toBe('button Edit ChurnSchedule.tsx +74 −41');
		await page.keyboard.press('Shift+Tab');
		await page.keyboard.press('Shift+Tab');
		expect(await thinking.focusPlace()).toBe(`button ${codingTimeline.done}`);
	});

	test('the sources of a search are links in the Tab order, and cannot be reached while it is closed', async ({ page, browserName }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog', { dataset: 'search' });
		await thinking.advance(times.settles);
		await expect(thinking.scope.getByRole('link')).toHaveCount(3);
		await thinking.header.focus();
		await page.keyboard.press('Tab');
		expect(await thinking.focusPlace()).toBe(tabReachesLinks(browserName) ? 'link Joy Cone joycone.com' : 'elsewhere');

		await thinking.advance(times.closes - times.settles);
		await thinking.expectOpen(false);
		for (const name of ['Joy Cone', 'WebstaurantStore', 'The Konery']) {
			await thinking.expectUnreachable(thinking.source(name));
		}
	});

	test('settled fires inside the change that removes working, after the done label shows, once for each time the trace stops working', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog');
		const seen = await watchEvents(thinking);
		await thinking.advance(times.opens);
		await thinking.clearEvents();

		// Supplying rows and labels reports nothing.
		await thinking.setRows(steps.rows);
		await thinking.setLabels({ active: 'Working', done: 'Done' });
		await thinking.expectEvents([]);

		const inside = await thinking.element.evaluate((element: BuiThinkingState) => {
			const before = (window as unknown as { seen: unknown[] }).seen.length;
			element.working = false;
			return (window as unknown as { seen: unknown[] }).seen.length - before;
		});
		expect(inside).toBe(1);
		expect(await seen()).toEqual([{ type: 'settled', detail: null, bubbles: true, composed: true, cancelable: false, label: 'Done', working: false }]);

		// Removing it again changes nothing. Working again, then stopping, reports again.
		await thinking.element.evaluate((element: BuiThinkingState) => {
			element.removeAttribute('working');
			element.setAttribute('working', '');
		});
		await expect(thinking.status).toHaveText('Working');
		await thinking.expectEvents([settled]);
		await thinking.element.evaluate((element: BuiThinkingState) => element.removeAttribute('working'));
		await thinking.expectEvents([settled, settled]);
	});

	test('working again before the trace closes keeps it open, and the next settle starts the 2600ms again', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog', { dataset: 'coding' });
		await thinking.advance(times.settles + 2000);
		await thinking.element.evaluate((element: BuiThinkingState) => {
			element.working = true;
		});
		await thinking.advance(5000);
		await thinking.expectOpen(true);

		await thinking.element.evaluate((element: BuiThinkingState) => {
			element.working = false;
		});
		await thinking.advance(2599);
		await thinking.expectOpen(true);
		await thinking.advance(1);
		await thinking.expectOpen(false);
		await thinking.expectEvents([settled, settled]);
	});

	test('a trace that never worked is closed, shows the done label and reports nothing; one that works is open', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog');
		const past = region(page, 'Settled');
		await expect(headerIn(past)).toHaveAttribute('aria-expanded', 'false');
		await expect(past.getByRole('status')).toHaveText(stepsTimeline.done);
		const working = region(page, 'Working');
		await expect(headerIn(working)).toHaveAttribute('aria-expanded', 'true');
		await expect(working.getByRole('status')).toHaveText(stepsTimeline.active);
		await expect(working.getByText('Writing the scoop report')).toBeVisible();

		// A new element, connected without `working`, with its data set before it connects.
		const events = await page.evaluate(() => {
			const element = document.createElement('bui-thinking-state');
			const events: string[] = [];
			element.addEventListener('settled', (event) => events.push(event.type));
			element.setRows([{ primary: 'One step' }]);
			element.setLabels({ done: 'All done' });
			element.dataset.example = 'new';
			document.querySelector('main')?.append(element);
			return events;
		});
		expect(events).toEqual([]);
		const added = page.locator('bui-thinking-state[data-example="new"]');
		await expect(added.getByRole('status')).toHaveText('All done');
		await expect(added.getByRole('button')).toHaveAttribute('aria-expanded', 'false');
		await added.getByRole('button').click();
		await expect(added.getByText('One step')).toBeVisible();
		await thinking.expectEvents([]);
	});

	test('row-toggled reports the index and what is pressed now, and its detail is a snapshot', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog', { dataset: 'coding' });
		const seen = await watchEvents(thinking);
		await thinking.advance(times.settles);
		await thinking.clearEvents();
		// A listener that changes the detail it is given changes nothing in the element.
		await thinking.element.evaluate((element: BuiThinkingState) => {
			element.addEventListener('row-toggled', (event) => {
				event.detail.index = 0;
				event.detail.pressed = false;
			});
		});

		await thinking.tool('Edit').click();
		expect(await thinking.pressed()).toEqual(['false', 'true', 'false']);
		await thinking.tool('Edit').click();
		expect(await thinking.pressed()).toEqual(['false', 'false', 'false']);
		const events = (await seen()).filter((event) => event.type === 'row-toggled');
		expect(events.map(({ bubbles, composed, cancelable }) => [bubbles, composed, cancelable])).toEqual([[true, true, false], [true, true, false]]);
		// Each press reported what was true, whatever the listener did to the detail of the press before.
		await thinking.expectEvents([rowToggled(1, true), rowToggled(1, false)]);
	});

	test('the methods refuse input of the wrong shape and keep their state', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog', { dataset: 'coding' });
		await thinking.advance(times.settles);
		const errors = await thinking.element.evaluate((element: BuiThinkingState) => {
			const rows: unknown[] = [
				null,
				'Read',
				[null],
				[{ secondary: 'no primary' }],
				[{ primary: 1 }],
				[{ primary: 'Read', secondary: 2 }],
				[{ primary: 'Read', href: 3 }],
				[{ primary: 'Read', mono: 'yes' }],
				[{ primary: 'Read', add: -1 }],
				[{ primary: 'Read', del: 1.5 }],
				[{ primary: 'Read', add: '4' }],
			];
			const labels: unknown[] = [null, [], 'Thinking', { nope: 'x' }, { active: 3 }, { active: ' ' }, { done: '\u200b' }, { more: '' }];
			const name = (call: () => void): string => {
				try {
					call();
					return 'no error';
				} catch (error) {
					return error instanceof TypeError ? 'TypeError' : String(error);
				}
			};
			return [
				...rows.map((value) => name(() => element.setRows(value as never))),
				...labels.map((value) => name(() => element.setLabels(value as never))),
			];
		});
		expect(errors).toEqual(Array.from({ length: 19 }, () => 'TypeError'));
		await thinking.expectTrace(codingTimeline.allRows);
		await expect(thinking.status).toHaveText(codingTimeline.done);
	});

	test('the element keeps copies, so later changes to the host\'s rows and labels do not show', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog');
		await thinking.advance(times.opens);
		await thinking.element.evaluate((element: BuiThinkingState) => {
			const rows = [{ primary: 'First' }, { primary: 'Second' }];
			const labels = { active: 'Busy' };
			element.setRows(rows);
			element.setLabels(labels);
			rows[0].primary = 'Changed';
			rows.push({ primary: 'Third' });
			labels.active = 'Changed';
			// Another render, to show what the element holds.
			element.variant = 'reasoning';
		});
		await thinking.expectTrace(['First', 'Second']);
		await expect(thinking.status).toHaveText('Busy');
	});

	test('rows show as text, never as markup', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog');
		await thinking.advance(times.opens);
		await thinking.setRows([{ primary: '<img src=x onerror=alert(1)>', secondary: '<b>bold</b>' }]);
		await thinking.setLabels({ active: '<i>Thinking</i>' });
		await thinking.expectTrace(['<img src=x onerror=alert(1)>', '<b>bold</b>']);
		await expect(thinking.status).toHaveText('<i>Thinking</i>');
		await expect(thinking.scope.getByRole('img')).toHaveCount(0);
	});

	test('changing the variant keeps the rows where their kind stays, replaces them in place where it changes, and releases the pressed row; an unknown variant is steps', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog', { dataset: 'coding' });
		await thinking.advance(times.settles);
		await thinking.setRows(search.rows);
		await thinking.tool('WebstaurantStore').click();
		expect(await thinking.pressed()).toEqual(['false', 'true', 'false']);
		await thinking.clearEvents();

		// To links: each row's content stays, the row that had focus has it as a link, and no row enters again.
		for (const { name } of sourceLinks) {
			await mark(thinking.scope.getByText(name, { exact: true }), name);
		}
		await thinking.tool('WebstaurantStore').focus();
		await thinking.element.evaluate((element: BuiThinkingState) => element.setAttribute('variant', 'search'));
		await expect(thinking.scope.getByRole('button')).toHaveCount(1);
		await expect(thinking.scope.getByRole('link')).toHaveCount(3);
		expect(await thinking.focusPlace()).toBe('link WebstaurantStore webstaurantstore.com');
		for (const { name } of sourceLinks) {
			await expect(thinking.source(name)).toHaveCSS('animation-name', 'none');
			await expect(thinking.source(name).getByText(name, { exact: true })).toHaveAttribute('data-test-mark', name);
		}

		await thinking.element.evaluate((element: BuiThinkingState) => element.setAttribute('variant', 'coding'));
		expect(await thinking.pressed()).toEqual(['false', 'false', 'false']);

		for (const variant of ['table', '']) {
			await thinking.element.evaluate((element: BuiThinkingState, variant) => element.setAttribute('variant', variant), variant);
			await expect(thinking.scope.getByRole('button')).toHaveCount(1);
			await expect(thinking.scope.getByRole('link')).toHaveCount(0);
			await expect(thinking.scope.getByText('Joy Cone')).toBeVisible();
		}

		// Steps and reasoning rows are the same kind: every row keeps its node.
		await mark(thinking.scope.getByText('Joy Cone'), 'first');
		await mark(thinking.scope.getByText('The Konery'), 'third');
		await thinking.element.evaluate((element: BuiThinkingState) => element.setAttribute('variant', 'reasoning'));
		await expect(thinking.scope.getByText('Joy Cone')).toHaveAttribute('data-test-mark', 'first');
		await expect(thinking.scope.getByText('The Konery')).toHaveAttribute('data-test-mark', 'third');
		await thinking.expectEvents([]);
	});

	test('the query and the more line show only in a search, and only when given', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog', { dataset: 'search' });
		await thinking.advance(times.settles);
		await thinking.expectTrace(searchTimeline.allRows);

		await thinking.element.evaluate((element: BuiThinkingState) => {
			element.query = ' ';
			element.setLabels({ active: 'Searching', done: 'Searched' });
		});
		await thinking.expectTrace(searchTimeline.allRows.slice(1, -1));
		await thinking.element.evaluate((element: BuiThinkingState) => {
			element.setAttribute('query', 'cone prices');
			element.setLabels({ more: 'and more' });
		});
		await thinking.expectTrace(['cone prices', ...searchTimeline.allRows.slice(1, -1), 'and more']);
		// Labels left out went back to their defaults.
		await expect(thinking.status).toHaveText('Finished thinking');

		await thinking.element.evaluate((element: BuiThinkingState) => {
			element.variant = 'steps';
		});
		await thinking.expectTrace(searchTimeline.allRows.slice(1, -1));
	});

	test('a row may count lines added, removed or both', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog', { dataset: 'coding' });
		await thinking.advance(times.settles);
		await thinking.setRows([...unusualData.counts, { primary: 'Edit', add: 0, del: 0 }]);
		await thinking.expectTrace(['Edit', 'removed.ts', '−9', 'Edit', 'added.ts', '+4', 'Edit', '+0', '−0']);
	});

	test('only http: and https: sources are links, and blank rows are named by their fallback', async ({ page }) => {
		await ThinkingStateDriver.openAtStart(page, 'catalog');
		const unusual = region(page, 'Links that are not links, blank rows');
		await headerIn(unusual).click();
		await expect(unusual.getByRole('link')).toHaveCount(2);
		await expect(unusual.getByRole('link', { name: 'Plain link plain.example' })).toHaveAttribute('href', 'http://plain.example/');
		await expect(unusual.getByRole('link', { name: 'Untitled entry' })).toHaveAttribute('href', 'https://blank.example/');
		for (const text of ['Script link', 'File share', 'Relative link']) {
			await expect(unusual.getByText(text)).toBeVisible();
		}
		// The blank row that is not a link shows the fallback as its text.
		await expect(unusual.getByText('Untitled entry', { exact: true })).toBeVisible();

		const labelled = region(page, 'Custom labels');
		await expect(labelled.getByRole('status')).toHaveText('Looked it up');
		await headerIn(labelled).click();
		await expect(labelled.getByText('and 7 more sources')).toBeVisible();
		await labelled.locator('bui-thinking-state').evaluate((element: BuiThinkingState) => {
			element.setRows([{ primary: '', href: 'https://blank.example/' }]);
		});
		await expect(labelled.getByRole('link', { name: 'Unnamed source' })).toBeVisible();
	});

	test('nodes are stable: a longer list keeps every row, and the rows that were there do not animate again', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog', { dataset: 'coding' });
		await thinking.advance(times.firstRows);
		await shadowAnimationsFinished(thinking.element);
		await mark(thinking.tool('Read'), 'read');
		await mark(thinking.tool('Edit'), 'edit');
		await mark(thinking.header, 'header');
		/** Each row's entrance: when it started, and whether it still runs. */
		const entrances = (): Promise<Array<{ row: string; started: number | null; state: string; delay: number }>> =>
			thinking.element.evaluate((element) => (element.shadowRoot?.getAnimations() ?? [])
				.filter((animation) => animation instanceof CSSAnimation && animation.effect instanceof KeyframeEffect && animation.effect.target instanceof HTMLButtonElement)
				.map((animation) => ({
					row: /^(Read|Edit|Run)/.exec((animation.effect as KeyframeEffect).target?.textContent?.trim() ?? '')?.[0] ?? '',
					started: animation.startTime === null ? null : Number(animation.startTime),
					state: animation.playState,
					delay: Number(animation.effect?.getTiming().delay),
				})));
		const before = await entrances();
		expect(before.map(({ row, state }) => [row, state])).toEqual([['Read', 'finished'], ['Edit', 'finished']]);

		await thinking.advance(times.settles - times.firstRows);
		await thinking.expectTrace(codingTimeline.allRows);
		// The new row's entrance has started once it has a start time.
		await expect.poll(async () => (await entrances())[2]?.started ?? null).not.toBeNull();
		const after = await entrances();
		expect(after.slice(0, 2)).toEqual(before);
		// Only the new row animates in, 240ms after its list changed: its place in the
		// stagger. Its entrance started after theirs, and may have ended on a slow machine.
		expect(after[2]).toMatchObject({ row: 'Run', delay: 240 });
		expect(['running', 'finished']).toContain(after[2].state);
		expect(Number(after[2].started)).toBeGreaterThan(Number(before[1].started));
		await expect(thinking.tool('Read')).toHaveAttribute('data-test-mark', 'read');
		await expect(thinking.tool('Edit')).toHaveAttribute('data-test-mark', 'edit');

		// The same rows again, new text in one, and a shorter list: the nodes that stay are the same nodes.
		await thinking.setRows(coding.rows.map((row, index) => index === 0 ? { ...row, secondary: 'cones.ts' } : row));
		await expect(thinking.tool('Read')).toHaveAccessibleName('Read cones.ts');
		await thinking.setRows(coding.rows.slice(0, 2));
		await expect(thinking.tool('Read')).toHaveAttribute('data-test-mark', 'read');
		await expect(thinking.tool('Edit')).toHaveAttribute('data-test-mark', 'edit');
		await expect(thinking.header).toHaveAttribute('data-test-mark', 'header');
		expect((await entrances()).map(({ state }) => state)).toEqual(['finished', 'finished']);
	});

	test('when an update takes away the row that has focus, focus moves to the header', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog', { dataset: 'coding' });
		await thinking.advance(times.settles);
		const header = `button ${codingTimeline.done}` as const;

		// A shorter list removes the focused row.
		await thinking.tool('Run').focus();
		await thinking.setRows(coding.rows.slice(0, 2));
		expect(await thinking.focusPlace()).toBe(header);
		// A row that stays keeps focus.
		await thinking.tool('Edit').focus();
		await thinking.setRows(coding.rows);
		expect(await thinking.focusPlace()).toBe('button Edit ChurnSchedule.tsx +74 −41');

		// Another variant replaces every row.
		await thinking.element.evaluate((element: BuiThinkingState) => {
			element.variant = 'search';
		});
		expect(await thinking.focusPlace()).toBe(header);

		// A source that stops being a link.
		await thinking.setRows(search.rows);
		await thinking.source('The Konery').focus();
		await thinking.setRows(search.rows.map((row, index) => index === 2 ? { ...row, href: 'javascript:void(0)' } : row));
		expect(await thinking.focusPlace()).toBe(header);

		// The trace closes by itself with focus on a source.
		await thinking.source('Joy Cone').focus();
		await thinking.advance(times.closes - times.settles);
		await thinking.expectOpen(false);
		expect(await thinking.focusPlace()).toBe(header);
	});

	test('the icon slot replaces the sparkle and takes the header\'s ink', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog', { icon: 'custom' });
		const icon = thinking.element.locator('[slot="icon"]');
		await thinking.advance(times.opens);
		await expect(icon).toBeVisible();
		expect(await icon.boundingBox()).toMatchObject({ width: 16, height: 16 });
		const [muted, subtle] = await computeIn(page, [
			{ property: 'color', value: themeValue('--theme-bui-text-muted', 'light') },
			{ property: 'color', value: themeValue('--theme-bui-text-subtle', 'light') },
		]);
		await expect(icon).toHaveCSS('color', muted);
		await thinking.advance(times.settles - times.opens);
		await animationsDone(page, { frames: false });
		await expect(icon).toHaveCSS('color', subtle);
	});

	test('the element fills the width of its container, up to 380px', async ({ page }) => {
		const wide = await ThinkingStateDriver.open(page, 'catalog');
		expect((await wide.element.boundingBox())?.width).toBe(380);

		const narrow = await ThinkingStateDriver.open(page, 'catalog', { frame: 'constrained' });
		const [element, parent] = await narrow.element.evaluate((element) =>
			[element.getBoundingClientRect().width, element.parentElement?.clientWidth]);
		expect(element).toBe(parent);
		expect(element).toBeLessThan(380);
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await ThinkingStateDriver.open(page, 'catalog', { theme });
			const instances = {
				'Unthemed': themeValue('--theme-bui-text-default', theme),
				'Container override': 'var(--global-bui-color-blue-788)',
				'Instance override': 'var(--global-bui-color-gray-247)',
			};
			const controls: string[] = [];
			for (const [name, color] of Object.entries(instances)) {
				const container = region(page, name);
				const row = container.getByText('Reading flavor briefs');
				const [text] = await computeIn(page, [{ property: 'color', value: color }]);
				await expect(row, `${name}: text`).toHaveCSS('color', text);
				// The styled host's own font family and size do not reach inside.
				await expect(row).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(row).toHaveCSS('font-size', '12.5px');
				const control = container.getByRole('button', { name: 'Surrounding control' });
				controls.push(await control.evaluate((element) => {
					const style = getComputedStyle(element);
					return [style.backgroundColor, style.color, style.fontFamily, style.fontStyle].join(' | ');
				}));
			}
			expect(new Set(controls).size).toBe(1);
		});
	}
});

test.describe('bui-thinking-state on detaching', () => {
	test.beforeEach(async ({ page }) => {
		await trackPending(page);
	});

	test('detaching leaves no timer, observer or listener; reconnecting starts the 2600ms again, with one event per press', async ({ page }) => {
		const thinking = await ThinkingStateDriver.open(page, 'catalog', { dataset: 'coding' });
		// The page's clock is real here: the host's timeline takes its 3200ms.
		await thinking.expectEvents([settled]);
		// Only the fixture: the page's other instances go, so what is left is this one's.
		await page.evaluate(() => {
			for (const other of document.querySelectorAll('bui-thinking-state:not([data-example="fixture"])')) {
				other.remove();
			}
		});
		// Settled and still open: the timer that closes the trace is pending.
		const connected = await pending(page);
		expect(connected).toMatchObject({ timeouts: 1, observed: 1 });
		expect(connected.listeners).toBeGreaterThan(0);

		const detached = await thinking.element.evaluate((element) => {
			const parent = element.parentElement;
			element.remove();
			(window as unknown as { detached: { parent: HTMLElement | null; element: Element } }).detached = { parent, element };
			return window.pendingWork?.();
		});
		expect(detached).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });
		// Past the time it would have closed: nothing ran while it was detached.
		await page.waitForTimeout(3000);
		expect(await pending(page)).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });

		// Reconnected twice: open again for 2600ms, one timer, the same listeners.
		await page.evaluate(() => {
			const { parent, element } = (window as unknown as { detached: { parent: HTMLElement; element: Element } }).detached;
			parent.append(element);
			element.remove();
			parent.append(element);
		});
		expect(await pending(page)).toMatchObject({ timeouts: 1, observed: 1, listeners: connected.listeners });
		await thinking.expectOpen(true);
		await thinking.tool('Edit').click();
		await thinking.expectEvents([settled, rowToggled(1, true)]);
		await thinking.expectOpen(false);
		await expect.poll(() => pending(page)).toMatchObject({ timeouts: 0, frames: 0 });

		// One listener on the header: a press opens the trace, a second closes it.
		await thinking.header.click();
		await thinking.expectOpen(true);
		await thinking.header.click();
		await thinking.expectOpen(false);
		await thinking.expectEvents([settled, rowToggled(1, true)]);
	});

	test('working removed while detached reports settled once, as the element connects again', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog');
		await thinking.advance(times.firstRows);
		await thinking.element.evaluate((element: BuiThinkingState) => {
			const parent = element.parentElement;
			element.remove();
			element.working = false;
			(window as unknown as { detached: { parent: HTMLElement | null; element: Element } }).detached = { parent, element };
		});
		await thinking.expectEvents([]);
		await page.evaluate(() => {
			const { parent, element } = (window as unknown as { detached: { parent: HTMLElement; element: Element } }).detached;
			parent.append(element);
		});
		await thinking.expectEvents([settled]);
		await expect(thinking.status).toHaveText(stepsTimeline.done);
		await thinking.expectOpen(true);
		await thinking.advance(2600);
		await thinking.expectOpen(false);
		await thinking.expectEvents([settled]);
	});
});

test.describe('bui-thinking-state with reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });

	test('each state is reached without its animation: the rows have no stagger, and nothing is left running', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'catalog', { dataset: 'coding' });
		await thinking.advance(times.settles);
		await thinking.expectTrace(codingTimeline.allRows);
		for (const name of ['Read', 'Edit', 'Run']) {
			await expect(thinking.tool(name)).toHaveCSS('animation-delay', '0s');
			await expect(thinking.tool(name)).toHaveCSS('opacity', '1');
		}
		await thinking.expectOpen(true);
		await thinking.expectEvents([settled]);

		// The time to read stays: the trace closes 2600ms after it settled, at once.
		await thinking.advance(times.closes - times.settles - 1);
		await thinking.expectOpen(true);
		await thinking.advance(1);
		await thinking.expectOpen(false);
		await framesDrawn(page);
		const running = await thinking.element.evaluate((element) =>
			(element.shadowRoot?.getAnimations() ?? []).filter((animation) => animation.playState === 'running').length);
		expect(running).toBe(0);
	});
});
