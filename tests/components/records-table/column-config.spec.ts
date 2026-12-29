// The panel of a column on <bui-records-table>, beyond what it shares with
// upstream: what each control reports, the pickers by keyboard and near an
// edge, the prompt field, data that changes while the panel is open, and
// pending cells. panel.spec.ts has how the panel opens, moves and closes.
// They run on the catalog page in Chromium, Firefox and WebKit.

import { type Page, expect } from '@playwright/test';
import type { BuiRecordsTable, RecordsTableColumn, RecordsTableColumnConfig } from '../../../packages/ui/src/components/records-table/index.ts';
import { RecordsTableDriver } from '../../drivers/records-table.ts';
import { animationsDone } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { recordsTableInputs } from './inputs.ts';
import { box, test } from './support.ts';

const { sixteen } = recordsTableInputs;

const open = (page: Page): Promise<RecordsTableDriver> => RecordsTableDriver.open(page, 'catalog');

/** The whole configuration of the column Links at the start, with `change`. */
const linksConfig = (change: Partial<RecordsTableColumnConfig> = {}): Required<RecordsTableColumnConfig> => ({
	type: 'url',
	tool: 'web-search',
	grounding: false,
	inputs: ['company'],
	prompt: ['Find the website for ', { column: 'company' }, '.'],
	pinned: false,
	settings: { 'required': false, 'allow-empty': true, 'confidence': false },
	...change,
});

/** The columns of the fixture, with `change` in the one with this key. */
const columnsWith = (key: string, change: Partial<RecordsTableColumn>): RecordsTableColumn[] =>
	sixteen.columns.map((column) => column.key === key ? { ...column, ...change } : column);

const changed = (change: Partial<RecordsTableColumnConfig>) => ['column-config-changed', { key: 'links', config: linksConfig(change) }] as const;

