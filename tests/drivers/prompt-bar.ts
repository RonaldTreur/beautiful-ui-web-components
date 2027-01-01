// One driver for both PromptBar fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
// Locators use roles and accessible names only. The few places where the two
// sides differ, such as what the model button is named and how a host reaches
// the instance, are here.
//
// Upstream attaches files, connects a source and dictates inside the
// component. The port's host does, which is the catalog page. Either way
// Playwright's clock moves the dictation on.

import { type Locator, type Page, expect } from '@playwright/test';
import {
	type PromptBarDatasetName,
	type PromptBarVariant,
	promptBarDatasets,
} from '../components/prompt-bar/dataset.ts';
import { type FocusPlace, type LoggedEvent } from '../components/prompt-bar/expected.ts';
import { assetsReady, settleReact } from '../support/fixture.ts';

interface ReferenceController {
	setVariant: (variant: PromptBarVariant) => void;
	setTall: (tall: boolean) => void;
	setPlaceholder: (placeholder: string | null) => void;
}

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/prompt-bar/main.tsx).
		promptBarFixture?: ReferenceController;
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';
export type Frame = 'default' | 'constrained';

export interface FixtureOptions {
	theme?: Theme;
	frame?: Frame;
	dataset?: PromptBarDatasetName;
	variant?: PromptBarVariant;
	tall?: boolean;
	placeholder?: 'default' | 'custom';
}

export interface FieldState {
	value: string;
	selection: [number | null, number | null];
}

export interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo', variant = 'rounded', tall = false, placeholder = 'default' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset, variant, tall: String(tall), placeholder });
	return side === 'reference' ? `/reference/prompt-bar/?${params}` : `/catalog/prompt-bar.html?${params}`;
}

/** Reads one line of either fixture's event log: the event type, a space and the detail as JSON. */
export function parseLoggedEvent(entry: string): LoggedEvent {
	const space = entry.indexOf(' ');
	const detail: unknown = JSON.parse(entry.slice(space + 1));
	return { type: entry.slice(0, space), detail };
}

/** Keeps each frame on a WebGL canvas until the next one, so it can be read and photographed. Call it before the page loads. */
export async function keepDrawings(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const { getContext } = HTMLCanvasElement.prototype;
		HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: object) {
			return Reflect.apply(getContext, this, [type, type === 'webgl' ? { ...options, preserveDrawingBuffer: true } : options]);
		} as typeof getContext;
	});
}

export class PromptBarDriver {
	readonly dataset;

	private constructor(readonly page: Page, readonly side: Side, dataset: PromptBarDatasetName) {
		this.dataset = promptBarDatasets[dataset];
	}

	/** Opens the fixture and waits until it shows the field, its host controller is there and its fonts are loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<PromptBarDriver> {
		const driver = new PromptBarDriver(page, side, options.dataset ?? 'demo');
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		} else {
			await page.waitForFunction(() => window.promptBarFixture !== undefined);
		}
		await expect(driver.field).toBeVisible();
		await assetsReady(page, driver.scope);
		return driver;
	}

	/**
	 * Opens the fixture with the page's clock set to a fixed time before it
	 * loads, and stopped on one of the clock's frames, so a sweep draws the same
	 * frames on every run. The clock is installed before what `prepare` adds to
	 * the page, which then counts the clock's frames.
	 */
	static async openAtFixedTime(page: Page, side: Side, options: FixtureOptions = {}, prepare?: () => Promise<void>): Promise<PromptBarDriver> {
		const start = Date.UTC(2026, 0, 1);
		await page.clock.install({ time: start });
		await prepare?.();
		const driver = await PromptBarDriver.open(page, side, options);
		await page.clock.pauseAt(start + 600_000);
		// Frames fall on multiples of 16ms of performance.now(), which does not start at the same moment on every load.
		await driver.advance(16 - await page.evaluate(() => performance.now() % 16));
		return driver;
	}

