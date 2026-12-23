// <bui-chat-composer>: a compact chat panel with context tabs and three header
// actions, the last prompt as a bubble with the agent's replies below it, and
// a one-line composer with a send button.
// Ported from Beautiful UI at d89776f, components/primitives/ChatComposer.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0016-chat-composer.md.

import { BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { isBlank, setText } from '../../internal/text.js';
import template from './bui-chat-composer.html?raw';
import style from './bui-chat-composer.css?inline';

/** One reply of the agent, in upstream's shape. */
export interface ChatReply {
	label: string;
	/** Shown after the label, in the muted ink. */
	sub: string;
	/** How long the reply took, such as "4s". The `replyTime` label places it. */
	time: string;
	body: string;
	/** The reply is still being worked out: it shows in upstream's resolving state. */
	resolving?: boolean;
}

/** Every visible string and accessible name the element owns. */
export interface ChatComposerLabels {
	/** The field's placeholder. */
	placeholder: string;
	/** The field's name. */
	field: string;
	/** The name of the send button. */
	send: string;
	/** The name of the first header button, which reports the action `new`. */
	new: string;
	/** The name of the second header button, which reports the action `history`. */
	history: string;
	/** The name of the third header button, which reports the action `more`. */
	more: string;
	/** The name of the region that holds the prompt and the replies. */
	conversation: string;
	/** How a reply shows its time. `{time}` stands for the reply's `time`. */
	replyTime: string;
	/** Shown in place of a reply's label that shows nothing. */
	blankReply: string;
}

/** The defaults. `field`, `send` and `replyTime` are upstream's. */
export const defaultChatComposerLabels: Readonly<ChatComposerLabels> = Object.freeze({
	placeholder: 'Write a prompt',
	field: 'Chat prompt',
	send: 'Send',
	new: 'New chat',
	history: 'History',
	more: 'More actions',
	conversation: 'Conversation',
	replyTime: 'for {time}',
	blankReply: 'Untitled reply',
});

/** The three header buttons, in order. */
export type ChatComposerAction = 'new' | 'history' | 'more';

/** Detail of `tab-selected`: the text of the tab the user selected and its place in the list. */
export interface ChatComposerTabSelectedDetail {
	text: string;
	index: number;
}

/** Detail of `header-action`: which header button the user pressed. */
export interface ChatComposerHeaderActionDetail {
	action: ChatComposerAction;
}

/** Detail of `prompt-sent`: the draft the user sent, trimmed. */
export interface ChatComposerPromptSentDetail {
	text: string;
}

/** The events the element dispatches. Each bubbles, crosses shadow roots and cannot be canceled. */
export interface ChatComposerEventMap {
	'tab-selected': CustomEvent<ChatComposerTabSelectedDetail>;
	'header-action': CustomEvent<ChatComposerHeaderActionDetail>;
	'prompt-sent': CustomEvent<ChatComposerPromptSentDetail>;
}

/** What stands for a reply's time in the `replyTime` label. */
const timePlaceholder = '{time}';

const labelKeys = Object.keys(defaultChatComposerLabels);

function isLabelKey(key: string): key is keyof ChatComposerLabels {
	return labelKeys.includes(key);
}

function isAction(value: string | undefined): value is ChatComposerAction {
	return value === 'new' || value === 'history' || value === 'more';
}

/**
 * Throws a TypeError unless `texts` is an array, with no holes, of strings
 * that each show some text and do not repeat. Returns a copy.
 */
function parseSuggestions(texts: unknown): string[] {
	if (!Array.isArray(texts)) {
		throw new TypeError('setSuggestions() expects an array of strings.');
	}
	const parsed: string[] = [];
	for (let index = 0; index < texts.length; index++) {
		const text: unknown = texts[index];
		if (typeof text !== 'string') {
			throw new TypeError(`setSuggestions() expects entry ${index} to be a string.`);
		}
		if (isBlank(text)) {
			// The text names the tab's button, so a blank one would leave it unnamed.
			throw new TypeError(`setSuggestions() expects entry ${index} to have visible text.`);
		}
		if (parsed.includes(text)) {
			// The selected tab is known by its text, so two tabs cannot share one.
			throw new TypeError(`setSuggestions() expects entry ${index} not to repeat "${text}".`);
		}
		parsed.push(text);
	}
	return parsed;
}

/** Throws a TypeError unless `replies` is an array of replies with no holes. Returns copies. */
function parseReplies(replies: unknown): ChatReply[] {
	if (!Array.isArray(replies)) {
		throw new TypeError('setReplies() expects an array of replies.');
	}
	const parsed: ChatReply[] = [];
	for (let index = 0; index < replies.length; index++) {
		const reply: unknown = replies[index];
		if (typeof reply !== 'object' || reply === null) {
			throw new TypeError(`setReplies() expects reply ${index} to be an object.`);
		}
		const { label, sub, time, body, resolving } = reply as Record<string, unknown>;
		if (typeof label !== 'string' || typeof sub !== 'string' || typeof time !== 'string' || typeof body !== 'string') {
			throw new TypeError(`setReplies() expects the label, sub, time and body of reply ${index} to be strings.`);
		}
		if (resolving !== undefined && typeof resolving !== 'boolean') {
			throw new TypeError(`setReplies() expects the resolving of reply ${index} to be a boolean, if any.`);
		}
		parsed.push({ label, sub, time, body, resolving });
	}
	return parsed;
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): Partial<ChatComposerLabels> {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: Partial<ChatComposerLabels> = {};
	for (const [key, value] of Object.entries(labels)) {
		if (!isLabelKey(key)) {
			throw new TypeError(`setLabels() does not know the label "${key}". Known labels: ${labelKeys.join(', ')}.`);
		}
		if (typeof value !== 'string') {
			throw new TypeError(`setLabels() expects a string for "${key}".`);
		}
		if (isBlank(value)) {
			// Most labels name a control, so a blank one would leave it unnamed.
			throw new TypeError(`setLabels() expects "${key}" to have visible text.`);
		}
		parsed[key] = value;
	}
	return parsed;
}

function setAttribute(element: Element, name: string, value: string): void {
	if (element.getAttribute(name) !== value) {
		element.setAttribute(name, value);
	}
}

/** A copy of the one element a template of the element's own holds. */
function instantiate(source: HTMLTemplateElement | null): HTMLElement {
	const node = source?.content.firstElementChild?.cloneNode(true);
	if (!(node instanceof HTMLElement)) {
		throw new Error('<bui-chat-composer> is missing one of its templates.');
	}
	return node;
}

/** The part of a template's copy that matches `selector`. */
function part(node: HTMLElement, selector: string): HTMLElement {
	const found = node.querySelector<HTMLElement>(selector);
	if (!found) {
		throw new Error(`<bui-chat-composer> is missing "${selector}" in one of its templates.`);
	}
	return found;
}

/** One reply's nodes. */
interface ReplyView {
	readonly node: HTMLElement;
	readonly label: HTMLElement;
	readonly sub: HTMLElement;
	/** The text before the time, the time and the text after it: three text nodes, as React writes upstream's `for {time}` in parts. */
	readonly time: readonly [Text, Text, Text];
	readonly body: HTMLElement;
}

/**
 * A compact chat panel. Its header has one tab for each context the host
 * suggests and three actions. Below it the last prompt shows as a bubble, with
 * the agent's replies under it. At the bottom is a one-line field with a send
 * button.
 *
 * Host contract:
 * - `setSuggestions(texts)` supplies the tabs. The `active-tab` attribute
 *   (`activeTab`) holds the text of the selected one; without the attribute
 *   the first tab is selected, and with a text no tab has, none is.
 *   `tab-selected` fires with `{ text, index }` when the user selects another
 *   tab, after the element has set `active-tab`.
 * - `header-action` fires with `{ action }`, where `action` is `new`,
 *   `history` or `more`, when the user presses one of the three header
 *   buttons. The element does nothing else.
 * - The `prompt` attribute (`prompt`) holds the text in the user bubble.
 *   Without it, or with white space alone, the bubble does not show.
 * - `setReplies(replies)` supplies the replies below the bubble, `{ label,
 *   sub, time, body, resolving? }` each. The element shows the list it is
 *   given, and never changes it: the host takes a prompt's replies away when
 *   the next one is sent.
 * - `prompt-sent` fires with `{ text }`, the trimmed draft, once per send:
 *   Enter in the field, unless an input method is composing, or the send
 *   button. Before it fires the element empties the field and sets `prompt`.
 *   The send button is disabled, and Enter sends nothing, while the trimmed
 *   draft is empty.
 * - `setLabels(labels)` overrides labels, starting from the defaults, so a
 *   label left out reverts.
 * - The setters throw a TypeError for input of the wrong shape and keep the
 *   state they had: for a tab text that shows nothing or repeats, and for a
 *   label that shows no text. A reply whose label shows nothing is kept and
 *   shown as the `blankReply` label. They work before or after the element
 *   connects, once it is defined. The element keeps copies. None fires an
 *   event, and neither does setting an attribute.
 * - Each event fires once per action, after the element shows the change.
 *   Each detail is a new object, so a listener cannot change the element's
 *   state through it.
 *
 * Identity: tabs and replies are addressed by their place in the list. A tab
 * or a reply keeps its nodes while the list has an entry at its index: a
 * longer list adds nodes at the end, and only a new reply animates in. A
 * reply that goes from resolving to settled is the same node. Which tab is
 * selected is known by its text, so it stays selected when tabs are added
 * before it.
 *
 * The draft is the field's own value. No update writes to the field, so the
 * draft, the caret and the selection survive every method and attribute. Only
 * a send empties it.
 *
 * Focus: a press anywhere on the composer box moves focus to the field, the
 * send button included, so after a send the next prompt can be typed at once.
 * When an update removes the tab that has focus, focus moves to the field.
 * The conversation takes focus, so the keyboard can scroll it.
 *
 * Reduced motion: a reply's entrance, its settling and every transition end
 * at once.
 *
 * `addEventListener()` knows the detail type of every event.
 */
@customElement('bui-chat-composer')
export class BuiChatComposer extends BaseComponentElement {
	/** The text of the selected tab. Reflects the `active-tab` attribute. Without the attribute the first tab is selected. */
	@bindAttribute('active-tab')
	accessor activeTab = '';

	/** The text in the user bubble. Reflects the `prompt` attribute. */
	@bindAttribute('prompt')
	accessor prompt = '';

	@bindTemplateElement('.panel')
	private panel: HTMLElement | null = null;

	@bindTemplateElement('.tabs')
	private tabList: HTMLElement | null = null;

	@bindTemplateElement('.actions')
	private actions: HTMLElement | null = null;

	@bindTemplateElement('.conversation')
	private conversation: HTMLElement | null = null;

	@bindTemplateElement('.bubble')
	private bubble: HTMLElement | null = null;

	@bindTemplateElement('.replies')
	private replyList: HTMLElement | null = null;

	@bindTemplateElement('.composer-box')
	private composerBox: HTMLElement | null = null;

	@bindTemplateElement('.field')
	private field: HTMLInputElement | null = null;

	@bindTemplateElement('.send')
	private sendButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.tab-template')
	private tabTemplate: HTMLTemplateElement | null = null;

	@bindTemplateElement('.reply-template')
	private replyTemplate: HTMLTemplateElement | null = null;

	private suggestions: readonly string[] = [];

	private replies: readonly ChatReply[] = [];

	private labels: Readonly<Partial<ChatComposerLabels>> = {};

	private tabViews: HTMLButtonElement[] = [];

	private replyViews: ReplyView[] = [];

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	addEventListener<K extends keyof ChatComposerEventMap>(type: K, listener: (this: BuiChatComposer, event: ChatComposerEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BuiChatComposer, event: HTMLElementEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
	addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void {
		super.addEventListener(type, listener, options);
	}

	removeEventListener<K extends keyof ChatComposerEventMap>(type: K, listener: (this: BuiChatComposer, event: ChatComposerEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BuiChatComposer, event: HTMLElementEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void;
	removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void {
		super.removeEventListener(type, listener, options);
	}

	/** Supplies the tabs. A tab keeps its node while the list has a text at its index. The element keeps a copy. */
	setSuggestions(texts: readonly string[]): void {
		this.suggestions = parseSuggestions(texts);
		if (this.live) {
			this.reconcileTabs();
		}
	}

	/** Supplies the replies. A reply keeps its nodes while the list has a reply at its index. The element keeps a copy. */
	setReplies(replies: readonly ChatReply[]): void {
		this.replies = parseReplies(replies);
		if (this.live) {
			this.reconcileReplies();
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<ChatComposerLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateLabels();
		}
	}

	/** Runs on connection and for each change to a bound attribute. Every step writes only what differs. */
	protected render(): void {
		if (!this.live) {
			this.live = true;
			this.reconcileTabs();
			this.reconcileReplies();
			this.updateLabels();
			this.updateSend();
		}
		this.updateSelection();
		this.updatePrompt();
	}

	protected onConnected(): void {
		this.tabList?.addEventListener('click', this.onTabsClick);
		this.actions?.addEventListener('click', this.onActionsClick);
		this.composerBox?.addEventListener('click', this.onComposerClick);
		this.field?.addEventListener('input', this.onFieldInput);
		this.field?.addEventListener('keydown', this.onFieldKeyDown);
	}

	protected onDisconnected(): void {
		this.live = false;
		this.tabList?.removeEventListener('click', this.onTabsClick);
		this.actions?.removeEventListener('click', this.onActionsClick);
		this.composerBox?.removeEventListener('click', this.onComposerClick);
		this.field?.removeEventListener('input', this.onFieldInput);
		this.field?.removeEventListener('keydown', this.onFieldKeyDown);
	}

	// User actions

	@bind
	private onTabsClick(event: MouseEvent): void {
		const tab = event.target instanceof Element ? event.target.closest('.tab') : null;
		const index = this.tabViews.findIndex((view) => view === tab);
		if (index < 0 || index === this.selectedIndex()) {
			return;
		}
		const text = this.suggestions[index];
		this.activeTab = text;
		this.emitEvent('tab-selected', { text, index } satisfies ChatComposerTabSelectedDetail);
	}

	@bind
	private onActionsClick(event: MouseEvent): void {
		const button = event.target instanceof Element ? event.target.closest<HTMLElement>('.action') : null;
		const action = button?.dataset.action;
		if (isAction(action)) {
			this.emitEvent('header-action', { action } satisfies ChatComposerHeaderActionDetail);
		}
	}

	/**
	 * A press anywhere on the composer box moves focus to the field, as
	 * upstream's does. A press on the send button is one too, and focus moves
	 * before the button is disabled, so it never falls to the page.
	 */
	@bind
	private onComposerClick(event: MouseEvent): void {
		const sending = event.target instanceof Node && this.sendButton?.contains(event.target);
		this.field?.focus();
		if (sending) {
			this.send();
		}
	}

	@bind
	private onFieldInput(): void {
		this.updateSend();
	}

	@bind
	private onFieldKeyDown(event: KeyboardEvent): void {
		// Enter that confirms an input method's text belongs to that text.
		if (event.key !== 'Enter' || event.isComposing) {
			return;
		}
		event.preventDefault();
		this.send();
	}

	/** Sends the trimmed draft, if there is one: the bubble shows it, the field is emptied and the host is told once. */
	private send(): void {
		const { field } = this;
		const text = field?.value.trim() ?? '';
		if (!field || text === '') {
			return;
		}
		field.value = '';
		this.updateSend();
		this.prompt = text;
		this.emitEvent('prompt-sent', { text } satisfies ChatComposerPromptSentDetail);
	}

	// DOM updates

	/** The index of the selected tab, or -1: the tab `active-tab` names, or the first one without the attribute. */
	private selectedIndex(): number {
		const active = this.getAttribute('active-tab');
		return active === null ? Math.min(0, this.suggestions.length - 1) : this.suggestions.indexOf(active);
	}

	private updateSelection(): void {
		const selected = this.selectedIndex();
		this.tabViews.forEach((tab, index) => setAttribute(tab, 'aria-pressed', String(index === selected)));
	}

	private updatePrompt(): void {
		const { panel, bubble, prompt } = this;
		if (bubble) {
			setText(bubble, prompt);
		}
		panel?.toggleAttribute('data-prompted', prompt.trim() !== '');
	}

	/** Send is disabled while the trimmed draft is empty. */
	private updateSend(): void {
		const { field, sendButton } = this;
		if (field && sendButton) {
			sendButton.disabled = field.value.trim() === '';
		}
	}

	private label(key: keyof ChatComposerLabels): string {
		return this.labels[key] ?? defaultChatComposerLabels[key];
	}

	private updateLabels(): void {
		const { field, sendButton, conversation, actions } = this;
		if (field) {
			setAttribute(field, 'placeholder', this.label('placeholder'));
			setAttribute(field, 'aria-label', this.label('field'));
		}
		if (sendButton) {
			setAttribute(sendButton, 'aria-label', this.label('send'));
		}
		if (conversation) {
			setAttribute(conversation, 'aria-label', this.label('conversation'));
		}
		for (const button of actions?.querySelectorAll<HTMLElement>('.action') ?? []) {
			const action = button.dataset.action;
			if (isAction(action)) {
				setAttribute(button, 'aria-label', this.label(action));
			}
		}
		this.replyViews.forEach((view, index) => this.labelReply(view, this.replies[index]));
	}

	/** The texts of a reply that a label decides: its label when blank, and its time. */
	private labelReply(view: ReplyView, reply: ChatReply): void {
		setText(view.label, isBlank(reply.label) ? this.label('blankReply') : reply.label);
		const pattern = this.label('replyTime');
		const at = pattern.indexOf(timePlaceholder);
		const [before, time, after] = view.time;
		setText(before, at < 0 ? pattern : pattern.slice(0, at));
		setText(time, at < 0 ? '' : reply.time);
		setText(after, at < 0 ? '' : pattern.slice(at + timePlaceholder.length));
	}

	// Tabs. They are matched by index, and only nodes past the new end are
	// removed: the list is never cleared and filled again.

	private reconcileTabs(): void {
		const { tabList } = this;
		if (!tabList) {
			return;
		}
		const count = this.suggestions.length;
		// Focus moves before its tab goes, so it never falls to the page.
		const focused = this.contentRoot.activeElement;
		if (this.tabViews.findIndex((tab) => tab === focused) >= count) {
			this.field?.focus({ preventScroll: true });
		}
		for (const tab of this.tabViews.splice(count)) {
			tab.remove();
		}
		while (this.tabViews.length < count) {
			const tab = instantiate(this.tabTemplate) as HTMLButtonElement;
			tabList.append(tab);
			this.tabViews.push(tab);
		}
		this.tabViews.forEach((tab, index) => setText(tab, this.suggestions[index]));
		this.updateSelection();
	}

	// Replies. Matched by index, as the tabs are.

	private reconcileReplies(): void {
		const { replyList } = this;
		if (!replyList) {
			return;
		}
		for (const view of this.replyViews.splice(this.replies.length)) {
			view.node.remove();
		}
		while (this.replyViews.length < this.replies.length) {
			const view = this.createReply();
			replyList.append(view.node);
			this.replyViews.push(view);
		}
		this.replyViews.forEach((view, index) => {
			const reply = this.replies[index];
			setText(view.sub, reply.sub);
			setText(view.body, reply.body);
			view.node.toggleAttribute('data-resolving', reply.resolving === true);
			this.labelReply(view, reply);
		});
	}

	private createReply(): ReplyView {
		const node = instantiate(this.replyTemplate);
		const time: [Text, Text, Text] = [new Text(), new Text(), new Text()];
		part(node, '.reply-time').append(...time);
		return {
			node,
			label: part(node, '.reply-label'),
			sub: part(node, '.reply-sub'),
			time,
			body: part(node, '.reply-body'),
		};
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-chat-composer': BuiChatComposer;
	}
}