test.describe('the panel of a column', () => {
	for (const theme of ['light', 'dark'] as const) {
		test(`an automated accessibility check passes in the ${theme} theme: open, with its settings, with each picker and while calculating`, async ({ page }) => {
			const table = await RecordsTableDriver.open(page, 'catalog', { theme });
			await table.openPanel('Categories');
			await table.action('More settings').press('Enter');
			await table.action('About grounding').press('Enter');
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
			await table.action('About grounding').press('Enter');
			for (const choice of ['Type', 'Tool', 'Inputs'] as const) {
				await table.choice(choice).press('Enter');
				await expect(table.picker).toBeVisible();
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
				await page.keyboard.press('Escape');
			}
			await table.host((element) => ['company', 'categories'].forEach((key) => element.setPendingCells(key, ['aurora', 'andes-snow'])));
			expect(await axeViolations(page)).toEqual([]);
			// A column without a prompt shows the placeholder.
			await table.closePanel();
			await table.openPanel('Last interaction');
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
		});
	}

	test('each control reports the whole configuration once', async ({ page }) => {
		const table = await open(page);
		await table.openPanel('Links');
		await table.choice('Type').press('Enter');
		await table.option('JSON').press('Enter');
		await table.choice('Tool').press('Enter');
		await table.option('Sprinkles 4.2').press('Enter');
		await table.panelSwitch('Grounding').press('Space');
		await table.choice('Inputs').press('Enter');
		await table.option('Last interaction').press('Space');
		await table.option('Company').press('Space');
		await page.keyboard.press('Escape');
		await table.action('Pin').press('Enter');
		await table.action('More settings').press('Enter');
		await table.panelSwitch('Allow empty results').press('Enter');
		const [type, tool, grounding, pinned] = ['json', 'sprinkles-4-2', true, true];
		const last = { type, tool, grounding, inputs: ['last'], pinned, settings: { 'required': false, 'allow-empty': false, 'confidence': false } };
		await table.expectEvents([
			changed({ type }),
			changed({ type, tool }),
			changed({ type, tool, grounding }),
			changed({ type, tool, grounding, inputs: ['company', 'last'] }),
			changed({ type, tool, grounding, inputs: ['last'] }),
			changed({ type, tool, grounding, inputs: ['last'], pinned }),
			changed(last),
		]);
		// Another column has its own.
		await table.closePanel();
		await table.openPanel('Categories');
		await expect(table.panelSwitch('Grounding')).toHaveAttribute('aria-checked', 'false');
		await expect(table.action('Pin')).toBeVisible();
	});

	test('picking what is checked already reports nothing', async ({ page }) => {
		const table = await open(page);
		await table.openPanel('Links');
		await table.choice('Type').press('Enter');
		await table.option('URL').press('Enter');
		await expect(table.picker).toBeHidden();
		await table.expectEvents([]);
	});

	test('"Go calculate" and "Hide from view" ask the host, and close the panel', async ({ page }) => {
		const table = await open(page);
		await expect(table.header('Links')).toBeAttached();
		await table.openPanel('Links');
		await expect(table.action('Hide from view')).toBeHidden();
		await table.action('Go calculate').press('Enter');
		await expect(table.panel).toBeHidden();
		await expect(table.trigger('Links')).toBeFocused();
		await table.host((element, columns) => element.setColumns(columns), columnsWith('links', { hideable: true }));
		await table.openPanel('Links');
		await table.action('Hide from view').press('Enter');
		await expect(table.panel).toBeHidden();
		await table.expectEvents([
			['calculate-requested', { key: 'links', config: linksConfig() }],
			['column-hide-requested', { key: 'links' }],
		]);
		// The fixture's host takes the column out, whose header had the focus.
		await expect(table.header('Links')).toHaveCount(0);
		await expect(table.region).toBeFocused();
	});

	test('a listener cannot change the configuration through a detail', async ({ page }) => {
		const table = await open(page);
		await table.host((element) => element.addEventListener('column-config-changed', ({ detail }) => {
			(detail.config.inputs as string[]).length = 0;
			(detail.config.prompt as unknown[]).length = 0;
			(detail.config.settings as Record<string, boolean>)['allow-empty'] = false;
			Object.assign(detail.config, { type: 'text' });
		}));
		await table.openPanel('Links');
		await table.panelSwitch('Grounding').press('Enter');
		await table.host((element) => {
			element.addEventListener('column-config-changed', ({ detail }) => {
				element.dataset.seen = JSON.stringify(detail.config);
			}, { capture: true, once: true });
		});
		await table.panelSwitch('Grounding').press('Enter');
		await expect(table.choice('Type')).toHaveText('URL');
		await expect(table.choice('Inputs')).toHaveText('Company');
		expect(JSON.parse(await table.element.getAttribute('data-seen') ?? '')).toMatchObject({ inputs: ['company'], prompt: linksConfig().prompt });
	});

	test('what names nothing shows as its own text, and an input that is no other column is left out', async ({ page }) => {
		const table = await RecordsTableDriver.open(page, 'catalog', { dataset: 'mixed' });
		await table.trigger('Weight').press('Enter');
		await expect(table.choice('Type')).toHaveText('Kilograms');
		await expect(table.choice('Tool')).toHaveText('Scale 9');
		await expect(table.choice('Inputs')).toHaveText(/^\s*Goods\s*Tracking\s*\+1\s*$/);
		await expect(table.prompt).toHaveText('Weigh Goods with gone');
		// No settings, no "More settings".
		await expect(table.action('More settings')).toBeHidden();
		// Both tools of this set are ones that cannot be picked.
		await table.choice('Tool').press('Enter');
		await expect(table.picker).toBeHidden();
		await expect(table.choice('Tool')).toBeFocused();
		// A column without a configuration has no button.
		await expect(table.header('Goods').getByRole('button', { name: 'Goods', exact: true })).toHaveCount(0);
	});

	test('labels name what the panel holds', async ({ page }) => {
		const table = await open(page);
		await table.openPanel('Links');
		await table.host((element) => element.setLabels({ type: 'Kind', prompt: 'Ask about {label}', calculate: 'Run', pin: 'Stick', moreSettings: 'Extras' }));
		await expect(table.panel.getByRole('button', { name: /^Kind/ })).toBeFocused();
		await expect(table.panel.getByRole('textbox', { name: 'Ask about Links' })).toBeVisible();
		for (const name of ['Run', 'Stick', 'Extras', 'About grounding']) {
			await expect(table.action(name)).toBeVisible();
		}
	});
});

