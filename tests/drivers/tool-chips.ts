// One driver for both ToolChips fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
// Locators use roles and accessible names only. The few places where the two
// sides differ, such as how a host supplies data and where the preview lives,
// are here.
//
// Upstream runs its timeline inside the component. The port's runs in the
// catalog page, as its host. Either way `replay()` starts it from 0, and
// Playwright's clock moves it on.

import { type Locator, type Page, expect } from '@playwright/test';
import {
	type ToolChipsDatasetName,
	type ToolDiff,
	type ToolStep,
	stepInterval,
	toolChipsDatasets,
} from '../components/tool-chips/dataset.ts';
import { type FocusPlace, type LoggedEvent } from '../components/tool-chips/expected.ts';
import { animationsDone } from '../support/animations.ts';
import { assetsReady, settleReact } from '../support/fixture.ts';
import type { BuiToolChips, ToolChipsLabels } from '../../packages/ui/src/components/tool-chips/index.ts';

interface LabelsInput {
	header?: string;
	more?: string;
}

interface ReferenceController {
	replay: () => void;
	setSteps: (steps: readonly ToolStep[]) => void;
	setDiffs: (diffs: readonly ToolDiff[]) => void;
	setLabels: (labels: LabelsInput) => void;
}

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/tool-chips/main.tsx).
		toolChipsFixture?: ReferenceController;
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';
export type Frame = 'default' | 'constrained';

export interface FixtureOptions {
	theme?: Theme;
	frame?: Frame;
	dataset?: ToolChipsDatasetName;
}

export interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'run' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset });
	return side === 'reference' ? `/reference/tool-chips/?${params}` : `/catalog/tool-chips.html?${params}`;
}

