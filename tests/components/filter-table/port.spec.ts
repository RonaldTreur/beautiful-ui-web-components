// What only the port has: the host contract (the attribute, the methods and
// the event), table semantics, stable nodes, cleanup on detaching, reduced
// motion, theming (THEME-01) and an automated accessibility check. They run
// on the catalog page in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiFilterTable } from '../../../packages/ui/src/components/filter-table/index.ts';
import { FilterTableDriver } from '../../drivers/filter-table.ts';
import { animationsDone, framesDrawn } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { demo, distribution } from './dataset.ts';
import { columns, filter01 } from './expected.ts';

const themes = ['light', 'dark'] as const;

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

test.describe('bui-filter-table on the catalog page', () => {
	for (const theme of themes) {
		test(`an automated accessibility check passes in the ${theme} theme, with and without a filter`, async ({ page }) => {
			const table = await FilterTableDriver.open(page, 'catalog', { theme });
			expect(await axeViolations(page)).toEqual([]);
			await table.chip('To do').click();
			await table.expectTasks(filter01.steps[0].tasks);
			// A chip that is not selected, on its hover surface.
			await table.chip('Completed').hover();
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
			// Counts of two digits: the check passes over a text of one character.
			await table.setRows([...distribution.rows, ...distribution.rows, ...distribution.rows].map((row) => ({ ...row, status: 'todo' as const })));
			await table.chip('Completed').click();
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
			await table.setRows(demo.rows);
			await table.chip('All').click();
			await animationsDone(page);
			await table.rows.first().hover();
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
		});
	}

	test('the chips are a named group, each named by its text and count, and the table has rows, headers and cells', async ({ page }) => {
		const table = await FilterTableDriver.open(page, 'catalog');
		const group = table.scope.getByRole('group', { name: 'Filter by status', exact: true });
		for (const name of ['All 5', 'To do 2', 'In Progress 2', 'Completed 1']) {
			await expect(group.getByRole('button', { name, exact: true })).toBeVisible();
		}
		const semantics = table.region.getByRole('table');
		await expect(semantics.getByRole('columnheader')).toHaveText([...columns]);
		await expect(semantics.getByRole('row')).toHaveCount(6);
		await expect(semantics.getByRole('row').nth(1).getByRole('cell')).toHaveText([...filter01.rows[0]]);
	});

	test('a row the filter leaves out is inert, and the browser leaves it out of its accessibility tree', async ({ page, browserName }) => {
		const table = await FilterTableDriver.open(page, 'catalog');
		await table.chip('Completed').click();
		await table.expectTasks(['Order waffle cones']);
		const inert = await table.rows.evaluateAll((rows) => rows.map((row) => row.closest('[inert]') !== null));
		expect(inert).toEqual([true, true, true, true, false]);

		// Only Chromium's protocol gives the browser's own tree.
		if (browserName === 'chromium') {
			// Only the fixture, so every table in the tree is this one's.
			await page.evaluate(() => {
				for (const other of document.querySelectorAll('bui-filter-table:not([data-example="fixture"])')) {
					other.remove();
				}
			});
			await page.getByRole('region', { name: 'FilterTable fixture' }).evaluate((section) => document.body.replaceChildren(section));
			const session = await page.context().newCDPSession(page);
			const { nodes } = await session.send('Accessibility.getFullAXTree');
			const named = (role: string): string[] => nodes
				.filter((node) => !node.ignored && node.role?.value === role)
				.map((node) => String(node.name?.value ?? ''));
			expect(named('table')).toHaveLength(1);
			// The header row and the one row that shows.
			expect(named('row')).toHaveLength(2);
			expect(named('columnheader')).toEqual([...columns]);
			expect(named('cell')).toEqual(['Order waffle cones', 'Apr 14', 'Completed', 'Aurora Scoops']);
		}
	});

	test('filter-selected fires once per press on another chip, after the change, as a snapshot, and for nothing else', async ({ page }) => {
		const table = await FilterTableDriver.open(page, 'catalog');
		await page.evaluate(() => {
			const seen: unknown[] = [];
			(window as unknown as { seen: unknown[] }).seen = seen;
			document.addEventListener('filter-selected', (event) => {
				const element = event.composedPath().find((node) => node instanceof HTMLElement && node.localName === 'bui-filter-table') as BuiFilterTable;
				const { detail } = event as CustomEvent<{ filter: string }>;
				const { bubbles, composed, cancelable } = event;
				seen.push({
					detail: { ...detail },
					flags: { bubbles, composed, cancelable },
					filter: element.filter,
					pressed: element.shadowRoot?.querySelector('[aria-pressed="true"]')?.textContent,
				});
				detail.filter = 'changed';
			});
		});
		// The selected chip.
		await table.chip('All').click();
		await table.chip('To do').click();
		await table.chip('To do').click();
		await table.chip('Completed').click();
		// The host.
		await table.element.evaluate((element: BuiFilterTable) => {
			element.filter = 'progress';
			element.setAttribute('filter', 'todo');
			element.setRows([]);
			element.setLabels({});
		});
		await table.expectSelected('To do');
		await table.chip('All').click();

		const flags = { bubbles: true, composed: true, cancelable: false };
		expect(await page.evaluate(() => (window as unknown as { seen: unknown[] }).seen)).toEqual([
			{ detail: { filter: 'todo' }, flags, filter: 'todo', pressed: 'To do 2' },
			{ detail: { filter: 'done' }, flags, filter: 'done', pressed: 'Completed 1' },
			{ detail: { filter: 'all' }, flags, filter: 'all', pressed: 'All 0' },
		]);
		await table.expectEvents(['todo', 'done', 'all']);
		await expect(table.element).toHaveAttribute('filter', 'all');
	});

	test('the filter attribute and property reflect each other, and an unknown or missing value shows every row', async ({ page }) => {
		const table = await FilterTableDriver.open(page, 'catalog');
		expect(await table.element.evaluate((element: BuiFilterTable) => [element.filter, element.hasAttribute('filter')])).toEqual(['all', false]);
		await table.element.evaluate((element: BuiFilterTable) => {
			element.filter = 'done';
		});
		await expect(table.element).toHaveAttribute('filter', 'done');
		await table.expectSelected('Completed');
		await table.expectTasks(['Order waffle cones']);

		await table.element.evaluate((element) => element.setAttribute('filter', 'paused'));
		await table.expectSelected('All');
		await table.expectTasks(filter01.all);
		// "All" is the selected chip then, so a press on it fires nothing.
		await table.chip('All').click();
		await table.expectEvents([]);

		await table.element.evaluate((element) => element.setAttribute('filter', 'todo'));
		expect(await table.element.evaluate((element: BuiFilterTable) => element.filter)).toBe('todo');
		await table.element.evaluate((element) => element.removeAttribute('filter'));
		await table.expectSelected('All');

		// Set in the markup.
		await expect(region(page, 'A filter from the start').getByRole('button', { name: 'In Progress 4', exact: true })).toHaveAttribute('aria-pressed', 'true');
	});

	test('the methods refuse input of the wrong shape and keep their state', async ({ page }) => {
		const table = await FilterTableDriver.open(page, 'catalog');
		const results = await table.element.evaluate((element: BuiFilterTable) => {
			const row = { task: 'Task', date: 'Mar 01', status: 'todo', owner: 'Owner' };
			const rows: unknown[] = [
				undefined, null, 'rows', { 0: row, length: 1 }, [null], ['row'], [row, undefined], new Array(1),
				[{ ...row, task: 1 }], [{ ...row, date: new Date(0) }], [{ ...row, owner: undefined }],
				[{ ...row, status: 'paused' }], [{ ...row, status: undefined }], [{ ...row, status: 'all' }],
			];
			const labels: unknown[] = [undefined, null, [], 'All', { nope: 'x' }, { all: 3 }, { todo: ' ' }, { tableLabel: '' }, { filtersLabel: '\u200b' }];
			const attempt = (call: () => void): string => {
				try {
					call();
					return 'no error';
				} catch (error) {
					return error instanceof TypeError ? 'TypeError' : String(error);
				}
			};
			return [
				...rows.map((value) => attempt(() => element.setRows(value as never))),
				...labels.map((value) => attempt(() => element.setLabels(value as never))),
			];
		});
		expect(results).toEqual(Array.from({ length: 23 }, () => 'TypeError'));
		expect(await table.shownRows()).toEqual(filter01.rows);
		expect(await table.counts()).toEqual(filter01.counts);
		await expect(table.columnHeaders).toHaveText([...columns]);
	});

	test('the element keeps copies, and shows texts as text and never as markup', async ({ page }) => {
		const table = await FilterTableDriver.open(page, 'catalog');
		const markup = '<img src=x onerror="document.body.dataset.injected = 1"><b>bold</b>';
		await table.element.evaluate((element: BuiFilterTable, markup) => {
			const rows = [{ task: markup, date: markup, status: 'todo' as const, owner: markup }];
			const labels = { todo: markup };
			element.setRows(rows);
			element.setLabels(labels);
			rows[0].task = 'Changed';
			labels.todo = 'Changed';
			rows.push(rows[0]);
			// Reconnecting shows again all the element holds.
			const { parentElement } = element;
			element.remove();
			parentElement?.append(element);
		}, markup);
		expect(await table.shownRows()).toEqual([[markup, markup, markup, markup]]);
		expect(await table.element.evaluate((element) => element.shadowRoot?.querySelectorAll('img, b').length)).toBe(0);
		expect(await page.evaluate(() => document.body.dataset.injected)).toBeUndefined();
	});

	test('without rows every chip counts 0, and labels left out use their defaults', async ({ page }) => {
		const table = await FilterTableDriver.open(page, 'catalog');
		const empty = region(page, 'No rows');
		for (const name of ['All 0', 'To do 0', 'In Progress 0', 'Completed 0']) {
			await expect(empty.getByRole('button', { name, exact: true })).toBeVisible();
		}
		await expect(empty.getByRole('columnheader')).toHaveText(['Task name', 'Date', 'Status', 'Owner']);
		await expect(empty.getByRole('row')).toHaveCount(1);

		const custom = region(page, 'Custom labels');
		await expect(custom.getByRole('group', { name: 'Nach Stand filtern', exact: true }).getByRole('button')).toHaveText(['Alle 5', 'Offen 2', 'In Arbeit 2', 'Erledigt 1']);
		await expect(custom.getByRole('region', { name: 'Aufgabentabelle', exact: true }).getByRole('columnheader')).toHaveText(['Aufgabe', 'Datum', 'Stand', 'Zuständig']);
		await expect(custom.getByRole('cell', { name: 'Offen', exact: true })).toHaveCount(2);

		// Each call starts from the defaults.
		await table.element.evaluate((element: BuiFilterTable) => element.setLabels({ done: 'Shipped' }));
		await expect(table.columnHeaders).toHaveText(['Task name', 'Date', 'Status', 'Owner']);
		await expect(table.region.getByRole('cell', { name: 'Shipped', exact: true })).toHaveCount(1);
		await expect(table.scope.getByRole('button', { name: 'Shipped 1', exact: true })).toBeVisible();
	});

	test('rows are matched by index: a kept row, a chip and a header keep their nodes, and only rows past the end go', async ({ page }) => {
		const table = await FilterTableDriver.open(page, 'catalog', { dataset: 'unusual' });
		const marks = (): Promise<Array<string | null>> => table.rows.evaluateAll((rows) => rows.map((row) => row.getAttribute('data-test-mark')));
		for (const index of [0, 1, 2, 3]) {
			await mark(table.rows.nth(index), `row ${index}`);
		}
		await mark(table.chip('To do'), 'chip');
		await mark(table.columnHeaders.first(), 'header');

		// Longer, with other tasks: the four rows stay and three are added at the end.
		await table.setRows(distribution.rows);
		expect(await marks()).toEqual(['row 0', 'row 1', 'row 2', 'row 3', null, null, null]);
		await table.expectTasks(distribution.rows.map(({ task }) => task));
		// Shorter: the first two stay.
		await table.setRows(demo.rows.slice(0, 2));
		expect(await marks()).toEqual(['row 0', 'row 1']);
		await table.expectTasks(filter01.all.slice(0, 2));
		await expect(table.chip('To do')).toHaveAttribute('data-test-mark', 'chip');
		await expect(table.columnHeaders.first()).toHaveAttribute('data-test-mark', 'header');
	});

	test('the element fills its container up to 420px', async ({ page }) => {
		const table = await FilterTableDriver.open(page, 'catalog');
		expect((await table.element.boundingBox())?.width).toBe(420);
		const narrow = await FilterTableDriver.open(page, 'catalog', { frame: 'constrained' });
		expect((await narrow.element.boundingBox())?.width).toBe(240);
	});

	test('the methods and the filter work before the element connects', async ({ page }) => {
		const table = await FilterTableDriver.open(page, 'catalog');
		await table.element.evaluate((element, rows) => {
			const next = document.createElement('bui-filter-table');
			next.setRows(rows);
			next.setLabels({ ownerColumn: 'Team' });
			next.filter = 'done';
			element.replaceWith(next);
		}, distribution.rows);
		await table.expectSelected('Completed');
		// In their final state at once: nothing animates on connecting.
		expect((await table.shownRows()).map(([task]) => task)).toEqual(['Clean the churn', 'Fold the boxes']);
		await expect(table.columnHeaders.last()).toHaveText('Team');
		expect(await table.counts()).toEqual([7, 1, 4, 2]);
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await FilterTableDriver.open(page, 'catalog', { theme });
			await page.mouse.move(0, 0);
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), surface: themeValue('--theme-bui-surface-card', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', surface: 'var(--global-bui-color-gray-209)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', surface: 'var(--global-bui-color-green-958)' },
			};
			const controls: string[] = [];
			for (const [name, { text, surface }] of Object.entries(instances)) {
				const container = region(page, name);
				const [color, background] = await computeIn(page, [{ property: 'color', value: text }, { property: 'background-color', value: surface }]);
				const task = container.getByText('Print summer menu', { exact: true });
				await expect(task, `${name}: text`).toHaveCSS('color', color);
				// The styled host's own font family and size do not reach inside.
				await expect(task).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(task).toHaveCSS('font-size', '13px');
				await expect(container.getByRole('region', { name: `Tasks: ${name}`, exact: true }), `${name}: surface`).toHaveCSS('background-color', background);
				controls.push(await container.getByRole('button', { name: 'Surrounding control' }).evaluate((element) => {
					const style = getComputedStyle(element);
					return [style.backgroundColor, style.color, style.fontFamily, style.fontStyle].join(' | ');
				}));
			}
			expect(new Set(controls).size).toBe(1);
		});
	}
});

