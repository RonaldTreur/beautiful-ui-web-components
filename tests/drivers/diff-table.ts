// One driver for both DiffTable fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
// Upstream's removed rows have no role for their action and neither side's
// marks and tints have one, so the driver reads those by what they draw.
//
// Upstream walks its stages by itself. The port's are set by the catalog page,
// as its host. Either way `openAtStart()` starts them from 0, and Playwright's
// clock moves them on.

import { type Locator, type Page, expect } from '@playwright/test';
import { type DiffTableDatasetName, type Row, stageTimes } from '../components/diff-table/dataset.ts';
import type { Shown, ShownRow } from '../components/diff-table/expected.ts';
import { computeIn } from '../support/css.ts';
import { assetsReady, settleReact } from '../support/fixture.ts';
import type { BuiDiffTable } from '../../packages/ui/src/components/diff-table/index.ts';

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/diff-table/main.tsx).
		diffTableFixture?: {
			replay: () => void;
			setRows: (rows: readonly Row[]) => void;
		};
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';

export interface FixtureOptions {
	theme?: Theme;
	frame?: 'default' | 'constrained';
	dataset?: DiffTableDatasetName;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset });
	return side === 'reference' ? `/reference/diff-table/?${params}` : `/catalog/diff-table.html?${params}`;
}

const tints = {
	reference: { removed: 'var(--red-tint)', added: 'var(--green-tint)' },
	catalog: { removed: 'var(--theme-bui-status-danger-tint)', added: 'var(--theme-bui-status-success-tint)' },
} as const;

export class DiffTableDriver {
	/** Where the stages stand, in milliseconds from their start. */
	private at = 0;

	private constructor(readonly page: Page, readonly side: Side) {}

