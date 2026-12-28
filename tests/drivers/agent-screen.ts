// One driver for both AgentScreen fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
//
// Both sides count time with the page's timers, so Playwright's clock moves
// the recording's time on.

import { type Locator, type Page, expect } from '@playwright/test';
import {
	type AgentScreenDatasetName,
	type Media,
	agentScreenDatasets,
	missingImage,
} from '../components/agent-screen/dataset.ts';
import { type ShownMedia, captionOf, texts } from '../components/agent-screen/expected.ts';
import { animationsDone } from '../support/animations.ts';
import { assetsReady, settleReact } from '../support/fixture.ts';
import type { BuiAgentScreen } from '../../packages/ui/src/components/agent-screen/index.ts';

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/agent-screen/main.tsx).
		agentScreenFixture?: {
			remount: () => void;
			setAgentName: (name: string) => void;
			setMedia: (media: Media) => void;
			setLoading: (loading: boolean) => void;
		};
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';

export interface FixtureOptions {
	theme?: Theme;
	frame?: 'default' | 'constrained';
	dataset?: AgentScreenDatasetName;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'image' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset });
	return side === 'reference' ? `/reference/agent-screen/?${params}` : `/catalog/agent-screen.html?${params}`;
}

export interface Point {
	x: number;
	y: number;
}

export type Place = 'card' | 'viewer';

export class AgentScreenDriver {
	private agentName: string;

	private constructor(readonly page: Page, readonly side: Side, dataset: AgentScreenDatasetName) {
		this.agentName = agentScreenDatasets[dataset].agentName;
	}