	/** Opens the fixture with the page's clock installed and stopped, so a dictation stands where the last `advance()` left it. */
	static async openPaused(page: Page, side: Side, options: FixtureOptions = {}): Promise<PromptBarDriver> {
		await page.clock.install();
		const driver = await PromptBarDriver.open(page, side, options);
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'PromptBar fixture' })
			: this.page.getByRole('region', { name: 'PromptBar fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	get field(): Locator {
		return this.scope.getByRole('textbox', { name: 'Prompt', exact: true });
	}

	get sendButton(): Locator {
		return this.scope.getByRole('button', { name: 'Send', exact: true });
	}

	get addButton(): Locator {
		return this.scope.getByRole('button', { name: 'Add attachments and sources', exact: true });
	}

	/** Upstream names the model button "Choose model". The port's name also holds the model's name the button shows (decision 0017). */
	get modelButton(): Locator {
		return this.scope.getByRole('button', { name: this.side === 'reference' ? 'Choose model' : /^Choose model: /, exact: true });
	}

	/** The dictation button, whatever it is named at the moment: the one button that says whether it is pressed. */
	get dictateButton(): Locator {
		return this.scope.getByRole('button', { name: /^(Start|Stop) dictation$/ });
	}

	/** The row of a source, a command or a model, by a text only that row shows: its description or its tag. */
	row(text: string): Locator {
		return this.scope.getByRole('button').filter({ hasText: text });
	}

	/** The row of the source with this key. */
	source(key: string): Locator {
		return this.row(this.sourceOf(key).desc);
	}

	/** The row of the command with this key. */
	command(key: string): Locator {
		const command = this.dataset.commands.find((entry) => entry.key === key);
		if (!command) {
			throw new Error(`The dataset has no command "${key}".`);
		}
		return this.row(command.desc);
	}

	/** The row of the model with this key. */
	model(key: string): Locator {
		const model = this.dataset.models.find((entry) => entry.key === key);
		if (!model) {
			throw new Error(`The dataset has no model "${key}".`);
		}
		return this.row(model.tag);
	}

	/** Upstream's canvas, which is always there, or the port's, which is there while a sweep plays. */
	get canvas(): Locator {
		return this.scope.locator('canvas');
	}

	/** Picks a model from the model menu. */
	async pickModel(key: string): Promise<void> {
		await this.click(this.modelButton);
		await this.click(this.model(key));
	}

	/** Picks the model that plays the sweep, and waits until it plays. The port loads its code first. */
	async startSweep(): Promise<void> {
		await this.pickModel(this.dataset.sweepModel);
		await expect(this.canvas).toHaveCount(1);
	}

	private sourceOf(key: string): { name: string; desc: string } {
		const source = this.dataset.sources.find((entry) => entry.key === key);
		if (!source) {
			throw new Error(`The dataset has no source "${key}".`);
		}
		return source;
	}

	/** The remove button of the chip of a file. */
	removeButton(name: string): Locator {
		return this.scope.getByRole('button', { name: `Remove ${name}`, exact: true });
	}

	/**
	 * The names of the rows that show, in order, each without its description:
	 * source names, command names or model names. The buttons of the composer
	 * itself all have a name of their own and are left out.
	 */
	async rows(): Promise<string[]> {
		const { sources, commands, models } = this.dataset;
		const names = [...sources, ...commands, ...models].map(({ name }) => name).sort((a, b) => b.length - a.length);
		// Upstream's "Connect" is a button inside its row's button. It is part of the row here.
		const texts = await this.scope.getByRole('button').evaluateAll((buttons) => buttons
			.filter((button) => button instanceof HTMLButtonElement && !button.hasAttribute('aria-label') && button.getClientRects().length > 0)
			.map((button) => (button.textContent ?? '').trim()));
		return texts.map((text) => names.find((name) => text.startsWith(name)) ?? text);
	}

	async expectRows(rows: readonly string[]): Promise<void> {
		await expect.poll(() => this.rows()).toEqual(rows);
	}

	/** The file names of the chips, in order, read from their remove buttons. */
	async chips(): Promise<string[]> {
		const names = await this.scope.getByRole('button', { name: /^Remove / }).evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label') ?? ''));
		return names.map((name) => name.replace(/^Remove /, ''));
	}

	async expectChips(chips: readonly string[]): Promise<void> {
		await expect.poll(() => this.chips()).toEqual(chips);
	}

	/** The name of the selected model, as the model button shows it. */
	async shownModel(): Promise<string> {
		return (await this.modelButton.textContent() ?? '').trim();
	}

	/** Types into the field as a person does, from wherever the caret is. */
	async type(text: string): Promise<void> {
		await this.field.focus();
		await this.page.keyboard.type(text);
		await settleReact(this.page);
	}

	/**
	 * Makes the field measure itself again. Both sides size the field when its
	 * draft changes, and first when they are mounted. That first time can come
	 * before the page's font has arrived. A placeholder that wraps further in
	 * the fallback font then leaves the field a line taller until the next
	 * change. The draft ends as it was, and focus stays where it is.
	 */
	async measureAgain(): Promise<void> {
		const draft = await this.field.inputValue();
		// A space more leaves Send as it is.
		for (const value of [`${draft} `, draft]) {
			await this.field.evaluate((field: HTMLTextAreaElement, value) => {
				// React only sees a value that is written the way the browser writes it.
				Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(field, value);
				field.dispatchEvent(new Event('input', { bubbles: true }));
			}, value);
			await settleReact(this.page);
		}
	}

	/** Presses a key with focus where it is. */
	async press(key: string): Promise<void> {
		await this.page.keyboard.press(key);
		await settleReact(this.page);
	}

	async click(target: Locator): Promise<void> {
		await target.click();
		await settleReact(this.page);
	}

	/** Lets the page's clock run `ms`, and React render what a timer changed. */
	async advance(ms: number): Promise<void> {
		await this.page.clock.runFor(ms);
		await settleReact(this.page);
		await settleReact(this.page);
	}

	/** The field's draft and the selection in it. */
	async fieldState(): Promise<FieldState> {
		return this.field.evaluate((field: HTMLTextAreaElement) => ({ value: field.value, selection: [field.selectionStart, field.selectionEnd] }));
	}

	/** Where a control lies inside the frame, to a hundredth of a pixel. */
	async boxOf(target: Locator): Promise<Box> {
		const frame = await this.frame.boundingBox();
		const box = await target.boundingBox();
		if (!frame || !box) {
			throw new Error('The control or the frame has no box.');
		}
		const round = (value: number): number => Math.round(value * 100) / 100;
		return { x: round(box.x - frame.x), y: round(box.y - frame.y), width: round(box.width), height: round(box.height) };
	}

	/** Whether the field scrolls its draft, and how far the draft reaches. */
	async fieldScroll(): Promise<{ scrolls: boolean; clientHeight: number; overflows: boolean }> {
		return this.field.evaluate((field) => ({
			scrolls: getComputedStyle(field).overflowY === 'auto',
			clientHeight: field.clientHeight,
			overflows: field.scrollHeight > field.clientHeight,
		}));
	}

	// Host side

	private async call<K extends keyof ReferenceController>(method: K, argument: Parameters<ReferenceController[K]>[0]): Promise<void> {
		await this.page.evaluate(({ method, argument }) => {
			const fixture = window.promptBarFixture;
			if (!fixture) {
				throw new Error('The reference fixture has no host controller.');
			}
			(fixture[method] as (value: unknown) => void)(argument);
		}, { method, argument });
		await settleReact(this.page);
	}

	async setVariant(variant: PromptBarVariant): Promise<void> {
		if (this.side === 'reference') {
			await this.call('setVariant', variant);
		} else {
			await this.element.evaluate((element, variant) => element.setAttribute('variant', variant), variant);
		}
	}

	async setTall(tall: boolean): Promise<void> {
		if (this.side === 'reference') {
			await this.call('setTall', tall);
		} else {
			await this.element.evaluate((element, tall) => element.toggleAttribute('tall', tall), tall);
		}
	}

	/** `null` takes the placeholder away, so the default shows. */
	async setPlaceholder(placeholder: string | null): Promise<void> {
		if (this.side === 'reference') {
			await this.call('setPlaceholder', placeholder);
		} else {
			await this.element.evaluate((element, placeholder) => {
				if (placeholder === null) {
					element.removeAttribute('placeholder');
				} else {
					element.setAttribute('placeholder', placeholder);
				}
			}, placeholder);
		}
	}

	/**
	 * Where focus is, read in one step, following focus into shadow roots: the
	 * page, the field, a button by its name or its text, or anything else.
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
			if (active instanceof HTMLTextAreaElement) {
				return 'field';
			}
			return active instanceof HTMLButtonElement
				? `button ${(active.getAttribute('aria-label') ?? active.textContent ?? '').replace(/\s+/g, ' ').trim()}`
				: 'elsewhere';
		});
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-prompt-bar');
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
}
