// One driver for both AgentAsk fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
// Locators use roles, accessible names and visible text only.

import { type Locator, type Page, expect } from '@playwright/test';
import type { AgentAskDatasetName, Ask } from '../components/agent-ask/dataset.ts';
import type { FocusPlace, LoggedEvent } from '../components/agent-ask/expected.ts';
import { assetsReady, settleReact } from '../support/fixture.ts';
import type { AskStatus, BuiAgentAsk } from '../../packages/ui/src/components/agent-ask/index.ts';

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';

export interface FixtureOptions {
	theme?: Theme;
	frame?: 'default' | 'constrained';
	/** Catalog only: upstream's asks are fixed. */
	dataset?: AgentAskDatasetName;
	/** Catalog only: upstream's empty state always has its button. */
	restorable?: boolean;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo', restorable = true }: FixtureOptions = {}): string {
	return side === 'reference'
		? `/reference/agent-ask/?${new URLSearchParams({ theme, frame })}`
		: `/catalog/agent-ask.html?${new URLSearchParams({ theme, frame, dataset, restorable: String(restorable) })}`;
}

/** Where the waiting cards are, by how far the nearest one is above its place behind the front card. */
export type Stack = 'rest' | 'fan';

export class AgentAskDriver {
	private constructor(readonly page: Page, readonly side: Side) {}

	/** The driver of a fixture page that is open already. */
	static on(page: Page, side: Side): AgentAskDriver {
		return new AgentAskDriver(page, side);
	}

	/** Opens the fixture and waits for its fonts and images. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<AgentAskDriver> {
		const driver = new AgentAskDriver(page, side);
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		} else {
			await expect(driver.accept('Connect Figma')).toBeVisible();
			// The route stops upstream's script in an effect.
			await settleReact(page);
		}
		await assetsReady(page, driver.scope);
		return driver;
	}

	/** Opens the fixture with the page's clock stopped, so its timers run only in `advance()`. */
	static async openAtRest(page: Page, side: Side, options: FixtureOptions = {}): Promise<AgentAskDriver> {
		await page.clock.install();
		const driver = await AgentAskDriver.open(page, side, options);
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'AgentAsk fixture' })
			: this.page.getByRole('region', { name: 'AgentAsk fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	/** The card in front, by its title. A waiting card is hidden from assistive technology. */
	card(title: string): Locator {
		return this.scope.getByRole('region', { name: title, exact: true });
	}

	accept(action: string): Locator {
		return this.scope.getByRole('button', { name: action, exact: true });
	}

	get notNow(): Locator {
		return this.scope.getByRole('button', { name: 'Not now', exact: true });
	}

	get fold(): Locator {
		return this.scope.getByRole('button', { name: 'Fold suggestions', exact: true });
	}

	get pill(): Locator {
		return this.scope.getByRole('button', { name: /^Show \d+ suggestions?$/ });
	}

	get covers(): Locator {
		return this.scope.getByRole('button', { name: /^Bring forward: / });
	}

	cover(title: string): Locator {
		return this.scope.getByRole('button', { name: `Bring forward: ${title}`, exact: true });
	}

	get emptyText(): Locator {
		return this.scope.getByText('No more suggestions for now', { exact: true });
	}

	get restore(): Locator {
		return this.scope.getByRole('button', { name: 'Show them again', exact: true });
	}

	text(text: string): Locator {
		return this.scope.getByText(text, { exact: true });
	}

	/** Checks which ask is in front with its buttons, and which wait behind it, nearest first. */
	async expectAsks(front: Pick<Ask, 'title' | 'action'>, waiting: ReadonlyArray<Pick<Ask, 'title'>>): Promise<void> {
		await expect(this.card(front.title)).toBeVisible();
		await expect(this.accept(front.action)).toBeEnabled();
		await expect.poll(() => this.covers.evaluateAll((covers) => covers.map((cover) => cover.getAttribute('aria-label'))))
			.toEqual(waiting.map(({ title }) => `Bring forward: ${title}`));
	}

	/** Focuses a control and presses a key on it, as a person at a keyboard does. */
	async press(control: Locator, key = 'Enter'): Promise<void> {
		await control.focus();
		await this.page.keyboard.press(key);
	}

	/** Moves the stopped clock on, running the timers that come due. */
	async advance(ms: number): Promise<void> {
		await settleReact(this.page);
		await this.page.clock.runFor(ms);
		await settleReact(this.page);
	}

	/** Moves the pointer to `y` pixels below the top edge of the front card. */
	async pointAt(title: string, y: number): Promise<void> {
		const box = await this.card(title).boundingBox();
		if (!box) {
			throw new Error(`"${title}" is not in front.`);
		}
		await this.page.mouse.move(box.x + 100, box.y + y);
	}

	/** How far each waiting card is above its place, nearest first, in whole pixels. */
	async lifts(): Promise<number[]> {
		return this.covers.evaluateAll((covers) => covers.map((cover) =>
			cover.parentElement ? Math.round(new DOMMatrix(getComputedStyle(cover.parentElement).transform).m42) : NaN));
	}

	async expectStack(stack: Stack, waiting = 2): Promise<void> {
		await expect.poll(() => this.lifts()).toEqual((stack === 'fan' ? [-32, -60] : [-7, -14]).slice(0, waiting));
	}

	/** Every event the catalog has logged, oldest first. */
	async events(): Promise<LoggedEvent[]> {
		const lines = await this.page.getByRole('log', { name: 'Events' }).getByRole('listitem').allTextContents();
		return lines.map((line) => {
			const at = line.indexOf(' ');
			const detail: unknown = JSON.parse(line.slice(at + 1));
			return { type: line.slice(0, at), detail };
		});
	}

	async expectFocus(place: FocusPlace): Promise<void> {
		await expect.poll(() => this.focusPlace()).toBe(place);
	}

	/** What has focus: a control by its name, a card by its title, or a text. */
	async focusPlace(): Promise<FocusPlace> {
		return this.page.evaluate((): FocusPlace => {
			let active = document.activeElement;
			while (active?.shadowRoot?.activeElement) {
				active = active.shadowRoot.activeElement;
			}
			if (!active || active === document.body) {
				return 'page';
			}
			const name = active.getAttribute('aria-label') ?? active.textContent.trim();
			return `${active instanceof HTMLButtonElement ? 'button' : active.localName === 'section' ? 'card' : 'text'} ${name}`;
		});
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-agent-ask');
	}

	async setAsks(asks: readonly Ask[]): Promise<void> {
		await this.element.evaluate((element: BuiAgentAsk, asks) => element.setAsks(asks), asks);
	}

	async setAskStatus(id: string, status: AskStatus): Promise<void> {
		await this.element.evaluate((element: BuiAgentAsk, [id, status]) => element.setAskStatus(id, status), [id, status] as const);
	}

	async bringForward(id: string): Promise<void> {
		await this.element.evaluate((element: BuiAgentAsk, id) => element.bringForward(id), id);
	}

	async setFolded(folded: boolean): Promise<void> {
		await this.element.evaluate((element: BuiAgentAsk, folded) => {
			element.folded = folded;
		}, folded);
	}
}
