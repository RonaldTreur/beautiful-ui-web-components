// <bui-selection-actions>: a paragraph with one highlighted part, and a bar
// under that part to ask for an edit, watch the rewrite and keep or discard it.
// Ported from Beautiful UI at d89776f, components/primitives/SelectionActions.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0031-selection-actions.md.

import { BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { orderChildren } from '../../internal/keyed-list.js';
import { isBlank, setText } from '../../internal/text.js';
import template from './bui-selection-actions.html?raw';
import style from './bui-selection-actions.css?inline';

/** Where the edit stands. Only the host changes it. */
export type SelectionActionsStatus = 'idle' | 'thinking' | 'streaming' | 'result';

/** The paragraph, in three parts that are shown one after the other, as text. */
export interface SelectionActionsPassage {
	/** The text before the highlighted part. Empty when left out. */
	readonly before?: string;
	/** The highlighted part, which the bar attaches to. Without text there is no bar. */
	readonly selected: string;
	/** The text after the highlighted part. Empty when left out. */
	readonly after?: string;
}

export interface SelectionAction {
	/** Identifies the action. Not empty, and used once in both groups together. */
	readonly id: string;
	readonly label: string;
	/** What the bar says while the action runs, without the "…". The `editing` label when left out. */
	readonly busyLabel?: string;
}

export interface SelectionActionSet {
	/** The actions that always show. */
	readonly primary: readonly SelectionAction[];
	/** The actions that show once the person expands the bar. */
	readonly more: readonly SelectionAction[];
}

/** Every string the element owns. */
export interface SelectionActionsLabels {
	keep: string;
	discard: string;
	/** The field's placeholder and its name. */
	placeholder: string;
	/** The name of the button that repeats the last request. */
	retry: string;
	/** The name of the button that shows the extra actions. */
	showMore: string;
	/** The name of the same button while they show. */
	showFewer: string;
	/** The name of the button that sends the instruction. */
	send: string;
	/** What the bar says while it works on a typed instruction, or an action without a `busyLabel`. "…" follows it. */
	editing: string;
}

/** The labels an element starts with, which `setLabels()` overrides. */
export const defaultSelectionActionsLabels: Readonly<SelectionActionsLabels> = Object.freeze({
	keep: 'Keep',
	discard: 'Discard',
	placeholder: 'Describe edits',
	retry: 'Try again',
	showMore: 'Show more actions',
	showFewer: 'Show fewer actions',
	send: 'Send edit instruction',
	editing: 'Editing',
});

/**
 * Detail of `action-requested`. An action gives its `id`, a typed instruction
 * its trimmed text as `prompt`, and the other one is null. Both are null when
 * the person presses Try again and never made a request.
 */
export interface SelectionActionsRequestedDetail {
	id: string | null;
	prompt: string | null;
	/** Whether the person pressed Try again, which repeats the last request. */
	retry: boolean;
}

/** Detail of `rewrite-kept`: the whole rewrite. */
export interface SelectionActionsKeptDetail {
	text: string;
}

/** The events the element dispatches. Each bubbles, crosses shadow roots and cannot be canceled. */
export interface SelectionActionsEventMap {
	'action-requested': CustomEvent<SelectionActionsRequestedDetail>;
	'rewrite-kept': CustomEvent<SelectionActionsKeptDetail>;
	'rewrite-discarded': CustomEvent<null>;
}

/** The three sets of controls the bar can show. */
type Group = 'idle' | 'busy' | 'result';

// Upstream's timing. StreamText's defaults give the first three.
const charactersPerTick = 2;
const tickTime = 9;
/** How many of the last characters carry the soft edge. */
const tailLength = 6;
const appearDelay = 280;
const widthDuration = 320;
const widthEasing = 'cubic-bezier(0.23, 1, 0.32, 1)';
/** The space between the last highlighted line and the bar, in CSS pixels. */
const gap = 8;

const labelKeys = Object.keys(defaultSelectionActionsLabels);

function isLabelKey(key: string): key is keyof SelectionActionsLabels {
	return labelKeys.includes(key);
}

function isStatus(value: string): value is SelectionActionsStatus {
	return value === 'idle' || value === 'thinking' || value === 'streaming' || value === 'result';
}

/** Whether the person asks for reduced motion. Read at each use, so a change takes effect at once. */
function prefersReducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Throws a TypeError unless `passage` has the three texts, of which only `selected` is required. Returns a copy. */
function parsePassage(passage: unknown): Required<SelectionActionsPassage> {
	if (typeof passage !== 'object' || passage === null) {
		throw new TypeError('setPassage() expects an object.');
	}
	const { before = '', selected, after = '' } = passage as Record<string, unknown>;
	if (typeof before !== 'string' || typeof selected !== 'string' || typeof after !== 'string') {
		throw new TypeError('setPassage() expects a string for "selected", and for "before" and "after" if any.');
	}
	return { before, selected, after };
}

/** Throws a TypeError unless `actions` holds two lists of actions, with every `id` used once. Returns copies. */
function parseActions(actions: unknown): SelectionActionSet {
	if (typeof actions !== 'object' || actions === null) {
		throw new TypeError('setActions() expects an object.');
	}
	const { primary, more } = actions as Record<string, unknown>;
	const ids = new Set<string>();
	return { primary: parseActionList(primary, 'primary', ids), more: parseActionList(more, 'more', ids) };
}

function parseActionList(list: unknown, name: string, ids: Set<string>): SelectionAction[] {
	if (!Array.isArray(list)) {
		throw new TypeError(`setActions() expects "${name}" to be an array of actions.`);
	}
	const parsed: SelectionAction[] = [];
	for (let index = 0; index < list.length; index++) {
		const action: unknown = list[index];
		const at = `action ${index} of "${name}"`;
		if (typeof action !== 'object' || action === null) {
			throw new TypeError(`setActions() expects ${at} to be an object.`);
		}
		const { id, label, busyLabel } = action as Record<string, unknown>;
		if (typeof id !== 'string' || id === '' || ids.has(id)) {
			throw new TypeError(`setActions() expects the id of ${at} to be a string that is not empty and not used before.`);
		}
		if (typeof label !== 'string' || isBlank(label)) {
			throw new TypeError(`setActions() expects the label of ${at} to have visible text.`);
		}
		if (busyLabel !== undefined && (typeof busyLabel !== 'string' || isBlank(busyLabel))) {
			throw new TypeError(`setActions() expects the busyLabel of ${at} to have visible text, if any.`);
		}
		ids.add(id);
		parsed.push({ id, label, busyLabel });
	}
	return parsed;
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): Partial<SelectionActionsLabels> {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: Partial<SelectionActionsLabels> = {};
	for (const [key, value] of Object.entries(labels)) {
		if (!isLabelKey(key)) {
			throw new TypeError(`setLabels() does not know the label "${key}". Known labels: ${labelKeys.join(', ')}.`);
		}
		if (typeof value !== 'string' || isBlank(value)) {
			throw new TypeError(`setLabels() expects "${key}" to be a string with visible text.`);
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

/** The width a box is drawn with, as its own layout sees it: no transform around it counts. NaN when it is not drawn. */
function drawnWidth(element: Element): number {
	return parseFloat(getComputedStyle(element).width);
}

/** One action's nodes. */
interface ActionView {
	readonly button: HTMLButtonElement;
	readonly label: HTMLElement;
}

/**
 * A paragraph with one highlighted part, and a pill-shaped bar under that
 * part. The bar has a field for an instruction and a set of actions. It shows
 * progress while the host works, the rewrite streams into the highlighted
 * part, and the bar then asks to keep or discard it.
 *
 * The highlight is not the browser's text selection: the host says which part
 * is highlighted, and the passage cannot be selected.
 *
 * Host contract:
 * - `setPassage({ before, selected, after })` supplies the three texts. With
 *   an empty `selected` there is no bar.
 * - `setActions({ primary, more })` supplies the actions, `{ id, label,
 *   busyLabel? }` each. The `more` actions show once the person expands the
 *   bar, and without any there is no button to expand it. The host slots an
 *   action's icon as `action-icon-<id>`.
 * - The `status` attribute (`status`) is `idle`, `thinking`, `streaming` or
 *   `result`. Without it, or with any other value, it is `idle`. The element
 *   never changes it.
 *   - `idle` shows the selected text, the field and the actions.
 *   - `thinking` shows the selected text and the busy text.
 *   - `streaming` shows the rewrite in place of the selected text, revealed 2
 *     characters every 9ms, and the busy text. More text may come.
 *   - `result` says that the rewrite is complete. Once every character shows,
 *     the bar shows Keep, Discard and Try again.
 * - `setRewrite(text)` supplies the rewrite so far. The reveal goes on from
 *   the characters that show when the new text begins with them, and starts
 *   over otherwise. The rewrite is emptied when `status` becomes `idle` or
 *   `thinking`.
 * - `action-requested` fires with `{ id, prompt, retry }` when the person
 *   presses an action, sends the draft with Enter or the send button, or
 *   presses Try again. The extra actions collapse first. The draft stays.
 * - `rewrite-kept` fires with `{ text }` and `rewrite-discarded` with null.
 *   The draft is emptied and the extra actions collapse first. The passage and
 *   `status` stay as they are: a host that keeps the rewrite calls
 *   `setPassage()`, and both set `status` to `idle`.
 * - `setLabels(labels)` overrides labels, starting from the defaults, so a
 *   label left out reverts.
 * - Every method throws a TypeError for input of the wrong shape, an empty or
 *   repeated `id`, and a label that shows no text, and keeps the state it had.
 *   Each works before or after the element connects, once it is defined, and
 *   keeps copies. None fires an event, and neither does the attribute.
 *
 * Identity: actions are matched by `id`. An action whose `id` stays in its
 * group keeps its button, and one that changes group gets a new one. The
 * field, the other buttons and the text parts are built once. No update writes
 * to the field, so the draft and its caret survive every one.
 *
 * Focus: a control that does not show is inert. Focus that is in the bar stays
 * in it when `status` changes what the bar shows: it moves to the busy text,
 * to Keep, or back to the field. When `setActions()` takes the focused control
 * away it moves to the field, or to the expand button while that has taken the
 * field's place. A host that empties `selected` takes the whole bar away, and
 * the focus in it.
 *
 * Reduced motion: the bar appears and the rewrite shows at once.
 *
 * Detaching stops the reveal. Reconnecting continues it, and the bar appears
 * again as it did at first.
 *
 * `addEventListener()` knows the detail type of every event.
 */
@customElement('bui-selection-actions')
export class BuiSelectionActions extends BaseComponentElement<SelectionActionsEventMap> {
	/** Where the edit stands. Reflects the `status` attribute. */
	@bindAttribute<SelectionActionsStatus>('status')
	accessor status: SelectionActionsStatus = 'idle';

	@bindTemplateElement('.stage')
	private stage: HTMLElement | null = null;

	@bindTemplateElement('.before')
	private beforeText: HTMLElement | null = null;

	@bindTemplateElement('.highlight')
	private highlight: HTMLElement | null = null;

	@bindTemplateElement('.selected')
	private selectedText: HTMLElement | null = null;

	@bindTemplateElement('.rewrite')
	private rewriteText: HTMLElement | null = null;

	@bindTemplateElement('.settled')
	private settled: HTMLElement | null = null;

	@bindTemplateElement('.tail')
	private tail: HTMLElement | null = null;

	@bindTemplateElement('.caret')
	private caret: HTMLElement | null = null;

	@bindTemplateElement('.after')
	private afterText: HTMLElement | null = null;

	@bindTemplateElement('.anchor')
	private anchor: HTMLElement | null = null;

	@bindTemplateElement('.bar')
	private bar: HTMLElement | null = null;

	@bindTemplateElement('.content')
	private content: HTMLElement | null = null;

	@bindTemplateElement('.idle')
	private idleGroup: HTMLElement | null = null;

	@bindTemplateElement('.busy')
	private busyGroup: HTMLElement | null = null;

	@bindTemplateElement('.result')
	private resultGroup: HTMLElement | null = null;

	@bindTemplateElement('.busy-text')
	private busyText: HTMLElement | null = null;

	@bindTemplateElement('.busy-label')
	private busyLabel: HTMLElement | null = null;

	@bindTemplateElement('.keep')
	private keepButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.keep-label')
	private keepLabel: HTMLElement | null = null;

	@bindTemplateElement('.discard')
	private discardButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.discard-label')
	private discardLabel: HTMLElement | null = null;

	@bindTemplateElement('.retry')
	private retryButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.field-region')
	private fieldRegion: HTMLElement | null = null;

	@bindTemplateElement('.form')
	private form: HTMLFormElement | null = null;

	@bindTemplateElement('.field')
	private field: HTMLInputElement | null = null;

	@bindTemplateElement('.actions')
	private actionRegion: HTMLElement | null = null;

	@bindTemplateElement('.primary')
	private primaryList: HTMLElement | null = null;

	@bindTemplateElement('.more')
	private moreList: HTMLElement | null = null;

	@bindTemplateElement('.toggle')
	private toggle: HTMLButtonElement | null = null;

	@bindTemplateElement('.send-region')
	private sendRegion: HTMLElement | null = null;

	@bindTemplateElement('.send')
	private sendButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.action-template')
	private actionTemplate: HTMLTemplateElement | null = null;

	private passage: Required<SelectionActionsPassage> = { before: '', selected: '', after: '' };

	private actions: SelectionActionSet = { primary: [], more: [] };

	private labels: Readonly<Partial<SelectionActionsLabels>> = {};

	private readonly primaryViews = new Map<string, ActionView>();

	private readonly moreViews = new Map<string, ActionView>();

	/** The `status` in force: `idle` for an attribute that is absent or unknown. */
	private phase: SelectionActionsStatus = 'idle';

	private rewrite = '';

	/** How many characters of the rewrite show. */
	private revealed = 0;

	private expanded = false;

	/** What Try again repeats. */
	private lastRequest: { readonly id: string | null; readonly prompt: string | null } = { id: null, prompt: null };

	/** The controls the bar shows. */
	private group: Group = 'idle';

	/** Whether the bar's delay after connecting is over. */
	private appeared = false;

	/** Whether the bar has been placed under the highlighted part. */
	private placed = false;

	private appearTimer: number | undefined;

	private revealTimer: number | undefined;

	private frame: number | undefined;

	private widthAnimation: Animation | null = null;

	private readonly sizeObserver = new ResizeObserver(() => this.place());

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	/** Supplies the paragraph. The bar moves to the new place of the highlighted part. The element keeps a copy. */
	setPassage(passage: SelectionActionsPassage): void {
		this.passage = parsePassage(passage);
		if (this.live) {
			this.updatePassage();
		}
	}

	/** Supplies the actions. An action keeps its button while its `id` stays in its group. The element keeps a copy. */
	setActions(actions: SelectionActionSet): void {
		this.actions = parseActions(actions);
		if (this.live) {
			this.updateActions();
		}
	}

	/** Supplies the rewrite so far. It shows while `status` is `streaming` or `result`. */
	setRewrite(text: string): void {
		if (typeof text !== 'string') {
			throw new TypeError('setRewrite() expects a string.');
		}
		if (!text.startsWith(this.rewrite.slice(0, this.revealed))) {
			this.stopReveal();
			this.revealed = 0;
		}
		this.rewrite = text;
		if (this.live) {
			this.updateRewrite();
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<SelectionActionsLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateLabels();
		}
	}

	/** Follows `status` at once, also while detached, so a rewrite given after a change is never the one it empties. */
	attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void {
		if (name === 'status') {
			this.changePhase(newValue !== null && isStatus(newValue) ? newValue : 'idle');
		}
		super.attributeChangedCallback(name, oldValue, newValue);
	}

	/** Runs on connection and whenever `status` changes while connected. */
	protected render(): void {
		if (!this.live) {
			this.live = true;
			this.updatePassage();
			this.updateActions();
			this.updateLabels();
			this.updateDraft();
		}
		this.updateRewrite();
	}

	protected onConnected(): void {
		this.content?.addEventListener('click', this.onContentClick);
		this.form?.addEventListener('submit', this.onSubmit);
		this.field?.addEventListener('input', this.onFieldInput);
		if (this.stage) {
			this.sizeObserver.observe(this.stage);
		}
		if (prefersReducedMotion()) {
			this.onAppear();
		} else {
			this.appearTimer = window.setTimeout(this.onAppear, appearDelay);
		}
	}

	protected onDisconnected(): void {
		this.live = false;
		this.content?.removeEventListener('click', this.onContentClick);
		this.form?.removeEventListener('submit', this.onSubmit);
		this.field?.removeEventListener('input', this.onFieldInput);
		this.sizeObserver.disconnect();
		window.clearTimeout(this.appearTimer);
		this.stopReveal();
		this.cancelFrame();
		this.widthAnimation?.cancel();
		this.widthAnimation = null;
		this.appeared = false;
		this.placed = false;
		this.updateVisibility();
	}

	// User actions

	/** The pressed button is read from the event's path: an icon the host slots into it is no descendant of it. */
	@bind
	private onContentClick(event: MouseEvent): void {
		const button = event.composedPath().find((node) => node instanceof HTMLButtonElement);
		if (!button) {
			return;
		}
		if (button === this.toggle) {
			this.setExpanded(!this.expanded);
		} else if (button === this.sendButton) {
			this.sendDraft();
		} else if (button === this.retryButton) {
			this.request(this.lastRequest.id, this.lastRequest.prompt, true);
		} else if (button === this.keepButton) {
			this.reset();
			this.emitEvent('rewrite-kept', { text: this.rewrite } satisfies SelectionActionsKeptDetail);
		} else if (button === this.discardButton) {
			this.reset();
			this.emitEvent('rewrite-discarded', null);
		} else {
			for (const [id, view] of [...this.primaryViews, ...this.moreViews]) {
				if (view.button === button) {
					this.request(id, null, false);
					return;
				}
			}
		}
	}

	/** Enter in the field. The browser submits no form for an Enter that belongs to an input method. */
	@bind
	private onSubmit(event: SubmitEvent): void {
		event.preventDefault();
		this.sendDraft();
	}

	@bind
	private onFieldInput(): void {
		this.updateDraft();
	}

	private sendDraft(): void {
		const prompt = this.field?.value.trim() ?? '';
		if (prompt !== '') {
			this.request(null, prompt, false);
		}
	}

	private request(id: string | null, prompt: string | null, retry: boolean): void {
		this.lastRequest = { id, prompt };
		this.setExpanded(false);
		this.updateBusyLabel();
		this.emitEvent('action-requested', { id, prompt, retry } satisfies SelectionActionsRequestedDetail);
	}

	/** Upstream's `reset`, without the change of mode, which is the host's. */
	private reset(): void {
		this.setExpanded(false);
		if (this.field) {
			this.field.value = '';
		}
		this.updateDraft();
	}

	// The reveal

	private changePhase(phase: SelectionActionsStatus): void {
		if (phase === this.phase) {
			return;
		}
		this.phase = phase;
		if (!this.showsRewrite()) {
			this.stopReveal();
			this.rewrite = '';
			this.revealed = 0;
		}
	}

	private showsRewrite(): boolean {
		return this.phase === 'streaming' || this.phase === 'result';
	}

	/** Shows the rewrite as far as it is revealed, and reveals the rest: over time, or at once with reduced motion. */
	private updateRewrite(): void {
		if (this.showsRewrite() && this.revealed < this.rewrite.length) {
			if (prefersReducedMotion()) {
				this.stopReveal();
				this.revealed = this.rewrite.length;
			} else {
				this.revealTimer ??= window.setInterval(this.onTick, tickTime);
			}
		} else {
			this.stopReveal();
		}
		this.updateHighlight();
		this.updateGroup();
		this.place();
	}

	@bind
	private onTick(): void {
		this.revealed = Math.min(this.revealed + charactersPerTick, this.rewrite.length);
		this.updateRewrite();
	}

	private stopReveal(): void {
		window.clearInterval(this.revealTimer);
		this.revealTimer = undefined;
	}

	// The bar's place

	/**
	 * Places the bar in the next frame, so several changes measure once. With
	 * reduced motion nothing waits for a frame.
	 */
	private place(): void {
		if (prefersReducedMotion()) {
			this.cancelFrame();
			this.onPlace();
		} else {
			this.frame ??= window.requestAnimationFrame(this.onPlace);
		}
	}

	private cancelFrame(): void {
		if (this.frame !== undefined) {
			window.cancelAnimationFrame(this.frame);
			this.frame = undefined;
		}
	}

	/** Centers the bar on the highlighted part and puts it under that part's last line. */
	@bind
	private onPlace(): void {
		this.frame = undefined;
		const { stage, highlight, anchor } = this;
		const lastLine = [...highlight?.getClientRects() ?? []].at(-1);
		if (!stage || !highlight || !anchor || !lastLine || this.passage.selected === '') {
			return;
		}
		const bounds = highlight.getBoundingClientRect();
		const box = stage.getBoundingClientRect();
		// Rectangles are in viewport pixels and the transform is in the element's
		// own, which differ inside a scaled ancestor. A computed length has three
		// decimals, so each scale is rounded to keep it at 1 without one.
		const { width, height } = getComputedStyle(stage);
		const scaleX = Math.round((box.width / parseFloat(width)) * 1000) / 1000 || 1;
		const scaleY = Math.round((box.height / parseFloat(height)) * 1000) / 1000 || 1;
		const x = Math.round((bounds.left - box.left + bounds.width / 2) / scaleX);
		const y = Math.round((lastLine.bottom - box.top) / scaleY + gap);
		anchor.style.transform = `translate3d(${x}px, ${y}px, 0) translateX(-50%)`;
		this.placed = true;
		this.updateVisibility();
	}

	@bind
	private onAppear(): void {
		this.appeared = true;
		this.updateVisibility();
	}

	/** The bar shows, and can be reached, once it has been placed and its delay is over. */
	private updateVisibility(): void {
		const visible = this.appeared && this.placed;
		if (this.anchor) {
			this.anchor.inert = !visible;
			this.anchor.toggleAttribute('data-visible', visible);
		}
	}

	// DOM updates

	private updatePassage(): void {
		const { before, selected, after } = this.passage;
		if (this.beforeText && this.selectedText && this.afterText) {
			setText(this.beforeText, before);
			setText(this.selectedText, selected);
			setText(this.afterText, after);
		}
		if (this.anchor) {
			this.anchor.hidden = selected === '';
		}
		if (selected === '') {
			this.placed = false;
			this.updateVisibility();
		}
		this.place();
	}

	private updateHighlight(): void {
		const { selectedText, rewriteText, settled, tail, caret } = this;
		if (!selectedText || !rewriteText || !settled || !tail || !caret) {
			return;
		}
		const shown = this.rewrite.slice(0, this.revealed);
		const revealing = this.revealed < this.rewrite.length;
		const split = revealing ? Math.max(0, shown.length - tailLength) : shown.length;
		selectedText.hidden = this.showsRewrite();
		rewriteText.hidden = !selectedText.hidden;
		setText(settled, shown.slice(0, split));
		setText(tail, shown.slice(split));
		tail.hidden = split === shown.length;
		// Solid while text is being revealed, blinking while more may come, gone with the result.
		caret.toggleAttribute('data-waiting', !revealing);
		caret.hidden = this.phase === 'result' && !revealing;
	}

	/** Shows the controls that go with `status`. The result shows only once every character does. */
	private updateGroup(): void {
		this.busyText?.toggleAttribute('data-shimmer', this.phase === 'thinking');
		if (this.phase === 'idle') {
			this.showGroup('idle');
		} else {
			this.showGroup(this.phase === 'result' && this.revealed === this.rewrite.length ? 'result' : 'busy');
		}
	}

	private showGroup(group: Group): void {
		if (group === this.group) {
			return;
		}
		const nodes = { idle: this.idleGroup, busy: this.busyGroup, result: this.resultGroup };
		const [leaving, entering] = [nodes[this.group], nodes[group]];
		if (!leaving || !entering) {
			return;
		}
		const width = this.barWidth();
		this.group = group;
		entering.hidden = false;
		// Focus moves before its control goes, so it never falls to the page.
		if (leaving.contains(this.contentRoot.activeElement)) {
			if (group === 'idle') {
				// The field cannot take focus while the bar is expanded.
				this.setExpanded(false);
			}
			const target = { idle: this.field, busy: this.busyText, result: this.keepButton }[group];
			target?.focus({ preventScroll: true });
		}
		leaving.hidden = true;
		this.animateWidth(width);
	}

	/** The width the bar is drawn with, or would be if nothing cut it off. NaN while it is not drawn. */
	private barWidth(): number {
		const { bar, content } = this;
		if (!bar || !content) {
			return NaN;
		}
		if (this.widthAnimation?.playState === 'running') {
			return drawnWidth(bar);
		}
		const { paddingLeft, paddingRight } = getComputedStyle(bar);
		return Math.ceil(drawnWidth(content)) + parseFloat(paddingLeft) + parseFloat(paddingRight);
	}

	/** Eases the bar from the width it had to the one its new controls take. A bar that has not appeared takes it at once. */
	private animateWidth(from: number): void {
		this.widthAnimation?.cancel();
		this.widthAnimation = null;
		const to = this.barWidth();
		if (this.appeared && Math.abs(to - from) > 1 && !prefersReducedMotion()) {
			this.widthAnimation = this.bar?.animate([{ width: `${from}px` }, { width: `${to}px` }], { duration: widthDuration, easing: widthEasing }) ?? null;
		}
	}

	/** Where focus goes when `setActions()` takes the control that had it. The field cannot take it while the bar is expanded. */
	private restingControl(): HTMLElement | null {
		return this.expanded ? this.toggle : this.field;
	}

	private setExpanded(expanded: boolean): void {
		if (expanded !== this.expanded) {
			this.expanded = expanded;
			if (this.moreList?.contains(this.contentRoot.activeElement)) {
				this.toggle?.focus({ preventScroll: true });
			}
			this.updateExpansion();
		}
	}

	private updateExpansion(): void {
		const { bar, fieldRegion, moreList, toggle, expanded } = this;
		if (bar && fieldRegion && moreList && toggle) {
			bar.toggleAttribute('data-expanded', expanded);
			fieldRegion.inert = expanded;
			moreList.inert = !expanded;
			setAttribute(toggle, 'aria-expanded', String(expanded));
			setAttribute(toggle, 'aria-label', this.label(expanded ? 'showFewer' : 'showMore'));
		}
	}

	/** A draft takes the place of the actions, in a bar that keeps the width it had when typing began. */
	private updateDraft(): void {
		const { bar, field, actionRegion, sendRegion } = this;
		if (!bar || !field || !actionRegion || !sendRegion) {
			return;
		}
		const drafted = field.value.trim() !== '';
		if (drafted && !bar.hasAttribute('data-drafted')) {
			const width = drawnWidth(bar);
			if (width > 0) {
				bar.style.setProperty('--bui-drafted-width', `${Math.ceil(width)}px`);
			}
		}
		bar.toggleAttribute('data-drafted', drafted);
		actionRegion.inert = drafted;
		sendRegion.inert = !drafted;
	}

	private updateActions(): void {
		const { primary, more } = this.actions;
		if (more.length === 0) {
			this.expanded = false;
		}
		const focused = this.contentRoot.activeElement;
		// The field can take focus before a button that has it goes.
		this.updateExpansion();
		const lost = (views: Map<string, ActionView>, actions: readonly SelectionAction[]) =>
			[...views].some(([id, { button }]) => button === focused && !actions.some((action) => action.id === id));
		if (focused && ((focused === this.toggle && more.length === 0) || lost(this.primaryViews, primary) || lost(this.moreViews, more))) {
			this.restingControl()?.focus({ preventScroll: true });
		}
		this.reconcile(this.primaryList, this.primaryViews, primary);
		this.reconcile(this.moreList, this.moreViews, more);
		if (this.actionRegion) {
			this.actionRegion.hidden = primary.length + more.length === 0;
			this.actionRegion.toggleAttribute('data-more', more.length > 0);
		}
		this.updateBusyLabel();
	}

	/** Makes the buttons of one group match its actions. A button stays while its action's id does. */
	private reconcile(list: HTMLElement | null, views: Map<string, ActionView>, actions: readonly SelectionAction[]): void {
		if (!list) {
			return;
		}
		for (const [id, view] of views) {
			if (!actions.some((action) => action.id === id)) {
				view.button.remove();
				views.delete(id);
			}
		}
		const buttons = actions.map(({ id, label }) => {
			const view = views.get(id) ?? this.createAction(id);
			views.set(id, view);
			setText(view.label, label);
			return view.button;
		});
		orderChildren(list, buttons, null, this.contentRoot.activeElement);
	}

	private createAction(id: string): ActionView {
		const button = this.actionTemplate?.content.firstElementChild?.cloneNode(true);
		const slot = button instanceof HTMLButtonElement ? button.querySelector('slot') : null;
		const label = button instanceof HTMLButtonElement ? button.querySelector<HTMLElement>('.action-label') : null;
		if (!(button instanceof HTMLButtonElement) || !slot || !label) {
			throw new Error('<bui-selection-actions> is missing its action template.');
		}
		slot.name = `action-icon-${id}`;
		return { button, label };
	}

	private label(key: keyof SelectionActionsLabels): string {
		return this.labels[key] ?? defaultSelectionActionsLabels[key];
	}

	private updateLabels(): void {
		if (this.keepLabel && this.discardLabel) {
			setText(this.keepLabel, this.label('keep'));
			setText(this.discardLabel, this.label('discard'));
		}
		if (this.field) {
			setAttribute(this.field, 'placeholder', this.label('placeholder'));
			setAttribute(this.field, 'aria-label', this.label('placeholder'));
		}
		if (this.retryButton && this.sendButton) {
			setAttribute(this.retryButton, 'aria-label', this.label('retry'));
			setAttribute(this.sendButton, 'aria-label', this.label('send'));
		}
		this.updateExpansion();
		this.updateBusyLabel();
	}

	private updateBusyLabel(): void {
		if (this.busyLabel) {
			const { id } = this.lastRequest;
			const action = [...this.actions.primary, ...this.actions.more].find((candidate) => candidate.id === id);
			setText(this.busyLabel, action?.busyLabel ?? this.label('editing'));
		}
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-selection-actions': BuiSelectionActions;
	}
}