/** Reads one line of either fixture's event log: the event type, a space and the detail as JSON. */
export function parseLoggedEvent(entry: string): LoggedEvent {
	const space = entry.indexOf(' ');
	const type = entry.slice(0, space);
	const detail: unknown = JSON.parse(entry.slice(space + 1));
	if (type === 'more-requested' && detail === null) {
		return { type, detail };
	}
	if (type === 'open-changed' && typeof detail === 'object' && detail !== null && 'open' in detail && typeof detail.open === 'boolean') {
		return { type, detail: { open: detail.open } };
	}
	if (type === 'row-toggled' && typeof detail === 'object' && detail !== null
		&& 'label' in detail && typeof detail.label === 'string' && 'open' in detail && typeof detail.open === 'boolean') {
		// Upstream's callback does not say which row, so the reference logs no index.
		return 'index' in detail && typeof detail.index === 'number'
			? { type, detail: { index: detail.index, label: detail.label, open: detail.open } }
			: { type, detail: { label: detail.label, open: detail.open } };
	}
	throw new Error(`Unexpected event log entry: ${entry}`);
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class ToolChipsDriver {
	readonly dataset;

	/** Where the timeline stands, in milliseconds from its start. */
	private at = 0;

	private constructor(readonly page: Page, readonly side: Side, dataset: ToolChipsDatasetName) {
		this.dataset = toolChipsDatasets[dataset];
	}

	/** Opens the fixture and waits until it shows the header with its fonts loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<ToolChipsDriver> {
		const driver = new ToolChipsDriver(page, side, options.dataset ?? 'run');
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
	static async openAtStart(page: Page, side: Side, options: FixtureOptions = {}): Promise<ToolChipsDriver> {
		await page.clock.install();
		const driver = await ToolChipsDriver.open(page, side, options);
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		await driver.replay();
		// The catalog's Replay button is further down the page. Back at the top, the
		// fixture sits where the reference's does: unscrolled, and drawn alike.
		await page.evaluate(() => window.scrollTo(0, 0));
		await driver.clearEvents();
		return driver;
	}

	/**
	 * Opens the fixture at the start and runs its timeline to the end: every
	 * row, and the chips, each at rest. The page's clock does not drive the
	 * entrance of the last row and of the chips, so that is waited for. A chip
	 * that still moves makes `hover()` try again after it scrolls the page, and
	 * the preview stays where the first try opened it.
	 */
	static async openFinished(page: Page, side: Side, options: FixtureOptions = {}): Promise<ToolChipsDriver> {
		const driver = await ToolChipsDriver.openAtStart(page, side, options);
		await driver.advance(driver.duration);
		await animationsDone(page, { frames: false });
		return driver;
	}

	/** How long the timeline takes: 700ms for each row, and 700ms more for the chips. */
	get duration(): number {
		return (this.dataset.steps.length + 1) * stepInterval;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'ToolChips fixture' })
			: this.page.getByRole('region', { name: 'ToolChips fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	/** The header: the fixture's first button. */
	get header(): Locator {
		return this.scope.getByRole('button').first();
	}

	/** A row, by the start of its name: its label. */
	row(label: string): Locator {
		return this.scope.getByRole('button', { name: new RegExp(`^${escapeRegExp(label)}`) });
	}

	/** Every diff chip. Both sides start a chip's name with "Show diff for". */
	get chips(): Locator {
		return this.scope.getByRole('button', { name: /^Show diff for / });
	}

	/** The chip of a file, by the start of its name. The port's name goes on with the counts the chip shows (decision 0014). */
	chip(file: string): Locator {
		return this.scope.getByRole('button', { name: new RegExp(`^Show diff for ${escapeRegExp(file)}`) });
	}

	/** The control after the chips, by its text. */
	more(label: string): Locator {
		return this.scope.getByRole('button', { name: label, exact: true });
	}

	/**
	 * What is open, as "true" or "false" for each row, in order. The header,
	 * the first button, is not a row, and neither are the chips and what
	 * follows them.
	 */
	async openRows(): Promise<string[]> {
		return this.scope.getByRole('button').evaluateAll((buttons) => {
			const rows = buttons.slice(1);
			const firstChip = rows.findIndex((button) => button.getAttribute('aria-label')?.startsWith('Show diff for '));
			return rows.slice(0, firstChip < 0 ? rows.length : firstChip)
				.filter((button) => button.hasAttribute('aria-expanded'))
				.map((button) => String(button.getAttribute('aria-expanded')));
		});
	}

	/** What is expanded, as "true" or "false" for each chip, in order: the chips whose preview shows. */
	async expandedChips(): Promise<string[]> {
		return this.chips.evaluateAll((chips) => chips.map((chip) => String(chip.getAttribute('aria-expanded'))));
	}

	/** How tall the detail below a row is: 0 once the row has closed. */
	async detailHeight(row: Locator): Promise<number> {
		// On both sides the detail is the element after the row's button.
		return row.evaluate((button) => button.nextElementSibling?.getBoundingClientRect().height ?? -1);
	}

	/**
	 * The texts the run holds below the header, in order, open or closed: one
	 * entry for each piece of text, such as a row's label, its chip or a count.
	 * Text that is not rendered is left out, and so is the preview, which the
	 * port keeps beside the rows and upstream on <body>.
	 */
	async runTexts(): Promise<string[]> {
		return this.header.evaluate((header) => {
			const texts: string[] = [];
			const read = (node: Element): void => {
				if (node === header || node.hasAttribute('popover') || getComputedStyle(node).display === 'none') {
					return;
				}
				// The text an element holds itself, whatever number of text nodes it is in.
				const own = [...node.childNodes].filter((child) => child.nodeType === Node.TEXT_NODE)
					.map((child) => child.textContent ?? '').join('').replace(/\s+/g, ' ').trim();
				if (own) {
					texts.push(own);
				}
				for (const child of node.children) {
					read(child);
				}
			};
			// The run is everything beside the header, on both sides.
			for (const child of header.parentElement?.children ?? []) {
				read(child);
			}
			return texts;
		});
	}

	async expectRun(texts: readonly string[]): Promise<void> {
		await expect.poll(() => this.runTexts()).toEqual(texts);
	}

	/**
	 * The run is open: the header says so and the rows take up room. Closed,
	 * the header says so and, once the transition ends, nothing of them shows.
	 * Of the box that clips them Chromium keeps the 4px of padding, on both
	 * sides, and Firefox and WebKit keep nothing.
	 */
	async expectOpen(open: boolean): Promise<void> {
		await expect(this.header).toHaveAttribute('aria-expanded', String(open));
		const height = (): Promise<number> => this.header.evaluate((header) => {
			const body = header.nextElementSibling;
			return body ? body.getBoundingClientRect().height : -1;
		});
		if (open) {
			await expect.poll(height).toBeGreaterThan(4);
		} else {
			await expect.poll(height).toBeLessThanOrEqual(4);
		}
	}

	/**
	 * Lets the page's clock run `ms` from where the timeline stands. Upstream
	 * sets the timer of each row only once it has rendered the row before, so
	 * the clock stops every 700ms on the way and lets React render there.
	 */
	async advance(ms: number): Promise<void> {
		const target = this.at + ms;
		while (this.at < target) {
			const stop = Math.min(target, (Math.floor(this.at / stepInterval) + 1) * stepInterval);
			await this.page.clock.runFor(stop - this.at);
			this.at = stop;
			await settleReact(this.page);
			await settleReact(this.page);
		}
	}

	// The preview. Upstream renders it on <body> and the port in its own shadow
	// tree, in the top layer. Neither gives it a role, so it is found by a line
	// of text it shows, and its box is that of the fixed box around that line.

	/** The element that shows `text` right now, wherever the preview lives. Text in the chips is not it. */
	previewText(text: string): Locator {
		return this.page.getByText(text, { exact: true }).filter({ visible: true });
	}

	/** Waits for the preview that shows `line` to end its entrance, and returns its box in the viewport. */
	async previewBox(line: string): Promise<Box> {
		const text = this.previewText(line);
		await expect(text).toBeVisible();
		await animationsDone(this.page, { frames: false });
		return text.evaluate((element) => {
			let box: Element | null = element;
			while (box && getComputedStyle(box).position !== 'fixed') {
				box = box.parentElement;
			}
			if (!box) {
				throw new Error('The text is not inside a preview.');
			}
			const { x, y, width, height } = box.getBoundingClientRect();
			return { x, y, width, height };
		});
	}

	/** The texts the preview that shows `line` holds, in order, as `runTexts()` reads them. */
	async previewTexts(line: string): Promise<string[]> {
		return this.previewText(line).evaluate((element) => {
			let box: Element | null = element;
			while (box && getComputedStyle(box).position !== 'fixed') {
				box = box.parentElement;
			}
			const texts: string[] = [];
			const read = (node: Element): void => {
				if (getComputedStyle(node).display === 'none') {
					return;
				}
				const own = [...node.childNodes].filter((child) => child.nodeType === Node.TEXT_NODE)
					.map((child) => child.textContent ?? '').join('').replace(/\s+/g, ' ').trim();
				if (own) {
					texts.push(own);
				}
				for (const child of node.children) {
					read(child);
				}
			};
			if (box) {
				read(box);
			}
			return texts;
		});
	}

	/**
	 * Moves the pointer to the middle of a chip where it is, without scrolling
	 * the page first as `hover()` may.
	 */
	async pointAt(chip: Locator): Promise<void> {
		const { x, y, width, height } = await this.chipBox(chip);
		await this.page.mouse.move(x + width / 2, y + height / 2);
	}

	/** The box of a chip in the viewport. */
	async chipBox(chip: Locator): Promise<Box> {
		return chip.evaluate((element) => {
			const { x, y, width, height } = element.getBoundingClientRect();
			return { x, y, width, height };
		});
	}

	/**
	 * Makes the viewport as tall as leaves `room` pixels below a chip, give or
	 * take two. The catalog page keeps its fixture at the top and the reference
	 * centres it, so the height is found in steps.
	 */
	async leaveRoomBelow(chip: Locator, room: number): Promise<void> {
		for (let round = 0; round < 16; round++) {
			await this.page.evaluate(() => window.scrollTo(0, 0));
			const { y, height } = await this.chipBox(chip);
			const viewport = this.page.viewportSize();
			if (!viewport) {
				throw new Error('The page has no viewport size.');
			}
			const excess = viewport.height - (y + height) - room;
			if (Math.abs(excess) <= 2) {
				return;
			}
			await this.page.setViewportSize({ width: viewport.width, height: Math.round(viewport.height - excess) });
		}
		throw new Error(`Could not leave ${room}px below the chip.`);
	}

	// Host side

	/** Starts the timeline again from 0, with a new instance on both sides. */
	async replay(): Promise<void> {
		this.at = 0;
		if (this.side === 'reference') {
			await this.page.evaluate(() => {
				if (!window.toolChipsFixture) {
					throw new Error('The reference fixture has no host controller.');
				}
				window.toolChipsFixture.replay();
			});
			await settleReact(this.page);
		} else {
			await this.page.getByRole('button', { name: 'Replay', exact: true }).click();
		}
	}

	private async call<K extends 'setSteps' | 'setDiffs' | 'setLabels'>(method: K, argument: Parameters<ReferenceController[K]>[0]): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate(({ method, argument }) => {
				const fixture = window.toolChipsFixture;
				if (!fixture) {
					throw new Error('The reference fixture has no host controller.');
				}
				(fixture[method] as (value: unknown) => void)(argument);
			}, { method, argument });
			await settleReact(this.page);
		} else {
			await this.element.evaluate((element: BuiToolChips, { method, argument }) => {
				(element[method] as (value: unknown) => void)(argument);
			}, { method, argument });
		}
	}

	async setSteps(steps: readonly ToolStep[]): Promise<void> {
		await this.call('setSteps', steps);
	}

	async setDiffs(diffs: readonly ToolDiff[]): Promise<void> {
		await this.call('setDiffs', diffs);
	}

	/** Upstream has the two labels a dataset holds. The port's other labels go to the element directly. */
	async setLabels(labels: Pick<Partial<ToolChipsLabels>, 'header' | 'more'>): Promise<void> {
		await this.call('setLabels', labels);
	}

	/**
	 * Where focus is, read in one step, following focus into shadow roots: the
	 * page, a button by its name, or anything else.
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
			if (!scope.contains(host) || !(active instanceof HTMLButtonElement)) {
				return 'elsewhere';
			}
			// The texts the button shows, a space between them, unless a label names it.
			const texts: string[] = [];
			const walker = document.createTreeWalker(active, NodeFilter.SHOW_TEXT);
			while (walker.nextNode()) {
				if (!walker.currentNode.parentElement?.closest('[hidden]')) {
					texts.push(walker.currentNode.textContent ?? '');
				}
			}
			return `button ${(active.getAttribute('aria-label') ?? texts.join(' ')).replace(/\s+/g, ' ').trim()}`;
		});
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-tool-chips');
	}

	/** The events the fixture logged, oldest first. */
	async events(): Promise<LoggedEvent[]> {
		const entries = await this.page.getByRole('log', { name: 'Events' }).getByRole('listitem').allTextContents();
		return entries.map(parseLoggedEvent);
	}

	async expectEvents(events: readonly LoggedEvent[]): Promise<void> {
		await expect.poll(() => this.events()).toEqual(events);
	}

	/** Empties the event log, so a scenario counts only its own events. */
	async clearEvents(): Promise<void> {
		await this.page.getByRole('log', { name: 'Events' }).evaluate((log) => log.querySelector('ol')?.replaceChildren());
	}

	/**
	 * Checks that a control of a closed run can be reached neither by focus nor
	 * by pointer: focusing it leaves focus where it was, and it takes up no
	 * room to click on.
	 */
	async expectUnreachable(control: Locator): Promise<void> {
		await control.focus();
		await expect(control).not.toBeFocused();
		const takesPointer = await control.evaluate((element) => {
			const box = element.getBoundingClientRect();
			const root = element.getRootNode() as Document | ShadowRoot;
			const hit = root.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
			return box.height > 0 && hit !== null && element.contains(hit);
		});
		expect(takesPointer).toBe(false);
	}
}
