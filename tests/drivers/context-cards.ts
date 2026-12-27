// One driver for both ContextCards fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
// Upstream's markup has no roles, so a test reads what the fixture draws: each
// text, where it is, how much of it can be seen and how opaque it is.
//
// Both sides wait for the chips with a timer of the page, so Playwright's clock
// decides when they show. Animations and transitions run on their own.

import { type Locator, type Page, expect } from '@playwright/test';
import {
	type Chunk,
	type ContextCardsDataset,
	type ContextCardsDatasetName,
	type countOptions,
	contextCardsDatasets,
} from '../components/context-cards/dataset.ts';
import { chipsWait } from '../components/context-cards/expected.ts';
import { animationsDone } from '../support/animations.ts';
import { assetsReady, settleReact } from '../support/fixture.ts';
import type { BuiContextCards } from '../../packages/ui/src/components/context-cards/index.ts';

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/context-cards/main.tsx).
		contextCardsFixture?: {
			setChunks: (chunks: readonly Chunk[]) => void;
			remount: () => void;
		};
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';

export interface FixtureOptions {
	theme?: Theme;
	frame?: 'default' | 'constrained';
	dataset?: ContextCardsDatasetName;
	count?: typeof countOptions[number];
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo', count = 'given' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset, count });
	return side === 'reference' ? `/reference/context-cards/?${params}` : `/catalog/context-cards.html?${params}`;
}

/** One text the fixture draws. Positions are from the fixture's top left corner, in pixels to one decimal. */
export interface DrawnText {
	text: string;
	x: number;
	y: number;
	width: number;
	height: number;
	/** The part of its width that no box around it cuts off, 0 to 1. An ellipsis takes some of that part. */
	visible: number;
	/** The box the text belongs to: how far the text reaches past it to the side and down. 0 when it stays inside. */
	spill: { x: number; y: number };
	/** Its opacity and that of every box around it, multiplied, to two decimals. */
	opacity: number;
	color: string;
	fontSize: string;
}

export class ContextCardsDriver {
	readonly dataset: ContextCardsDataset;

	private constructor(readonly page: Page, readonly side: Side, dataset: ContextCardsDatasetName) {
		this.dataset = contextCardsDatasets[dataset];
	}

	/** Opens the fixture and waits until it shows its cards, with its fonts loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<ContextCardsDriver> {
		const driver = new ContextCardsDriver(page, side, options.dataset ?? 'demo');
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		}
		await expect(driver.scope.getByText(driver.dataset.chunks[0].body, { exact: true })).toBeVisible();
		await assetsReady(page, driver.scope);
		return driver;
	}

	/**
	 * Opens the fixture with the page's clock installed, stops the clock and
	 * starts the entrance again, so the chips' 700ms begin with the next `advance()`.
	 */
	static async openAtStart(page: Page, side: Side, options: FixtureOptions = {}): Promise<ContextCardsDriver> {
		await page.clock.install();
		const driver = await ContextCardsDriver.open(page, side, options);
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		await driver.reconnect();
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'ContextCards fixture' })
			: this.page.getByRole('region', { name: 'ContextCards fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-context-cards');
	}

	/** Lets the page's clock run `ms`, and React render what its timers changed. */
	async advance(ms: number): Promise<void> {
		await this.page.clock.runFor(ms);
		await settleReact(this.page);
	}

	/**
	 * With the page's own clock: waits until the chips have been shown and nothing moves any more.
	 * A timer set now ends after the component's. The motion it starts has no limit in
	 * milliseconds, because a slow machine can take seconds to draw a frame (decision 0020).
	 */
	async settled(): Promise<void> {
		await this.page.evaluate((wait) => new Promise((resolve) => setTimeout(resolve, wait)), chipsWait);
		await settleReact(this.page);
		await animationsDone(this.page);
		for (const [text, opacity] of await this.opacities()) {
			expect(opacity, text).toBe(1);
		}
	}

	/** Every text the fixture draws, in document order. */
	async drawn(): Promise<DrawnText[]> {
		return this.frame.evaluate((frame) => {
			const round = (value: number): number => Math.round(value * 10) / 10 + 0;
			const origin = frame.getBoundingClientRect();
			const parentOf = (node: Node): Element | null => node.parentElement ?? (node.parentNode instanceof ShadowRoot ? node.parentNode.host : null);
			const texts: Text[] = [];
			const visit = (node: Node): void => {
				if (node instanceof Text && node.data.trim() !== '') {
					texts.push(node);
				} else if (node instanceof Element && node.localName !== 'style' && getComputedStyle(node).display !== 'none') {
					(node.shadowRoot ?? node).childNodes.forEach(visit);
				}
			};
			visit(frame);
			return texts.map((text) => {
				const range = document.createRange();
				range.selectNodeContents(text);
				const rect = range.getBoundingClientRect();
				let [left, right, opacity] = [rect.left, rect.right, 1];
				let box: DOMRect | undefined;
				for (let element = parentOf(text); element; element = parentOf(element)) {
					const style = getComputedStyle(element);
					const bounds = element.getBoundingClientRect();
					opacity *= Number(style.opacity);
					if (style.overflowX !== 'visible') {
						left = Math.max(left, bounds.left);
						right = Math.min(right, bounds.right);
					}
					if (style.display !== 'inline' && style.overflowX === 'visible') {
						box ??= bounds;
					}
				}
				const past = (end: number, limit = end): number => Math.max(0, round(end - limit));
				const style = getComputedStyle(parentOf(text) ?? frame);
				return {
					text: text.data,
					x: round(rect.left - origin.left),
					y: round(rect.top - origin.top),
					width: round(rect.width),
					height: round(rect.height),
					visible: rect.width === 0 ? 0 : Math.round(Math.max(0, right - left) / rect.width * 100) / 100,
					spill: { x: past(right, box?.right), y: past(rect.bottom, box?.bottom) },
					opacity: Math.round(opacity * 100) / 100,
					color: style.color,
					fontSize: style.fontSize,
				};
			});
		});
	}

	/** Each text with its opacity, in document order. */
	async opacities(): Promise<Array<[text: string, opacity: number]>> {
		return (await this.drawn()).map(({ text, opacity }) => [text, opacity]);
	}

	/**
	 * Puts the pointer on a text. Upstream's source has no element of its own to
	 * point at, and `hover()` waits for frames, which a paused clock never gives.
	 */
	async pointAt(text: string): Promise<void> {
		const place = (await this.drawn()).find((item) => item.text === text);
		const frame = await this.frame.boundingBox();
		if (!place || !frame) {
			throw new Error(`The fixture does not show "${text}".`);
		}
		await this.page.mouse.move(frame.x + place.x + place.width / 2, frame.y + place.y + place.height / 2);
	}

	// Host side

	/** Takes the component out of the page and puts it back: a new instance on the reference, the same element on the catalog. */
	async reconnect(): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate(() => window.contextCardsFixture?.remount());
		} else {
			await this.element.evaluate((element) => {
				const parent = element.parentElement;
				element.remove();
				parent?.append(element);
			});
		}
		await settleReact(this.page);
	}

	async setChunks(chunks: readonly Chunk[]): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate((chunks) => window.contextCardsFixture?.setChunks(chunks), chunks);
		} else {
			await this.element.evaluate((element: BuiContextCards, chunks) => element.setChunks(chunks), chunks);
		}
		await settleReact(this.page);
	}
}
