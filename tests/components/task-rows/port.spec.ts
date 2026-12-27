// What only the port has: the host contract (the attribute, the methods and
// the event), names that hold the status, its focus rules, stable nodes that
// do not animate again, cleanup on detaching, theming (THEME-01) and an
// automated accessibility check. They run on the catalog page in Chromium,
// Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiTaskRows, TaskRow } from '../../../packages/ui/src/components/task-rows/index.ts';
import { TaskRowsDriver } from '../../drivers/task-rows.ts';
import { type RunningMotion, animationsDone, holdNewMotion, runningMotion } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { demo, statuses, variants } from './dataset.ts';
import { draftPending, index, task01, verify, verifyOpen } from './expected.ts';

const themes = ['light', 'dark'] as const;
const [verifyRow, indexRow, draftRow] = demo;

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

/** Opens the fixture with its clock stopped, so nothing but the test changes it, and lets the entrances end. */
async function open(page: Page, options = {}): Promise<TaskRowsDriver> {
	const rows = await TaskRowsDriver.openAtStart(page, 'catalog', options);
	await animationsDone(page, { frames: false });
	return rows;
}

/** The entrances that `act` starts or starts again: every animation that ends. The test calls `holdNewMotion()` once before. */
async function entrances(rows: TaskRowsDriver, act: () => Promise<void>): Promise<Array<Pick<RunningMotion, 'duration' | 'delay'>>> {
	await rows.page.mouse.move(0, 0);
	await animationsDone(rows.page, { frames: false });
	await act();
	const started = await runningMotion(rows.scope);
	// What is held has been read. It ends, so the next reading does not find it again.
	await rows.element.evaluate((element) => {
		for (const animation of element.shadowRoot?.getAnimations() ?? []) {
			if (window.heldMotion?.delete(animation)) {
				if (animation.effect?.getComputedTiming().iterations === Infinity) {
					animation.play();
				} else {
					animation.finish();
				}
			}
		}
	});
	// The rings turn for 1100ms and the retry icon for 1200ms.
	return started.filter(({ kind, duration }) => kind === 'animation' && duration < 1000).map(({ duration, delay }) => ({ duration, delay }));
}

const badgeEntrance = { duration: 300, delay: 0 };
const pillEntrance = { duration: 200, delay: 0 };

