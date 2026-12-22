// One driver for both ApprovalExpired fixtures: the React reference route and
// the catalog page. A scenario written against it runs unchanged on either
// side. Locators use roles, accessible names and visible text only. The few
// places where the two sides differ, such as how a host sets a state, live here.
//
// Both sides take what is not shown out of the accessibility tree, so a text
// or role locator finds only the state on screen.

import { type Locator, type Page, expect } from '@playwright/test';
import {
	type ApprovalExpiredDatasetName,
	type ApprovalExpiredStatus,
	type LapsedStatus,
} from '../components/approval-expired/dataset.ts';
import { type ExpectedTexts, type FocusPlace, type LoggedEvent, restockExpected } from '../components/approval-expired/expected.ts';
import { assetsReady, settleReact } from '../support/fixture.ts';

declare global {
	interface Window {
		// Each fixture's host controller (apps/reference/approval-expired/main.tsx, apps/catalog/src/approval-expired.ts).
		approvalExpiredFixture?: { setStatus: (status: string) => void };
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';
export type Frame = 'default' | 'constrained';

export interface FixtureOptions {
	theme?: Theme;
	frame?: Frame;
	dataset?: ApprovalExpiredDatasetName | 'nope';
	/** Reference only: `demo` leaves upstream's self-running script on. */
	script?: 'off' | 'demo';
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'restock', script }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset });
	if (script !== undefined) {
		params.set('script', script);
	}
	return side === 'reference' ? `/reference/approval-expired/?${params}` : `/catalog/approval-expired.html?${params}`;
}

/** Reads one line of either fixture's event log: the event type, a space and the detail as JSON. */
export function parseLoggedEvent(entry: string): LoggedEvent {
	const space = entry.indexOf(' ');
	const detail: unknown = JSON.parse(entry.slice(space + 1));
	return { type: entry.slice(0, space), detail };
}

/** The countdown's time, whatever it shows at the moment. */
const timePattern = /^\d+:\d\d$/;

/**
 * Finds one card's parts inside `scope` by the texts it shows. The fixture's
 * driver uses it, and so do tests of other cards on the catalog page.
 */
export class ApprovalExpiredCard {
	constructor(readonly scope: Locator, readonly texts: ExpectedTexts) {}

	/** The card, a group named by the host. It is gone while the card is folded. */
	get card(): Locator {
		return this.scope.getByRole('group', { name: this.texts.group, exact: true });
	}

	get approveButton(): Locator {
		// Its return glyph is hidden from assistive technology, so its name is the label alone.
		return this.scope.getByRole('button', { name: this.texts.approve, exact: true });
	}

	get declineButton(): Locator {
		return this.scope.getByRole('button', { name: this.texts.decline, exact: true });
	}

	get undoButton(): Locator {
		return this.scope.getByRole('button', { name: this.texts.undo, exact: true });
	}

	/** The one button of a lapsed state. */
	action(status: LapsedStatus): Locator {
		return this.scope.getByRole('button', { name: this.texts.actions[status], exact: true });
	}

	get buttons(): Locator {
		return this.scope.getByRole('button');
	}

	/** The countdown: its label and its time. */
	get countdown(): Locator {
		return this.scope.getByText(new RegExp(`^${this.texts.expiresIn} \\d+:\\d\\d$`));
	}

	/** The countdown's time alone, which has an ink of its own. */
	get time(): Locator {
		return this.countdown.getByText(timePattern);
	}

	text(text: string): Locator {
		return this.scope.getByText(text, { exact: true });
	}

	/** Checks that the card shows `status`: its strip, its footer and exactly its buttons. */
	async expectStatus(status: ApprovalExpiredStatus): Promise<void> {
		const { texts } = this;
		if (status === 'approved' || status === 'declined') {
			await expect(this.text(texts.messages[status])).toBeVisible();
			await expect(this.card).toBeHidden();
			await expect(this.buttons).toHaveCount(1);
			await expect(this.undoButton).toBeEnabled();
			return;
		}
		await expect(this.card).toBeVisible();
		await expect(this.undoButton).toBeHidden();
		const strip = status === 'waiting' || status === 'sending' ? 'why' : status;
		for (const [name, [label, text]] of Object.entries(texts.strips)) {
			// "Expired" and "Timed out" are also plain words, so the strip is told by its text.
			await expect(this.text(text)).toBeVisible({ visible: name === strip });
			if (name === strip) {
				await expect(this.text(label)).toBeVisible();
			}
		}
		if (status === 'waiting' || status === 'sending') {
			await expect(this.buttons).toHaveCount(2);
			await expect(this.approveButton).toBeEnabled({ enabled: status === 'waiting' });
			await expect(this.declineButton).toBeEnabled({ enabled: status === 'waiting' });
			await expect(this.text(texts.sending)).toBeVisible({ visible: status === 'sending' });
			await expect(this.text(texts.askedAt)).toBeHidden();
			return;
		}
		await expect(this.buttons).toHaveCount(1);
		await expect(this.action(status)).toBeEnabled();
		await expect(this.text(texts.askedAt)).toBeVisible();
		await expect(this.countdown).toBeHidden();
	}
}

