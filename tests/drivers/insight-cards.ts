// One driver for both InsightCards fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
//
// Upstream's charts stamp their points with the time they mount, and draw on
// every animation frame. So the reference runs on a clock that stands still,
// and the driver moves it on after each step that draws a chart. The port has
// no use for the time, and runs without it.

import { type Locator, type Page, expect } from '@playwright/test';
import type { InsightCardsDatasetName } from '../components/insight-cards/dataset.ts';
import type { ExpectedSegment } from '../components/insight-cards/expected.ts';
import type { BuiInsightCards, InsightPage } from '../../packages/ui/src/components/insight-cards/index.ts';
import { assetsReady } from '../support/fixture.ts';

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';

export interface FixtureOptions {
	theme?: Theme;
	frame?: 'default' | 'constrained';
	/** The catalog's only. The reference always shows upstream's own pages, which `demo` copies. */
	dataset?: InsightCardsDatasetName;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo' }: FixtureOptions = {}): string {
	return side === 'reference'
		? `/reference/insight-cards/?${new URLSearchParams({ theme, frame })}`
		: `/catalog/insight-cards.html?${new URLSearchParams({ theme, frame, dataset })}`;
}

/**
 * The time on the clock. Upstream cuts the seconds of a point to a whole
 * number and draws the line up to the exact time, so the line only ends where
 * its last point is on a whole second. Its first frame moves that time 17ms back.
 */
const now = new Date('2026-01-01T12:00:00.020Z');

export class InsightCardsDriver {
	private constructor(readonly page: Page, readonly side: Side) {}

	/** Opens the fixture and waits until it shows its first page with the fonts loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<InsightCardsDriver> {
		const driver = new InsightCardsDriver(page, side);
		if (side === 'reference') {
			await page.clock.install({ time: new Date(now.getTime() - 1000) });
			await page.clock.pauseAt(now);
		}
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		}
		await expect(driver.next).toBeVisible();
		await assetsReady(page, driver.scope);
		await driver.drawn();
		return driver;
	}

	/** Lets upstream's chart settle, for whole seconds (see `now`). The port's is there at once. */
	async drawn(): Promise<void> {
		if (this.side === 'reference') {
			await this.page.clock.runFor(2000);
		}
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'InsightCards fixture' })
			: this.page.getByRole('region', { name: 'InsightCards fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	get previous(): Locator {
		return this.scope.getByRole('button', { name: 'Previous insight', exact: true });
	}

	get next(): Locator {
		return this.scope.getByRole('button', { name: 'Next insight', exact: true });
	}

	get prose(): Locator {
		return this.scope.getByRole('paragraph');
	}

	/** Any other button of the page shown. */
	button(name: string | RegExp): Locator {
		return this.scope.getByRole('button', { name, exact: true });
	}

	/** The bar of the allocation. */
	get bar(): Locator {
		return this.scope.getByRole('group', { name: 'Allocation segments' });
	}

	/** The box of the chart shown. Upstream's canvas has no role. */
	get stage(): Locator {
		return this.side === 'reference'
			? this.scope.locator('canvas').locator('xpath=../..')
			: this.scope.getByRole('img', { name: /^Chart of / }).locator('xpath=..');
	}

	/** The line at the point under the pointer, and the box with its labels. Neither has a role: the table has the labels. */
	get cursor(): Locator {
		return this.stage.locator('> span').first();
	}

	get tooltip(): Locator {
		return this.stage.locator('> span').last();
	}

	/** Presses previous or next until the page with this follow-up shows. */
	async goTo(followUp: string): Promise<void> {
		for (let press = 0; press < 3 && !await this.button(followUp).isVisible(); press++) {
			await this.next.click();
		}
		await expect(this.button(followUp)).toBeVisible();
		await this.drawn();
	}

	/** Puts the mouse over the chart, at a share of its width. */
	async pointAt(share: number): Promise<void> {
		const box = await this.stage.boundingBox();
		if (!box) {
			throw new Error('No chart shows.');
		}
		await this.page.mouse.move(box.x + box.width * share, box.y + box.height / 2);
	}

	/** Checks that this segment alone is pressed, in the bar and in the legend, and that its amount and its name show. */
	async expectSelected({ part, key, amount, name }: ExpectedSegment): Promise<void> {
		await expect(this.scope.getByRole('button', { pressed: true })).toHaveCount(2);
		await expect(this.bar.getByRole('button', { name: part, exact: true, pressed: true })).toBeVisible();
		await expect(this.scope.getByRole('button', { name: key, exact: true, pressed: true })).toBeVisible();
		await expect(this.scope.getByText(amount, { exact: true })).toBeVisible();
		await expect(this.scope.getByText(name, { exact: true })).toBeVisible();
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
		return this.scope.locator('bui-insight-cards');
	}

	/** Replaces the pages as a host does. */
	async setPages(pages: readonly InsightPage[]): Promise<void> {
		await this.element.evaluate((element: BuiInsightCards, pages) => element.setPages(pages), pages);
	}
}