test.describe('bui-task-rows on the catalog page', () => {
	for (const theme of themes) {
		for (const variant of variants) {
			test(`an automated accessibility check passes in the ${theme} theme as ${variant}, with every status open and under the pointer`, async ({ page }) => {
				// These rows have no timeline. axe needs the page's clock to run.
				const rows = await open(page, { theme, variant, dataset: 'long' });
				await page.clock.resume();
				expect(await axeViolations(page)).toEqual([]);
				await rows.setRows(statuses.map((row) => ({ details: [{ label: 'Step', meta: '1/2' }], ...row, open: true })));
				for (const row of await rows.rows.all()) {
					await row.hover();
					await animationsDone(page, { frames: false });
					expect(await axeViolations(page)).toEqual([]);
				}
			});
		}
	}

	test('the name of a row holds its status, and its label or the fallback', async ({ page }) => {
		const rows = await open(page);
		await rows.setRows([...statuses, { key: 'blank', label: ' ', status: 'done' }, { key: 'bare', label: 'Bare', status: 'pending' }]);
		const names = [
			/^5 Send the summary 4 people Pending$/,
			/^4 Compare the quotes 3 quotes Running$/,
			/^Fetch the price list 1 file Failed$/,
			/^Upload the receipts 9 files Failed$/,
			/^Check the stock 7 SKUs Completed$/,
			/^Untitled task Completed$/,
			/^Bare Pending$/,
		];
		for (const [at, name] of names.entries()) {
			await expect(rows.rows.nth(at)).toHaveAccessibleName(name);
		}
		// The fallback is in the name only.
		expect((await rows.shown())[5].texts).toEqual(['Completed']);
		await rows.element.evaluate((element: BuiTaskRows) => element.setLabels({ completed: 'Ready', failed: 'Broken', running: 'Busy', pending: 'Waiting', blankRowLabel: 'No name' }));
		for (const [at, name] of [/Waiting$/, /Busy$/, /Broken$/, /Broken$/, /Ready$/, /^No name Ready$/].entries()) {
			await expect(rows.rows.nth(at)).toHaveAccessibleName(name);
		}
		// A label left out reverts.
		await rows.element.evaluate((element: BuiTaskRows) => element.setLabels({ completed: 'Ready' }));
		await expect(rows.rows.nth(3)).toHaveAccessibleName(/Failed$/);
		await expect(rows.rows.nth(5)).toHaveAccessibleName('Untitled task Ready');
	});

	test('a row names the detail it opens', async ({ page }) => {
		const rows = await open(page);
		const controlled = await rows.rows.evaluateAll((buttons) => buttons.map((button) => {
			const detail = (button.getRootNode() as ShadowRoot).getElementById(button.getAttribute('aria-controls') ?? '');
			return detail?.textContent;
		}));
		expect(controlled).toEqual(demo.map(({ details = [] }) => details.map(({ label, meta }) => `${label}${meta}`).join('')));
	});

	test('a row that is open and has focus goes through every status, and only the new badge and pill enter', async ({ page }) => {
		const rows = await open(page);
		const row = rows.row(verifyRow.label);
		await row.press('Enter');
		await mark(row, 'kept');
		await animationsDone(page, { frames: false });
		await holdNewMotion(rows.scope);
		const steps: Array<[change: Partial<TaskRow>, shown: object, expected: object[]]> = [
			[{ status: 'pending', step: 1 }, { badge: 'still ring', texts: ['1', verifyRow.label, '12 suppliers'] }, []],
			[{ status: 'running', step: 1 }, { badge: 'running ring', texts: ['1', verifyRow.label, '12 suppliers'] }, []],
			[{ status: 'failed' }, { badge: 'cross', texts: [verifyRow.label, '12 suppliers', 'Failed'] }, [pillEntrance, badgeEntrance]],
			// The retry icon comes and goes without a new pill.
			[{ status: 'failed', retrying: true }, { badge: 'cross', retrying: true, texts: [verifyRow.label, '12 suppliers', 'Failed'] }, []],
			[{ status: 'failed' }, { badge: 'cross', texts: [verifyRow.label, '12 suppliers', 'Failed'] }, []],
			// `retrying` says nothing about a row that did not fail.
			[{ status: 'done', retrying: true, amount: 'all' }, { badge: 'check', texts: [verifyRow.label, 'all', 'Completed'] }, [pillEntrance, badgeEntrance]],
			[{ status: 'done', label: `${verifyRow.label} again` }, { badge: 'check', texts: [`${verifyRow.label} again`, '12 suppliers', 'Completed'] }, []],
		];
		for (const [change, shown, expected] of steps) {
			expect(await entrances(rows, () => rows.setRows([{ ...verifyRow, ...change }, indexRow, draftRow])), JSON.stringify(change)).toEqual(expected);
			await rows.expectShown([{ ...verifyOpen, ...shown }, index, draftPending]);
			await expect(row).toBeFocused();
			await expect(row).toHaveAttribute('data-test-mark', 'kept');
		}
	});

	test('rows that stay do not enter again when they move, and a new row enters by its place', async ({ page }) => {
		const rows = await open(page);
		await rows.row(verifyRow.label).click();
		await rows.row(draftRow.label).click();
		// Without focus on a row, any row may be moved.
		await page.evaluate(() => {
			let focused = document.activeElement;
			while (focused?.shadowRoot?.activeElement) {
				focused = focused.shadowRoot.activeElement;
			}
			(focused as HTMLElement | null)?.blur();
		});
		await animationsDone(page, { frames: false });
		await holdNewMotion(rows.scope);
		expect(await entrances(rows, () => rows.setRows([draftRow, indexRow, verifyRow]))).toEqual([]);
		expect(await entrances(rows, () => rows.setRows([verifyRow, draftRow, { key: 'new', label: 'New', status: 'pending' }, indexRow]))).toEqual([{ duration: 450, delay: 160 }]);
		await expect(rows.rows).toHaveCount(4);
		await expect(rows.row(verifyRow.label)).toHaveAttribute('aria-expanded', 'true');
	});

	test('lines that stay do not enter again, a new one does, and two with one label both show', async ({ page }) => {
		const rows = await open(page);
		await rows.row(verifyRow.label).click();
		const details = [{ label: 'Attempt', meta: '1' }, { label: 'Attempt', meta: '2' }];
		await animationsDone(page, { frames: false });
		await holdNewMotion(rows.scope);
		expect(await entrances(rows, () => rows.setRows([{ ...verifyRow, details }]))).toEqual([]);
		await rows.expectShown([{ ...verifyOpen, details: ['Attempt', '1', 'Attempt', '2'] }]);
		expect(await entrances(rows, () => rows.setRows([{ ...verifyRow, details: [...details, { label: 'Attempt' }] }]))).toEqual([{ duration: 300, delay: 320 }]);
		await rows.setRows([{ ...verifyRow, details: [{ label: 'Other', meta: '3' }] }]);
		await rows.expectShown([{ ...verifyOpen, details: ['Other', '3'] }]);
	});

	test('focus passes to the row that takes the place of one that goes, or to the last', async ({ page }) => {
		const rows = await open(page);
		const added: TaskRow = { key: 'added', label: 'Book the van', status: 'pending' };
		const cases: Array<[from: string, next: readonly TaskRow[], to: string]> = [
			[indexRow.label, [verifyRow, draftRow], draftRow.label],
			[draftRow.label, [verifyRow, indexRow], indexRow.label],
			[draftRow.label, [verifyRow], verifyRow.label],
			// The row in its place may be new, and those around it may move.
			[verifyRow.label, [added, draftRow, indexRow], added.label],
			// A row that stays keeps its focus wherever it goes.
			[indexRow.label, [indexRow, added, verifyRow], indexRow.label],
		];
		for (const [from, next, to] of cases) {
			await rows.setRows(demo);
			await rows.row(from).focus();
			await rows.setRows(next);
			await expect(rows.row(to)).toBeFocused();
			await expect(rows.rows).toHaveCount(next.length);
			expect((await rows.shown()).map(({ texts }) => texts.find((text) => !/^\d+$/.test(text)))).toEqual(next.map(({ label }) => label));
		}
		await rows.setRows([]);
		await expect(rows.rows).toHaveCount(0);
		// Focus outside the element is left alone.
		await rows.setRows(demo);
		const outside = page.getByRole('button', { name: 'Clear the log' });
		await outside.focus();
		await rows.setRows([verifyRow]);
		await expect(outside).toBeFocused();
		await rows.expectEvents([]);
	});

	test('the open of the host applies until the user presses the row, and again once the key left the list', async ({ page }) => {
		const rows = await open(page);
		await rows.setRows([{ ...verifyRow, open: true }]);
		await rows.expectShown([verifyOpen]);
		await rows.setRows([verifyRow]);
		await rows.expectShown([verify]);
		await rows.setRows([{ ...verifyRow, open: true }]);
		await rows.row(verifyRow.label).click();
		await rows.setRows([{ ...verifyRow, open: true }]);
		await rows.expectShown([verify]);
		await rows.setRows([]);
		await rows.setRows([{ ...verifyRow, open: true }]);
		await rows.expectShown([verifyOpen]);
		await rows.expectEvents([{ key: 'verify', index: 0, open: false }]);
	});

	test('row-toggled fires after the row shows the change, and its detail is a snapshot', async ({ page }) => {
		const rows = await open(page);
		const seen = await rows.element.evaluate((element: BuiTaskRows) => {
			const seen: unknown[] = [];
			const button = element.shadowRoot?.querySelectorAll('button')[1];
			document.addEventListener('row-toggled', (event) => {
				const { bubbles, composed, cancelable, detail } = event as CustomEvent<object>;
				seen.push([structuredClone(detail), { bubbles, composed, cancelable }, button?.getAttribute('aria-expanded')]);
				Object.assign(detail, { key: 'changed', open: 'changed' });
			});
			button?.click();
			button?.click();
			return seen;
		});
		const flags = { bubbles: true, composed: true, cancelable: false };
		expect(seen).toEqual([
			[{ key: 'index', index: 1, open: true }, flags, 'true'],
			[{ key: 'index', index: 1, open: false }, flags, 'false'],
		]);
	});

	test('a failed row shows the retry icon only while it is tried again, and its pill has the layout of the completed one', async ({ page }) => {
		const rows = await open(page);
		await rows.setRows(statuses);
		expect((await rows.shown()).map(({ retrying }) => retrying)).toEqual([false, false, true, false, false]);
		const padding = async (row: string, text: string): Promise<number[]> => rows.row(row).getByText(text, { exact: true }).evaluate((element) => {
			let pill = element;
			while (getComputedStyle(pill).paddingLeft === '0px' && pill.parentElement) {
				pill = pill.parentElement;
			}
			const range = document.createRange();
			range.selectNodeContents(element);
			const [inner, outer] = [range.getBoundingClientRect(), pill.getBoundingClientRect()];
			return [inner.left - outer.left, outer.right - inner.right, outer.height].map(Math.round);
		});
		expect(await padding('Upload the receipts', 'Failed')).toEqual([8, 8, 22]);
		expect(await padding('Check the stock', 'Completed')).toEqual([8, 8, 22]);
	});

	test('the variant follows its attribute and property, and an unknown value shows capsules', async ({ page }) => {
		const rows = await open(page);
		const heightOf = async (): Promise<number> => Math.round((await rows.element.boundingBox())?.height ?? 0);
		const list = 44 * 3 + 2;
		expect(await heightOf()).toBe(196);
		for (const [value, height] of [['list', list], ['List', 196], ['list', list], [null, 196]] as const) {
			await rows.element.evaluate((element, value) => value === null ? element.removeAttribute('variant') : element.setAttribute('variant', value), value);
			await expect.poll(heightOf).toBe(height);
		}
		await rows.element.evaluate((element: BuiTaskRows) => {
			element.variant = 'list';
		});
		await expect(rows.element).toHaveAttribute('variant', 'list');
		await expect.poll(heightOf).toBe(list);
	});

	for (const variant of variants) {
		test(`${variant}: a focused row shows a ring inside itself after Tab`, async ({ page }) => {
			const rows = await open(page, { variant });
			const [accent] = await computeIn(page, [{ property: 'color', value: 'var(--theme-bui-border-focus)' }]);
			const row = rows.row(verifyRow.label);
			// Firefox shows the ring only once the keyboard moves focus.
			await rows.row(indexRow.label).focus();
			await page.keyboard.press('Shift+Tab');
			await expect(row).toBeFocused();
			await expect(row).toHaveCSS('outline-style', 'solid');
			await expect(row).toHaveCSS('outline-width', '2px');
			await expect(row).toHaveCSS('outline-color', accent);
			await expect(row).toHaveCSS('outline-offset', '-2px');
			await expect(row).toHaveCSS('border-top-left-radius', variant === 'list' ? '10px' : '22px');
			// An open capsule has tighter corners, and the ring follows them.
			await page.keyboard.press('Enter');
			await animationsDone(page, { frames: false });
			await expect(row).toHaveCSS('outline-style', 'solid');
			await expect(row).toHaveCSS('border-top-left-radius', variant === 'list' ? '10px' : '14px');
		});
	}

	test('the methods refuse input of the wrong shape and keep their state', async ({ page }) => {
		const rows = await open(page);
		const results = await rows.element.evaluate((element: BuiTaskRows) => {
			const row = { key: 'a', label: 'A', status: 'done' };
			const lists: unknown[] = [
				null,
				{ 0: row, length: 1 },
				[null],
				['a'],
				// A hole.
				new Array(1),
				[{ ...row, key: '' }],
				[{ ...row, key: 1 }],
				[row, row],
				...[undefined, 1].map((label) => [{ ...row, label }]),
				...[null, 1].map((amount) => [{ ...row, amount }]),
				...[undefined, 'sequence', 'Done', null].map((status) => [{ ...row, status }]),
				...[-1, 1.5, NaN, Infinity, '1', null].map((step) => [{ ...row, step }]),
				...['true', null, 1].flatMap((value) => [[{ ...row, open: value }], [{ ...row, retrying: value }]]),
				...[null, 'a', {}, [null], ['a'], new Array(1), [{}], [{ label: 1 }], [{ label: 'a', meta: 1 }], [{ label: 'a', meta: null }]].map((details) => [{ ...row, details }]),
			];
			const labels: unknown[] = [null, 'Done', [], { done: 'a' }, { failed: 1 }, { failed: undefined }, { failed: '' }, { running: ' ' }, { blankRowLabel: '\u200b' }];
			const attempt = (call: () => void): string => {
				try {
					call();
					return 'no error';
				} catch (error) {
					return error instanceof TypeError ? 'TypeError' : String(error);
				}
			};
			return [
				...lists.map((value) => [JSON.stringify(value), attempt(() => element.setRows(value as never))]),
				...labels.map((value) => [JSON.stringify(value), attempt(() => element.setLabels(value as never))]),
			];
		});
		expect(results.filter(([, result]) => result !== 'TypeError')).toEqual([]);
		await rows.expectShown(task01.start);
	});

	test('the element keeps copies, and works before it connects', async ({ page }) => {
		const rows = await open(page);
		await rows.element.evaluate((fixture: BuiTaskRows) => {
			const element = document.createElement('bui-task-rows');
			const detail = { label: 'Kept', meta: 'Kept' };
			const row = { key: 'a', label: 'Kept', amount: 'Kept', status: 'done' as const, open: true, details: [detail] };
			const list = [row];
			const labels = { completed: 'Kept' };
			element.setRows(list);
			element.setLabels(labels);
			detail.label = 'Changed';
			row.details.push(detail);
			Object.assign(row, { label: 'Changed', open: false });
			list.push({ ...row, key: 'b' });
			labels.completed = 'Changed';
			fixture.replaceWith(element);
		});
		await rows.expectShown([{ texts: ['Kept', 'Kept', 'Kept'], badge: 'check', retrying: false, open: true, details: ['Kept', 'Kept'] }]);
	});

	test('the element fills its container up to 440px', async ({ page }) => {
		expect((await (await open(page)).element.boundingBox())?.width).toBe(440);
	});

	test('the element fills a narrow container', async ({ page }) => {
		expect((await (await open(page, { frame: 'constrained' })).element.boundingBox())?.width).toBe(240);
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await open(page, { theme });
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), surface: themeValue('--theme-bui-surface-card', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', surface: 'var(--global-bui-color-gray-209)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', surface: 'var(--global-bui-color-blue-960)' },
			};
			const controls: string[] = [];
			for (const [name, { text, surface }] of Object.entries(instances)) {
				const container = region(page, name);
				const label = container.getByText('Check the stock', { exact: true });
				const [color, background] = await computeIn(page, [{ property: 'color', value: text }, { property: 'background-color', value: surface }]);
				await expect(label, `${name}: text`).toHaveCSS('color', color);
				expect(await label.evaluate((element) => {
					let box: Element | null = element;
					while (box && getComputedStyle(box).backgroundColor === 'rgba(0, 0, 0, 0)') {
						box = box.parentElement;
					}
					return box && getComputedStyle(box).backgroundColor;
				}), `${name}: surface`).toBe(background);
				// The styled host's own font does not reach inside.
				await expect(label).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(label).toHaveCSS('font-size', '13px');
				controls.push(await container.getByRole('button', { name: 'Surrounding control' }).evaluate((element) => {
					const style = getComputedStyle(element);
					return [style.backgroundColor, style.color, style.fontFamily, style.fontStyle].join(' | ');
				}));
			}
			expect(new Set(controls).size).toBe(1);
		});
	}
});