test.describe('the pickers', () => {
	test('open beside the panel, move focus by arrow key, and close before the panel does', async ({ page }) => {
		const table = await open(page);
		await table.openPanel('Categories');
		for (const [choice, first, checked, last] of [
			['Type', 'Text', 'Multi select', 'File splitter'],
			['Tool', 'Sprinkles 5', 'Sprinkles 5', 'Sprinkles Mini'],
			['Inputs', 'Company', 'Company', 'Links'],
		] as const) {
			await table.choice(choice).press('Enter');
			await expect(table.option(checked)).toBeFocused();
			await expect(table.choice(choice)).toHaveAttribute('aria-expanded', 'true');
			await expect.poll(async () => {
				const [panel, picker] = [await box(table.panel), await box(table.picker.locator('..'))];
				return Math.round(picker.x - panel.x - panel.width);
			}).toBe(8);
			await table.option(last).focus();
			await page.keyboard.press('ArrowDown');
			await expect(table.option(first)).toBeFocused();
			await page.keyboard.press('ArrowUp');
			await expect(table.option(last)).toBeFocused();
			await page.keyboard.press('Escape');
			await expect(table.picker).toBeHidden();
			await expect(table.panel).toBeVisible();
			await expect(table.choice(choice)).toBeFocused();
			await expect(table.choice(choice)).toHaveAttribute('aria-expanded', 'false');
		}
		await page.keyboard.press('Escape');
		await expect(table.panel).toBeHidden();
		await expect(table.trigger('Categories')).toBeFocused();
	});

	test('by pointer, a row opens and closes its picker, and a press elsewhere in the panel closes it', async ({ page }) => {
		const table = await open(page);
		await table.openPanel('Categories');
		await table.choice('Type').click();
		await expect(table.option('Multi select')).toBeFocused();
		await table.choice('Type').click();
		await expect(table.picker).toBeHidden();
		await table.choice('Type').click();
		await table.choice('Tool').click();
		await expect(table.option('Sprinkles 5')).toBeFocused();
		await table.option('Sprinkles Mini').click();
		await expect(table.choice('Tool')).toHaveText('Sprinkles Mini');
		await expect(table.choice('Tool')).toBeFocused();
		await table.choice('Inputs').click();
		await table.option('Links').click();
		await expect(table.picker).toBeVisible();
		await table.panel.getByText('Categories', { exact: true }).click();
		await expect(table.picker).toBeHidden();
		await expect(table.panel).toBeVisible();
	});

	for (const [name, viewport] of [['near the right edge', { width: 700, height: 800 }], ['at 375px', { width: 375, height: 800 }]] as const) {
		test(`${name} each opens over the panel, inside the viewport and on top`, async ({ page }) => {
			await page.setViewportSize(viewport);
			const table = await open(page);
			await table.openPanel('Links');
			for (const choice of ['Type', 'Tool', 'Inputs'] as const) {
				await table.choice(choice).press('Enter');
				await animationsDone(page);
				const [panel, picker] = [await box(table.panel), await box(table.picker.locator('..'))];
				expect(picker.x).toBeLessThan(panel.x + panel.width);
				expect(Math.round(viewport.width - picker.x - picker.width)).toBe(16);
				expect(picker.y).toBeGreaterThanOrEqual(15);
				expect(picker.y + picker.height).toBeLessThanOrEqual(viewport.height - 15);
				const isOnTop = await table.picker.evaluate((menu) => {
					const { left, right, top, bottom } = menu.getBoundingClientRect();
					const root = menu.getRootNode() as ShadowRoot;
					return [[left + 12, top + 12], [right - 12, bottom - 12]].every(([x, y]) => menu.contains(root.elementFromPoint(x, y)));
				});
				expect(isOnTop).toBe(true);
				await page.keyboard.press('Escape');
			}
		});
	}
});

