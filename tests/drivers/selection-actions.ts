// One driver for both SelectionActions fixtures: the React reference route and
// the catalog page. A scenario written against it runs unchanged on either
// side. Controls are found by role and name. The highlighted part and the bar
// have neither, so they are found by how they look: the one tinted text with
// rounded corners in the paragraph, and the one pill 36px tall.
//
// Upstream runs its timeline inside the component. The port's runs in the
// catalog page, as its host. Either way Playwright's clock moves it on.

import { type Locator, type Page, expect } from '@playwright/test';
import {
	type DemoAction,
	type SelectionActionsDatasetName,
	appearDelay,
	reveal,
	selectionActionsDatasets,
	thinkingTime,
} from '../components/selection-actions/dataset.ts';
import { type FocusPlace, type LoggedEvent, type Shown } from '../components/selection-actions/expected.ts';
import { animationsDone } from '../support/animations.ts';
import { assetsReady, settleReact } from '../support/fixture.ts';
import type { BuiSelectionActions } from '../../packages/ui/src/components/selection-actions/index.ts';

interface PassageInput {
	before: string;
	selected: string;
}

interface ActionsInput {
	primary: readonly DemoAction[];
	more: readonly DemoAction[];
}

interface LabelsInput {
	keep?: string;
	discard?: string;
	placeholder?: string;
}

interface ReferenceController {
	setPassage: (passage: PassageInput) => void;
	setActions: (actions: ActionsInput) => void;
	setLabels: (labels: LabelsInput) => void;
}

interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}

/** The paragraph's box, and those of the highlighted part and the bar in relation to it. */
export interface Geometry {
	paragraph: { width: number; height: number };
	highlight: Box;
	bar: Box;
}

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/selection-actions/main.tsx).
		selectionActionsFixture?: ReferenceController;
		/** The parts of the fixture that have no role, found by `installParts()`. */
		selectionParts?: (scope: Element) => SelectionParts;
	}
}

interface SelectionParts {
	paragraph: HTMLElement;
	highlight: HTMLElement;
	bar: HTMLElement;
	/** Whether a node is drawn: laid out, and with no ancestor up to the paragraph's or the bar's box at opacity 0. */
	drawn: (node: Element) => boolean;
	/** The text that is drawn inside a node. */
	text: (node: Element) => string;
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';
export type Frame = 'default' | 'constrained';

export interface FixtureOptions {
	theme?: Theme;
	frame?: Frame;
	dataset?: SelectionActionsDatasetName;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset });
	return side === 'reference' ? `/reference/selection-actions/?${params}` : `/catalog/selection-actions.html?${params}`;
}

/** A little over the time between two frames of the page's clock, in milliseconds. */
const frameTime = 17;

/** Reads one line of either fixture's event log: the event type, a space and the detail as JSON. */
export function parseLoggedEvent(entry: string): LoggedEvent {
	const space = entry.indexOf(' ');
	const type = entry.slice(0, space);
	const detail: unknown = JSON.parse(entry.slice(space + 1));
	if (type === 'rewrite-discarded' && detail === null) {
		return { type, detail };
	}
	if (typeof detail === 'object' && detail !== null) {
		if (type === 'rewrite-kept' && 'text' in detail && typeof detail.text === 'string') {
			return { type, detail: { text: detail.text } };
		}
		if (type === 'action-requested' && 'id' in detail && 'prompt' in detail && 'retry' in detail) {
			const { id, prompt, retry } = detail;
			if ((id === null || typeof id === 'string') && (prompt === null || typeof prompt === 'string') && typeof retry === 'boolean') {
				return { type, detail: { id, prompt, retry } };
			}
		}
	}
	throw new Error(`Unexpected event log entry: ${entry}`);
}

