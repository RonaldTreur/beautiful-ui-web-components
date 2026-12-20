// One driver for both SearchList fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
// Locators use roles and accessible names only. The few places where the two
// sides differ, such as how a host replaces the items, live here.

import { type Locator, type Page, expect } from '@playwright/test';
import {
	type SearchListDatasetName,
	searchListDatasets,
} from '../components/search-list/dataset.ts';
import { type LoggedEvent, sevenItemsExpected } from '../components/search-list/expected.ts';
import { samplePixels } from '../support/pixels.ts';
import type { BuiSearchList } from '../../packages/ui/src/components/search-list/index.ts';

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/search-list/main.tsx).
		searchListFixture?: { setItems: (items: readonly string[]) => void };
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';
export type Frame = 'default' | 'constrained';

export interface FixtureOptions {
	theme?: Theme;
	frame?: Frame;
	dataset?: SearchListDatasetName;
}

/** Where a fixture's focus is, in terms a scenario can compare across sides. */
export type FocusPlace = 'field' | 'page' | 'clear button' | `result ${string}` | 'elsewhere';

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'seven' }: FixtureOptions = {}): string {
	const query = new URLSearchParams({ theme, frame, dataset }).toString();
	return side === 'reference' ? `/reference/search-list/?${query}` : `/catalog/search-list.html?${query}`;
}

/** Reads one line of the catalog's event log: the event type, a space and the detail as JSON. */
export function parseLoggedEvent(entry: string): LoggedEvent {
	const space = entry.indexOf(' ');
	const type = entry.slice(0, space);
	const detail: unknown = JSON.parse(entry.slice(space + 1));
	if (typeof detail === 'object' && detail !== null) {
		if (type === 'query-changed' && 'query' in detail && typeof detail.query === 'string') {
			return { type, detail: { query: detail.query } };
		}
		if (type === 'result-selected' && 'item' in detail && typeof detail.item === 'string'
			&& 'index' in detail && typeof detail.index === 'number'
			&& 'query' in detail && typeof detail.query === 'string') {
			return { type, detail: { item: detail.item, index: detail.index, query: detail.query } };
		}
	}
	throw new Error(`Unexpected event log entry: ${entry}`);
}

export class SearchListDriver {
	readonly labels;

	private constructor(readonly page: Page, readonly side: Side, dataset: SearchListDatasetName) {
		this.labels = searchListDatasets[dataset].labels;
	}

	/** Opens the fixture and waits until it shows its dataset with its fonts loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<SearchListDriver> {
		const driver = new SearchListDriver(page, side, options.dataset ?? 'seven');
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		}
		await expect(driver.field).toBeVisible();
		await driver.fontsReady();
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'SearchList fixture' })
			: this.page.getByRole('region', { name: 'SearchList fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	get field(): Locator {
		return this.scope.getByRole('textbox', { name: this.labels.ariaLabel, exact: true });
	}

	get clearButton(): Locator {
		return this.scope.getByRole('button', { name: sevenItemsExpected.clearButtonName, exact: true });
	}

	get emptyTitle(): Locator {
		return this.scope.getByText(this.labels.emptyTitle, { exact: true });
	}

	get emptyHint(): Locator {
		return this.scope.getByText(this.labels.emptyHint, { exact: true });
	}

	/** The nth result whose name is `name`, counting from 0. */
	result(name: string, nth = 0): Locator {
		return this.scope.getByRole('button', { name, exact: true }).nth(nth);
	}

	/** The names of the results, in order. */
	async resultNames(): Promise<string[]> {
		const snapshot = await this.scope.ariaSnapshot();
		return [...snapshot.matchAll(/^\s*- button "(.*)"/gm)]
			.map(([, name]) => name)
			.filter((name) => name !== sevenItemsExpected.clearButtonName);
	}

	async expectResults(names: readonly string[]): Promise<void> {
		await expect.poll(() => this.resultNames()).toEqual(names);
	}

