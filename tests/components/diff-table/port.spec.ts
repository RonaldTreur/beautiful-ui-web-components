// What only the port has: the host contract (the attributes, the methods and
// the events), its focus rules, what can be reached at each stage, stable
// nodes, cleanup on detaching, theming (THEME-01) and an automated
// accessibility check. They run on the catalog page in Chromium, Firefox and
// WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiDiffTable } from '../../../packages/ui/src/components/diff-table/index.ts';
import { DiffTableDriver } from '../../drivers/diff-table.ts';
import { animationsDone } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { type Row, demo, mixed } from './dataset.ts';
import { addedRow, applied, diff01, diff02, diff03Port, plainRow, removedRow } from './expected.ts';

const themes = ['light', 'dark'] as const;
const [rocky, bubblegum, mint, pistachio] = demo.rows;
const complete = diff01.complete;

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

/** Sets properties as a host does. */
async function set(table: DiffTableDriver, values: Partial<Pick<BuiDiffTable, 'heading' | 'stage' | 'applied'>>): Promise<void> {
	await table.element.evaluate((element: BuiDiffTable, values) => {
		Object.assign(element, values);
	}, values);
}

/** The style `property` of each box around `inner`, from the nearest up to the table row. */
async function stylesAround(inner: Locator, property: string): Promise<string[]> {
	return inner.evaluate((node, property) => {
		const values: string[] = [];
		const row = node.closest('tr');
		for (let box = node.parentElement; box && row?.contains(box); box = box.parentElement) {
			values.push(getComputedStyle(box).getPropertyValue(property));
		}
		return values;
	}, property);
}

/** Checks that focus is on the card itself: inside the element, on no control. */
async function expectFocusOnCard(table: DiffTableDriver): Promise<void> {
	expect(await table.element.evaluate((element) => {
		const focused = element.shadowRoot?.activeElement;
		return focused ? { holdsTable: focused.querySelector('table') !== null, tabIndex: (focused as HTMLElement).tabIndex } : null;
	})).toEqual({ holdsTable: true, tabIndex: -1 });
}

