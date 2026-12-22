// One driver for both LoadingState fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
// Locators use roles and visible text. The few places where the two sides
// differ, such as how a host changes the label, live here.
//
// Both sides count time with the page's timers, so Playwright's clock moves
// the elapsed time on.

import { type Locator, type Page, expect } from '@playwright/test';
import {
	type LoadingStateDatasetName,
	type VideoName,
	loadingStateDatasets,
} from '../components/loading-state/dataset.ts';
import { statusSnapshot } from '../components/loading-state/expected.ts';
import { assetsReady, settleReact } from '../support/fixture.ts';
import type { BuiLoadingState } from '../../packages/ui/src/components/loading-state/index.ts';

interface ReferenceController {
	remount: () => void;
	setLabel: (label: string) => void;
	setVariant: (variant: string) => void;
}

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/loading-state/main.tsx).
		loadingStateFixture?: ReferenceController;
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';
export type Frame = 'default' | 'constrained';

export interface FixtureOptions {
	theme?: Theme;
	frame?: Frame;
	dataset?: LoadingStateDatasetName;
	video?: VideoName;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'drive', video = 'clip' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset, video });
	return side === 'reference' ? `/reference/loading-state/?${params}` : `/catalog/loading-state.html?${params}`;
}

/** What a test reads from the video element. */
export interface VideoState {
	muted: boolean;
	loop: boolean;
	autoplay: boolean;
	/** The `playsinline` attribute. Not every engine has the property. */
	playsInline: boolean;
	controls: boolean;
	paused: boolean;
	/** The file the element plays, without its folder. */
	file: string;
}

/** One cell of the grid beside the label, as it is drawn. */
export interface Cell {
	/** To two decimals. */
	opacity: number;
	/** Whether its corners make it a circle. */
	round: boolean;
	/** Its computed `animation-delay`. */
	delay: string;
	/** The value `markCell()` gave it, so a later reading can tell it is the same node. */
	mark: string | null;
}

/** Where an element is, and how it is drawn, for a failure report. */
export interface Drawn {
	rect: { x: number; y: number; width: number; height: number };
	styles: Record<string, string>;
}

export class LoadingStateDriver {
	readonly dataset;

	private constructor(readonly page: Page, readonly side: Side, dataset: LoadingStateDatasetName) {
		this.dataset = loadingStateDatasets[dataset];
	}

