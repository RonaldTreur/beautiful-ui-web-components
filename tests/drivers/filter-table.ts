// One driver for both FilterTable fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
// Upstream's table is <div> and <span> elements without roles, so on the
// reference alone the rows, cells and column headers are found by their place
// in the scrolling region. On the port they are found by role.

import { type Locator, type Page, expect } from '@playwright/test';
import {
	type FilterTableDatasetName,
	type FilterTableRow,
} from '../components/filter-table/dataset.ts';
import { assetsReady } from '../support/fixture.ts';
import type { BuiFilterTable } from '../../packages/ui/src/components/filter-table/index.ts';

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/filter-table/main.tsx).
		filterTableFixture?: { setRows: (rows: readonly FilterTableRow[]) => void };
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';

export interface FixtureOptions {
	theme?: Theme;
	frame?: 'default' | 'constrained';
	dataset?: FilterTableDatasetName;
}

/** Upstream's texts, which both sides show. */
export type ChipLabel = 'All' | 'To do' | 'In Progress' | 'Completed';

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset });
	return side === 'reference' ? `/reference/filter-table/?${params}` : `/catalog/filter-table.html?${params}`;
}

/** The box that collapses around a row, as it is drawn now. */
export interface RowBox {
	height: number;
	opacity: number;
	transitionDuration: string;
}

export class FilterTableDriver {
	private constructor(readonly page: Page, readonly side: Side) {}

	/** Opens the fixture and waits until it shows its chips with the fonts loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<FilterTableDriver> {
		const driver = new FilterTableDriver(page, side);
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		}
		await expect(driver.chip('All')).toBeVisible();
		await assetsReady(page, driver.scope);
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'FilterTable fixture' })
			: this.page.getByRole('region', { name: 'FilterTable fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	get chips(): Locator {
		return this.scope.getByRole('button');
	}

	/** A chip, by its text. Its name goes on with its count. */
	chip(label: ChipLabel): Locator {
		return this.scope.getByRole('button', { name: new RegExp(`^${label}\\s*\\d+$`) });
	}

	/** The scrolling region around the table. */
	get region(): Locator {
		return this.scope.getByRole('region', { name: 'Scrollable task table', exact: true });
	}

	get columnHeaders(): Locator {
		return this.side === 'reference'
			? this.region.locator(':scope > div > div:first-child > span')
			: this.region.getByRole('columnheader');
	}

	/** Every row below the header row that is in the document, collapsed or not. */
	get rows(): Locator {
		return this.side === 'reference'
			? this.region.locator(':scope > div > div:not(:first-child) > div > div')
			: this.region.getByRole('row').filter({ has: this.page.getByRole('cell') });
	}

	/** The cells of every row, in order. */
	get cells(): Locator {
		return this.side === 'reference'
			? this.rows.locator(':scope > span')
			: this.rows.getByRole('cell');
	}

	/** The status text of each row, in the order of the rows. */
	get pills(): Locator {
		return this.cells.getByText(/^(To do|In Progress|Completed)$/);
	}

	/** The number on each chip, in the order of the chips. */
	get chipCounts(): Locator {
		return this.chips.getByText(/^\d+$/);
	}

	/** The element with the table's width, inside the scrolling region. */
	get table(): Locator {
		return this.side === 'reference'
			? this.region.locator(':scope > div')
			: this.region.getByRole('table');
	}

	/** The box that collapses around each row: its nearest ancestor that animates its grid rows. */
	async rowBoxes(): Promise<RowBox[]> {
		return this.rows.evaluateAll((rows) => rows.map((row) => {
			let box: Element | null = row;
			while (box && !getComputedStyle(box).transitionProperty.includes('grid-template-rows')) {
				box = box.parentElement;
			}
			if (!box) {
				throw new Error('A row has no box that animates its grid rows.');
			}
			const { opacity, transitionDuration } = getComputedStyle(box);
			return { height: box.getBoundingClientRect().height, opacity: Number(opacity), transitionDuration };
		}));
	}

	/** The texts of the four cells of each row that takes up room, in order. */
	async shownRows(): Promise<string[][]> {
		const boxes = await this.rowBoxes();
		const texts = await this.cells.allTextContents();
		return boxes.flatMap(({ height }, index) => height > 0 ? [texts.slice(index * 4, index * 4 + 4)] : []);
	}

	/** Waits until the rows that show are those of `tasks`, in that order. */
	async expectTasks(tasks: readonly string[]): Promise<void> {
		await expect.poll(async () => (await this.shownRows()).map(([task]) => task)).toEqual(tasks);
	}

	/** The count each chip shows, in the order of the chips. */
	async counts(): Promise<number[]> {
		const texts = await this.chips.allTextContents();
		return texts.map((text) => Number(/\d+$/.exec(text)?.[0]));
	}

	/** Checks that exactly one chip is selected. */
	async expectSelected(label: ChipLabel): Promise<void> {
		for (const name of ['All', 'To do', 'In Progress', 'Completed'] as const) {
			await expect(this.chip(name)).toHaveAttribute('aria-pressed', String(name === label));
		}
	}

	/** Replaces the rows as a host does. */
	async setRows(rows: readonly FilterTableRow[]): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate((rows) => {
				if (!window.filterTableFixture) {
					throw new Error('The reference fixture has no host controller.');
				}
				window.filterTableFixture.setRows(rows);
			}, rows);
		} else {
			await this.element.evaluate((element: BuiFilterTable, rows) => element.setRows(rows), rows);
		}
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-filter-table');
	}

	/** The lines of the catalog's event log, oldest first. Upstream reports nothing. */
	async expectEvents(filters: readonly string[]): Promise<void> {
		await expect(this.page.getByRole('log', { name: 'Events' }).getByRole('listitem'))
			.toHaveText(filters.map((filter) => `filter-selected {"filter":"${filter}"}`));
	}
}