test.describe('the prompt field', () => {
	test('reports typed text when it loses focus, and once', async ({ page }) => {
		const table = await open(page);
		await table.openPanel('Links');
		await table.prompt.focus();
		await page.keyboard.press('ControlOrMeta+a');
		await page.keyboard.press('ArrowRight');
		await page.keyboard.type(' In short');
		await page.keyboard.press('Enter');
		await page.keyboard.type('please');
		await table.expectEvents([]);
		await table.panelSwitch('Grounding').focus();
		const prompt = ['Find the website for ', { column: 'company' }, '. In short\nplease'];
		await table.expectEvents([changed({ prompt })]);
		// Closing has nothing left to report.
		await table.closePanel();
		await table.expectEvents([changed({ prompt })]);
	});

	test('reports a change when the panel closes with the caret in the field, and before "Go calculate"', async ({ page }) => {
		const table = await open(page);
		await table.openPanel('Links');
		await table.prompt.focus();
		await page.keyboard.press('ControlOrMeta+a');
		await page.keyboard.type('Look it up');
		await page.keyboard.press('Escape');
		await expect(table.trigger('Links')).toBeFocused();
		await table.expectEvents([changed({ prompt: ['Look it up'] })]);
		await table.openPanel('Links');
		await expect(table.prompt).toHaveText('Look it up');
		await table.prompt.focus();
		await page.keyboard.press('ControlOrMeta+a');
		await page.keyboard.type('Guess');
		await table.action('Go calculate').click();
		await table.expectEvents([
			changed({ prompt: ['Look it up'] }),
			changed({ prompt: ['Guess'] }),
			['calculate-requested', { key: 'links', config: linksConfig({ prompt: ['Guess'] }) }],
		]);
	});

	test('a chip goes with one Backspace', async ({ page }) => {
		const table = await open(page);
		await table.openPanel('Links');
		await table.prompt.focus();
		await page.keyboard.press('ControlOrMeta+a');
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('Backspace');
		await page.keyboard.press('Backspace');
		await expect(table.prompt).toHaveText('Find the website for');
		await page.keyboard.type('it');
		await table.panelSwitch('Grounding').focus();
		await table.expectEvents([changed({ prompt: ['Find the website for it'] })]);
	});

	test('pasted markup arrives as text', async ({ page }) => {
		const table = await open(page);
		await page.evaluate(() => {
			const source = document.createElement('div');
			source.contentEditable = 'true';
			source.setAttribute('aria-label', 'Source');
			source.setAttribute('role', 'textbox');
			source.innerHTML = '<b>bold</b> <a href="https://north.example.com">link</a>';
			document.body.prepend(source);
		});
		await page.getByRole('textbox', { name: 'Source' }).focus();
		await page.keyboard.press('ControlOrMeta+a');
		await page.keyboard.press('ControlOrMeta+c');
		await table.openPanel('Links');
		await table.prompt.focus();
		await page.keyboard.press('ControlOrMeta+a');
		await page.keyboard.press('ControlOrMeta+v');
		await expect(table.prompt).toHaveText('bold link');
		await expect(table.prompt.getByRole('link')).toHaveCount(0);
		await table.panelSwitch('Grounding').focus();
		await table.expectEvents([changed({ prompt: ['bold link'] })]);
	});

	test('an empty field shows the placeholder, which is no part of the prompt', async ({ page }) => {
		const table = await open(page);
		await table.openPanel('Last interaction');
		await expect(table.prompt).toHaveAttribute('aria-placeholder', 'Set a prompt (press @ to mention an input)');
		await expect(table.prompt).toHaveText('');
		await table.prompt.focus();
		await page.keyboard.type('When');
		await table.panelSwitch('Grounding').focus();
		await expect(table.prompt).toHaveText('When');
		const log = page.getByRole('log', { name: 'Events' }).getByRole('listitem');
		await expect(log).toHaveCount(1);
		await expect(log).toContainText('"prompt":["When"]');
	});

	test('the caret and what is typed survive data that leaves the prompt as it was', async ({ page }) => {
		const table = await open(page);
		await table.openPanel('Links');
		await table.prompt.focus();
		await page.keyboard.press('ControlOrMeta+a');
		await page.keyboard.press('ArrowLeft');
		await page.keyboard.type('One');
		await table.host((element, rows) => element.setRows(rows), sixteen.rows.slice(2));
		await page.keyboard.type(' two');
		await table.host((element) => element.setPendingCells('links', ['blue-fig']));
		await page.keyboard.type(' three');
		// The column moves, and another prompt changes.
		const [company, ...others] = columnsWith('categories', { config: { type: 'text', tool: 'user-input' } });
		await table.host((element, columns) => element.setColumns(columns), [company, ...others.reverse()]);
		await page.keyboard.type(' four ');
		await expect(table.prompt).toBeFocused();
		await expect(table.prompt).toHaveText('One two three four Find the website for Company.');
		// A new prompt from the host replaces it.
		await table.host((element, columns) => element.setColumns(columns), columnsWith('links', { config: linksConfig({ prompt: ['New'] }) }));
		await expect(table.prompt).toHaveText('New');
		await table.panelSwitch('Grounding').focus();
		await table.expectEvents([]);
	});
});