test('detaching leaves no timer, frame, observer or listener, and reconnecting gives one event per press', async ({ page }) => {
	await trackPending(page);
	// These rows have no timeline, so the page sets no timer of its own.
	const rows = await TaskRowsDriver.openAtStart(page, 'catalog', { dataset: 'empty' });
	await rows.setRows(demo);
	await rows.row(verifyRow.label).click();
	const results = await rows.element.evaluate((element: BuiTaskRows, next) => {
		// Only the fixture, so what is left is this one's.
		document.querySelectorAll('bui-task-rows').forEach((other) => other !== element && other.remove());
		const parent = element.parentElement;
		const work = [];
		for (let round = 0; round < 2; round++) {
			element.remove();
			work.push(window.pendingWork?.());
			// What the host changes meanwhile shows once the element is back.
			element.setRows(next);
			parent?.append(element);
		}
		return work;
	}, [indexRow, verifyRow]);
	const nothing = { timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 };
	expect(results).toEqual([nothing, nothing]);
	expect(await pending(page)).toEqual({ ...nothing, listeners: 1 });
	await rows.expectShown([index, verifyOpen]);
	await rows.row(verifyRow.label).click();
	await rows.expectEvents([{ key: 'verify', index: 0, open: true }, { key: 'verify', index: 1, open: false }]);
});
