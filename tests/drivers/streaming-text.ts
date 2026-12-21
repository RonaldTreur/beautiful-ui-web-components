// One driver for both StreamingText fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
// Locators use roles and accessible names only. The few places where the two
// sides differ, such as how a host supplies data, live here.
//
// The reference has no `streaming` state: it is done once every token it was
// given shows. `setStreaming()` does nothing there, so a paired scenario ends
// the stream before its last token shows, where both sides finish alike.

import { type Locator, type Page, expect } from '@playwright/test';
import {
	type StreamingSource,
	type StreamingTextDatasetName,
	type StreamingToken,
	streamingTextDatasets,
} from '../components/streaming-text/dataset.ts';
import { type FocusPlace, type LoggedEvent } from '../components/streaming-text/expected.ts';
import type { BuiStreamingText, StreamingTextLabels } from '../../packages/ui/src/components/streaming-text/index.ts';

interface ReferenceController {
	setContent: (tokens: readonly StreamingToken[]) => void;
	appendTokens: (tokens: readonly StreamingToken[]) => void;
	setSources: (sources: readonly StreamingSource[]) => void;
	setFollowUps: (texts: readonly string[]) => void;
	setLabels: (labels: Partial<StreamingTextLabels>) => void;
}

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/streaming-text/main.tsx).
		streamingTextFixture?: ReferenceController;
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';
export type Frame = 'default' | 'constrained';

export interface FixtureOptions {
	theme?: Theme;
	frame?: Frame;
	dataset?: StreamingTextDatasetName;
	/** Reference only: upstream's `loop` prop. `default` leaves it out. */
	loop?: 'false' | 'true' | 'default';
	/** Reference only: upstream's `fill` prop. `default` leaves it out. */
	fill?: 'false' | 'true' | 'default';
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo', loop, fill }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset });
	if (loop !== undefined) {
		params.set('loop', loop);
	}
	if (fill !== undefined) {
		params.set('fill', fill);
	}
	return side === 'reference' ? `/reference/streaming-text/?${params}` : `/catalog/streaming-text.html?${params}`;
}

/** Reads one line of either fixture's event log: the event type, a space and the detail as JSON. */
export function parseLoggedEvent(entry: string): LoggedEvent {
	const space = entry.indexOf(' ');
	const type = entry.slice(0, space);
	const detail: unknown = JSON.parse(entry.slice(space + 1));
	if (type === 'stream-finished' && detail === null) {
		return { type, detail };
	}
	if (typeof detail === 'object' && detail !== null) {
		if (type === 'follow-up-selected' && 'text' in detail && typeof detail.text === 'string'
			&& 'index' in detail && typeof detail.index === 'number') {
			return { type, detail: { text: detail.text, index: detail.index } };
		}
		if (type === 'action-selected' && 'action' in detail && typeof detail.action === 'string') {
			return { type, detail: { action: detail.action } };
		}
	}
	throw new Error(`Unexpected event log entry: ${entry}`);
}

/** Text as a reader sees it: runs of white space as one space, without leading or trailing space. */
export function normalized(text: string): string {
	return text.replace(/\s+/g, ' ').trim();
}

export class StreamingTextDriver {
	readonly dataset;

	private constructor(readonly page: Page, readonly side: Side, dataset: StreamingTextDatasetName) {
		this.dataset = streamingTextDatasets[dataset];
	}

	/** Opens the fixture and waits until it shows the stream with its fonts loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<StreamingTextDriver> {
		const driver = new StreamingTextDriver(page, side, options.dataset ?? 'demo');
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		}
		await expect(driver.response).toBeVisible();
		await driver.fontsReady();
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'StreamingText fixture' })
			: this.page.getByRole('region', { name: 'StreamingText fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	/** The response: the first paragraph, which holds the tokens and the chips. */
	get response(): Locator {
		return this.scope.getByRole('paragraph').first();
	}

	/**
	 * The response's text as a reader sees it. A chip is a link, set apart by
	 * its margin rather than a space, so its text counts as a word of its own.
	 * A hidden chip shows nothing.
	 */
	async shownText(): Promise<string> {
		const text = await this.response.evaluate((paragraph) => {
			const read = (node: Node): string => {
				if (node instanceof HTMLElement && node.hidden) {
					return '';
				}
				if (node instanceof HTMLAnchorElement) {
					return ` ${node.textContent ?? ''} `;
				}
				return node.nodeType === Node.TEXT_NODE ? node.textContent ?? '' : [...node.childNodes].map(read).join('');
			};
			return read(paragraph);
		});
		return normalized(text);
	}