	/** Replaces the items as a host would: no user action, no change of focus. */
	async replaceItems(items: readonly string[]): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate((next) => {
				if (!window.searchListFixture) {
					throw new Error('The reference fixture has no host controller.');
				}
				window.searchListFixture.setItems(next);
			}, items);
		} else {
			await this.element.evaluate((element: BuiSearchList, next) => element.setItems(next), items);
		}
	}

	/**
	 * Where focus is: the field, the clear button, a result by name, the page,
	 * or anything else. Read in one step, following focus into shadow roots,
	 * from the focused element's role and accessible name.
	 */
	async focusPlace(): Promise<FocusPlace> {
		return this.scope.evaluate((scope, { clearName, fieldName }): FocusPlace => {
			let active: Element | null = document.activeElement;
			while (active?.shadowRoot?.activeElement) {
				active = active.shadowRoot.activeElement;
			}
			if (active === null || active === document.body) {
				return 'page';
			}
			let host: Node = active;
			while (host.getRootNode() instanceof ShadowRoot) {
				host = (host.getRootNode() as ShadowRoot).host;
			}
			if (!scope.contains(host)) {
				return 'elsewhere';
			}
			const name = active.getAttribute('aria-label') ?? active.textContent?.trim() ?? '';
			if (active instanceof HTMLInputElement && name === fieldName) {
				return 'field';
			}
			if (active instanceof HTMLButtonElement) {
				return name === clearName ? 'clear button' : `result ${name}`;
			}
			return 'elsewhere';
		}, { clearName: sevenItemsExpected.clearButtonName, fieldName: this.labels.ariaLabel });
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-search-list');
	}

	/** The events the catalog fixture logged, oldest first. The reference has no callbacks to log. */
	async events(): Promise<LoggedEvent[]> {
		const entries = await this.page.getByRole('log', { name: 'Events' }).getByRole('listitem').allTextContents();
		return entries.map(parseLoggedEvent);
	}

	/**
	 * Which of `rows` show the highlight. Samples each row near its trailing
	 * edge, where no text is painted, from one screenshot, and returns the
	 * indices of the rows whose colour differs from the most common one.
	 * `settle: false` takes the screenshot without finishing transitions.
	 */
	async highlightedResults(rows: readonly Locator[], { settle = true } = {}): Promise<number[]> {
		const boxes = await Promise.all(rows.map(async (row) => {
			const box = await row.boundingBox();
			if (!box) {
				throw new Error('A result has no box.');
			}
			return box;
		}));
		const left = Math.min(...boxes.map((box) => box.x));
		const top = Math.min(...boxes.map((box) => box.y));
		const clip = {
			x: left,
			y: top,
			width: Math.max(...boxes.map((box) => box.x + box.width)) - left,
			height: Math.max(...boxes.map((box) => box.y + box.height)) - top,
		};
		const shot = await this.page.screenshot({ clip, animations: settle ? 'disabled' : 'allow', scale: 'css' });
		const points = boxes.map((box): [number, number] => [box.x + box.width - 4 - left, box.y + box.height / 2 - top]);
		const surfaces = (await samplePixels(this.page, shot, points)).map((pixel) => pixel.join(','));
		const counts = new Map<string, number>();
		for (const surface of surfaces) {
			counts.set(surface, (counts.get(surface) ?? 0) + 1);
		}
		const [plain] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
		return surfaces.flatMap((surface, index) => surface === plain ? [] : [index]);
	}

	async fontsReady(): Promise<void> {
		await this.page.evaluate(() => document.fonts.ready.then(() => undefined));
	}

	/** Whether `locator` holds focus, looking into shadow roots. */
	async isFocused(locator: Locator): Promise<boolean> {
		return locator.evaluate((element) => {
			let active: Element | null = document.activeElement;
			while (active?.shadowRoot?.activeElement) {
				active = active.shadowRoot.activeElement;
			}
			return active === element;
		});
	}
}