test.describe('bui-diff-table on the catalog page', () => {
	for (const theme of themes) {
		for (const dataset of ['demo', 'mixed'] as const) {
			test(`an automated accessibility check passes in the ${theme} theme with ${dataset}, at rest and under the pointer`, async ({ page }) => {
				const table = await DiffTableDriver.open(page, 'catalog', { theme, dataset });
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
				const [removal, addition] = dataset === 'demo' ? ['Rocky Road', 'Pistachio'] : ['Cola Float', 'Fig & Honey'];
				for (const target of [table.scope.getByText(removal), table.scope.getByText(addition), table.apply]) {
					await target.hover();
					await animationsDone(page);
					expect(await axeViolations(page)).toEqual([]);
				}
			});

			test(`an automated accessibility check passes in the ${theme} theme with ${dataset}, excluded, applied and at each earlier stage`, async ({ page }) => {
				const table = await DiffTableDriver.open(page, 'catalog', { theme, dataset });
				const [removal, addition] = dataset === 'demo' ? ['Rocky Road', 'Pistachio'] : ['Cola Float', 'Fig & Honey'];
				await table.pressRow(removal);
				await table.pressRow(addition);
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
				await table.apply.click();
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
				for (const stage of ['removals', 'plain'] as const) {
					await set(table, { stage });
					await animationsDone(page);
					expect(await axeViolations(page)).toEqual([]);
				}
			});
		}
	}

	test('every changed row has one named checkbox that reports its state, and an unchanged row has none', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog');
		await table.pressRow('Bubblegum');
		await expect(table.scope).toMatchAriaSnapshot(`
			- text: Proposed menu cleanup Click changed rows to toggle
			- table:
				- rowgroup:
					- row "Flavor Category Supplier"
				- rowgroup:
					- row:
						- cell "Rocky Road"
						- cell "Classic"
						- cell:
							- text: aurora-scoops
							- checkbox "Include removing Rocky Road" [checked]
					- row:
						- cell "Bubblegum"
						- cell "Retro"
						- cell:
							- text: kumo-creamery
							- checkbox "Include removing Bubblegum" [checked=false]
					- row "Mint Chip Classic maple-orbit"
					- row:
						- cell:
							- text: Pistachio Seasonal maple-orbit
							- checkbox "Include adding Pistachio" [checked]
			- text: 1 removal · 1 addition
			- button "Apply 2 changes"
		`.replaceAll('\t', '  '));
		await expect(table.scope.getByRole('checkbox')).toHaveCount(3);
		for (const control of await page.getByRole('main').getByRole('checkbox').or(page.getByRole('main').getByRole('button')).all()) {
			await expect(control).toHaveAccessibleName(/\S/);
		}
	});

	test('Tab follows the rows, and reaches no checkbox before the last stage or once applied', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog', { dataset: 'mixed' });
		const focused = (): Promise<string | null> => table.element.evaluate((element) => {
			const node = element.shadowRoot?.activeElement;
			return node ? node.getAttribute('aria-label') ?? node.textContent : null;
		});
		const stops = async (): Promise<Array<string | null>> => {
			await page.evaluate(() => {
				(document.activeElement as HTMLElement | null)?.blur();
				// Tab goes on from here.
				const start = document.querySelector('[data-testid="fixture-frame"]');
				start?.setAttribute('tabindex', '-1');
				(start as HTMLElement | null)?.focus();
			});
			const names: Array<string | null> = [];
			for (let press = 0; press < 5; press++) {
				await page.keyboard.press('Tab');
				names.push(await focused());
			}
			return names;
		};
		const all = ['Include adding Fig & Honey', 'Include removing Cola Float', 'Include adding Plum', 'Apply 3 changes', null];
		const none = [null, null, null, null, null];
		expect(await stops()).toEqual(all);
		for (const stage of ['plain', 'removals'] as const) {
			await set(table, { stage });
			expect(await stops()).toEqual(none);
		}
		await set(table, { stage: 'complete' });
		expect(await stops()).toEqual(all);
		await set(table, { applied: true });
		expect(await stops()).toEqual(none);
		for (const checkbox of await table.scope.getByRole('checkbox').all()) {
			await expect(checkbox).toBeDisabled();
		}
	});

	test('a focused row shows a ring inside itself after a key, and none after a press', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog');
		const [accent] = await computeIn(page, [{ property: 'color', value: 'var(--theme-bui-border-focus)' }]);
		const ringOf = (name: string): Promise<string[]> => table.control(name).evaluate((checkbox) => {
			// The ring is on a box around the checkbox, at most the table row.
			const row = checkbox.closest('tr');
			for (let box = checkbox.parentElement; box && row?.contains(box); box = box.parentElement) {
				const { outlineStyle, outlineWidth, outlineColor, outlineOffset } = getComputedStyle(box);
				if (outlineStyle !== 'none') {
					return [outlineStyle, outlineWidth, outlineColor, outlineOffset];
				}
			}
			return [];
		});
		await table.pressRow('Rocky Road');
		await expect(table.control('Rocky Road')).toBeFocused();
		expect(await ringOf('Rocky Road')).toEqual([]);
		await page.keyboard.press('Tab');
		await expect(table.control('Bubblegum')).toBeFocused();
		expect(await ringOf('Bubblegum')).toEqual(['solid', '2px', accent, '-2px']);
		await page.keyboard.press('Tab');
		expect(await ringOf('Bubblegum')).toEqual([]);
		expect(await ringOf('Pistachio')).toEqual(['solid', '2px', accent, '-2px']);
	});

	test('row-toggled fires once per press, wherever and with whatever key', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog');
		await table.pressRow('Rocky Road');
		await table.control('Pistachio').click();
		await table.control('Bubblegum').focus();
		await page.keyboard.press('Space');
		// A held Enter repeats, and is still one press.
		await page.keyboard.down('Enter');
		await page.keyboard.down('Enter');
		await page.keyboard.up('Enter');
		await table.pressRow('Pistachio');
		await table.scope.getByText('Mint Chip').click();
		await table.expectEvents([
			['row-toggled', { key: 'rocky', index: 0, included: false }],
			['row-toggled', { key: 'pistachio', index: 3, included: false }],
			['row-toggled', { key: 'bubblegum', index: 1, included: false }],
			['row-toggled', { key: 'bubblegum', index: 1, included: true }],
			['row-toggled', { key: 'pistachio', index: 3, included: true }],
		]);
	});

	test('changes-applied names what shows as included, in the order of the list, and focus moves to the message', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog', { dataset: 'mixed' });
		await table.setRows([mixed.rows[5], ...mixed.rows.slice(0, 5), rocky]);
		await table.pressRow('Cola Float');
		await table.apply.focus();
		await page.keyboard.press('Enter');
		await expect(table.scope.getByText('3 edits applied')).toBeVisible();
		expect(await table.element.evaluate((element: BuiDiffTable) => [element.applied, element.shadowRoot?.activeElement?.textContent])).toEqual([true, '3 edits applied']);
		await table.expectEvents([
			['row-toggled', { key: 'cola', index: 4, included: false }],
			['changes-applied', { removed: ['rocky'], added: ['plum', 'fig'] }],
		]);
	});

	test('with every change excluded the button is disabled and fires nothing', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog');
		await table.setRows(demo.rows.map((row) => ({ ...row, key: `${row.key}-2`, included: false })));
		await table.expectShown(diff02.steps[2].shown);
		await expect(table.apply).toBeDisabled();
		await table.apply.evaluate((button: HTMLButtonElement) => button.click());
		await table.expectShown(diff02.steps[2].shown);
		await table.expectEvents([]);
	});

	test('each event fires after the table shows the change, and its detail is a snapshot', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog');
		const seen = await table.element.evaluate((element: BuiDiffTable) => {
			const seen: unknown[] = [];
			const root = element.shadowRoot;
			const checkbox = root?.querySelector('input');
			const button = root?.querySelector('button');
			for (const type of ['row-toggled', 'changes-applied'] as const) {
				document.addEventListener(type, (event) => {
					const { bubbles, composed, cancelable, detail } = event as CustomEvent<{ removed?: string[] }>;
					seen.push([type, structuredClone(detail), { bubbles, composed, cancelable }, checkbox?.checked, element.applied, button?.textContent]);
					detail.removed?.push('changed');
					Object.assign(detail, { key: 'changed', included: 'changed' });
				});
			}
			checkbox?.click();
			button?.click();
			element.applied = false;
			button?.click();
			return seen;
		});
		const flags = { bubbles: true, composed: true, cancelable: false };
		const detail = { removed: ['bubblegum'], added: ['pistachio'] };
		expect(seen).toEqual([
			['row-toggled', { key: 'rocky', index: 0, included: false }, flags, false, false, 'Apply 2 changes'],
			['changes-applied', detail, flags, false, true, 'Apply 2 changes'],
			['changes-applied', detail, flags, false, true, 'Apply 2 changes'],
		]);
	});

	test('a host that sets and removes applied sees the table follow, with the choices kept and no event', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog');
		await table.pressRow('Rocky Road');
		await set(table, { applied: true });
		await table.expectShown(applied(diff02.steps[0].shown, '2 edits applied'));
		await table.pressRow('Rocky Road');
		await table.element.evaluate((element) => element.removeAttribute('applied'));
		await table.expectShown(diff02.steps[0].shown);
		await table.pressRow('Rocky Road');
		await table.expectShown(complete);
		await table.expectEvents([
			['row-toggled', { key: 'rocky', index: 0, included: false }],
			['row-toggled', { key: 'rocky', index: 0, included: true }],
		]);
	});

	test('each stage shows in any order, and what is included survives', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog');
		await table.pressRow('Rocky Road');
		const [excluded, ...rest] = diff01.removals.rows;
		const removals = { ...diff01.removals, rows: [{ ...excluded, tint: 'none' as const, struck: false }, ...rest] };
		const shown = { complete: diff02.steps[0].shown, removals, plain: diff01.plain };
		for (const stage of ['plain', 'complete', 'removals', 'plain', 'removals', 'complete'] as const) {
			await set(table, { stage });
			await table.expectShown(shown[stage]);
			// A press changes nothing before the last stage.
			if (stage !== 'complete') {
				await table.pressRow('Rocky Road');
			}
		}
		await table.element.evaluate((element) => element.setAttribute('stage', 'plain'));
		await table.expectShown(shown.plain);
		await table.element.evaluate((element) => element.setAttribute('stage', 'unknown'));
		await table.expectShown(shown.complete);
		await table.element.evaluate((element) => element.removeAttribute('stage'));
		await table.expectShown(shown.complete);
		expect(await table.element.evaluate((element: BuiDiffTable) => element.stage)).toBe('complete');
		await table.expectEvents([['row-toggled', { key: 'rocky', index: 0, included: false }]]);
	});

	test('setRows() with focus on a row: it stays and moves, a new one arrives excluded, and it goes', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog');
		await table.control('Bubblegum').focus();
		await page.keyboard.press('Space');
		await mark(table.control('Bubblegum'), 'kept');
		await mark(table.control('Pistachio'), 'kept');
		const fig: Row = { ...mixed.rows[1], included: false };
		// A row that stays ignores another `included`, and one that is new reads it.
		await table.setRows([pistachio, fig, { ...bubblegum, included: true }, mint]);
		await expect(table.control('Bubblegum')).toBeFocused();
		await expect(table.control('Bubblegum')).toHaveAttribute('data-test-mark', 'kept');
		await expect(table.control('Pistachio')).toHaveAttribute('data-test-mark', 'kept');
		await table.expectShown({
			...complete,
			rows: [
				addedRow('included', 'Pistachio', 'Seasonal', 'maple-orbit'),
				addedRow('excluded', 'Fig & Honey', 'Seasonal', 'orchard-lane'),
				removedRow('excluded', 'Bubblegum', 'Retro', 'kumo-creamery'),
				plainRow('Mint Chip', 'Classic', 'maple-orbit'),
			],
			footer: '0 removals · 1 addition',
			button: 'Apply 1 change',
		});
		await table.setRows([pistachio, fig, mint]);
		await expectFocusOnCard(table);
		await page.keyboard.press('Tab');
		await expect(table.control('Pistachio')).toBeFocused();
		await table.expectEvents([['row-toggled', { key: 'bubblegum', index: 1, included: false }]]);
	});

	test('a key whose change differs is a new row', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog');
		await table.pressRow('Rocky Road');
		await table.control('Rocky Road').focus();
		await table.setRows([{ ...rocky, change: 'added' }, mint]);
		await expectFocusOnCard(table);
		await table.expectShown({
			...complete,
			rows: [addedRow('included', 'Rocky Road', 'Classic', 'aurora-scoops'), plainRow('Mint Chip', 'Classic', 'maple-orbit')],
			footer: '0 removals · 1 addition',
			button: 'Apply 1 change',
		});
		await table.setRows([{ ...rocky, change: undefined }, { ...mint, change: 'removed', included: false }]);
		await table.expectShown({
			...complete,
			rows: [plainRow('Rocky Road', 'Classic', 'aurora-scoops'), removedRow('excluded', 'Mint Chip', 'Classic', 'maple-orbit')],
			footer: '0 removals · 0 additions',
			button: 'Apply 0 changes',
		});
	});

	test('focus moves to the card before what has it is hidden or disabled', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog');
		const checkbox = table.control('Pistachio');
		const message = table.scope.getByText('3 edits applied');
		const cases: Array<[from: Locator, change: () => Promise<void>]> = [
			[checkbox, () => set(table, { stage: 'removals' })],
			[table.control('Rocky Road'), () => set(table, { stage: 'plain' })],
			[checkbox, () => set(table, { applied: true })],
			[table.apply, () => set(table, { applied: true })],
			[table.apply, () => set(table, { stage: 'plain' })],
			[table.apply, () => table.setRows([mint])],
		];
		for (const [from, change] of cases) {
			await table.setRows(demo.rows);
			await set(table, { stage: 'complete', applied: false });
			await from.focus();
			await expect(from).toBeFocused();
			await change();
			await expectFocusOnCard(table);
		}
		// The message goes too.
		for (const values of [{ applied: false }, { stage: 'plain' as const }]) {
			await table.setRows(demo.rows);
			await set(table, { stage: 'complete', applied: false });
			await table.apply.press('Enter');
			await expect(message).toBeVisible();
			await set(table, values);
			await expectFocusOnCard(table);
		}
		// Focus outside the element is left alone.
		const outside = page.getByRole('button', { name: 'Replay' });
		await outside.focus();
		await set(table, { stage: 'complete', applied: true });
		await expect(outside).toBeFocused();
	});

	test('attributes set before the rows arrive apply to them', async ({ page }) => {
		await DiffTableDriver.open(page, 'catalog');
		await expect(region(page, 'Applied earlier').getByText('3 edits applied', { exact: true })).toBeVisible();
		await expect(region(page, 'Plain').getByText('Rocky Road')).toBeVisible();
		await expect(region(page, 'Plain').getByRole('button')).toHaveCount(0);
	});

	test('a line follows an added row that another row follows, and none the last', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog', { dataset: 'mixed' });
		const linesBelow = async (name: string): Promise<string[]> => (await stylesAround(table.control(name), 'border-bottom-width')).filter((width) => width !== '0px');
		expect(await linesBelow('Fig & Honey')).toEqual(['1px']);
		expect(await linesBelow('Plum')).toEqual([]);
	});

	test('blank cells show as they are, and a blank name takes the fallback in its checkbox', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog');
		await table.setRows([{ key: 'a', change: 'removed', name: ' ', category: '', detail: '' }, { key: 'b', change: 'added', name: '', category: '', detail: '' }]);
		await expect(table.scope.getByRole('checkbox', { name: 'Include removing Untitled row', exact: true })).toBeChecked();
		await expect(table.scope.getByRole('checkbox', { name: 'Include adding Untitled row', exact: true })).toBeChecked();
		// The fallback is in the names only.
		expect((await table.shown()).rows.map(({ texts }) => texts)).toEqual([[], []]);
	});

	test('labels replace the defaults, their placeholders are filled, and one left out reverts', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog');
		// A name with a placeholder or a replacement pattern in it stays as it is.
		await table.setRows([{ ...rocky, name: '{name} $& {count}' }, bubblegum, pistachio]);
		await table.element.evaluate((element: BuiDiffTable) => element.setLabels({
			hint: 'Press a row',
			columnName: 'A',
			columnCategory: 'B',
			columnDetail: 'C',
			removalOne: 'one out',
			removalOther: '{count}/{count} out',
			additionOne: 'one in',
			additionOther: '{count} in',
			applyOne: 'Do it',
			applyOther: 'Do {count}',
			appliedOne: 'Did it',
			appliedOther: 'Did {count}',
			includeRemoval: 'Drop {name}',
			includeAddition: 'Take {name}, {name}',
		}));
		const expectLabels = async (columns: string[], summary: string, button: string): Promise<void> => {
			for (const text of ['Press a row', summary]) {
				await expect(table.scope.getByText(text, { exact: true })).toBeVisible();
			}
			await expect(table.scope.getByRole('columnheader')).toHaveText(columns);
			await expect(table.apply).toHaveText(button);
		};
		await expectLabels(['A', 'B', 'C'], '2/2 out · one in', 'Do 3');
		await expect(table.scope.getByRole('checkbox', { name: 'Drop {name} $& {count}', exact: true })).toBeVisible();
		await expect(table.scope.getByRole('checkbox', { name: 'Take Pistachio, Pistachio', exact: true })).toBeVisible();
		await set(table, { applied: true });
		await expect(table.scope.getByText('Did 3', { exact: true })).toBeVisible();
		await table.element.evaluate((element: BuiDiffTable) => element.setLabels({ hint: 'Press a row' }));
		await set(table, { applied: false });
		await expectLabels(['Name', 'Category', 'Details'], '2 removals · 1 addition', 'Apply 3 changes');
	});

	test('without a heading the bar holds only the hint', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog');
		await table.element.evaluate((element) => element.removeAttribute('heading'));
		await expect(table.scope.getByText(demo.heading)).toHaveCount(0);
		const hint = await table.scope.getByText(complete.hint).boundingBox();
		const box = await table.element.boundingBox();
		// Still at the end of the bar, 12px from the card's edge.
		expect((hint?.x ?? 0) + (hint?.width ?? 0)).toBeCloseTo((box?.x ?? 0) + (box?.width ?? 0) - 12, 0);
	});

	test('the methods refuse input of the wrong shape and keep their state', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog');
		const results = await table.element.evaluate((element: BuiDiffTable) => {
			const row = { key: 'a', name: 'A', category: 'B', detail: 'C' };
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
				...['changed', null, true].map((change) => [{ ...row, change }]),
				...['danger', null].map((categoryTone) => [{ ...row, categoryTone }]),
				...['name', 'category', 'detail'].flatMap((field) => [[{ ...row, [field]: undefined }], [{ ...row, [field]: 1 }]]),
				...['true', null, 1].map((included) => [{ ...row, included }]),
			];
			const labels: unknown[] = [null, 'Apply', [], { title: 'a' }, { hint: 1 }, { hint: undefined }, { hint: '' }, { applyOne: ' ' }, { blankRowLabel: '\u200b' }];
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
		await table.expectShown(complete);
	});

	test('the element keeps copies, and works before it connects', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog');
		await table.element.evaluate((fixture: BuiDiffTable) => {
			const element = document.createElement('bui-diff-table');
			const row = { key: 'a', change: 'removed' as const, name: 'Kept', category: 'Kept', detail: 'Kept' };
			const rows = [row];
			const labels = { columnName: 'Kept' };
			element.setRows(rows);
			element.setLabels(labels);
			Object.assign(row, { name: 'Changed', change: 'added' });
			rows.push({ ...row, key: 'b' });
			labels.columnName = 'Changed';
			fixture.replaceWith(element);
		});
		await table.expectShown({
			hint: complete.hint,
			columns: ['Kept', 'Category', 'Details'],
			rows: [removedRow('included', 'Kept', 'Kept', 'Kept')],
			footer: '1 removal · 0 additions',
			button: 'Apply 1 change',
		});
	});

	test('the element fills its container up to 380px', async ({ page }) => {
		const table = await DiffTableDriver.open(page, 'catalog');
		expect((await table.element.boundingBox())?.width).toBe(380);
		const narrow = await DiffTableDriver.open(page, 'catalog', { frame: 'constrained' });
		expect((await narrow.element.boundingBox())?.width).toBe(240);
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await DiffTableDriver.open(page, 'catalog', { theme });
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), surface: themeValue('--theme-bui-surface-card', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', surface: 'var(--global-bui-color-gray-209)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', surface: 'var(--global-bui-color-blue-960)' },
			};
			const controls: string[] = [];
			for (const [name, { text, surface }] of Object.entries(instances)) {
				const container = region(page, name);
				const title = container.getByText(demo.heading, { exact: true });
				const [color, background] = await computeIn(page, [{ property: 'color', value: text }, { property: 'background-color', value: surface }]);
				await expect(title, `${name}: text`).toHaveCSS('color', color);
				// An added row's pill takes the card's surface.
				const backgrounds = await stylesAround(container.getByText('Seasonal', { exact: true }), 'background-color');
				expect(backgrounds.find((color) => color !== 'rgba(0, 0, 0, 0)'), `${name}: surface`).toBe(background);
				// The styled host's own font does not reach inside.
				await expect(title).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(title).toHaveCSS('font-size', '12.5px');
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
	const table = await DiffTableDriver.open(page, 'catalog', { dataset: 'mixed' });
	const results = await table.element.evaluate((element: BuiDiffTable, rows) => {
		// Only the fixture, so what is left is this one's.
		document.querySelectorAll('bui-diff-table').forEach((other) => other !== element && other.remove());
		const parent = element.parentElement;
		const work = [];
		for (let round = 0; round < 2; round++) {
			element.remove();
			work.push(window.pendingWork?.());
			// What the host changes meanwhile shows once the element is back.
			element.setRows(rows);
			parent?.append(element);
		}
		return work;
	}, mixed.rows.filter(({ key }) => key !== 'plum'));
	const nothing = { timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 };
	expect(results).toEqual([nothing, nothing]);
	expect(await pending(page)).toEqual({ ...nothing, listeners: 4 });
	await table.expectShown({ ...diff03Port, rows: diff03Port.rows.slice(0, 5), footer: '1 removal · 1 addition', button: 'Apply 2 changes' });
	await table.pressRow('Cola Float');
	await table.control('Fig & Honey').press('Enter');
	await table.control('Fig & Honey').press('Space');
	await table.apply.click();
	await table.expectEvents([
		['row-toggled', { key: 'cola', index: 3, included: false }],
		['row-toggled', { key: 'fig', index: 1, included: false }],
		['row-toggled', { key: 'fig', index: 1, included: true }],
		['changes-applied', { removed: [], added: ['fig'] }],
	]);
});