	async expectText(text: string): Promise<void> {
		await expect.poll(() => this.shownText()).toBe(normalized(text));
	}

	/** The chips: links inside the response. */
	get chips(): Locator {
		return this.response.getByRole('link');
	}

	/** The sources toggle, by its label. */
	sourcesToggle(label = this.dataset.labels.sources): Locator {
		return this.scope.getByRole('button', { name: label, exact: true });
	}

	/** A source in the sources list, by its name. */
	source(name: string): Locator {
		return this.scope.getByRole('link', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\S+$`) });
	}

	/** The text of each row in the sources list, in order: its name and domain, as the reader sees them. */
	async listedSources(): Promise<string[]> {
		return this.scope.getByRole('link').evaluateAll((links) => links
			.filter((link) => link.closest('p') === null)
			.map((link) => (link.textContent ?? '').replace(/\s+/g, ' ').trim()));
	}

	followUp(text: string): Locator {
		return this.scope.getByRole('button', { name: text, exact: true });
	}

	/** An action button, by its accessible name. Upstream names all four "Action". */
	action(name: string): Locator {
		return this.scope.getByRole('button', { name, exact: true });
	}

	/** Lets the page's clock run `steps` reveal intervals of 55ms, one at a time, so each reveal renders before the next timer is set. */
	async reveal(steps: number): Promise<void> {
		for (let step = 0; step < steps; step++) {
			await this.page.clock.runFor(55);
			// The reference renders the new count, and sets its next timer, after the timer that changed it.
			await this.settleReact();
		}
	}

	/** Lets a pending React render and its effects run, so a timer they set exists before the clock moves on. */
	async settleReact(): Promise<void> {
		await this.page.evaluate(() => new Promise<void>((resolve) => {
			const channel = new MessageChannel();
			channel.port1.onmessage = () => resolve();
			channel.port2.postMessage(null);
		}));
	}

	// Host side

	private async call<K extends keyof ReferenceController>(method: K, argument: Parameters<ReferenceController[K]>[0]): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate(({ method, argument }) => {
				const fixture = window.streamingTextFixture;
				if (!fixture) {
					throw new Error('The reference fixture has no host controller.');
				}
				(fixture[method] as (value: unknown) => void)(argument);
			}, { method, argument });
		} else {
			await this.element.evaluate((element: BuiStreamingText, { method, argument }) => {
				(element[method] as (value: unknown) => void)(argument);
			}, { method, argument });
		}
	}

	async setContent(tokens: readonly StreamingToken[]): Promise<void> {
		await this.call('setContent', tokens);
	}

	async appendTokens(tokens: readonly StreamingToken[]): Promise<void> {
		await this.call('appendTokens', tokens);
	}

	async setSources(sources: readonly StreamingSource[]): Promise<void> {
		await this.call('setSources', sources);
	}

	async setFollowUps(texts: readonly string[]): Promise<void> {
		await this.call('setFollowUps', texts);
	}

	async setLabels(labels: Partial<StreamingTextLabels>): Promise<void> {
		await this.call('setLabels', labels);
	}

	/** Sets or removes `streaming`. The reference has no such state, so there it does nothing. */
	async setStreaming(streaming: boolean): Promise<void> {
		if (this.side === 'catalog') {
			await this.element.evaluate((element: BuiStreamingText, streaming) => {
				element.streaming = streaming;
			}, streaming);
		}
	}

	/**
	 * Where focus is, read in one step, following focus into shadow roots: the
	 * page, the response, a button or link by its name, or anything else.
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
			const name = (active.getAttribute('aria-label') ?? active.textContent ?? '').replace(/\s+/g, ' ').trim();
			if (active instanceof HTMLButtonElement) {
				return `button ${name}`;
			}
			if (active instanceof HTMLAnchorElement) {
				return `link ${name}`;
			}
			if (active instanceof HTMLParagraphElement) {
				return 'response';
			}
			return 'elsewhere';
		});
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-streaming-text');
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

	/** Waits until the fonts and every image inside the fixture, shadow roots included, are ready to paint. */
	async fontsReady(): Promise<void> {
		await this.page.evaluate(() => document.fonts.ready.then(() => undefined));
		await this.scope.evaluate(async (scope) => {
			const roots: Array<Element | ShadowRoot> = [scope];
			for (let index = 0; index < roots.length; index++) {
				for (const child of roots[index].querySelectorAll('*')) {
					if (child.shadowRoot) {
						roots.push(child.shadowRoot);
					}
				}
			}
			const images = roots.flatMap((root) => [...root.querySelectorAll('img')]);
			await Promise.all(images.map((image) => image.decode().catch(() => undefined)));
		});
	}
}