/** Runs in the page: finds the parts that have no role. */
function findParts(scope: Element): SelectionParts {
	const all: Element[] = [];
	const collect = (root: Element | ShadowRoot): void => {
		for (const element of root.querySelectorAll('*')) {
			all.push(element);
			if (element.shadowRoot) {
				collect(element.shadowRoot);
			}
		}
	};
	collect(scope);
	const find = (what: string, matches: (style: CSSStyleDeclaration, element: Element) => boolean): HTMLElement => {
		const found = all.find((element) => element instanceof HTMLElement && matches(getComputedStyle(element), element));
		if (!(found instanceof HTMLElement)) {
			throw new Error(`The fixture has no ${what}.`);
		}
		return found;
	};
	const paragraph = find('paragraph', (_, element) => element.localName === 'p');
	const highlight = find('highlighted part', (style, element) => paragraph.contains(element) && style.borderTopLeftRadius === '3px');
	const bar = find('bar', (style, element) => element.localName === 'div' && style.height === '36px' && style.boxShadow !== 'none');
	const drawn = (node: Element): boolean => {
		if (!node.checkVisibility()) {
			return false;
		}
		for (let element: Element | null = node; element; element = element.parentElement) {
			if (getComputedStyle(element).opacity === '0') {
				return false;
			}
		}
		return true;
	};
	const text = (node: Element): string => {
		let read = '';
		const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
		while (walker.nextNode()) {
			if (walker.currentNode.parentElement && drawn(walker.currentNode.parentElement)) {
				read += walker.currentNode.textContent ?? '';
			}
		}
		return read;
	};
	return { paragraph, highlight, bar, drawn, text };
}

/** What `evaluate` needs before it can call `findParts()` in the page. */
async function installParts(scope: Locator): Promise<void> {
	await scope.evaluate(`window.selectionParts = ${findParts.toString()}`);
}

export class SelectionActionsDriver {
	readonly dataset;

	/** The time of the page's clock at which `finishTo()` had the reveal start. */
	private revealStart = 0;

	private constructor(readonly page: Page, readonly side: Side, dataset: SelectionActionsDatasetName) {
		this.dataset = selectionActionsDatasets[dataset];
	}

	/** Opens the fixture and waits until its host controller is there and its fonts are loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<SelectionActionsDriver> {
		const driver = new SelectionActionsDriver(page, side, options.dataset ?? 'demo');
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		} else {
			await page.waitForFunction(() => window.selectionActionsFixture !== undefined);
		}
		await assetsReady(page, driver.scope);
		await installParts(driver.scope);
		return driver;
	}

	/**
	 * Opens the fixture with the page's clock installed and stopped, before the
	 * bar has appeared. The clock stands still from the start, so the 280ms of
	 * the bar are counted from the page's load on every machine.
	 */
	static async openStopped(page: Page, side: Side, options: FixtureOptions = {}): Promise<SelectionActionsDriver> {
		await page.clock.install({ time: 0 });
		await page.clock.pauseAt(1000);
		return SelectionActionsDriver.open(page, side, options);
	}

