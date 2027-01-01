// One driver for both RecordsTable fixtures: the React reference route in its
// framed view, and the catalog page. A scenario written against it runs
// unchanged on either side. Upstream's scrolling region has a label and no
// role, and its row checkboxes are in the document only under the pointer.

import { type Locator, type Page, expect } from '@playwright/test';
import type { RecordsTableInputName } from '../components/records-table/inputs.ts';
import { framesDrawn } from '../support/animations.ts';
import { assetsReady, settleReact } from '../support/fixture.ts';
import type { BuiRecordsTable } from '../../packages/ui/src/components/records-table/index.ts';

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';

export interface FixtureOptions {
	theme?: Theme;
	frame?: 'default' | 'constrained';
	width?: 'default' | 'wide';
	fill?: boolean;
	/** The reference has `sixteen` and `sixty` alone. */
	dataset?: RecordsTableInputName;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', width = 'default', fill = false, dataset = 'sixteen' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, width, fill: String(fill), dataset });
	return side === 'reference' ? `/reference/records-table/?view=framed&${params}` : `/catalog/records-table.html?${params}`;
}

/** The names of upstream's columns, in order. */
export const columnNames = ['Company', 'Categories', 'Last interaction', 'Connection strength', 'Links'] as const;

/** The names of the two buttons of the last header, and of the menus they open. */
export type MenuName = 'New property' | 'Table options';

export class RecordsTableDriver {
	private constructor(readonly page: Page, readonly side: Side) {}

	/** Opens the fixture and waits until it shows its table with the fonts loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<RecordsTableDriver> {
		const driver = new RecordsTableDriver(page, side);
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		}
		await expect(driver.scope.getByRole('table')).toBeVisible();
		await assetsReady(page, driver.scope);
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'RecordsTable fixture' })
			: this.page.getByRole('region', { name: 'RecordsTable fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	/** The scrolling region around the table. */
	get region(): Locator {
		return this.scope.getByLabel(/table\. Scroll horizontally and vertically/);
	}

	header(name: string): Locator {
		return this.scope.getByRole('columnheader', { name });
	}

	sortButton(name: string): Locator {
		return this.scope.getByRole('button', { name: `Sort by ${name}`, exact: true });
	}

	handle(name: string): Locator {
		return this.scope.getByRole('separator', { name: `Resize ${name} column`, exact: true });
	}

	/** The button that opens the panel of a column. Upstream's first header has none, and takes a press anywhere. */
	trigger(name: string): Locator {
		return this.side === 'reference' && name === 'Company'
			? this.header(name).getByText(name, { exact: true })
			: this.header(name).getByRole('button').first();
	}

	/** The panel that is open. Upstream's has no role, and is what holds the prompt field. */
	get panel(): Locator {
		return this.side === 'reference' ? this.prompt.locator('..') : this.scope.getByRole('dialog');
	}

	get prompt(): Locator {
		return this.scope.getByRole('textbox', { name: / calculation prompt$/ });
	}

	/** The button in the panel's row for the type, the tool or the inputs. */
	choice(label: 'Type' | 'Tool' | 'Inputs'): Locator {
		return this.panel.getByText(label, { exact: true }).locator('..').getByRole('button').first();
	}

	/** The picker that is open. */
	get picker(): Locator {
		return this.scope.getByRole('menu');
	}

	/** A row of the picker that is open. */
	option(name: string): Locator {
		return this.picker.getByRole('menuitemradio', { name, exact: true }).or(this.picker.getByRole('menuitemcheckbox', { name, exact: true }));
	}

	panelSwitch(name: string): Locator {
		return this.panel.getByRole('switch', { name, exact: true });
	}

	/** A button of the last header. */
	menuButton(name: MenuName): Locator {
		return this.scope.getByRole('button', { name, exact: true });
	}

	/** One of the two menus, by the button that opens it. Upstream's have no role, and only a heading. */
	menu(name: MenuName): Locator {
		return this.side === 'reference'
			? this.scope.getByText(name, { exact: true }).locator('..')
			: this.scope.getByRole('dialog', { name, exact: true });
	}

	/** Opens a menu by keyboard, after its button is scrolled into view: upstream closes it on a scroll. */
	async openMenu(name: MenuName): Promise<void> {
		await this.region.evaluate((region) => {
			region.scrollLeft = region.scrollWidth;
		});
		await framesDrawn(this.page);
		await this.menuButton(name).press('Enter');
		await expect(this.menu(name)).toBeVisible();
	}

	/** Opens a menu and presses one of its rows. */
	async pick(name: MenuName, row: string): Promise<void> {
		await this.openMenu(name);
		await this.menu(name).getByRole('button', { name: row, exact: true }).press('Enter');
		await expect(this.menu(name)).toBeHidden();
	}

	/** A button of the panel, such as "Go calculate". */
	action(name: string): Locator {
		return this.panel.getByRole('button', { name, exact: true });
	}

	/**
	 * Opens the panel of a column by keyboard. A click on a header that is
	 * partly out of view also scrolls it into view, and upstream's panel closes
	 * on that scroll. Upstream's first header takes the pointer alone.
	 */
	async openPanel(name: string): Promise<void> {
		if (this.side === 'reference' && name === 'Company') {
			await this.trigger(name).click();
		} else {
			await this.reveal(name);
			// The scroll event comes with the next frame.
			await framesDrawn(this.page);
			await this.trigger(name).press('Enter');
		}
		await expect(this.panel).toBeVisible();
	}

