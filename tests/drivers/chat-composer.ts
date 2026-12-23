// One driver for both ChatComposer fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
// Locators use roles and accessible names only. The few places where the two
// sides differ, such as how a host supplies data and what the header buttons
// are named, are here.
//
// Upstream runs its reply sequence inside the component. The port's runs in
// the catalog page, as its host. Either way Playwright's clock moves it on.

import { type Locator, type Page, expect } from '@playwright/test';
import {
	type ChatComposerDatasetName,
	type ChatReply,
	chatComposerDatasets,
	replySchedule,
} from '../components/chat-composer/dataset.ts';
import { type FocusPlace, type LoggedEvent, type ReplyLook } from '../components/chat-composer/expected.ts';
import { assetsReady, settleReact } from '../support/fixture.ts';
import type { BuiChatComposer } from '../../packages/ui/src/components/chat-composer/index.ts';

interface LabelsInput {
	placeholder?: string;
}

interface ReferenceController {
	setSuggestions: (texts: readonly string[]) => void;
	setReplies: (replies: readonly ChatReply[]) => void;
	setLabels: (labels: LabelsInput) => void;
}

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/chat-composer/main.tsx).
		chatComposerFixture?: ReferenceController;
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';
export type Frame = 'default' | 'constrained';

export interface FixtureOptions {
	theme?: Theme;
	frame?: Frame;
	dataset?: ChatComposerDatasetName;
}

export interface FieldState {
	value: string;
	selection: [number | null, number | null];
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset });
	return side === 'reference' ? `/reference/chat-composer/?${params}` : `/catalog/chat-composer.html?${params}`;
}

/** Reads one line of either fixture's event log: the event type, a space and the detail as JSON. */
export function parseLoggedEvent(entry: string): LoggedEvent {
	const space = entry.indexOf(' ');
	const type = entry.slice(0, space);
	const detail: unknown = JSON.parse(entry.slice(space + 1));
	if (typeof detail === 'object' && detail !== null) {
		if (type === 'prompt-sent' && 'text' in detail && typeof detail.text === 'string') {
			return { type, detail: { text: detail.text } };
		}
		if (type === 'tab-selected' && 'text' in detail && typeof detail.text === 'string' && 'index' in detail && typeof detail.index === 'number') {
			return { type, detail: { text: detail.text, index: detail.index } };
		}
		if (type === 'header-action' && 'action' in detail && (detail.action === 'new' || detail.action === 'history' || detail.action === 'more')) {
			return { type, detail: { action: detail.action } };
		}
	}
	throw new Error(`Unexpected event log entry: ${entry}`);
}

/** The port's default names of the three header buttons, in order. */
const headerNames = ['New chat', 'History', 'More actions'] as const;

/** The moments of upstream's sequence, in milliseconds from the send. */
const boundaries = [
	replySchedule.first,
	replySchedule.first + replySchedule.second,
	replySchedule.first + replySchedule.second + replySchedule.settle,
];

/**
 * The reply that shows `body`, inside `container`: the innermost box that
 * holds the body's text, which on both sides is the reply and the box its
 * entrance moves.
 */
export function replyIn(container: Locator, body: string): Locator {
	return container.locator('div').filter({ has: container.page().getByText(body, { exact: true }) }).last();
}

export class ChatComposerDriver {
	readonly dataset;

	/** Where the reply sequence stands, in milliseconds from the send that started it. */
	private at = 0;

	/** A send started the sequence and its first reply has not come. */
	private awaitingFirst = false;

	private constructor(readonly page: Page, readonly side: Side, dataset: ChatComposerDatasetName) {
		this.dataset = chatComposerDatasets[dataset];
	}