	/** Opens the fixture with the page's clock stopped, once the bar has appeared. */
	static async openPaused(page: Page, side: Side, options: FixtureOptions = {}): Promise<SelectionActionsDriver> {
		const driver = await SelectionActionsDriver.openStopped(page, side, options);
		await driver.advance(appearDelay);
		// A size that is reported later would ask for a frame that the stopped clock never draws.
		await driver.sizesReported();
		await driver.settle();
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'SelectionActions fixture' })
			: this.page.getByRole('region', { name: 'SelectionActions fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	get field(): Locator {
		return this.scope.getByRole('textbox', { name: 'Describe edits', exact: true });
	}

	button(name: string): Locator {
		return this.scope.getByRole('button', { name, exact: true });
	}

	/** Lets the page's clock run `ms` and React render what that started. */
	async advance(ms: number): Promise<void> {
		await this.page.clock.runFor(ms);
		await settleReact(this.page);
		await settleReact(this.page);
	}

	/** Lets a frame of the page's clock pass, so the bar is placed, and waits until all motion that ends has ended. */
	async settle(): Promise<void> {
		await this.advance(frameTime);
		await animationsDone(this.page, { frames: false });
	}

	/**
	 * Waits for a frame of the browser's own, in which a ResizeObserver
	 * reports. The page's clock does not stop those, only the callbacks the
	 * fixture asks for.
	 */
	async sizesReported(): Promise<void> {
		await this.page.evaluate(() => document.documentElement.animate([], { duration: 1 }).finished.then(() => undefined));
		await settleReact(this.page);
	}

	/** Lets the time from a request to the start of the reveal pass. */
	async think(): Promise<void> {
		await this.advance(thinkingTime);
	}

	/** Lets `ticks` ticks of the reveal pass. Neither side needs to render one before the next, so this is one step of the clock. */
	async reveal(ticks: number): Promise<void> {
		await this.advance(ticks * reveal.tick);
	}

	/**
	 * Takes a request that has run for one `settle()` to the moment `ticks` ticks
	 * of the reveal have passed, with the bar in its place. Returns that place.
	 */
	async finishTo(ticks: number): Promise<Geometry> {
		await this.advance(thinkingTime - frameTime);
		await this.startReveal();
		return this.revealTo(ticks);
	}

	/**
	 * Goes to the first tick of the reveal and notes when the reveal started.
	 * React sets the timer in an effect, which on a slow machine can run after
	 * the clock has moved on. The first tick then does not show, and the timer
	 * counts from the time the clock stands at now.
	 */
	private async startReveal(): Promise<void> {
		await expect(async () => {
			this.revealStart = await this.now();
			await this.advance(reveal.tick);
			await expect.poll(async () => (await this.shown()).highlighted, { timeout: 1000 })
				.toBe(this.dataset.rewrite.slice(0, reveal.characters));
		}).toPass();
	}

	/**
	 * Goes to the moment `ticks` ticks of the reveal have passed, with the bar
	 * in its place. A frame measures what React has rendered by then, which on a
	 * slow machine can be much older text. So each of the last four ticks waits
	 * until the text before it shows. Two frames fall in those 36ms, and at least
	 * one measures: upstream asks for its frame anew at every tick, which skips a
	 * frame that is due at the same millisecond. Choose a moment at which those
	 * ticks do not start a new line. Returns where the bar then lies.
	 */
	async revealTo(ticks: number): Promise<Geometry> {
		const first = ticks - 4;
		// The clock is read once. After the first of these ticks it stands on a tick.
		let step = this.revealStart + first * reveal.tick - await this.now();
		for (let tick = first; tick <= ticks; tick++) {
			await this.advance(step);
			step = reveal.tick;
			await expect.poll(async () => (await this.shown()).highlighted).toBe(this.dataset.rewrite.slice(0, tick * reveal.characters));
		}
		return this.placed();
	}

	/** The time of the page's clock. */
	private async now(): Promise<number> {
		return this.page.evaluate(() => performance.now());
	}

	/** Takes a request that was just made to its result. */
	async finish(): Promise<void> {
		await this.think();
		await this.reveal(Math.ceil(this.dataset.rewrite.length / reveal.characters));
		await this.settle();
	}

	/** Presses a button of the bar with the pointer. */
	async press(name: string): Promise<void> {
		await this.button(name).click();
		await settleReact(this.page);
	}

	/** Types into the field, key by key, after the text that is there. */
	async type(text: string): Promise<void> {
		await this.field.focus();
		await this.page.keyboard.type(text);
	}

	async key(key: string): Promise<void> {
		await this.page.keyboard.press(key);
		await settleReact(this.page);
	}

	/** What the fixture shows. Read it once motion has ended: a control on its way out still shows. */
	async shown(): Promise<Shown> {
		return this.scope.evaluate((scope): Shown => {
			const parts = window.selectionParts?.(scope);
			if (!parts) {
				throw new Error('The helper is not installed.');
			}
			const { paragraph, highlight, bar, drawn, text } = parts;
			const names = [...bar.querySelectorAll('button, input')].filter(drawn)
				.map((control) => control.getAttribute('aria-label') ?? text(control).trim());
			const busy = names.length === 0 && drawn(bar) ? [text(bar).trim()] : [];
			return { passage: text(paragraph), highlighted: text(highlight), bar: [...names, ...busy] };
		});
	}

	async expectShown(shown: Shown): Promise<void> {
		await expect.poll(() => this.shown()).toEqual(shown);
	}

	/** Where the highlighted part and the bar lie in the paragraph's coordinates. */
	async geometry(): Promise<Geometry> {
		return this.scope.evaluate((scope): Geometry => {
			const parts = window.selectionParts?.(scope);
			if (!parts) {
				throw new Error('The helper is not installed.');
			}
			const origin = parts.paragraph.getBoundingClientRect();
			// Engines keep lengths in fractions of their own, so a hundredth is close enough.
			const round = (value: number): number => Math.round(value * 100) / 100;
			const box = (element: Element) => {
				const { left, top, width, height } = element.getBoundingClientRect();
				return { x: round(left - origin.left), y: round(top - origin.top), width: round(width), height: round(height) };
			};
			return { paragraph: { width: round(origin.width), height: round(origin.height) }, highlight: box(parts.highlight), bar: box(parts.bar) };
		});
	}

	/**
	 * Waits until the bar lies under the highlighted part, 8px below it, and
	 * returns where both are. React moves the reference's bar some time after
	 * the frame that measured it. This only tells a bar that has moved from one
	 * that has not, so it allows a whole pixel. A test that checks the place
	 * itself compares what this returns.
	 *
	 * The place counts once two reads in a row are alike. React can start a
	 * transition between the wait for motion and the read, and a bar that
	 * changes width keeps its middle, so it would pass half-way.
	 */
	async placed(): Promise<Geometry> {
		let geometry: Geometry | undefined;
		let last = '';
		await expect.poll(async () => {
			await animationsDone(this.page, { frames: false });
			geometry = await this.geometry();
			const read = JSON.stringify(geometry);
			const isAtRest = read === last;
			last = read;
			const { highlight, bar } = geometry;
			return isAtRest
				&& Math.abs(bar.x + bar.width / 2 - (highlight.x + highlight.width / 2)) < 1
				&& Math.abs(bar.y - (highlight.y + highlight.height + 8)) < 1;
		}, 'the bar lies at rest under the highlighted part').toBe(true);
		if (!geometry) {
			throw new Error('The place was not read.');
		}
		return geometry;
	}

	/** Where focus is, following it into shadow roots. */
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
			if (active instanceof HTMLInputElement) {
				return 'field';
			}
			if (active.getAttribute('role') === 'status') {
				return 'busy text';
			}
			return active instanceof HTMLButtonElement
				? `button ${(active.getAttribute('aria-label') ?? active.textContent ?? '').trim()}`
				: 'elsewhere';
		});
	}

	/** The field's draft and the selection in it. */
	async fieldState(): Promise<{ value: string; selection: [number | null, number | null] }> {
		return this.field.evaluate((field: HTMLInputElement) => ({ value: field.value, selection: [field.selectionStart, field.selectionEnd] }));
	}

	// Host side

	private async call<K extends keyof ReferenceController>(method: K, argument: Parameters<ReferenceController[K]>[0]): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate(({ method, argument }) => {
				const fixture = window.selectionActionsFixture;
				if (!fixture) {
					throw new Error('The reference fixture has no host controller.');
				}
				(fixture[method] as (value: unknown) => void)(argument);
			}, { method, argument });
			await settleReact(this.page);
		} else {
			await this.element.evaluate((element: BuiSelectionActions, { method, argument }) => {
				(element[method] as (value: unknown) => void)(argument);
			}, { method, argument });
		}
	}

	async setPassage(passage: PassageInput): Promise<void> {
		await this.call('setPassage', passage);
	}

	async setActions(actions: ActionsInput): Promise<void> {
		await this.call('setActions', actions);
	}

	/** Upstream has these three labels. The port's others go to the element directly. */
	async setLabels(labels: LabelsInput): Promise<void> {
		await this.call('setLabels', labels);
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-selection-actions');
	}

	/** The events the fixture logged, oldest first. */
	async events(): Promise<LoggedEvent[]> {
		const entries = await this.page.getByRole('log', { name: 'Events' }).getByRole('listitem').allTextContents();
		return entries.map(parseLoggedEvent);
	}

	async expectEvents(events: readonly LoggedEvent[]): Promise<void> {
		await expect.poll(() => this.events()).toEqual(events);
	}
}