	/** Closes the panel with a press at the corner of the page, which both sides close on. */
	async closePanel(): Promise<void> {
		await this.page.mouse.click(2, 2);
		await expect(this.panel).toBeHidden();
	}

	/** The texts of a column's cells, in the order shown. */
	async columnTexts(name: string): Promise<string[]> {
		const column = columnNames.findIndex((column) => column === name);
		return this.rows.evaluateAll((rows, column) => rows.map((row) => (row.children[column].textContent ?? '').trim()), column);
	}

	/**
	 * Lets the 110ms of one beat of a calculation pass on the page's stopped
	 * clock. Upstream sets the timer of each beat in an effect, which React runs
	 * in a later task than the one that shows the beat before it. A clock that
	 * runs before that task leaves the timer behind it, never to fire.
	 */
	async beat(): Promise<void> {
		await settleReact(this.page);
		await this.page.clock.runFor(110);
	}

	/** The rows of data, in the order shown. */
	get rows(): Locator {
		return this.scope.getByRole('rowgroup').nth(1).getByRole('row');
	}

	/** The row whose name is `name`. */
	row(name: string): Locator {
		return this.rows.filter({ hasText: name });
	}

	/** The cells of the summary row. */
	get summaries(): Locator {
		return this.scope.getByRole('rowgroup').nth(2).getByRole('cell');
	}

	get selectAll(): Locator {
		return this.scope.getByRole('checkbox', { name: 'Select all companies', exact: true });
	}

	checkbox(name: string): Locator {
		return this.scope.getByRole('checkbox', { name: `Select ${name}`, exact: true });
	}

	/** Presses the checkbox of a row, or of all rows, with the pointer. The box that shows covers the input. */
	async press(checkbox: 'all' | { row: string }): Promise<void> {
		if (checkbox === 'all') {
			await this.selectAll.locator('..').click();
		} else {
			await this.row(checkbox.row).hover();
			await this.checkbox(checkbox.row).locator('..').click();
		}
	}

	/** The number and the name of each row, in the order shown. */
	async shownRows(): Promise<string[]> {
		return this.rows.evaluateAll((rows) => rows.map((row) => {
			// The mark, one letter, stands between them.
			const [, number, name] = /^(\d+).(.*)$/su.exec(row.children[0].textContent ?? '') ?? [];
			return `${number} ${name}`;
		}));
	}

	/** Checks that the rows show in this order, numbered from 1. */
	async expectOrder(names: readonly string[]): Promise<void> {
		await expect.poll(() => this.shownRows()).toEqual(names.map((name, index) => `${index + 1} ${name}`));
	}

	/** The width of every header, the empty last one included, in CSS pixels. */
	async widths(): Promise<number[]> {
		return this.header('Company').evaluate((header) => [...header.parentElement?.children ?? []]
			.map((cell) => Math.round(cell.getBoundingClientRect().width * 100) / 100));
	}

	async width(name: string): Promise<number> {
		return this.header(name).evaluate((header) => header.getBoundingClientRect().width);
	}

	/** Scrolls the region so that the right edge of a column shows, clear of the first column. */
	async reveal(name: string): Promise<void> {
		const region = this.region;
		const edge = await this.header(name).evaluate((header) => header.getBoundingClientRect().right);
		const first = name === 'Company' ? 0 : await this.width('Company');
		await region.evaluate((region, { edge, first }) => {
			const { left, width } = region.getBoundingClientRect();
			region.scrollLeft += edge - (left + Math.max(width * 0.8, first + 10));
		}, { edge, first });
	}

	/** Drags the handle of a column by `travel` CSS pixels. */
	async drag(name: string, travel: number): Promise<void> {
		await this.reveal(name);
		const box = await this.handle(name).boundingBox();
		if (!box) {
			throw new Error(`The handle of ${name} has no box.`);
		}
		// The left half: the next header covers the other one.
		const [x, y] = [box.x + 3, box.y + box.height / 2];
		await this.page.mouse.move(x, y);
		await this.page.mouse.down();
		await this.page.mouse.move(x + travel, y, { steps: 5 });
		await this.page.mouse.up();
	}

	/** The texts that show in the Categories cell of a row: its tags that fit, and the count of the rest. */
	async shownTags(name: string): Promise<string[]> {
		return this.row(name).getByRole('cell').nth(1).evaluate((cell) => [...cell.querySelectorAll('*')]
			.filter((node) => node.childElementCount === 0 && node.getClientRects().length > 0)
			.filter((node) => getComputedStyle(node).visibility === 'visible' && getComputedStyle(node).clipPath === 'none')
			.map((node) => node.textContent ?? ''));
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-records-table');
	}

	/** Runs `act` on the catalog's instance, as a host does. */
	async host<Argument, Result>(act: (element: BuiRecordsTable, argument: Argument) => Result, argument?: Argument): Promise<Awaited<Result>> {
		return this.element.evaluate(act as never, argument) as Promise<Awaited<Result>>;
	}

	/** Checks the lines of the catalog's event log, oldest first. Upstream reports nothing. */
	async expectEvents(events: ReadonlyArray<readonly [type: string, detail: object]>): Promise<void> {
		await expect(this.page.getByRole('log', { name: 'Events' }).getByRole('listitem'))
			.toHaveText(events.map(([type, detail]) => `${type} ${JSON.stringify(detail)}`));
	}
}
