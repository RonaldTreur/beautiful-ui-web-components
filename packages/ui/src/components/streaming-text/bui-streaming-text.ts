// <bui-streaming-text>: a response that appears token by token, with inline
// source chips, then a row of actions, a sources list and follow-up prompts.
// Ported from Beautiful UI at d89776f, components/primitives/StreamingText.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0010-streaming-text.md.

import { AttributeType, BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import template from './bui-streaming-text.html?raw';
import style from './bui-streaming-text.css?inline';

/**
 * One token of the text: a word, or a `cite` placeholder that shows the chip
 * of the source at index `source`, 0 when left out. A text token shows its
 * text and a space, as text, never as markup.
 */
export interface StreamingToken {
	text: string;
	cite?: boolean;
	source?: number;
}

/** One source, shown in the chips that cite it, the avatar stack and the sources list. */
export interface StreamingSource {
	name: string;
	domain: string;
	/** Only an absolute `http:` or `https:` URL becomes a link. Any other value shows the source as text. */
	href: string;
	/**
	 * The image's URL: an http: or https: URL, relative ones included, or an
	 * image data: URL. The image of any other value is left out.
	 */
	image: string;
}

/** Every visible string and accessible name the element owns. */
export interface StreamingTextLabels {
	/** The sources toggle. Left out, it states the number of sources, such as "3 sources". */
	sources: string;
	/** The heading above the follow-ups. */
	followUps: string;
	/** Accessible name of the copy button. Upstream names every action "Action". */
	copyTextLabel: string;
	/** Accessible name of the retry button. */
	retryLabel: string;
	/** Accessible name of the like button. */
	likeLabel: string;
	/** Accessible name of the dislike button. */
	dislikeLabel: string;
	/** Accessible name of a chip or source row that shows no text: its domain, and for a row also its name, are blank. */
	blankSourceLabel: string;
	/** Accessible name of a follow-up whose text shows nothing. */
	blankFollowUpLabel: string;
}

/** The defaults. `sources` has none: left out, it states the number of sources. `followUps` is upstream's. */
export const defaultStreamingTextLabels: Readonly<Omit<StreamingTextLabels, 'sources'>> = Object.freeze({
	followUps: 'Follow-ups',
	copyTextLabel: 'Copy',
	retryLabel: 'Retry',
	likeLabel: 'Like',
	dislikeLabel: 'Dislike',
	blankSourceLabel: 'Untitled source',
	blankFollowUpLabel: 'Blank follow-up',
});

/** What an action button asks the host to do. The element itself does none of it. */
export type StreamingTextAction = 'copy-text' | 'retry' | 'like' | 'dislike';

/** Detail of `follow-up-selected`: the follow-up as supplied, and its index. */
export interface StreamingTextFollowUpSelectedDetail {
	text: string;
	index: number;
}

/** Detail of `action-selected`. */
export interface StreamingTextActionSelectedDetail {
	action: StreamingTextAction;
}

/** The events the element dispatches. All bubble, cross shadow roots and cannot be canceled. */
export interface StreamingTextEventMap {
	'stream-finished': CustomEvent<null>;
	'follow-up-selected': CustomEvent<StreamingTextFollowUpSelectedDetail>;
	'action-selected': CustomEvent<StreamingTextActionSelectedDetail>;
}

/** One token shows every 55ms, as upstream's do. */
const revealInterval = 55;

/** Each follow-up's entrance starts 90ms after the one above it, as upstream's does. */
const followUpStagger = 90;

const labelKeys = ['sources', ...Object.keys(defaultStreamingTextLabels)];

const actions: readonly StreamingTextAction[] = ['copy-text', 'retry', 'like', 'dislike'];

const actionLabels: Record<StreamingTextAction, keyof StreamingTextLabels> = {
	'copy-text': 'copyTextLabel',
	'retry': 'retryLabel',
	'like': 'likeLabel',
	'dislike': 'dislikeLabel',
};

/** Whether the user asks for reduced motion. Read at each use, so a change takes effect at once. */
function prefersReducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Whether text shows nothing: only white space and characters that render as nothing, such as a zero-width space. */
function isBlank(text: string): boolean {
	return /^[\s\p{Default_Ignorable_Code_Point}]*$/u.test(text);
}

function isLabelKey(key: string): key is keyof StreamingTextLabels {
	return labelKeys.includes(key);
}

function isAction(value: string | undefined): value is StreamingTextAction {
	return actions.some((action) => action === value);
}

/** The URL a source links to: `href` if it is an absolute http: or https: URL, else null. */
function linkHref(href: string): string | null {
	let url: URL;
	try {
		url = new URL(href);
	} catch {
		return null;
	}
	return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
}

/** The default sources label. */
function countSources(count: number): string {
	return count === 1 ? '1 source' : `${count} sources`;
}

/** A token as the element keeps it. */
interface Token {
	readonly text: string;
	readonly cite: boolean;
	readonly source: number;
}

/** Throws a TypeError unless `tokens` is an array of tokens. Returns copies. */
function parseTokens(tokens: unknown, method: string): Token[] {
	if (!Array.isArray(tokens)) {
		throw new TypeError(`${method}() expects an array of tokens.`);
	}
	const parsed: Token[] = [];
	for (let index = 0; index < tokens.length; index++) {
		const token: unknown = tokens[index];
		if (typeof token !== 'object' || token === null) {
			throw new TypeError(`${method}() expects token ${index} to be an object.`);
		}
		const { text, cite, source } = token as Record<string, unknown>;
		if (typeof text !== 'string') {
			throw new TypeError(`${method}() expects token ${index} to have a string text.`);
		}
		if (cite !== undefined && typeof cite !== 'boolean') {
			throw new TypeError(`${method}() expects the cite of token ${index} to be a boolean.`);
		}
		if (source !== undefined && !(typeof source === 'number' && Number.isInteger(source) && source >= 0)) {
			throw new TypeError(`${method}() expects the source of token ${index} to be a whole number of 0 or more.`);
		}
		parsed.push({ text, cite: cite === true, source: source ?? 0 });
	}
	return parsed;
}

/** Throws a TypeError unless `sources` is an array of sources. Returns copies. */
function parseSources(sources: unknown): StreamingSource[] {
	if (!Array.isArray(sources)) {
		throw new TypeError('setSources() expects an array of sources.');
	}
	const parsed: StreamingSource[] = [];
	for (let index = 0; index < sources.length; index++) {
		const source: unknown = sources[index];
		if (typeof source !== 'object' || source === null) {
			throw new TypeError(`setSources() expects source ${index} to be an object.`);
		}
		const { name, domain, href, image } = source as Record<string, unknown>;
		if (typeof name !== 'string' || typeof domain !== 'string' || typeof href !== 'string' || typeof image !== 'string') {
			throw new TypeError(`setSources() expects source ${index} to have a string name, domain, href and image.`);
		}
		parsed.push({ name, domain, href, image });
	}
	return parsed;
}

/** Throws a TypeError unless `texts` is an array of strings with no holes. Returns a copy. */
function parseFollowUps(texts: unknown): string[] {
	if (!Array.isArray(texts)) {
		throw new TypeError('setFollowUps() expects an array of strings.');
	}
	const parsed: string[] = [];
	for (let index = 0; index < texts.length; index++) {
		const text: unknown = texts[index];
		if (typeof text !== 'string') {
			throw new TypeError(`setFollowUps() expects an array of strings. Follow-up ${index} is ${index in texts ? typeof text : 'missing'}.`);
		}
		parsed.push(text);
	}
	return parsed;
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): Partial<StreamingTextLabels> {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: Partial<StreamingTextLabels> = {};
	for (const [key, value] of Object.entries(labels)) {
		if (!isLabelKey(key)) {
			throw new TypeError(`setLabels() does not know the label "${key}". Known labels: ${labelKeys.join(', ')}.`);
		}
		if (typeof value !== 'string') {
			throw new TypeError(`setLabels() expects a string for "${key}".`);
		}
		if (isBlank(value)) {
			// Each label names a control or a heading, so a blank one would leave it unnamed.
			throw new TypeError(`setLabels() expects "${key}" to have visible text.`);
		}
		parsed[key] = value;
	}
	return parsed;
}

/** A revealed text token. */
interface WordView {
	readonly cite: false;
	readonly node: HTMLSpanElement;
}

/** A revealed `cite` token: the chip of the source at index `source`. */
interface ChipView {
	readonly cite: true;
	readonly node: HTMLAnchorElement;
	readonly image: HTMLImageElement;
	readonly domain: HTMLElement;
	readonly source: number;
}

type TokenView = WordView | ChipView;

/** One source's nodes: its avatar in the toggle and its row in the list. */
interface SourceView {
	readonly avatar: HTMLImageElement;
	readonly row: HTMLAnchorElement;
	readonly image: HTMLImageElement;
	readonly name: HTMLElement;
	readonly domain: HTMLElement;
}

interface FollowUpView {
	readonly button: HTMLButtonElement;
	readonly text: HTMLElement;
}

/**
 * The URL an image may load: `url` as given if it resolves, against the
 * document, to an http: or https: URL or to an image data: URL. Else null.
 */
function imageSrc(url: string): string | null {
	let parsed: URL;
	try {
		parsed = new URL(url, document.baseURI);
	} catch {
		return null;
	}
	const { protocol, pathname } = parsed;
	return protocol === 'http:' || protocol === 'https:' || (protocol === 'data:' && pathname.toLowerCase().startsWith('image/')) ? url : null;
}

/** Sets an image's URL, or removes it for an empty or unsupported one. */
function setImage(image: HTMLImageElement, url: string): void {
	const src = url === '' ? null : imageSrc(url);
	if (src === null) {
		image.removeAttribute('src');
	} else if (image.getAttribute('src') !== src) {
		image.setAttribute('src', src);
	}
}

/** Writes `text` into `node` only when it differs, so a selection inside it survives an update that changes nothing. */
function setText(node: Node, text: string): void {
	if (node.textContent !== text) {
		node.textContent = text;
	}
}

/** Whether `control` is an anchor without an address: it has no role, so it cannot take a name. */
function isPlainAnchor(control: HTMLElement): boolean {
	return control instanceof HTMLAnchorElement && !control.hasAttribute('href');
}

/** Makes `link` a link to `href`, or text when `href` is not an http: or https: URL. */
function setLink(link: HTMLAnchorElement, href: string): void {
	const url = linkHref(href);
	if (url === null) {
		link.removeAttribute('href');
	} else if (link.getAttribute('href') !== url) {
		link.setAttribute('href', url);
	}
}

/**
 * Names a link or button by `fallback` when its own text shows nothing. A
 * source that is not a link shows the fallback as its text instead, through
 * `shownText()`.
 */
function nameBlank(control: HTMLElement, text: string, fallback: string): void {
	if (isBlank(text) && !isPlainAnchor(control)) {
		control.setAttribute('aria-label', fallback);
	} else {
		control.removeAttribute('aria-label');
	}
}

/** The text a source's anchor shows: `text`, or `fallback` when the anchor is not a link and `blank` shows nothing. */
function shownText(control: HTMLElement, text: string, blank: string, fallback: string): string {
	return isBlank(blank) && isPlainAnchor(control) ? fallback : text;
}

/**
 * A response that appears token by token, one every 55ms, with an inline chip
 * for each citation. While it streams, a caret follows the text. Once the
 * stream is finished, a row of actions, a sources toggle and the follow-ups
 * fade in and become usable.
 *
 * Host contract:
 * - `setContent(tokens)` replaces the text and reveals it from the first
 *   token. `appendTokens(tokens)` adds tokens to the end; the reveal continues
 *   where it was. Revealing keeps one token every 55ms, however fast tokens
 *   arrive. Before either is called the element shows nothing.
 * - The boolean attribute `streaming`, and the `streaming` property, say that
 *   more tokens may come. The stream is finished when `streaming` is absent and
 *   every token shows. Only then are the actions, the sources toggle and the
 *   follow-ups usable. Setting `streaming` again, or appending tokens, makes
 *   them unusable until the stream is finished again.
 * - `setSources(sources)`, `setFollowUps(texts)` and `setLabels(labels)`
 *   replace their data. `setLabels()` starts from the defaults, so a label
 *   left out reverts.
 * - Every method throws a TypeError for input of the wrong shape, and for a
 *   label that shows no text, and keeps the state it had. Each works before or
 *   after the element connects, once it is defined. No method fires an event.
 * - `stream-finished` fires each time the stream becomes finished: once after
 *   `setContent()`, and again if tokens are appended or `streaming` is set
 *   after that. It fires from a task of its own, never inside a call of the
 *   host's.
 * - `follow-up-selected` fires with `{ text, index }` when the user chooses a
 *   follow-up. `action-selected` fires with `{ action }`, one of `copy-text`,
 *   `retry`, `like` and `dislike`, when the user chooses an action. The
 *   element copies nothing itself. The toggle opens and closes the sources
 *   list and fires nothing.
 * - Event details are new objects, so a listener cannot change the element's
 *   state through them.
 *
 * Identity: tokens are addressed by their index in the stream. A revealed
 * token's node stays until `setContent()` starts a new stream. A chip shows
 * the source at its token's `source` index, whatever that source is now.
 * Sources are addressed by index, never by domain, which two sources may
 * share. Follow-ups are addressed by index, never by text, which may repeat.
 * A source or follow-up keeps its nodes while the list has one at its index.
 *
 * Focus: when an update removes, hides or disables the control that has focus,
 * focus moves to the text, which can take focus from script. The sources list
 * is unreachable while it is closed. Whether it is open survives every update.
 *
 * Reduced motion: every token given shows at once, and the stream finishes as
 * soon as `streaming` is absent.
 *
 * Detaching stops the reveal. Reconnecting continues it where it was.
 *
 * `addEventListener()` knows the detail type of every event.
 */
@customElement('bui-streaming-text')
export class BuiStreamingText extends BaseComponentElement {
	/** More tokens may still come. Reflects the `streaming` attribute. */
	@bindAttribute('streaming', { type: AttributeType.Boolean })
	accessor streaming = false;

	@bindTemplateElement('.stream')
	private stream: HTMLElement | null = null;

	@bindTemplateElement('.text')
	private text: HTMLElement | null = null;

	@bindTemplateElement('.caret')
	private caret: HTMLElement | null = null;

	@bindTemplateElement('.actions')
	private actionRow: HTMLElement | null = null;

	@bindTemplateElement('.sources-toggle')
	private toggle: HTMLButtonElement | null = null;

	@bindTemplateElement('.avatars')
	private avatars: HTMLElement | null = null;

	@bindTemplateElement('.sources-label')
	private sourcesLabel: HTMLElement | null = null;

	@bindTemplateElement('.sources')
	private sourcesFrame: HTMLElement | null = null;

	@bindTemplateElement('.source-list')
	private sourceList: HTMLElement | null = null;

	@bindTemplateElement('.follow-ups')
	private followUpSection: HTMLElement | null = null;

	@bindTemplateElement('.follow-ups-heading')
	private followUpHeading: HTMLElement | null = null;

	@bindTemplateElement('.follow-up-list')
	private followUpList: HTMLElement | null = null;

	@bindTemplateElement('.chip-template')
	private chipTemplate: HTMLTemplateElement | null = null;

	@bindTemplateElement('.avatar-template')
	private avatarTemplate: HTMLTemplateElement | null = null;

	@bindTemplateElement('.source-template')
	private sourceTemplate: HTMLTemplateElement | null = null;

	@bindTemplateElement('.follow-up-template')
	private followUpTemplate: HTMLTemplateElement | null = null;

	private tokens: Token[] = [];

	private sources: readonly StreamingSource[] = [];

	private followUps: readonly string[] = [];

	private labels: Readonly<Partial<StreamingTextLabels>> = {};

	/** Whether `setContent()` or `appendTokens()` has started a stream. Until then the element shows nothing. */
	private started = false;

	/** How many tokens show. */
	private revealed = 0;

	/** Whether the stream is finished, as the DOM shows it. */
	private finished = false;

	/** Whether the user opened the sources list. */
	private open = false;

	private tokenViews: TokenView[] = [];

	private sourceViews: SourceView[] = [];

	private followUpViews: FollowUpView[] = [];

	private timer: number | undefined;

	/** What the pending timer does: reveal the next token after 55ms, or finish the stream at once. */
	private timerDue: 'reveal' | 'finish' | null = null;

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	addEventListener<K extends keyof StreamingTextEventMap>(type: K, listener: (this: BuiStreamingText, event: StreamingTextEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BuiStreamingText, event: HTMLElementEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
	addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void {
		super.addEventListener(type, listener, options);
	}

	removeEventListener<K extends keyof StreamingTextEventMap>(type: K, listener: (this: BuiStreamingText, event: StreamingTextEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BuiStreamingText, event: HTMLElementEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void;
	removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void {
		super.removeEventListener(type, listener, options);
	}

	/** Replaces the text and reveals it from the first token. The element keeps a copy. */
	setContent(tokens: readonly StreamingToken[]): void {
		const parsed = parseTokens(tokens, 'setContent');
		// Every control but the text goes or becomes unusable, so focus on one moves first.
		this.keepFocus(() => true);
		this.cancelTimer();
		this.tokens = parsed;
		this.revealed = 0;
		this.started = true;
		this.finished = false;
		for (const view of this.tokenViews.splice(0)) {
			view.node.remove();
		}
		if (this.live) {
			this.updatePhase();
			this.schedule();
		}
	}

	/** Adds tokens to the end of the text. The reveal continues where it was. The element keeps a copy. */
	appendTokens(tokens: readonly StreamingToken[]): void {
		const parsed = parseTokens(tokens, 'appendTokens');
		if (parsed.length === 0) {
			return;
		}
		this.tokens.push(...parsed);
		this.started = true;
		this.unfinish();
		if (this.live) {
			this.updatePhase();
			this.schedule();
		}
	}

	/** Replaces the sources. The element keeps a copy. */
	setSources(sources: readonly StreamingSource[]): void {
		const parsed = parseSources(sources);
		this.keepFocus((focused) => this.losesLink(focused, parsed));
		this.sources = parsed;
		if (this.live) {
			this.reconcileSources();
			this.updateChips();
			this.updateSourcesLabel();
		}
	}

	/** Replaces the follow-ups. The element keeps a copy. */
	setFollowUps(texts: readonly string[]): void {
		const parsed = parseFollowUps(texts);
		this.keepFocus((focused) => this.followUpViews.findIndex(({ button }) => button === focused) >= parsed.length);
		this.followUps = parsed;
		if (this.live) {
			this.reconcileFollowUps();
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<StreamingTextLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateLabels();
		}
	}

	/** Runs on connection and whenever `streaming` changes while connected. */
	protected render(): void {
		if (!this.live) {
			this.live = true;
			this.reconcileTokens();
			this.reconcileSources();
			this.reconcileFollowUps();
			this.updateLabels();
		}
		if (this.streaming) {
			this.unfinish();
		}
		this.updatePhase();
		this.schedule();
	}

	protected onConnected(): void {
		this.actionRow?.addEventListener('click', this.onActionClick);
		this.followUpList?.addEventListener('click', this.onFollowUpClick);
	}

	protected onDisconnected(): void {
		this.live = false;
		this.cancelTimer();
		this.actionRow?.removeEventListener('click', this.onActionClick);
		this.followUpList?.removeEventListener('click', this.onFollowUpClick);
	}

	// User actions

	@bind
	private onActionClick(event: MouseEvent): void {
		const button = event.target instanceof Element ? event.target.closest('button') : null;
		if (!this.finished || !button) {
			return;
		}
		if (button === this.toggle) {
			this.open = !this.open;
			this.updatePhase();
			return;
		}
		const action = button.dataset.action;
		if (isAction(action)) {
			this.emitEvent('action-selected', { action } satisfies StreamingTextActionSelectedDetail);
		}
	}

	@bind
	private onFollowUpClick(event: MouseEvent): void {
		const button = event.target instanceof Element ? event.target.closest('.follow-up') : null;
		const index = this.followUpViews.findIndex((view) => view.button === button);
		if (this.finished && index >= 0) {
			this.emitEvent('follow-up-selected', { text: this.followUps[index], index } satisfies StreamingTextFollowUpSelectedDetail);
		}
	}

	// The reveal

	/**
	 * Starts what the stream needs next, unless a timer already will: the next
	 * token after 55ms, or the finish in a task of its own. Under reduced motion
	 * every token shows at once.
	 */
	private schedule(): void {
		if (!this.live || !this.started) {
			return;
		}
		const pending = this.revealed < this.tokens.length;
		if (this.timerDue === 'reveal' || (this.timerDue === 'finish' && !pending)) {
			return;
		}
		this.cancelTimer();
		if (pending && !prefersReducedMotion()) {
			this.startTimer('reveal', revealInterval);
			return;
		}
		if (pending) {
			this.revealTo(this.tokens.length);
		}
		if (this.canFinish()) {
			this.startTimer('finish', 0);
		}
	}

	@bind
	private onTimer(): void {
		this.timer = undefined;
		this.timerDue = null;
		if (this.revealed < this.tokens.length) {
			this.revealTo(prefersReducedMotion() ? this.tokens.length : this.revealed + 1);
			if (this.revealed < this.tokens.length) {
				this.startTimer('reveal', revealInterval);
				return;
			}
		}
		if (this.canFinish()) {
			// Settled before the event, so a listener sees a finished element.
			this.finished = true;
			this.updatePhase();
			this.emitEvent('stream-finished', null);
		}
	}

	private startTimer(due: 'reveal' | 'finish', delay: number): void {
		this.timerDue = due;
		this.timer = window.setTimeout(this.onTimer, delay);
	}

	private cancelTimer(): void {
		window.clearTimeout(this.timer);
		this.timer = undefined;
		this.timerDue = null;
	}

	private canFinish(): boolean {
		return this.started && !this.finished && !this.streaming && this.revealed === this.tokens.length;
	}

	/** The stream is no longer finished: the actions, sources and follow-ups become unusable. */
	private unfinish(): void {
		if (!this.finished) {
			return;
		}
		const regions = [this.actionRow, this.sourcesFrame, this.followUpSection];
		this.keepFocus((focused) => regions.some((region) => region?.contains(focused)));
		this.finished = false;
	}

	/** Shows tokens up to `count`, appending a node for each. */
	private revealTo(count: number): void {
		this.revealed = Math.min(count, this.tokens.length);
		this.reconcileTokens();
	}

	// Focus

	/**
	 * Moves focus to the text if the control that has it is about to go: one
	 * for which `losing` is true. It moves first, so focus never falls to the page.
	 */
	private keepFocus(losing: (focused: Element) => boolean): void {
		const focused = this.live ? this.contentRoot.activeElement : null;
		if (focused && focused !== this.text && losing(focused)) {
			this.text?.focus({ preventScroll: true });
		}
	}

	/** Whether `focused` is a source row or chip that stops being a link, or goes, with `next` as the sources. */
	private losesLink(focused: Element, next: readonly StreamingSource[]): boolean {
		const row = this.sourceViews.findIndex((view) => view.row === focused);
		const chip = this.tokenViews.find((view): view is ChipView => view.cite && view.node === focused);
		const source = row >= 0 ? next[row] : chip ? next[chip.source] : undefined;
		return (row >= 0 || chip !== undefined) && (source === undefined || linkHref(source.href) === null);
	}

	// DOM updates

	private updatePhase(): void {
		const { stream, finished, open } = this;
		if (stream) {
			stream.hidden = !this.started;
			stream.toggleAttribute('data-finished', finished);
			stream.toggleAttribute('data-open', open);
		}
		if (this.caret) {
			this.caret.hidden = finished;
		}
		if (this.actionRow) {
			this.actionRow.inert = !finished;
		}
		if (this.followUpSection) {
			this.followUpSection.inert = !finished;
		}
		if (this.sourcesFrame) {
			this.sourcesFrame.inert = !(finished && open);
		}
		this.toggle?.setAttribute('aria-expanded', String(open));
	}

	private updateLabels(): void {
		for (const action of actions) {
			this.actionRow?.querySelector(`[data-action="${action}"]`)?.setAttribute('aria-label', this.label(actionLabels[action]));
		}
		if (this.followUpHeading) {
			setText(this.followUpHeading, this.label('followUps'));
		}
		this.updateSourcesLabel();
		this.reconcileSources();
		this.updateChips();
		this.reconcileFollowUps();
	}

	private label(key: keyof StreamingTextLabels): string {
		return this.labels[key] ?? (key === 'sources' ? countSources(this.sources.length) : defaultStreamingTextLabels[key]);
	}

	private updateSourcesLabel(): void {
		if (this.sourcesLabel) {
			setText(this.sourcesLabel, this.label('sources'));
		}
	}

	private updateChips(): void {
		for (const view of this.tokenViews) {
			if (view.cite) {
				this.updateChip(view);
			}
		}
	}

	/** Shows the cited source in a chip, or hides the chip while that source is missing, as upstream renders nothing for one. */
	private updateChip(view: ChipView): void {
		const source = this.sources[view.source];
		view.node.hidden = source === undefined;
		if (source) {
			setLink(view.node, source.href);
			setImage(view.image, source.image);
			const fallback = this.label('blankSourceLabel');
			setText(view.domain, shownText(view.node, source.domain, source.domain, fallback));
			nameBlank(view.node, source.domain, fallback);
		}
	}

	// List nodes. Each list is matched by index, and only nodes past the new
	// end are removed: no list is ever cleared and filled again.

	/** Makes the token nodes match the revealed tokens. Nodes go only when `setContent()` starts over. */
	private reconcileTokens(): void {
		const { text, caret } = this;
		if (!text || !caret) {
			return;
		}
		for (const view of this.tokenViews.splice(this.revealed)) {
			view.node.remove();
		}
		while (this.tokenViews.length < this.revealed) {
			const token = this.tokens[this.tokenViews.length];
			const view = token.cite ? this.createChip(token.source) : this.createWord(token.text);
			if (view.cite) {
				this.updateChip(view);
			}
			text.insertBefore(view.node, caret);
			this.tokenViews.push(view);
		}
	}

	private reconcileSources(): void {
		const { avatars, sourceList } = this;
		if (!avatars || !sourceList) {
			return;
		}
		for (const view of this.sourceViews.splice(this.sources.length)) {
			view.avatar.remove();
			view.row.remove();
		}
		while (this.sourceViews.length < this.sources.length) {
			const view = this.createSource();
			avatars.append(view.avatar);
			sourceList.append(view.row);
			this.sourceViews.push(view);
		}
		this.sourceViews.forEach((view, index) => {
			const { name, domain, href, image } = this.sources[index];
			setImage(view.avatar, image);
			setImage(view.image, image);
			setLink(view.row, href);
			const fallback = this.label('blankSourceLabel');
			setText(view.name, shownText(view.row, name, name + domain, fallback));
			setText(view.domain, domain);
			nameBlank(view.row, name + domain, fallback);
		});
	}

	private reconcileFollowUps(): void {
		const { followUpList } = this;
		if (!followUpList) {
			return;
		}
		for (const view of this.followUpViews.splice(this.followUps.length)) {
			view.button.remove();
		}
		while (this.followUpViews.length < this.followUps.length) {
			const view = this.createFollowUp();
			view.button.style.animationDelay = `${this.followUpViews.length * followUpStagger}ms`;
			followUpList.append(view.button);
			this.followUpViews.push(view);
		}
		this.followUpViews.forEach((view, index) => {
			const text = this.followUps[index];
			setText(view.text, text);
			nameBlank(view.button, text, this.label('blankFollowUpLabel'));
		});
	}

	private createWord(text: string): WordView {
		const node = document.createElement('span');
		// Upstream's {token.text}{" "}: the word and a space as two text nodes.
		// Shaping stops where a text node ends, so one node would set the word's
		// last glyphs a fraction of a pixel apart from upstream's.
		node.append(text, ' ');
		return { cite: false, node };
	}

	private createChip(source: number): ChipView {
		const node = this.chipTemplate?.content.firstElementChild?.cloneNode(true);
		const image = node instanceof HTMLAnchorElement ? node.querySelector('img') : null;
		const domain = node instanceof HTMLAnchorElement ? node.querySelector<HTMLElement>('.chip-domain') : null;
		if (!(node instanceof HTMLAnchorElement) || !image || !domain) {
			throw new Error('<bui-streaming-text> is missing its chip template.');
		}
		return { cite: true, node, image, domain, source };
	}

	private createSource(): SourceView {
		const avatar = this.avatarTemplate?.content.firstElementChild?.cloneNode(true);
		const row = this.sourceTemplate?.content.firstElementChild?.cloneNode(true);
		const image = row instanceof HTMLAnchorElement ? row.querySelector('img') : null;
		const name = row instanceof HTMLAnchorElement ? row.querySelector<HTMLElement>('.source-name') : null;
		const domain = row instanceof HTMLAnchorElement ? row.querySelector<HTMLElement>('.source-domain') : null;
		if (!(avatar instanceof HTMLImageElement) || !(row instanceof HTMLAnchorElement) || !image || !name || !domain) {
			throw new Error('<bui-streaming-text> is missing its source templates.');
		}
		return { avatar, row, image, name, domain };
	}

	private createFollowUp(): FollowUpView {
		const button = this.followUpTemplate?.content.firstElementChild?.cloneNode(true);
		const text = button instanceof HTMLButtonElement ? button.querySelector<HTMLElement>('.follow-up-text') : null;
		if (!(button instanceof HTMLButtonElement) || !text) {
			throw new Error('<bui-streaming-text> is missing its follow-up template.');
		}
		return { button, text };
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-streaming-text': BuiStreamingText;
	}
}