test.describe('data that changes while the panel is open', () => {
	test('leaves the panel, a picker and the focus alone', async ({ page }) => {
		const table = await open(page);
		await table.openPanel('Categories');
		await table.action('More settings').press('Enter');
		await table.choice('Type').press('Enter');
		await table.option('JSON').focus();
		await table.host((element, { rows, columns, types, tools, settings }) => {
			element.setRows(rows.slice(0, 5));
			element.setSummaries({});
			element.setPendingCells('links', ['aurora']);
			element.setColumnTypes([...types].reverse());
			element.setTools(tools.slice(1));
			element.setColumnSettings(settings.slice(1));
			element.setColumns([columns[0], ...columns.slice(1).reverse()]);
		}, sixteen);
		await expect(table.option('JSON')).toBeFocused();
		await expect(table.picker.getByRole('menuitemradio').first()).toHaveText('File splitter');
		// The tool that is gone shows its key.
		await expect(table.choice('Tool')).toHaveText('sprinkles-5');
		await expect(table.panelSwitch('Required value')).toHaveCount(0);
		await expect(table.panelSwitch('Show confidence')).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(table.choice('Type')).toBeFocused();
	});

	test('the panel closes and focus moves to the region when its column goes or loses its configuration', async ({ page }) => {
		const table = await open(page);
		for (const columns of [sixteen.columns.slice(0, 4), columnsWith('links', { config: undefined })]) {
			await table.host((element, columns) => element.setColumns(columns), sixteen.columns);
			await table.openPanel('Links');
			await table.choice('Inputs').press('Enter');
			await expect(table.picker).toBeVisible();
			await table.host((element, columns) => element.setColumns(columns), columns);
			await expect(table.panel).toBeHidden();
			await expect(table.region).toBeFocused();
		}
		await table.expectEvents([]);
	});

	for (const [name, columns] of [['goes', sixteen.columns.slice(0, 4)], ['loses its configuration', columnsWith('links', { config: undefined })]] as const) {
		test(`when its column ${name}, focus on a control of the panel moves to the region, and typed text is reported once`, async ({ page }) => {
			const table = await open(page);
			await table.openPanel('Links');
			await expect(table.choice('Type')).toBeFocused();
			await table.host((element, columns) => element.setColumns(columns), columns);
			await expect(table.panel).toBeHidden();
			await expect(table.region).toBeFocused();
			await table.expectEvents([]);
			await table.host((element, columns) => element.setColumns(columns), sixteen.columns);
			await table.openPanel('Links');
			await table.prompt.focus();
			await page.keyboard.press('ControlOrMeta+a');
			await page.keyboard.type('hello');
			await table.host((element, columns) => element.setColumns(columns), columns);
			await expect(table.panel).toBeHidden();
			await expect(table.region).toBeFocused();
			await table.expectEvents([changed({ prompt: ['hello'] })]);
		});
	}

	test('when its column goes, focus on another header moves to the region, and focus outside the table stays', async ({ page }) => {
		const table = await open(page);
		const outside = page.getByRole('button', { name: 'Clear the log' });
		for (const [holder, target] of [[table.trigger('Connection strength'), table.region], [outside, outside]] as const) {
			await table.host((element, columns) => element.setColumns(columns), sixteen.columns);
			await table.openPanel('Links');
			await holder.focus();
			await expect(table.panel).toBeVisible();
			await table.host((element, columns) => element.setColumns(columns), sixteen.columns.slice(0, 4));
			await expect(table.panel).toBeHidden();
			await expect(target).toBeFocused();
		}
	});

	test('a picker keeps focus when its focused option goes', async ({ page }) => {
		const table = await open(page);
		await table.openPanel('Links');
		await table.choice('Type').press('Enter');
		await expect(table.option('URL')).toBeFocused();
		await table.host((element, types) => element.setColumnTypes(types), sixteen.types.filter(({ key }) => key !== 'url'));
		await expect(table.option('Text')).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Enter');
		await table.expectEvents([changed({ type: 'file' })]);
	});

	test('neither the open header nor the one with focus is moved while the others change places', async ({ page }) => {
		const table = await open(page);
		const [company, categories, last, strength, links] = sixteen.columns;
		/** Sets the columns, and returns the labels of the headers that were detached on the way. */
		const moved = (columns: RecordsTableColumn[]) => table.host((element, columns) => {
			const row = element.shadowRoot?.querySelector('[role=row], tr');
			if (!row) {
				throw new Error('The table has no header row.');
			}
			const observer = new MutationObserver(() => undefined);
			observer.observe(row, { childList: true });
			element.setColumns(columns);
			const labels = observer.takeRecords().flatMap(({ removedNodes }) => [...removedNodes].map((node) => (node as Element).getAttribute('aria-label')));
			observer.disconnect();
			return labels;
		}, columns);
		const expectOrder = (columns: RecordsTableColumn[]) => expect.poll(() => table.header('Company').evaluate((header) => [...header.parentElement?.children ?? []]
			.flatMap((header) => header.getAttribute('aria-label') ?? []))).toEqual(columns.map(({ label }) => label));
		await table.openPanel('Categories');
		await table.trigger('Connection strength').focus();
		for (const columns of [
			[company, last, categories, strength, links],
			[company, categories, links, last, strength],
			[company, links, categories, strength, last],
		]) {
			const labels = await moved(columns);
			expect(labels).not.toContain('Categories');
			expect(labels).not.toContain('Connection strength');
			await expectOrder(columns);
		}
		// When the two change places, the one with focus stays.
		const swapped = [company, strength, categories, last, links];
		expect(await moved(swapped)).not.toContain('Connection strength');
		await expectOrder(swapped);
		await expect(table.trigger('Connection strength')).toBeFocused();
		await expect(table.panel).toHaveAccessibleName('Categories');
	});

	test('openColumnPanel() scrolls to a column out of view, and closeColumnPanel() closes, without an event', async ({ page }) => {
		await page.setViewportSize({ width: 375, height: 800 });
		const table = await open(page);
		await expect(table.header('Links')).not.toBeInViewport();
		await table.host((element) => element.openColumnPanel('links'));
		await expect(table.panel).toHaveAccessibleName('Links');
		await expect(table.header('Links')).toBeInViewport();
		await expect(table.choice('Type')).toBeFocused();
		await table.host((element) => element.closeColumnPanel());
		await expect(table.panel).toBeHidden();
		await expect(table.trigger('Links')).toBeFocused();
		await table.host((element, columns) => {
			element.setColumns(columns);
			element.openColumnPanel('company');
			element.openColumnPanel('gone');
			element.closeColumnPanel();
		}, columnsWith('company', { config: undefined }));
		await expect(table.panel).toBeHidden();
		await table.expectEvents([]);
	});
});