	/** Opens the fixture and waits until it shows the loader with its fonts loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<LoadingStateDriver> {
		const driver = new LoadingStateDriver(page, side, options.dataset ?? 'drive');
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		}
		await expect(driver.status).toBeVisible();
		await assetsReady(page, driver.scope);
		return driver;
	}

	/**
	 * Opens the fixture with the page's clock installed, stops the clock and
	 * puts a new loader in the page, so its time stands at 0 until the next
	 * `advance()`.
	 */
	static async openAtStart(page: Page, side: Side, options: FixtureOptions = {}): Promise<LoadingStateDriver> {
		await page.clock.install();
		const driver = await LoadingStateDriver.open(page, side, options);
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		await driver.reconnect();
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'LoadingState fixture' })
			: this.page.getByRole('region', { name: 'LoadingState fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	/** The loader: both sides make the whole of it one status region. */
	get status(): Locator {
		return this.scope.getByRole('status');
	}

	/** The elapsed time, whatever it shows at the moment. */
	get time(): Locator {
		return this.status.getByText(/^(?:\d+m )?\d+\.\ds$/);
	}

	/**
	 * Checks what the status region exposes to assistive technology: the label,
	 * the time and, when it shows, the fallback's text, and nothing else.
	 */
	async expectStatus(label: string, time: string, fallback?: string): Promise<void> {
		await expect.poll(() => this.status.ariaSnapshot()).toBe(statusSnapshot(label, time, fallback));
	}

	/**
	 * The nine cells of the grid beside the label, in reading order. They are
	 * found by how they are drawn, whatever holds them: the boxes of 4 by 4
	 * pixels without content in the status region, of which the first nine,
	 * from the top, are that grid. The fallback's own grid is below them.
	 * With `mark`, the cell at that index is marked first.
	 */
	private async readCells(mark?: { index: number; value: string }): Promise<Array<Cell & { x: number; y: number }>> {
		return this.status.evaluate((status, mark) => {
			const boxes = [...status.querySelectorAll<HTMLElement>('*')]
				.filter((element) => element.childElementCount === 0 && !element.textContent)
				.map((element) => ({ element, rect: element.getBoundingClientRect() }))
				.filter(({ rect }) => Math.abs(rect.width - 4) < 0.01 && Math.abs(rect.height - 4) < 0.01)
				.sort((a, b) => Math.round(a.rect.top) - Math.round(b.rect.top) || a.rect.left - b.rect.left)
				.slice(0, 9);
			if (mark) {
				boxes[mark.index]?.element.setAttribute('data-test-mark', mark.value);
			}
			return boxes.map(({ element, rect }) => {
				const style = getComputedStyle(element);
				return {
					opacity: Math.round(Number(style.opacity) * 100) / 100,
					round: parseFloat(style.borderTopLeftRadius) >= rect.width / 2,
					delay: style.animationDelay,
					mark: element.getAttribute('data-test-mark'),
					x: rect.x,
					y: rect.y,
				};
			});
		}, mark);
	}

	async cells(): Promise<Cell[]> {
		return (await this.readCells()).map(({ opacity, round, delay, mark }) => ({ opacity, round, delay, mark }));
	}

	async markCell(index: number, value: string): Promise<void> {
		await this.readCells({ index, value });
	}

	/** The rectangle the nine cells cover, in page pixels. */
	async gridBox(): Promise<Drawn['rect'] | null> {
		const cells = await this.readCells();
		if (cells.length === 0) {
			return null;
		}
		const left = Math.min(...cells.map(({ x }) => x));
		const top = Math.min(...cells.map(({ y }) => y));
		return { x: left, y: top, width: Math.max(...cells.map(({ x }) => x)) + 4 - left, height: Math.max(...cells.map(({ y }) => y)) + 4 - top };
	}

	/**
	 * Where the loader's parts are and how they are drawn, for a failure
	 * report: the status region, the grid, the label, the time, and the video
	 * or the fallback's text when one shows.
	 */
	async drawn(fallbackText: string): Promise<Record<string, Drawn | Drawn['rect'] | null>> {
		const describe = async (locator: Locator): Promise<Drawn | null> => await locator.isVisible() ? locator.evaluate((element) => {
			const { x, y, width, height } = element.getBoundingClientRect();
			const style = getComputedStyle(element);
			const properties = ['color', 'background-color', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'opacity', 'border-radius', 'box-shadow', 'object-fit'];
			return { rect: { x, y, width, height }, styles: Object.fromEntries(properties.map((property) => [property, style.getPropertyValue(property)])) };
		}) : null;
		return {
			status: await describe(this.status),
			grid: await this.gridBox(),
			label: await describe(this.status.getByText(this.dataset.label, { exact: true })),
			time: await describe(this.time),
			video: await describe(this.video),
			fallback: await describe(this.status.getByText(fallbackText, { exact: true })),
		};
	}

	/** The video of the `surfer` variant. It has no role, so it is found as the element it is. */
	get video(): Locator {
		return this.status.locator('video');
	}

	async videoState(): Promise<VideoState> {
		return this.video.evaluate((video: HTMLVideoElement) => ({
			muted: video.muted,
			loop: video.loop,
			autoplay: video.autoplay,
			playsInline: video.hasAttribute('playsinline'),
			controls: video.controls,
			paused: video.paused,
			file: new URL(video.currentSrc, document.baseURI).pathname.split('/').pop() ?? '',
		}));
	}

	/**
	 * Takes every other loader out of the catalog page, whose examples each
	 * run a timer of their own. Ten minutes on the clock is 6,000 runs of one
	 * timer, and with the page's eleven loaders too many for a slow machine.
	 * The reference page holds one loader, so there is nothing to take out.
	 */
	async alone(): Promise<void> {
		if (this.side === 'catalog') {
			await this.element.evaluate((fixture) => {
				for (const other of document.querySelectorAll(fixture.localName)) {
					if (other !== fixture) {
						other.remove();
					}
				}
			});
		}
	}

	/** Lets the page's clock run `ms`, and React render what its timers changed. */
	async advance(ms: number): Promise<void> {
		if (ms > 0) {
			await this.page.clock.runFor(ms);
		}
		await settleReact(this.page);
	}

	/**
	 * Moves the clock `ms` on in one step, in which each timer that came due
	 * runs once: what a page sees when the browser slowed its timers down.
	 */
	async jump(ms: number): Promise<void> {
		await this.page.clock.fastForward(ms);
		await settleReact(this.page);
	}

	// Host side

	private async host(method: keyof ReferenceController, ...values: string[]): Promise<void> {
		await this.page.evaluate(({ method, values }) => {
			const fixture = window.loadingStateFixture;
			if (!fixture) {
				throw new Error('The reference fixture has no host controller.');
			}
			(fixture[method] as (...values: string[]) => void)(...values);
		}, { method, values });
		await settleReact(this.page);
	}

	/** Takes the loader out of the page and puts it back: a new instance on the reference, the same element on the catalog. */
	async reconnect(): Promise<void> {
		if (this.side === 'reference') {
			await this.host('remount');
		} else {
			await this.element.evaluate((element) => {
				const parent = element.parentElement;
				element.remove();
				parent?.append(element);
			});
		}
	}

	async setLabel(label: string): Promise<void> {
		if (this.side === 'reference') {
			await this.host('setLabel', label);
		} else {
			await this.element.evaluate((element: BuiLoadingState, value) => {
				element.label = value;
			}, label);
		}
	}

	/** Sets the variant by the port's name for it. The reference route maps it to upstream's. */
	async setVariant(variant: string): Promise<void> {
		if (this.side === 'reference') {
			await this.host('setVariant', variant);
		} else {
			await this.element.evaluate((element, value) => element.setAttribute('variant', value), variant);
		}
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-loading-state');
	}
}
