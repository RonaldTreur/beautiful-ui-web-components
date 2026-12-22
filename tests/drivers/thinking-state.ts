// One driver for both ThinkingState fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
// Locators use roles and accessible names only. The few places where the two
// sides differ, such as how a host supplies data, live here.
//
// Upstream runs its timeline inside the component. The port's runs in the
// catalog page, as its host. Either way `replay()` starts it from 0, and
// Playwright's clock moves it on.

import { type Locator, type Page, expect } from '@playwright/test';
import {
	type IconName,
	type ThinkingRow,
	type ThinkingStateDatasetName,
	thinkingStateDatasets,
} from '../components/thinking-state/dataset.ts';
import { type FocusPlace, type LoggedEvent, times } from '../components/thinking-state/expected.ts';
import { assetsReady, settleReact } from '../support/fixture.ts';
import type { BuiThinkingState, ThinkingStateLabels } from '../../packages/ui/src/components/thinking-state/index.ts';

interface ReferenceController {
	replay: () => void;
	setRows: (rows: readonly ThinkingRow[]) => void;
	setLabels: (labels: Partial<ThinkingStateLabels>) => void;
}

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/thinking-state/main.tsx).
		thinkingStateFixture?: ReferenceController;
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';
export type Frame = 'default' | 'constrained';

export interface FixtureOptions {
	theme?: Theme;
	frame?: Frame;
	dataset?: ThinkingStateDatasetName;
	icon?: IconName;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'steps', icon = 'default' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset, icon });
	return side === 'reference' ? `/reference/thinking-state/?${params}` : `/catalog/thinking-state.html?${params}`;
}

/** Reads one line of either fixture's event log: the event type, a space and the detail as JSON. */
export function parseLoggedEvent(entry: string): LoggedEvent {
	const space = entry.indexOf(' ');
	const type = entry.slice(0, space);
	const detail: unknown = JSON.parse(entry.slice(space + 1));
	if (type === 'settled' && detail === null) {
		return { type, detail };
	}
	if (type === 'row-toggled' && typeof detail === 'object' && detail !== null
		&& 'index' in detail && typeof detail.index === 'number' && 'pressed' in detail && typeof detail.pressed === 'boolean') {
		return { type, detail: { index: detail.index, pressed: detail.pressed } };
	}
	throw new Error(`Unexpected event log entry: ${entry}`);
}

export class ThinkingStateDriver {
	readonly dataset;

	/** Where the timeline stands, in milliseconds from its start. */
	private at = 0;

	private constructor(readonly page: Page, readonly side: Side, dataset: ThinkingStateDatasetName) {
		this.dataset = thinkingStateDatasets[dataset];
	}

