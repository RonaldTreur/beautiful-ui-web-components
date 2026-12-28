// One driver for both Flowchart fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
//
// Upstream's cards and connectors have no role or name, so the driver finds
// them by what shows: a card is the box with 18px corners around a text, and a
// connector is a path that is 1.25px wide.

import { type Locator, type Page, expect } from '@playwright/test';
import type { Flow, FlowchartDatasetName } from '../components/flowchart/dataset.ts';
import { assetsReady } from '../support/fixture.ts';
import type { BuiFlowchart } from '../../packages/ui/src/components/flowchart/index.ts';

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';

export interface FixtureOptions {
	theme?: Theme;
	frame?: 'default' | 'constrained';
	dataset?: FlowchartDatasetName;
}

export interface Point {
	x: number;
	y: number;
}

export interface Box extends Point {
	width: number;
	height: number;
}

/** What shows of the chart, in CSS pixels from the top left corner of the canvas. */
export interface Geometry {
	canvas: { width: number; height: number };
	/** Each card without its pill, in the order of `cards`. */
	cards: Box[];
	/** The two ends of each connector, and its path. */
	connectors: Array<{ start: Point; end: Point; path: string }>;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset });
	return side === 'reference' ? `/reference/flowchart/?${params}` : `/catalog/flowchart.html?${params}`;
}

/** A text only the condition card has. */
export const conditionCard = 'If';

export class FlowchartDriver {
	private constructor(readonly page: Page, readonly side: Side) {}

	/** Opens the fixture and waits until it shows its chart with the fonts loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<FlowchartDriver> {
		const driver = new FlowchartDriver(page, side);
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		}
		await expect(driver.chip('flavor')).toBeVisible();
		await assetsReady(page, driver.scope);
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'Flowchart fixture' })
			: this.page.getByRole('region', { name: 'Flowchart fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	/** A step card, by its title. */
	step(title: string): Locator {
		return this.scope.getByRole('button', { name: title }).and(this.page.locator('[aria-pressed]'));
	}

	/** A chip with a menu, by the value it shows. */
	chip(value: string): Locator {
		return this.scope.getByRole('button', { name: value, exact: true }).and(this.page.locator('[aria-expanded]'));
	}

	/** Every chip with a menu, in order. */
	get chips(): Locator {
		return this.scope.locator('button[aria-expanded]');
	}

	/** The rows of the open menu. */
	get options(): Locator {
		return this.side === 'catalog'
			? this.scope.getByRole('menuitemradio')
			: this.scope.getByRole('button').and(this.page.locator(':not([aria-expanded]):not([aria-pressed])'));
	}

	option(name: string): Locator {
		return this.options.filter({ has: this.page.getByText(name, { exact: true }) });
	}

	/** The box of the open menu. */
	async menuBox(): Promise<Box> {
		return this.options.first().evaluate((row) => {
			let node = row;
			while (node.parentElement && getComputedStyle(node).borderTopLeftRadius !== '10px') {
				node = node.parentElement;
			}
			const { x, y, width, height } = node.getBoundingClientRect();
			return { x, y, width, height };
		});
	}

	/** Gives the open menu, if there is one, a layer of its own. */
	async liftMenu(): Promise<void> {
		await this.options.evaluateAll(([row]) => {
			let node: Element | null = row ?? null;
			while (node && getComputedStyle(node).borderTopLeftRadius !== '10px') {
				node = node.parentElement;
			}
			if (node instanceof HTMLElement) {
				node.style.willChange = 'transform';
			}
		});
	}