	/** Opens the fixture and waits until it shows the field, its host controller is there and its fonts are loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<ChatComposerDriver> {
		const driver = new ChatComposerDriver(page, side, options.dataset ?? 'demo');
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		} else {
			await page.waitForFunction(() => window.chatComposerFixture !== undefined);
		}
		await expect(driver.field).toBeVisible();
		await assetsReady(page, driver.scope);
		return driver;
	}

	/**
	 * Opens the fixture with the page's clock installed and stopped, so a reply
	 * sequence stands where the last `advance()` left it.
	 */
	static async openPaused(page: Page, side: Side, options: FixtureOptions = {}): Promise<ChatComposerDriver> {
		await page.clock.install();
		const driver = await ChatComposerDriver.open(page, side, options);
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'ChatComposer fixture' })
			: this.page.getByRole('region', { name: 'ChatComposer fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	get field(): Locator {
		return this.scope.getByRole('textbox', { name: 'Chat prompt', exact: true });
	}

	get sendButton(): Locator {
		return this.scope.getByRole('button', { name: 'Send', exact: true });
	}

	/** Every tab, in order: the buttons that say whether they are pressed. Playwright's `pressed: false` also finds buttons that say nothing. */
	get tabs(): Locator {
		return this.scope.getByRole('button').and(this.scope.locator('[aria-pressed]'));
	}

	/** The tabs that are not selected. */
	get unselectedTabs(): Locator {
		return this.scope.getByRole('button').and(this.scope.locator('[aria-pressed="false"]'));
	}

	tab(text: string): Locator {
		return this.scope.getByRole('button', { name: text, exact: true });
	}

	/** One of the three header buttons, by its place. Upstream names each "Action"; the port names each for what it reports (decision 0016). */
	headerButton(index: 0 | 1 | 2): Locator {
		return this.side === 'reference'
			? this.scope.getByRole('button', { name: 'Action', exact: true }).nth(index)
			: this.scope.getByRole('button', { name: headerNames[index], exact: true });
	}

	/** The text and the pressed state of each tab, in order. */
	async tabStates(): Promise<string[][]> {
		return this.tabs.evaluateAll((tabs) => tabs.map((tab) => [tab.textContent ?? '', String(tab.getAttribute('aria-pressed'))]));
	}

	async expectTabs(tabs: ReadonlyArray<readonly string[]>): Promise<void> {
		await expect.poll(() => this.tabStates()).toEqual(tabs);
	}

	/**
	 * The box that holds the prompt and the replies. The port names it. Upstream's
	 * has no role and no name, so on the reference alone it is found from the
	 * field: the box before the one around the composer.
	 */
	get conversation(): Locator {
		return this.side === 'catalog'
			? this.scope.getByRole('group', { name: 'Conversation', exact: true })
			: this.field.locator('xpath=../../preceding-sibling::div[1]');
	}

	/** The panel: the element itself on the port, and the box around upstream's conversation on the reference. */
	private get panel(): Locator {
		return this.side === 'catalog' ? this.element : this.conversation.locator('xpath=..');
	}

	/**
	 * The texts the conversation holds, in order: one entry for each piece of
	 * text, such as the prompt, a reply's label or its body.
	 */
	async conversationTexts(): Promise<string[]> {
		return this.conversation.evaluate((conversation) => {
			const texts: string[] = [];
			const read = (node: Element): void => {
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
			read(conversation);
			return texts;
		});
	}

	async expectConversation(texts: readonly string[]): Promise<void> {
		await expect.poll(() => this.conversationTexts()).toEqual(texts);
	}

	/** How tall the conversation is, how tall what it holds is, and how far it is scrolled. */
	async conversationScroll(): Promise<{ height: number; content: number; top: number }> {
		return this.conversation.evaluate((conversation) => ({ height: conversation.clientHeight, content: conversation.scrollHeight, top: conversation.scrollTop }));
	}

	/** The reply that shows `body`. */
	reply(body: string): Locator {
		return replyIn(this.scope, body);
	}

	/** How the reply that shows `body` is drawn, once the motion on it has ended. */
	async replyLook(body: string): Promise<ReplyLook> {
		return this.reply(body).evaluate(async (reply) => {
			await Promise.all(reply.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
			const { opacity, filter } = getComputedStyle(reply);
			return { opacity, filter };
		});
	}

	/** The size of the panel. */
	async panelBox(): Promise<{ width: number; height: number }> {
		return this.panel.evaluate((panel) => {
			const { width, height } = panel.getBoundingClientRect();
			return { width, height };
		});
	}

	/** Types a draft into the field, key by key, after the text that is there. */
	async type(text: string): Promise<void> {
		await this.field.focus();
		await this.page.keyboard.type(text);
	}

	/** Sends the draft with Enter in the field. See `sent()` for the reply sequence. */
	async sendWithEnter(): Promise<void> {
		await this.field.press('Enter');
		await this.sent();
	}

	/** Sends the draft with a press on the send button. See `sent()` for the reply sequence. */
	async sendWithButton(): Promise<void> {
		await this.sendButton.click();
		await this.sent();
	}

	/**
	 * A send happened by other means, such as a key on the focused send button.
	 * It starts the sequence from 0, unless the first reply of an earlier send
	 * is still awaited: that reply then comes when it was due.
	 */
	async sent(): Promise<void> {
		if (!this.awaitingFirst) {
			this.at = 0;
			this.awaitingFirst = true;
		}
		await settleReact(this.page);
	}

	/**
	 * Lets the page's clock run `ms` from where the reply sequence stands.
	 * Upstream sets the timer of each step only once it has rendered the step
	 * before, so the clock stops at every step on the way and lets React render.
	 */
	async advance(ms: number): Promise<void> {
		const target = this.at + ms;
		while (this.at < target) {
			const stop = Math.min(target, boundaries.find((boundary) => boundary > this.at) ?? target);
			await this.page.clock.runFor(stop - this.at);
			this.at = stop;
			if (this.at >= boundaries[0]) {
				this.awaitingFirst = false;
			}
			await settleReact(this.page);
			await settleReact(this.page);
		}
	}

	/** The field's draft and the selection in it. */
	async fieldState(): Promise<FieldState> {
		return this.field.evaluate((field: HTMLInputElement) => ({ value: field.value, selection: [field.selectionStart, field.selectionEnd] }));
	}

	// Host side

	private async call<K extends keyof ReferenceController>(method: K, argument: Parameters<ReferenceController[K]>[0]): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate(({ method, argument }) => {
				const fixture = window.chatComposerFixture;
				if (!fixture) {
					throw new Error('The reference fixture has no host controller.');
				}
				(fixture[method] as (value: unknown) => void)(argument);
			}, { method, argument });
			await settleReact(this.page);
		} else {
			await this.element.evaluate((element: BuiChatComposer, { method, argument }) => {
				(element[method] as (value: unknown) => void)(argument);
			}, { method, argument });
		}
	}

	async setSuggestions(texts: readonly string[]): Promise<void> {
		await this.call('setSuggestions', texts);
	}

	/** Upstream takes replies without `resolving`, which it decides by itself. */
	async setReplies(replies: readonly ChatReply[]): Promise<void> {
		await this.call('setReplies', replies);
	}

	/** Upstream has the one label a dataset holds. The port's other labels go to the element directly. */
	async setLabels(labels: LabelsInput): Promise<void> {
		await this.call('setLabels', labels);
	}

	/**
	 * Where focus is, read in one step, following focus into shadow roots: the
	 * page, the field, a button by its name, or anything else.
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
			if (active instanceof HTMLInputElement) {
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
		return this.scope.locator('bui-chat-composer');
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