	/** Opens the fixture and waits until it shows the header with its fonts loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<ThinkingStateDriver> {
		const driver = new ThinkingStateDriver(page, side, options.dataset ?? 'steps');
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		}
		await expect(driver.header).toBeVisible();
		await assetsReady(page, driver.scope);
		return driver;
	}

	/**
	 * Opens the fixture with the page's clock installed, stops the clock and
	 * starts the timeline again, so it stands at 0 until the next `advance()`.
	 */
	static async openAtStart(page: Page, side: Side, options: FixtureOptions = {}): Promise<ThinkingStateDriver> {
		await page.clock.install();
		const driver = await ThinkingStateDriver.open(page, side, options);
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		await driver.replay();
		// The catalog's Replay button is further down the page. Back at the top, the
		// fixture sits where the reference's does: unscrolled, and drawn alike.
		await page.evaluate(() => window.scrollTo(0, 0));
		await driver.clearEvents();
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'ThinkingState fixture' })
			: this.page.getByRole('region', { name: 'ThinkingState fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	/** The header: the fixture's first button, whatever its label says at the moment. */
	get header(): Locator {
		return this.scope.getByRole('button').first();
	}

	/** The header's label, which both sides put in a status region. */
	get status(): Locator {
		return this.scope.getByRole('status');
	}

	/** A row of the coding variant, by the start of its name. */
	tool(name: string): Locator {
		return this.scope.getByRole('button', { name: new RegExp(`^${name}`) });
	}

	/** What is pressed, as "true" or "false" for each row of the coding variant, in order. The header, the first button, is not a row. */
	async pressed(): Promise<string[]> {
		return this.scope.getByRole('button').evaluateAll((buttons) => buttons.slice(1).map((row) => String(row.getAttribute('aria-pressed'))));
	}

	/** A source of the search variant, by the start of its name. */
	source(name: string): Locator {
		return this.scope.getByRole('link', { name: new RegExp(`^${name}`) });
	}

	/**
	 * The texts the trace holds below the header, in order, open or closed: one
	 * entry for each piece of text, such as a row's text, its secondary text or
	 * a line count. Text an element hides is left out.
	 */
	async traceTexts(): Promise<string[]> {
		return this.header.evaluate((header) => {
			const texts: string[] = [];
			const read = (node: Node): void => {
				if (node === header || (node instanceof HTMLElement && node.hidden)) {
					return;
				}
				// The text an element holds itself, whatever number of text nodes it is in.
				const own = [...node.childNodes].filter((child) => child.nodeType === Node.TEXT_NODE)
					.map((child) => child.textContent ?? '').join('').replace(/\s+/g, ' ').trim();
				if (own) {
					texts.push(own);
				}
				for (const child of node.childNodes) {
					if (child.nodeType === Node.ELEMENT_NODE) {
						read(child);
					}
				}
			};
			// The trace is everything beside the header, on both sides.
			for (const child of header.parentElement?.children ?? []) {
				read(child);
			}
			return texts;
		});
	}

	async expectTrace(texts: readonly string[]): Promise<void> {
		await expect.poll(() => this.traceTexts()).toEqual(texts);
	}

	/**
	 * The trace is open: the header says so and the trace takes up room. Closed,
	 * the header says so and, once the transition ends, the trace has no height.
	 */
	async expectOpen(open: boolean): Promise<void> {
		await expect(this.header).toHaveAttribute('aria-expanded', String(open));
		const height = (): Promise<number> => this.header.evaluate((header) => {
			const trace = header.nextElementSibling;
			return trace ? trace.getBoundingClientRect().height : -1;
		});
		if (open) {
			await expect.poll(height).toBeGreaterThan(0);
		} else {
			await expect.poll(height).toBe(0);
		}
	}

	/**
	 * Lets the page's clock run `ms` from where the timeline stands. Upstream
	 * sets the timer of each stage only once it has rendered the stage before,
	 * so the clock stops at each of the timeline's times on the way and lets
	 * React render there.
	 */
	async advance(ms: number): Promise<void> {
		const target = this.at + ms;
		const stops = [...Object.values(times).filter((time) => time > this.at && time < target), target];
		for (const stop of stops) {
			await this.page.clock.runFor(stop - this.at);
			this.at = stop;
			await settleReact(this.page);
			await settleReact(this.page);
		}
	}

	// Host side

	/** Starts the timeline again from 0, with a new instance on both sides. */
	async replay(): Promise<void> {
		this.at = 0;
		if (this.side === 'reference') {
			await this.page.evaluate(() => {
				if (!window.thinkingStateFixture) {
					throw new Error('The reference fixture has no host controller.');
				}
				window.thinkingStateFixture.replay();
			});
			await settleReact(this.page);
		} else {
			await this.page.getByRole('button', { name: 'Replay', exact: true }).click();
		}
	}

	private async call<K extends 'setRows' | 'setLabels'>(method: K, argument: Parameters<ReferenceController[K]>[0]): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate(({ method, argument }) => {
				const fixture = window.thinkingStateFixture;
				if (!fixture) {
					throw new Error('The reference fixture has no host controller.');
				}
				(fixture[method] as (value: unknown) => void)(argument);
			}, { method, argument });
		} else {
			await this.element.evaluate((element: BuiThinkingState, { method, argument }) => {
				(element[method] as (value: unknown) => void)(argument);
			}, { method, argument });
		}
	}

	async setRows(rows: readonly ThinkingRow[]): Promise<void> {
		await this.call('setRows', rows);
	}

	async setLabels(labels: Partial<ThinkingStateLabels>): Promise<void> {
		await this.call('setLabels', labels);
	}

	/**
	 * Where focus is, read in one step, following focus into shadow roots: the
	 * page, a button or link by its name, or anything else.
	 */
	async focusPlace(): Promise<FocusPlace> {
		return this.scope.evaluate((scope): FocusPlace => {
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
			// The texts the control shows, a space between them, as its accessible name has.
			const texts: string[] = [];
			const walker = document.createTreeWalker(active, NodeFilter.SHOW_TEXT);
			while (walker.nextNode()) {
				if (!walker.currentNode.parentElement?.closest('[hidden]')) {
					texts.push(walker.currentNode.textContent ?? '');
				}
			}
			const name = (active.getAttribute('aria-label') ?? texts.join(' ')).replace(/\s+/g, ' ').trim();
			if (active instanceof HTMLButtonElement) {
				return `button ${name}`;
			}
			if (active instanceof HTMLAnchorElement) {
				return `link ${name}`;
			}
			return 'elsewhere';
		});
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-thinking-state');
	}

	/** The events the fixture logged, oldest first. */
	async events(): Promise<LoggedEvent[]> {
		const entries = await this.page.getByRole('log', { name: 'Events' }).getByRole('listitem').allTextContents();
		return entries.map(parseLoggedEvent);
	}

	async expectEvents(events: readonly LoggedEvent[]): Promise<void> {
		await expect.poll(() => this.events()).toEqual(events);
	}

	/**
	 * Checks that a row of a closed trace can be reached neither by focus nor by
	 * pointer: focusing it leaves focus where it was, and it takes up no room
	 * to click on.
	 */
	async expectUnreachable(row: Locator): Promise<void> {
		await row.focus();
		await expect(row).not.toBeFocused();
		const box = await row.boundingBox();
		expect(box === null || box.height === 0 || !await this.takesPointer(row)).toBe(true);
	}

	/** Whether a click at the middle of `row` would land on it. */
	private async takesPointer(row: Locator): Promise<boolean> {
		return row.evaluate((element) => {
			const box = element.getBoundingClientRect();
			const root = element.getRootNode() as Document | ShadowRoot;
			const hit = root.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
			return hit !== null && element.contains(hit);
		});
	}

	/** Empties the event log, so a scenario counts only its own events. */
	async clearEvents(): Promise<void> {
		await this.page.getByRole('log', { name: 'Events' }).evaluate((log) => log.querySelector('ol')?.replaceChildren());
	}
}
