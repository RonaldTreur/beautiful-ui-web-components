// <bui-thinking-state>: an expandable trace of what an agent is doing, in four
// variants, that settles into one summary line.
// Ported from Beautiful UI at d89776f, components/primitives/ThinkingState.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0011-thinking-state.md.

import { AttributeType, BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { linkHref, setLink } from '../../internal/link.js';
import { isBlank, setText } from '../../internal/text.js';
import template from './bui-thinking-state.html?raw';
import style from './bui-thinking-state.css?inline';

/** What the trace shows: a list of steps, prose reasoning, a web search or a tool trace. */
export type ThinkingVariant = 'steps' | 'reasoning' | 'search' | 'coding';

/** One row of the trace, in upstream's shape. */
export interface ThinkingRow {
	primary: string;
	/** Shown after `primary`, in the subtle size. Left out or empty, it is not shown. */
	secondary?: string;
	/** Sets `secondary` in the monospace face. */
	mono?: boolean;
	/** Lines added, shown as "+74". A whole number of 0 or more. */
	add?: number;
	/** Lines removed, shown as "−41". A whole number of 0 or more. */
	del?: number;
	/** `search` variant only. Only an absolute `http:` or `https:` URL becomes a link. Any other value shows the row as text. */
	href?: string;
}

/** Every visible string and accessible name the element owns. */
export interface ThinkingStateLabels {
	/** The header while `working` is set. */
	active: string;
	/** The header while `working` is absent. */
	done: string;
	/** `search` variant only: the line below the rows, such as "+7 more". Left out, the line is not shown. */
	more: string;
	/** The name of a row whose text shows nothing. */
	blankRowLabel: string;
}

/** The defaults. `more` has none: left out, its line is not shown. */
export const defaultThinkingStateLabels: Readonly<Omit<ThinkingStateLabels, 'more'>> = Object.freeze({
	active: 'Thinking',
	done: 'Finished thinking',
	blankRowLabel: 'Untitled entry',
});

/** Detail of `row-toggled`: the row's index, and whether it is pressed now. */
export interface ThinkingStateRowToggledDetail {
	index: number;
	pressed: boolean;
}

/** The events the element dispatches. Both bubble, cross shadow roots and cannot be canceled. */
export interface ThinkingStateEventMap {
	'settled': CustomEvent<null>;
	'row-toggled': CustomEvent<ThinkingStateRowToggledDetail>;
}

const variants: readonly ThinkingVariant[] = ['steps', 'reasoning', 'search', 'coding'];

/** The trace closes this long after it settles, as upstream's fourth stage lasts. */
const closeDelay = 2600;

/** Each row's entrance starts 120ms after that of the row above it, as upstream's does. */
const rowStagger = 120;

/** Upstream gives its source dots three tones in turn. */
const toneCount = 3;

const labelKeys = ['more', ...Object.keys(defaultThinkingStateLabels)];

function isLabelKey(key: string): key is keyof ThinkingStateLabels {
	return labelKeys.includes(key);
}

function isCount(value: unknown): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/** Throws a TypeError unless `rows` is an array of rows with no holes. Returns copies. */
function parseRows(rows: unknown): ThinkingRow[] {
	if (!Array.isArray(rows)) {
		throw new TypeError('setRows() expects an array of rows.');
	}
	const parsed: ThinkingRow[] = [];
	for (let index = 0; index < rows.length; index++) {
		const row: unknown = rows[index];
		if (typeof row !== 'object' || row === null) {
			throw new TypeError(`setRows() expects row ${index} to be an object.`);
		}
		const { primary, secondary, mono, add, del, href } = row as Record<string, unknown>;
		if (typeof primary !== 'string') {
			throw new TypeError(`setRows() expects row ${index} to have a string primary.`);
		}
		if ((secondary !== undefined && typeof secondary !== 'string') || (href !== undefined && typeof href !== 'string')) {
			throw new TypeError(`setRows() expects the secondary and href of row ${index} to be strings.`);
		}
		if (mono !== undefined && typeof mono !== 'boolean') {
			throw new TypeError(`setRows() expects the mono of row ${index} to be a boolean.`);
		}
		if ((add !== undefined && !isCount(add)) || (del !== undefined && !isCount(del))) {
			throw new TypeError(`setRows() expects the add and del of row ${index} to be whole numbers of 0 or more.`);
		}
		parsed.push({ primary, secondary, mono, add, del, href });
	}
	return parsed;
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): Partial<ThinkingStateLabels> {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: Partial<ThinkingStateLabels> = {};
	for (const [key, value] of Object.entries(labels)) {
		if (!isLabelKey(key)) {
			throw new TypeError(`setLabels() does not know the label "${key}". Known labels: ${labelKeys.join(', ')}.`);
		}
		if (typeof value !== 'string') {
			throw new TypeError(`setLabels() expects a string for "${key}".`);
		}
		if (isBlank(value)) {
			// The header's labels name a control, so a blank one would leave it unnamed.
			throw new TypeError(`setLabels() expects "${key}" to have visible text.`);
		}
		parsed[key] = value;
	}
	return parsed;
}

/** One row's nodes. The row is a link in the `search` variant, a button in `coding` and a plain box otherwise. */
interface RowView {
	readonly node: HTMLElement;
	readonly dot: HTMLElement;
	readonly primary: HTMLElement;
	readonly secondary: HTMLElement;
	readonly counts: HTMLElement;
	readonly added: HTMLElement;
	readonly removed: HTMLElement;
}

const rowTags: Record<ThinkingVariant, 'div' | 'a' | 'button'> = {
	steps: 'div',
	reasoning: 'div',
	search: 'a',
	coding: 'button',
};

/**
 * An expandable trace of what an agent is doing. The header shows one line,
 * the active label while the trace runs and the done label after, and opens
 * and closes the rows below it.
 *
 * Host contract:
 * - The `variant` attribute and property: `steps`, `reasoning`, `search` or
 *   `coding`. Left out, or any other value, it is `steps`. Rows are plain in
 *   `steps` and `reasoning`, links in `search` and toggle buttons in `coding`.
 * - The boolean `working` attribute and property: the trace is still running.
 *   While it is set the header shows the active label with the shimmer, and in
 *   `steps` the last row shows a spinner. Removing it shows the done label and
 *   fires `settled`, once for each time the trace stops working.
 * - `setRows(rows)` replaces the rows. `setLabels(labels)` overrides labels,
 *   starting from the defaults, so a label left out reverts. Both throw a
 *   TypeError for input of the wrong shape, and for a label that shows no
 *   text, and keep the state they had. Both work before or after the element
 *   connects, once it is defined. Neither fires an event.
 * - The `query` attribute and property: the query line of the `search` variant.
 * - The `icon` slot replaces the sparkle in the header.
 * - `settled` has no detail. It fires inside the change that removes
 *   `working`, after the header shows the done label. When `working` is removed
 *   while the element is detached, it fires as the element connects again.
 * - `row-toggled` fires with `{ index, pressed }` when the user presses a row
 *   of the `coding` variant. One row is pressed at a time: pressing another
 *   row releases the first, and reports the new row only. The detail is a new
 *   object, so a listener cannot change the element's state through it.
 *
 * Expansion: the trace is open while `working` is set, stays open for 2600ms
 * after it settles and then closes. A trace that never worked is closed. A
 * press on the header opens or closes it, and from then on only the header
 * does. The rows cannot be reached while the trace is closed.
 *
 * Identity: rows are addressed by their index, never by their text, which may
 * repeat. A row keeps its node while the list has a row at its index: a longer
 * list adds nodes at the end, and only those animate in. The pressed row is
 * remembered by index too. Changing `variant` releases the pressed row. The
 * rows keep their nodes when both variants have the same kind of row, as
 * `steps` and `reasoning` do. Otherwise each row's element is replaced in its
 * place by one of the new kind, which takes over the row's content nodes and
 * has no entrance, and a row that had focus takes it back if its new kind can.
 *
 * Focus: when an update closes the trace, removes the row that has focus or
 * leaves it unable to take focus, focus moves to the header.
 *
 * Reduced motion: the rows appear without their stagger. The 2600ms before the
 * trace closes is time to read, not motion, and stays.
 *
 * Detaching stops the timer that closes the trace. Reconnecting starts it
 * again from 2600ms.
 *
 * `addEventListener()` knows the detail type of every event.
 */
@customElement('bui-thinking-state')
export class BuiThinkingState extends BaseComponentElement {
	/** Which kind of trace to show. Reflects the `variant` attribute. */
	@bindAttribute<ThinkingVariant>('variant')
	accessor variant: ThinkingVariant = 'steps';

	/** The trace is still running. Reflects the `working` attribute. */
	@bindAttribute('working', { type: AttributeType.Boolean })
	accessor working = false;

	/** The query line of the `search` variant. Reflects the `query` attribute. */
	@bindAttribute('query')
	accessor query = '';

	@bindTemplateElement('.thinking')
	private root: HTMLElement | null = null;

	@bindTemplateElement('.header')
	private header: HTMLButtonElement | null = null;

	@bindTemplateElement('.icon')
	private icon: HTMLElement | null = null;

	@bindTemplateElement('slot[name="icon"]')
	private iconSlot: HTMLSlotElement | null = null;

	@bindTemplateElement('.label')
	private headerLabel: HTMLElement | null = null;

	@bindTemplateElement('.trace')
	private trace: HTMLElement | null = null;

	@bindTemplateElement('.line')
	private line: HTMLElement | null = null;

	@bindTemplateElement('.rows')
	private rowList: HTMLElement | null = null;

	@bindTemplateElement('.query')
	private queryRow: HTMLElement | null = null;

	@bindTemplateElement('.query-text')
	private queryText: HTMLElement | null = null;

	@bindTemplateElement('.more')
	private more: HTMLElement | null = null;

	@bindTemplateElement('.row-template')
	private rowTemplate: HTMLTemplateElement | null = null;

	private rows: readonly ThinkingRow[] = [];

	private labels: Readonly<Partial<ThinkingStateLabels>> = {};

	/** The user's choice from the header: open, closed, or none yet. Once made, it stays. */
	private chosen: boolean | null = null;

	/** Whether the trace is open when the user has not chosen: while working, and for 2600ms after. */
	private held = false;

	/** Whether the trace settled and has yet to close by itself. */
	private closing = false;

	/** Whether the trace worked when it was last shown. */
	private wasWorking = false;

	/** Whether the trace stopped working since it connected or last worked: its done label fades in. */
	private settled = false;

	/** The index of the pressed row of the `coding` variant. */
	private pressed: number | null = null;

	private rowViews: RowView[] = [];

	/** The variant the row nodes were built for. */
	private builtFor: ThinkingVariant | null = null;

	private timer: number | undefined;

	private observer: ResizeObserver | null = null;

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	addEventListener<K extends keyof ThinkingStateEventMap>(type: K, listener: (this: BuiThinkingState, event: ThinkingStateEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BuiThinkingState, event: HTMLElementEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
	addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void {
		super.addEventListener(type, listener, options);
	}

	removeEventListener<K extends keyof ThinkingStateEventMap>(type: K, listener: (this: BuiThinkingState, event: ThinkingStateEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BuiThinkingState, event: HTMLElementEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void;
	removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void {
		super.removeEventListener(type, listener, options);
	}

	/** Replaces the rows. A row keeps its node while the list has a row at its index. The element keeps a copy. */
	setRows(rows: readonly ThinkingRow[]): void {
		const parsed = parseRows(rows);
		this.keepFocus((focused) => this.losesRow(focused, parsed));
		this.rows = parsed;
		if (this.pressed !== null && this.pressed >= parsed.length) {
			this.pressed = null;
		}
		if (this.live) {
			this.reconcileRows();
			this.updateLine();
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<ThinkingStateLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateLabels();
			this.updateLine();
		}
	}

	/** Runs on connection and whenever `variant`, `working` or `query` changes while connected. */
	protected render(): void {
		this.live = true;
		const working = this.working;
		const stopped = this.wasWorking && !working;
		this.wasWorking = working;
		if (working) {
			this.held = true;
			this.closing = false;
			this.settled = false;
			this.cancelTimer();
		} else if (stopped) {
			this.closing = true;
			this.settled = true;
		}
		this.reconcileRows();
		this.updateLabels();
		this.updateQuery();
		this.updateIcon();
		this.updatePhase();
		this.updateLine();
		if (this.closing && this.timer === undefined) {
			this.timer = window.setTimeout(this.onCloseDue, closeDelay);
		}
		if (stopped) {
			// Last, so a listener sees a settled element.
			this.emitEvent('settled', null);
		}
	}

	protected onConnected(): void {
		this.header?.addEventListener('click', this.onHeaderClick);
		this.rowList?.addEventListener('click', this.onRowClick);
		if (this.rowList) {
			this.observer = new ResizeObserver(this.updateLine);
			this.observer.observe(this.rowList);
		}
	}

	protected onDisconnected(): void {
		this.live = false;
		this.cancelTimer();
		this.observer?.disconnect();
		this.observer = null;
		this.header?.removeEventListener('click', this.onHeaderClick);
		this.rowList?.removeEventListener('click', this.onRowClick);
	}

	protected onSlotChange = (): void => {
		this.updateIcon();
	};

	// User actions

	@bind
	private onHeaderClick(): void {
		this.chosen = !this.expanded;
		this.updatePhase();
	}

	@bind
	private onRowClick(event: MouseEvent): void {
		const button = event.target instanceof Element ? event.target.closest('button') : null;
		const index = this.rowViews.findIndex((view) => view.node === button);
		if (index < 0) {
			return;
		}
		const pressed = this.pressed !== index;
		const released = this.pressed;
		this.pressed = pressed ? index : null;
		if (released !== null) {
			this.updatePressed(released);
		}
		this.updatePressed(index);
		this.emitEvent('row-toggled', { index, pressed } satisfies ThinkingStateRowToggledDetail);
	}

	// Expansion

	private get expanded(): boolean {
		return this.chosen ?? this.held;
	}

	/** 2600ms after the trace settled: it closes, unless the user chose otherwise. */
	@bind
	private onCloseDue(): void {
		this.timer = undefined;
		this.closing = false;
		this.held = false;
		this.updatePhase();
	}

	private cancelTimer(): void {
		window.clearTimeout(this.timer);
		this.timer = undefined;
	}

	// Focus

	/**
	 * Moves focus to the header if the row that has it is about to go: one for
	 * which `losing` is true. It moves first, so focus never falls to the page.
	 */
	private keepFocus(losing: (focused: Element) => boolean): void {
		const focused = this.live ? this.contentRoot.activeElement : null;
		if (focused && focused !== this.header && losing(focused)) {
			this.header?.focus({ preventScroll: true });
		}
	}

	/** Whether `focused` is a row that goes, or stops being a link, with `next` as the rows. */
	private losesRow(focused: Element, next: readonly ThinkingRow[]): boolean {
		const index = this.rowViews.findIndex((view) => view.node === focused);
		return index >= 0 && (index >= next.length || (this.builtFor === 'search' && linkHref(next[index].href ?? '') === null));
	}

	// DOM updates

	/** The variant to show: the `variant` attribute if it names one, else `steps`. */
	private shownVariant(): ThinkingVariant {
		const value: string = this.variant;
		return variants.find((variant) => variant === value) ?? 'steps';
	}

	private updatePhase(): void {
		const { root, trace, header, expanded } = this;
		if (root) {
			root.dataset.variant = this.shownVariant();
			root.toggleAttribute('data-working', this.working);
			root.toggleAttribute('data-settled', this.settled);
			root.toggleAttribute('data-expanded', expanded);
		}
		if (trace) {
			if (!expanded) {
				this.keepFocus((focused) => trace.contains(focused));
			}
			trace.inert = !expanded;
		}
		header?.setAttribute('aria-expanded', String(expanded));
	}

	private label(key: Exclude<keyof ThinkingStateLabels, 'more'>): string {
		return this.labels[key] ?? defaultThinkingStateLabels[key];
	}

	private updateLabels(): void {
		const { more } = this;
		const text = this.shownVariant() === 'search' ? this.labels.more : undefined;
		if (more) {
			more.hidden = text === undefined;
			setText(more, text ?? '');
		}
		if (this.headerLabel) {
			setText(this.headerLabel, this.label(this.working ? 'active' : 'done'));
		}
		this.rowViews.forEach((view, index) => this.nameRow(view, this.rows[index]));
	}

	private updateQuery(): void {
		const query = this.query;
		const shown = this.shownVariant() === 'search' && !isBlank(query);
		if (this.queryRow) {
			this.queryRow.hidden = !shown;
		}
		if (this.queryText) {
			setText(this.queryText, shown ? query : '');
		}
	}

	/** Marks the icon as the host's own while something is in the `icon` slot. */
	private updateIcon(): void {
		this.icon?.toggleAttribute('data-custom', (this.iconSlot?.assignedNodes().length ?? 0) > 0);
	}

	/**
	 * The line beside the rows is 2px shorter than they are tall, as upstream
	 * measures it. It follows each change of the rows in the same step, and the
	 * observer follows what changes their height from outside, such as a
	 * narrower container.
	 */
	@bind
	private updateLine(): void {
		const height = this.rowList?.offsetHeight ?? 0;
		if (this.line) {
			this.line.style.height = height ? `${height - 2}px` : '0';
		}
	}

	private updatePressed(index: number): void {
		this.rowViews[index]?.node.setAttribute('aria-pressed', String(this.pressed === index));
	}

	// Row nodes. Rows are matched by index, and only nodes past the new end are
	// removed: the list is never cleared and filled again. A variant whose rows
	// are another kind of element changes each row's element in its place.

	private reconcileRows(): void {
		const { rowList, more } = this;
		if (!rowList || !more) {
			return;
		}
		const variant = this.shownVariant();
		let focused = -1;
		if (this.builtFor !== variant) {
			if (this.builtFor !== null && rowTags[this.builtFor] !== rowTags[variant]) {
				focused = this.rowViews.findIndex((view) => view.node === this.contentRoot.activeElement);
				this.keepFocus(() => focused >= 0);
				this.rowViews = this.rowViews.map((view) => this.changeRowKind(view, variant));
			}
			this.builtFor = variant;
			this.pressed = null;
		}
		for (const view of this.rowViews.splice(this.rows.length)) {
			view.node.remove();
		}
		while (this.rowViews.length < this.rows.length) {
			const view = this.createRow(variant);
			view.node.style.animationDelay = `${this.rowViews.length * rowStagger}ms`;
			view.dot.dataset.tone = String(this.rowViews.length % toneCount);
			rowList.insertBefore(view.node, more);
			this.rowViews.push(view);
		}
		const working = this.working;
		this.rowViews.forEach((view, index) => {
			const row = this.rows[index];
			const { node } = view;
			if (node instanceof HTMLAnchorElement) {
				setLink(node, row.href ?? '');
			}
			if (node instanceof HTMLButtonElement) {
				this.updatePressed(index);
			}
			// In `steps`, the last row shows a spinner while the trace works.
			node.toggleAttribute('data-active', working && index === this.rows.length - 1);
			view.secondary.hidden = !row.secondary;
			view.secondary.toggleAttribute('data-mono', row.mono === true);
			setText(view.secondary, row.secondary ?? '');
			view.counts.hidden = row.add === undefined && row.del === undefined;
			view.added.hidden = row.add === undefined;
			view.removed.hidden = row.del === undefined;
			setText(view.added, row.add === undefined ? '' : `+${row.add}`);
			setText(view.removed, row.del === undefined ? '' : `\u2212${row.del}`);
			this.nameRow(view, row);
		});
		// The row that had focus takes it back, if its new kind can: a button, or a link with an address.
		const successor = this.rowViews[focused]?.node;
		if (successor instanceof HTMLButtonElement || (successor instanceof HTMLAnchorElement && successor.hasAttribute('href'))) {
			successor.focus({ preventScroll: true });
		}
	}

	/**
	 * Shows a row's primary text. A row whose text shows nothing takes the
	 * fallback label: as its accessible name when it is a link or a button,
	 * and as its text otherwise, since a plain box cannot take a name.
	 */
	private nameRow({ node, primary }: RowView, row: ThinkingRow): void {
		const blank = isBlank(row.primary + (row.secondary ?? ''));
		const control = node instanceof HTMLButtonElement || (node instanceof HTMLAnchorElement && node.hasAttribute('href'));
		const fallback = this.label('blankRowLabel');
		setText(primary, blank && !control ? fallback : row.primary);
		if (blank && control) {
			node.setAttribute('aria-label', fallback);
		} else {
			node.removeAttribute('aria-label');
		}
	}

	/** The element of a row of `variant`, still empty. */
	private createRowElement(variant: ThinkingVariant): HTMLElement {
		const node = document.createElement(rowTags[variant]);
		node.className = 'row';
		if (node instanceof HTMLAnchorElement) {
			node.target = '_blank';
			node.rel = 'noreferrer';
		}
		if (node instanceof HTMLButtonElement) {
			node.type = 'button';
		}
		return node;
	}

	/**
	 * Gives a row the element of another variant, in its place: a link cannot
	 * become a button. The row's content moves into it, so those nodes stay,
	 * and it has no entrance, since the row was there.
	 */
	private changeRowKind(view: RowView, variant: ThinkingVariant): RowView {
		const node = this.createRowElement(variant);
		node.style.animationName = 'none';
		node.append(...view.node.childNodes);
		view.node.replaceWith(node);
		return { ...view, node };
	}

	private createRow(variant: ThinkingVariant): RowView {
		const node = this.createRowElement(variant);
		const content = this.rowTemplate?.content.cloneNode(true);
		if (content) {
			node.append(content);
		}
		const part = (name: string): HTMLElement => {
			const found = node.querySelector<HTMLElement>(`.${name}`);
			if (!found) {
				throw new Error('<bui-thinking-state> is missing its row template.');
			}
			return found;
		};
		return {
			node,
			dot: part('dot'),
			primary: part('primary'),
			secondary: part('secondary'),
			counts: part('counts'),
			added: part('added'),
			removed: part('removed'),
		};
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-thinking-state': BuiThinkingState;
	}
}