	/** Opens the fixture and waits until it shows its rows with the fonts loaded. */
	private static async load(page: Page, side: Side, options: FixtureOptions): Promise<DiffTableDriver> {
		const driver = new DiffTableDriver(page, side);
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		} else {
			await page.waitForFunction(() => window.diffTableFixture !== undefined);
		}
		await expect(driver.table).toBeVisible();
		await assetsReady(page, driver.scope);
		return driver;
	}

	/** Opens the fixture and waits until it has reached its last stage. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<DiffTableDriver> {
		const driver = await DiffTableDriver.load(page, side, options);
		await expect(driver.apply).toBeVisible();
		return driver;
	}

	/** Opens the fixture with the page's clock stopped, and starts its stages again, so they stand at 0 until `advance()`. */
	static async openAtStart(page: Page, side: Side, options: FixtureOptions = {}): Promise<DiffTableDriver> {
		await page.clock.install();
		const driver = await DiffTableDriver.load(page, side, options);
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		if (side === 'reference') {
			await page.evaluate(() => window.diffTableFixture?.replay());
			await settleReact(page);
		} else {
			await page.getByRole('button', { name: 'Replay', exact: true }).click();
			// The button is further down the page. The reference's page is not scrolled.
			await page.evaluate(() => window.scrollTo(0, 0));
		}
		return driver;
	}

	/** Lets the page's clock run `ms`. Upstream sets its second timer only once it has rendered the first stage. */
	async advance(ms: number): Promise<void> {
		const target = this.at + ms;
		while (this.at < target) {
			const next = Object.values(stageTimes).find((time) => time > this.at) ?? target;
			const stop = Math.min(next, target);
			await this.page.clock.runFor(stop - this.at);
			this.at = stop;
			await settleReact(this.page);
			await settleReact(this.page);
		}
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'DiffTable fixture' })
			: this.page.getByRole('region', { name: 'DiffTable fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	get table(): Locator {
		return this.scope.getByRole('table');
	}

	/** The button that applies the changes, the only one of the table. */
	get apply(): Locator {
		return this.scope.getByRole('button');
	}

	/** What takes focus for a changed row: the port's checkbox, upstream's added row or upstream's removed `tr`. */
	control(name: string): Locator {
		const checkbox = this.scope.getByRole('checkbox', { name });
		return this.side === 'reference' ? checkbox.or(this.scope.getByRole('row', { name: new RegExp(`^${name}`) })) : checkbox;
	}

	/** Presses a row on its name, away from its mark. */
	async pressRow(name: string): Promise<void> {
		await this.scope.getByText(name, { exact: true }).click();
	}

	/** The visible texts that `text` matches in the fixture, joined. Empty when there is none. */
	private async visibleText(text: string | RegExp): Promise<string> {
		return (await this.scope.getByText(text, { exact: true }).filter({ visible: true }).allTextContents()).join('');
	}

	/**
	 * What the table shows, read the same way on both sides. Texts outside the
	 * rows are found by what they say. In a row the texts are read in order, and
	 * its look from what is drawn between a text and the table row.
	 */
	async shown(): Promise<Shown> {
		const [removed, added] = await computeIn(this.page, [tints[this.side].removed, tints[this.side].added].map((value) => ({ property: 'background-color', value })));
		const rows = await this.table.evaluate((table: HTMLTableElement, { removed, added }) => [...table.tBodies].flatMap(({ rows }) => [...rows])
			// A folded row still has the height of its line.
			.filter((row) => row.getBoundingClientRect().height > 2)
			.map((row): ShownRow => {
				const texts: Text[] = [];
				const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
				while (walker.nextNode()) {
					if (walker.currentNode instanceof Text && walker.currentNode.data.trim() !== '') {
						texts.push(walker.currentNode);
					}
				}
				/** The styles of the boxes around a text, up to the table row. */
				const around = (text: Text | undefined): CSSStyleDeclaration[] => {
					const styles: CSSStyleDeclaration[] = [];
					for (let element = text?.parentElement; element && row.contains(element); element = element.parentElement) {
						styles.push(getComputedStyle(element));
					}
					return styles;
				};
				const background = around(texts[0]).map(({ backgroundColor }) => backgroundColor).find((color) => color !== 'rgba(0, 0, 0, 0)');
				// The mark is the one box of 18px. Its tick is there only when it is included.
				const mark = [...row.querySelectorAll<HTMLElement>('*')].find((element) => element.offsetWidth === 18 && element.offsetHeight === 18);
				const ticked = [...mark?.querySelectorAll('svg') ?? []].some((tick) => tick.getClientRects().length > 0);
				return {
					texts: texts.map(({ data }) => data),
					tint: background === undefined ? 'none' : background === removed ? 'removed' : background === added ? 'added' : 'changing',
					struck: around(texts.at(-1)).some(({ textDecorationLine }) => textDecorationLine === 'line-through'),
					mark: mark ? ticked ? 'included' : 'excluded' : 'none',
				};
			}), { removed, added });
		return {
			hint: await this.visibleText('Click changed rows to toggle'),
			columns: await this.table.getByRole('columnheader').allTextContents(),
			rows,
			footer: await this.visibleText(/^(\d+ removals? · \d+ additions?|\d+ edits? applied)$/),
			button: (await this.apply.allTextContents()).join(''),
		};
	}

	/** Waits until the table shows `expected`. Tints and folds take up to 200ms. */
	async expectShown(expected: Shown): Promise<void> {
		await expect.poll(() => this.shown()).toEqual(expected);
	}

	/** Replaces the rows as a host does. */
	async setRows(rows: readonly Row[]): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate((rows) => window.diffTableFixture?.setRows(rows), rows);
		} else {
			await this.element.evaluate((element: BuiDiffTable, rows) => element.setRows(rows), rows);
		}
	}

	/** The lines of the catalog's event log, oldest first. */
	async expectEvents(events: ReadonlyArray<readonly [type: string, detail: unknown]>): Promise<void> {
		await expect(this.page.getByRole('log', { name: 'Events' }).getByRole('listitem'))
			.toHaveText(events.map(([type, detail]) => `${type} ${JSON.stringify(detail)}`));
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-diff-table');
	}
}