test.describe('pending cells', () => {
	test('stay with their rows through a sort and new rows, and hold back "Go calculate"', async ({ page }) => {
		const table = await open(page);
		const calculating = async () => (await table.columnTexts('Links')).flatMap((text, index) => text === 'Calculating…' ? [index] : []);
		await table.host((element) => element.setPendingCells('links', ['aurora', 'nobody', 'andes-snow']));
		expect(await calculating()).toEqual([0, 1]);
		await table.host((element) => {
			element.sortDirection = 'descending';
		});
		expect(await calculating()).toEqual([14, 15]);
		await table.openPanel('Categories');
		await expect(table.action('Go calculate')).toBeDisabled();
		await table.action('Go calculate').press('Enter');
		await expect(table.panel).toBeVisible();
		await table.host((element, rows) => element.setRows(rows), sixteen.rows.filter(({ id }) => id !== 'aurora'));
		expect(await calculating()).toEqual([14]);
		await table.host((element) => element.setPendingCells('links', []));
		expect(await calculating()).toEqual([]);
		await expect(table.action('Go calculate')).toBeEnabled();
		await table.expectEvents([]);
	});

	test('the first column keeps its number and its checkbox', async ({ page }) => {
		const table = await open(page);
		await table.host((element) => element.setPendingCells('company', ['aurora']));
		const cell = table.rows.nth(1).getByRole('cell').first();
		await expect(cell).toContainText('Calculating…');
		await expect(table.checkbox('Aurora Scoops — Reykjavík')).toBeAttached();
		await expect(cell.getByRole('link')).toHaveCount(0);
		await table.host((element) => element.setPendingCells('company', []));
		await expect(cell.getByRole('link', { name: 'Aurora Scoops — Reykjavík' })).toBeVisible();
		await expect(cell).not.toContainText('Calculating…');
	});

	test('a sort while the fixture calculates changes which places are pending, not which rows', async ({ page }) => {
		await page.clock.install();
		const table = await open(page);
		await table.openPanel('Links');
		await page.clock.pauseAt(new Date(Date.now() + 60_000));
		await table.action('Go calculate').press('Enter');
		await page.clock.runFor(330);
		const waiting = async () => {
			const [names, cells] = [await table.shownRows(), await table.columnTexts('Links')];
			return names.filter((_, index) => cells[index] === 'Calculating…').map((name) => name.replace(/^\d+ /, '')).sort();
		};
		const before = await waiting();
		expect(before).toHaveLength(13);
		await table.sortButton('Last interaction').press('Enter');
		expect(await waiting()).toEqual(before);
		await page.clock.runFor(110);
		expect(await waiting()).toEqual(before.slice(1));
	});
});