export class ApprovalExpiredDriver extends ApprovalExpiredCard {
	/** How many log entries the scenario has read or skipped. */
	private read = 0;

	private constructor(readonly page: Page, readonly side: Side) {
		super(side === 'reference'
			? page.getByRole('main', { name: 'ApprovalExpired fixture' })
			: page.getByRole('region', { name: 'ApprovalExpired fixture' }), restockExpected);
	}

	/** Opens the fixture and waits until it shows the waiting card with its fonts loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<ApprovalExpiredDriver> {
		const driver = new ApprovalExpiredDriver(page, side);
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		}
		await expect(driver.card).toBeVisible();
		await assetsReady(page, driver.scope);
		return driver;
	}

	/**
	 * Opens the fixture with the page's clock installed and stopped, and has the
	 * host start the card's wait again, so the countdown stands at its start
	 * until the next `advance()`. Events logged so far are skipped.
	 */
	static async openAtStart(page: Page, side: Side, options: FixtureOptions = {}): Promise<ApprovalExpiredDriver> {
		await page.clock.install();
		const driver = await ApprovalExpiredDriver.open(page, side, options);
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		// Upstream starts a countdown only when it enters the waiting state. It follows
		// its host over two renders, and a state set before the last one has run is
		// lost: so each state shows before the next is set.
		await driver.setStatus('expired');
		await driver.expectStatus('expired');
		await driver.setStatus('waiting');
		await driver.expectStatus('waiting');
		await driver.skipEvents();
		return driver;
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	/** The alert a fixture shows in place of the card for options it does not know. */
	get alert(): Locator {
		return this.page.getByRole('alert');
	}

	/**
	 * Presses a button from the keyboard, with focus on it. A click leaves focus
	 * elsewhere in WebKit on macOS, which does not focus a button it clicks.
	 */
	async press(button: Locator): Promise<void> {
		await button.focus();
		await this.page.keyboard.press('Space');
	}

	/** Sets a state as a host would: no user action. */
	async setStatus(status: ApprovalExpiredStatus): Promise<void> {
		await this.page.evaluate((next) => {
			if (!window.approvalExpiredFixture) {
				throw new Error('The fixture has no host controller.');
			}
			window.approvalExpiredFixture.setStatus(next);
		}, status);
		await this.settle();
	}

	/** Lets the reference's pending render and effects run, so its timers exist before the clock moves on. */
	async settle(): Promise<void> {
		if (this.side === 'reference') {
			await settleReact(this.page);
		}
	}

	/** Moves the stopped clock on, running the timers that come due. */
	async advance(ms: number): Promise<void> {
		await this.settle();
		await this.page.clock.runFor(ms);
		await this.settle();
	}

	/** Every event the fixture has logged since the last call, or since `skipEvents()`. */
	async newEvents(): Promise<LoggedEvent[]> {
		await this.settle();
		const entries = await this.page.getByRole('log', { name: 'Events' }).getByRole('listitem').allTextContents();
		const fresh = entries.slice(this.read).map(parseLoggedEvent);
		this.read = entries.length;
		return fresh;
	}

	async skipEvents(): Promise<void> {
		await this.newEvents();
	}

	/**
	 * Takes every other card out of the catalog page, for a screenshot. One of
	 * the page's examples is sending, and its text shimmers for as long as the
	 * page is open. With it on the page, Chromium on Linux draws text that is
	 * dimmed with `opacity` without subpixel rendering, anywhere on the page.
	 * The reference page holds one card, so there is nothing to take out.
	 */
	async alone(): Promise<void> {
		if (this.side === 'catalog') {
			await this.scope.locator('bui-approval-expired').evaluate((fixture) => {
				for (const other of document.querySelectorAll(fixture.localName)) {
					if (other !== fixture) {
						other.remove();
					}
				}
			});
		}
	}

	/**
	 * Waits until focus is at `place`. A browser moves focus off a button that
	 * became disabled when it next updates the page, not in the step that
	 * disabled it: WebKit on Linux takes some 80ms.
	 */
	async expectFocus(place: FocusPlace): Promise<void> {
		await expect.poll(() => this.focusPlace()).toBe(place);
	}

	/** Where focus is at this moment. */
	async focusPlace(): Promise<FocusPlace> {
		return this.scope.evaluate((scope, messages): FocusPlace => {
			let active: Element | null = document.activeElement;
			while (active?.shadowRoot?.activeElement) {
				active = active.shadowRoot.activeElement;
			}
			if (active === null || active === document.body) {
				return 'page';
			}
			let host: Node = active;
			for (let root = host.getRootNode(); root instanceof ShadowRoot; root = host.getRootNode()) {
				host = root.host;
			}
			if (!scope.contains(host)) {
				return 'elsewhere';
			}
			const text = active.textContent?.trim() ?? '';
			if (active.getAttribute('role') === 'group') {
				return 'card';
			}
			if (active instanceof HTMLButtonElement) {
				// The return glyph of Approve is not part of its name.
				return `button ${text.replace(/\s*⏎$/, '')}`;
			}
			return messages.some((message) => text.includes(message)) ? 'folded line' : 'elsewhere';
		}, Object.values(this.texts.messages));
	}
}
