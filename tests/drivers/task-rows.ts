// One driver for both TaskRows fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
// Neither side's badges have a role, so the driver reads those by what they draw.
//
// Upstream runs its timeline by itself. The port's is run by the catalog page,
// as its host. Either way `openAtStart()` starts it from 0, and Playwright's
// clock moves it on.

import { type Locator, type Page, expect } from '@playwright/test';
import { type Row, type TaskRowsDatasetName, type Variant, taskRowsDatasets, timeline } from '../components/task-rows/dataset.ts';
import type { ShownRow } from '../components/task-rows/expected.ts';
import { animationsDone } from '../support/animations.ts';
import { assetsReady, settleReact } from '../support/fixture.ts';
import type { BuiTaskRows } from '../../packages/ui/src/components/task-rows/index.ts';

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/task-rows/main.tsx).
		taskRowsFixture?: {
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
	dataset?: TaskRowsDatasetName;
	variant?: Variant;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo', variant = 'capsules' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset, variant });
	return side === 'reference' ? `/reference/task-rows/?${params}` : `/catalog/task-rows.html?${params}`;
}

/** Every time at which upstream's timers fire, in milliseconds from its start. It sets each only once it has rendered the one before. */
const ticks = [600, 1500, 3900, 5300, 7700];

export class TaskRowsDriver {
	/** Where the timeline stands, in milliseconds from its start. */
	private at = 0;

	private constructor(readonly page: Page, readonly side: Side) {}

	/** Opens the fixture with the page's clock stopped, and starts its timeline again, so it stands at 0 until `advance()`. */
	static async openAtStart(page: Page, side: Side, options: FixtureOptions = {}): Promise<TaskRowsDriver> {
		await page.clock.install();
		const driver = new TaskRowsDriver(page, side);
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		} else {
			await page.waitForFunction(() => window.taskRowsFixture !== undefined);
		}
		await expect(driver.rows).toHaveCount(taskRowsDatasets[options.dataset ?? 'demo'].length);
		await assetsReady(page, driver.scope);
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		if (side === 'reference') {
			await page.evaluate(() => window.taskRowsFixture?.replay());
			await settleReact(page);
		} else {
			await page.getByRole('button', { name: 'Replay', exact: true }).click();
			// The button is further down the page. The reference's page is not scrolled.
			await page.evaluate(() => window.scrollTo(0, 0));
		}
		return driver;
	}

	/** Opens the fixture and runs its timeline to the end. */
	static async openFinished(page: Page, side: Side, options: FixtureOptions = {}): Promise<TaskRowsDriver> {
		const driver = await TaskRowsDriver.openAtStart(page, side, options);
		await driver.advanceTo(timeline[2].at);
		return driver;
	}

	/** Lets the page's clock run until the timeline stands at `target`. */
	async advanceTo(target: number): Promise<void> {
		while (this.at < target) {
			const stop = Math.min(ticks.find((time) => time > this.at) ?? target, target);
			await this.page.clock.runFor(stop - this.at);
			this.at = stop;
			await settleReact(this.page);
			await settleReact(this.page);
		}
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'TaskRows fixture' })
			: this.page.getByRole('region', { name: 'TaskRows fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	/** The rows' buttons, in order. */
	get rows(): Locator {
		return this.scope.getByRole('button');
	}

	/** A row's button, by the text of its label. */
	row(label: string): Locator {
		return this.rows.filter({ hasText: label });
	}

	/**
	 * What the rows show, read the same way on both sides: the texts that are
	 * drawn, in order, and the glyphs by their shapes.
	 */
	async shown(): Promise<ShownRow[]> {
		return this.rows.evaluateAll((buttons, side) => buttons.map((button) => {
			const textsIn = (root: Element | null): string[] => {
				const texts: string[] = [];
				const read = (node: Element): void => {
					const { display, clipPath } = getComputedStyle(node);
					// Text for assistive technology only is clipped away.
					if (display === 'none' || clipPath !== 'none') {
						return;
					}
					const own = [...node.childNodes].filter((child) => child instanceof Text).map(({ data }) => data).join('').trim();
					if (own) {
						texts.push(own);
					}
					[...node.children].forEach(read);
				};
				if (root) {
					read(root);
				}
				return texts;
			};
			const drawn = [...button.querySelectorAll('path, circle')].filter((shape) => shape.getClientRects().length > 0 && getComputedStyle(shape).display !== 'none');
			const paths = drawn.map((shape) => shape.getAttribute('d') ?? '');
			const circles = drawn.filter(({ localName }) => localName === 'circle').length;
			// Upstream's button does not name its detail, so there it is found by its place.
			const detail = side === 'reference'
				? button.nextElementSibling
				: (button.getRootNode() as ShadowRoot).getElementById(button.getAttribute('aria-controls') ?? '');
			const open = button.getAttribute('aria-expanded') === 'true';
			return {
				texts: textsIn(button),
				badge: paths.includes('M18 6L6 18M6 6l12 12') ? 'cross' : paths.includes('M20 6L9 17l-5-5') ? 'check' : circles === 2 ? 'running ring' : circles === 1 ? 'still ring' : 'none',
				retrying: paths.some((path) => path.startsWith('M21 12a9 9')),
				open,
				// A row is as open as it says once its detail takes room, or none.
				details: open === (detail?.getBoundingClientRect().height ?? 0) > 1 ? open ? textsIn(detail) : [] : null,
			};
		}), this.side);
	}

	/** How far the first line of the second row, and the third row, are below the first row, in pixels to a hundredth. */
	async placesWhileOpening(): Promise<{ line: number; rowBelow: number }> {
		const topOf = (locator: Locator): Promise<number> => locator.evaluate((element) => element.getBoundingClientRect().top);
		const [first, line, rowBelow] = await Promise.all([
			topOf(this.rows.nth(0)),
			topOf(this.scope.getByText('Reading POS export', { exact: true })),
			topOf(this.rows.nth(2)),
		]);
		const below = (top: number): number => Math.round((top - first) * 100) / 100;
		return { line: below(line), rowBelow: below(rowBelow) };
	}

	/**
	 * Checks that the rows show `expected` once their motion is over. It waits
	 * for that motion and not for a time: WebKit on CI can take seconds to draw
	 * the frame that starts it (decision 0020).
	 */
	async expectShown(expected: readonly ShownRow[]): Promise<void> {
		await settleReact(this.page);
		await animationsDone(this.page, { frames: false });
		await expect.poll(() => this.shown()).toEqual(expected);
	}

	/** Replaces the rows as a host does. */
	async setRows(rows: readonly Row[]): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate((rows) => window.taskRowsFixture?.setRows(rows), rows);
		} else {
			await this.element.evaluate((element: BuiTaskRows, rows) => element.setRows(rows), rows);
		}
	}

	/** Checks the event log, oldest first. Upstream does not report the index, so the reference's log is expected without it. */
	async expectEvents(details: ReadonlyArray<{ key: string; index: number; open: boolean }>): Promise<void> {
		await expect(this.page.getByRole('log', { name: 'Events' }).getByRole('listitem'))
			.toHaveText(details.map(({ key, index, open }) => `row-toggled ${JSON.stringify(this.side === 'reference' ? { key, open } : { key, index, open })}`));
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-task-rows');
	}
}