test('refused input throws a TypeError and keeps what was there', async ({ page }) => {
	const table = await open(page);
	await table.openPanel('Links');
	const thrown = await table.host((element) => {
		const config = { type: 'text', tool: 'user-input' };
		const attempts: Array<(element: BuiRecordsTable) => void> = [
			(table) => table.setColumnTypes([{ key: '', label: 'Text', icon: 'text' }]),
			(table) => table.setColumnTypes([{ key: 'a', label: 'A', icon: 'text' }, { key: 'a', label: 'B', icon: 'text' }]),
			(table) => table.setColumnTypes([{ key: 'a', label: ' ', icon: 'text' }]),
			(table) => table.setTools([{ key: '', label: 'A', kind: 'model' }]),
			(table) => table.setTools([{ key: 'a', label: '', kind: 'model' }]),
			(table) => table.setTools([{ key: 'a', label: 'A', kind: 'robot' as 'model' }]),
			(table) => table.setColumnSettings([{ key: 'a', label: 'A' }, { key: 'a', label: 'A' }]),
			(table) => table.setColumnSettings([{ key: 'a', label: ' ' }]),
			(table) => table.setPendingCells('links', 'aurora' as unknown as string[]),
			(table) => table.setColumns([{ key: 'a', label: 'A', kind: 'primary', config: { ...config, prompt: 'text' as unknown as [] } }]),
			(table) => table.setColumns([{ key: 'a', label: 'A', kind: 'primary', config: { ...config, type: 1 as unknown as string } }]),
		];
		return attempts.map((attempt) => {
			try {
				attempt(element);
				return 'nothing';
			} catch (error) {
				return (error as Error).name;
			}
		});
	});
	expect(thrown).toEqual(thrown.map(() => 'TypeError'));
	await expect(table.choice('Type')).toHaveText('URL');
	await expect(table.columnTexts('Links')).resolves.not.toContain('Calculating…');
});

test('detaching with a picker open leaves nothing behind, and put back each action reports once', async ({ page }) => {
	await trackPending(page);
	const table = await open(page);
	await page.evaluate(() => {
		for (const other of document.querySelectorAll('bui-records-table:not([data-example="fixture"])')) {
			other.remove();
		}
	});
	await table.openPanel('Links');
	await table.choice('Type').press('Enter');
	const place = await table.element.evaluateHandle((element) => {
		const { parentElement } = element;
		element.remove();
		return { element, parentElement };
	});
	expect(await pending(page)).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });
	await place.evaluate(({ element, parentElement }) => parentElement?.append(element));
	await expect(table.panel).toBeHidden();
	await table.openPanel('Links');
	await table.panelSwitch('Grounding').press('Enter');
	await table.choice('Type').press('Enter');
	await table.option('JSON').press('Enter');
	await table.expectEvents([changed({ grounding: true }), changed({ grounding: true, type: 'json' })]);
});

test('with reduced motion the panel and a picker are there at once, and the dot does not pulse', async ({ browser }) => {
	const context = await browser.newContext({ reducedMotion: 'reduce' });
	const page = await context.newPage();
	const table = await open(page);
	await table.host((element) => element.setPendingCells('links', ['aurora']));
	await table.openPanel('Links');
	await table.choice('Type').press('Enter');
	await animationsDone(page);
	const still = await table.element.evaluate((element) => (element.shadowRoot?.getAnimations() ?? [])
		.every(({ playState, effect }) => playState === 'finished' || Number(effect?.getComputedTiming().duration) < 1));
	expect(still).toBe(true);
	await expect(table.option('URL')).toBeFocused();
	await context.close();
});