test('detaching leaves no timer, frame, observer or listener; reconnecting keeps the filter, with one event per press', async ({ page }) => {
	await trackPending(page);
	const table = await FilterTableDriver.open(page, 'catalog');
	// Only the fixture, so what is left is this one's.
	await page.evaluate(() => {
		for (const other of document.querySelectorAll('bui-filter-table:not([data-example="fixture"])')) {
			other.remove();
		}
	});
	await table.chip('To do').click();
	const { listeners } = await pending(page);
	expect(listeners).toBeGreaterThan(0);
	const detached = await table.element.evaluate((element: BuiFilterTable, rows) => {
		const { parentElement } = element;
		element.remove();
		const left = window.pendingWork?.();
		// What the host changes meanwhile shows once the element is back.
		element.setRows(rows);
		parentElement?.append(element);
		element.remove();
		parentElement?.append(element);
		return left;
	}, distribution.rows);
	expect(detached).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });
	expect((await pending(page)).listeners).toBe(listeners);
	await table.expectSelected('To do');
	await table.expectTasks(['Count the spoons']);
	await table.chip('Completed').click();
	await table.expectEvents(['todo', 'done']);
});

test.describe('bui-filter-table with reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });

	test('a filter reaches the same rows without waiting', async ({ page }) => {
		const table = await FilterTableDriver.open(page, 'catalog');
		await table.chip('In Progress').click();
		await page.mouse.move(0, 0);
		await framesDrawn(page);
		// The texts and the dot of a chip inherit its color. Their own transitions start
		// once the chip's has ended, so they take two more frames (decision 0020).
		await framesDrawn(page);
		expect((await table.shownRows()).map(([task]) => task)).toEqual(filter01.steps[1].tasks);
		expect(await table.element.evaluate((element) =>
			(element.shadowRoot?.getAnimations() ?? []).filter((animation) => animation.playState === 'running').length)).toBe(0);
	});
});