	/** Opens the fixture and waits until it shows the card with its fonts and images loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<AgentScreenDriver> {
		const driver = new AgentScreenDriver(page, side, options.dataset ?? 'image');
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		} else {
			await page.waitForFunction(() => window.agentScreenFixture !== undefined);
		}
		await expect(driver.caption).toBeVisible();
		await assetsReady(page, driver.scope);
		return driver;
	}

	/** Opens the fixture with the page's clock installed and stopped, so time passes only with `advance()`. */
	static async openWithClock(page: Page, side: Side, options: FixtureOptions = {}): Promise<AgentScreenDriver> {
		await page.clock.install();
		const driver = await AgentScreenDriver.open(page, side, options);
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'AgentScreen fixture' })
			: this.page.getByRole('region', { name: 'AgentScreen fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	get caption(): Locator {
		return this.scope.getByText(captionOf(this.agentName), { exact: true });
	}

	get openButton(): Locator {
		return this.scope.getByRole('button', { name: texts.open, exact: true });
	}

	/** The viewer. The reference puts it at the end of `<body>`. */
	get viewer(): Locator {
		return this.page.getByRole('dialog', { name: captionOf(this.agentName), exact: true });
	}

	get teach(): Locator {
		return this.viewer.getByRole('button', { name: texts.teach, exact: true });
	}

	get end(): Locator {
		return this.viewer.getByRole('button', { name: texts.end, exact: true });
	}

	get collapse(): Locator {
		return this.viewer.getByRole('button', { name: texts.collapse, exact: true });
	}

	/** The recording's time in the title bar. */
	get time(): Locator {
		return this.viewer.getByText(/^\d{2,}:\d\d$/);
	}

	/** The text of the connecting state that shows, in one place. */
	connecting(place: Place): Locator {
		return this.inPlace(place, this.page.getByText(texts.connecting, { exact: true })).filter({ visible: true });
	}

	/** The image or video that shows, in one place. */
	media(place: Place): Locator {
		return this.inPlace(place, this.page.locator('img, video')).filter({ visible: true });
	}

	private inPlace(place: Place, locator: Locator): Locator {
		return place === 'viewer'
			? this.viewer.locator(locator)
			: this.scope.locator(locator).and(this.page.locator(':not(dialog *, [role="dialog"] *)'));
	}

	/** Checks which file a place shows, and that it loaded. */
	async expectMedia(place: Place, expected: ShownMedia | null): Promise<void> {
		await expect.poll(() => this.inPlace(place, this.page.locator('img, video')).evaluateAll((elements) => {
			// An image that did not load can have no box, so `display` tells whether it is shown.
			const shown = elements.filter((element) => getComputedStyle(element).display !== 'none')[0];
			if (shown instanceof HTMLVideoElement) {
				return { tag: 'video', natural: [shown.videoWidth, shown.videoHeight] };
			}
			return shown instanceof HTMLImageElement ? { tag: 'img', natural: [shown.naturalWidth, shown.naturalHeight] } : null;
		}), `the media of the ${place}`).toEqual(expected);
	}

	/** The card's box: above the caption, as wide, in the shape of upstream's capture. */
	async cardBox(): Promise<Point & { width: number; height: number }> {
		const caption = await this.caption.boundingBox();
		if (!caption) {
			throw new Error('The caption is not shown.');
		}
		const height = caption.width * 1856 / 2964;
		return { x: caption.x, y: caption.y - 10 - height, width: caption.width, height };
	}

	/** The box of the screen in the viewer, which stands in the middle of the page: 6px right of Collapse, 8px below it, 8px of panel around it. */
	async viewerScreenBox(): Promise<Point & { width: number; height: number }> {
		await animationsDone(this.page, { frames: false });
		const collapse = await this.collapse.boundingBox();
		const viewport = this.page.viewportSize();
		if (!collapse || !viewport) {
			throw new Error('The viewer is not shown.');
		}
		const right = collapse.x + collapse.width + 6;
		const top = collapse.y + collapse.height + 8;
		const panelTop = top - 44;
		return { x: viewport.width - right, y: top, width: 2 * right - viewport.width, height: viewport.height - panelTop - 8 - top };
	}

	/** Presses the card itself, near its top left corner, away from the Open button. */
	async pressCard(): Promise<void> {
		await this.scope.scrollIntoViewIfNeeded();
		await animationsDone(this.page, { frames: false });
		const { x, y } = await this.cardBox();
		await this.page.mouse.click(x + 20, y + 20);
	}

	/** Opens the viewer with a press on the card, and waits until it stands still. */
	async openViewer(): Promise<void> {
		await this.pressCard();
		await expect(this.viewer).toBeVisible();
		await animationsDone(this.page, { frames: false });
	}

	/** Presses the backdrop, in the page's top left corner. */
	async pressBackdrop(): Promise<void> {
		await this.page.mouse.click(5, 5);
	}

	/** The drawn pointer's top left corner, from that of the screen it is on. Null when none is drawn. */
	async drawnPointer(place: Place): Promise<Point | null> {
		const corner = await this.inPlace(place, this.page.locator('svg')).evaluateAll((icons) => {
			// It is the one drawing of 30 by 30 pixels.
			const box = icons.map((icon) => icon.getBoundingClientRect()).find(({ width, height }) => Math.round(width) === 30 && Math.round(height) === 30);
			return box ? { x: box.x, y: box.y } : null;
		});
		const screen = place === 'card' ? await this.cardBox() : await this.media('viewer').boundingBox();
		return corner && screen ? { x: corner.x - screen.x, y: corner.y - screen.y } : null;
	}

	/** Lets the page's clock run `ms`, and React render what its timers changed. */
	async advance(ms: number): Promise<void> {
		if (ms > 0) {
			await this.page.clock.runFor(ms);
		}
		await settleReact(this.page);
	}

	/** Moves the clock `ms` on in one step, in which a timer that came due runs once. */
	async jump(ms: number): Promise<void> {
		await this.page.clock.fastForward(ms);
		await settleReact(this.page);
	}

	/** Checks the catalog's event log. Upstream has no callbacks, so there is nothing to check on the reference. */
	async expectEvents(expected: readonly string[]): Promise<void> {
		if (this.side === 'catalog') {
			await expect(this.page.getByRole('log', { name: 'Events' }).getByRole('listitem')).toHaveText([...expected]);
		}
	}

	bodyOverflow(): Promise<string> {
		return this.page.evaluate(() => document.body.style.overflow);
	}

	// Host side

	/** Renders a new instance on the reference. The catalog's element leaves the page and comes back. */
	async reconnect(): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate(() => window.agentScreenFixture?.remount());
			await settleReact(this.page);
		} else {
			await this.element.evaluate((element) => {
				const parent = element.parentElement;
				element.remove();
				parent?.append(element);
			});
		}
	}

	async setAgentName(name: string): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate((value) => window.agentScreenFixture?.setAgentName(value), name);
		} else {
			await this.element.evaluate((element: BuiAgentScreen, value) => {
				element.agentName = value;
			}, name);
		}
		this.agentName = name;
	}

	async setMedia(media: Media): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate((value) => window.agentScreenFixture?.setMedia(value), media);
			return;
		}
		const src = await this.source(media);
		await this.element.evaluate((element: BuiAgentScreen, value) => {
			element.streamSrc = value;
		}, src);
	}

	/** The address of a file on the catalog page, which its examples hold. */
	async source(media: Media): Promise<string> {
		if (media === 'missing' || media === 'none') {
			return media === 'missing' ? missingImage : '';
		}
		const example = this.page.getByRole('region', { name: media === 'image' ? 'An image' : 'A video', exact: true });
		return await example.locator('bui-agent-screen').getAttribute('stream-src') ?? '';
	}

	async setLoading(loading: boolean): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate((value) => window.agentScreenFixture?.setLoading(value), loading);
		} else {
			await this.element.evaluate((element: BuiAgentScreen, value) => {
				element.loading = value;
			}, loading);
		}
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-agent-screen');
	}
}