	/** Measures the canvas, the card around each text of `cards`, and every connector. */
	async geometry(cards: readonly string[]): Promise<Geometry> {
		return this.scope.evaluate((scope, cards) => {
			const host = scope.querySelector('bui-flowchart');
			const root: Element | ShadowRoot = host?.shadowRoot ?? scope;
			const shown = [...root.querySelectorAll('*')].filter((element) => element.getClientRects().length > 0);
			const paths = shown.filter((element): element is SVGPathElement => element instanceof SVGPathElement && getComputedStyle(element).strokeWidth === '1.25px');
			const canvas = paths[0].ownerSVGElement?.getBoundingClientRect() ?? new DOMRect();
			return {
				canvas: { width: canvas.width, height: canvas.height },
				cards: cards.map((text) => {
					let node = shown.find((element) => element.childElementCount === 0 && element.textContent === text) ?? null;
					while (node && getComputedStyle(node).borderTopLeftRadius !== '18px') {
						node = node.parentElement;
					}
					if (!node) {
						throw new Error(`No card shows "${text}".`);
					}
					const { x, y, width, height } = node.getBoundingClientRect();
					return { x: x - canvas.x, y: y - canvas.y, width, height };
				}),
				connectors: paths.map((path) => {
					const start = path.getPointAtLength(0);
					const end = path.getPointAtLength(path.getTotalLength());
					return { start: { x: start.x, y: start.y }, end: { x: end.x, y: end.y }, path: path.getAttribute('d') ?? '' };
				}),
			};
		}, cards);
	}

	/** The computed color of each connector. */
	async connectorColors(): Promise<string[]> {
		return this.scope.evaluate((scope) => {
			const root: Element | ShadowRoot = scope.querySelector('bui-flowchart')?.shadowRoot ?? scope;
			return [...root.querySelectorAll('path')].map((path) => getComputedStyle(path)).filter(({ strokeWidth }) => strokeWidth === '1.25px').map(({ stroke }) => stroke);
		});
	}

	/** The accent color, as the page computes it. */
	async accent(): Promise<string> {
		return this.scope.evaluate((scope, name) => {
			const probe = document.createElement('div');
			probe.style.color = `var(${name})`;
			scope.append(probe);
			const { color } = getComputedStyle(probe);
			probe.remove();
			return color;
		}, this.side === 'reference' ? '--accent' : '--theme-bui-accent');
	}

	/**
	 * Presses the mouse on a card, 14px inside its lower left corner, where no
	 * card of the datasets has a chip. Returns a function that moves the
	 * pointer to a distance from there, and no further than the edge of the
	 * viewport: Playwright's Firefox loses a move beyond it.
	 */
	async press(card: string, button: 'left' | 'middle' = 'left'): Promise<(dx: number, dy: number) => Promise<void>> {
		await this.scope.scrollIntoViewIfNeeded();
		const handle = this.scope.getByText(card, { exact: true }).first();
		const box = await handle.evaluate((element) => {
			let node: Element | null = element;
			while (node && getComputedStyle(node).borderTopLeftRadius !== '18px') {
				node = node.parentElement;
			}
			const { left, bottom } = (node ?? element).getBoundingClientRect();
			return { left, bottom };
		});
		const x = Math.round(box.left + 14);
		const y = Math.round(box.bottom - 14);
		await this.page.mouse.move(x, y);
		await this.page.mouse.down({ button });
		const { width, height } = this.page.viewportSize() ?? { width: Infinity, height: Infinity };
		const within = (value: number, size: number): number => Math.min(Math.max(value, 1), size - 2);
		return (dx, dy) => this.page.mouse.move(within(x + dx, width), within(y + dy, height));
	}

	async drag(card: string, dx: number, dy: number): Promise<void> {
		const move = await this.press(card);
		await move(dx, dy);
		await this.page.mouse.up();
		// Upstream ignores every click until a 0ms timer that the release sets has run.
		await this.page.evaluate(() => new Promise((resolve) => setTimeout(resolve)));
	}

	/** The event log, oldest first. Upstream reports nothing. */
	async events(): Promise<Array<[string, unknown]>> {
		const lines = await this.page.getByRole('log', { name: 'Events' }).getByRole('listitem').allTextContents();
		return lines.map((line) => {
			const space = line.indexOf(' ');
			return [line.slice(0, space), JSON.parse(line.slice(space + 1)) as unknown];
		});
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-flowchart');
	}

	/** The move control of a card, by the card's name. */
	mover(name: string): Locator {
		return this.scope.getByRole('button', { name: `Move ${name}. Use the arrow keys`, exact: true });
	}

	async setFlow(flow: Flow): Promise<void> {
		await this.element.evaluate((element: BuiFlowchart, flow) => element.setFlow(flow), flow);
	}
}
