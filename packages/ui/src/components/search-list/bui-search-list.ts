// <bui-search-list>: a search field that filters a list of strings as the user
// types. Ported from Beautiful UI at d89776f, components/primitives/SearchList.tsx
// and the GlideMenu highlight it renders. MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0005-search-list.md.

import { BaseComponentElement, bind, bindTemplateElement, customElement } from '../../base/base-component.js';
import template from './bui-search-list.html?raw';
import style from './bui-search-list.css?inline';

/** Every visible string and accessible name the element owns. */
export interface SearchListLabels {
	/** Placeholder text of the field. */
	placeholder: string;
	/** Accessible name of the field. */
	ariaLabel: string;
	/** Title of the message shown when a query of three or more characters matches nothing. */
	emptyTitle: string;
	/** Hint under that title. */
	emptyHint: string;
	/** Accessible name of the button that clears the field. Upstream hard-codes it. */
	clearLabel: string;
	/** Accessible name of the list of results. Upstream has none. */
	resultsLabel: string;
	/** Accessible name of a result whose item shows nothing: empty, white space or invisible characters. Upstream leaves it unnamed. */
	blankResultLabel: string;
}

/** The defaults. All but `resultsLabel` and `blankResultLabel` are upstream's. */
export const defaultSearchListLabels: Readonly<SearchListLabels> = Object.freeze({
	placeholder: 'Search flavors…',
	ariaLabel: 'Search flavors',
	emptyTitle: 'No results found',
	emptyHint: 'Adjust your search to try again',
	clearLabel: 'Clear search',
	resultsLabel: 'Results',
	blankResultLabel: 'Blank item',
});

/**
 * Detail of `result-selected`: the chosen string as supplied, its index in the
 * items supplied when the user chose it, and the text the field now holds.
 */
export interface SearchListResultSelectedDetail {
	item: string;
	index: number;
	query: string;
}

/** Detail of `query-changed`: the field's new text after the user edited or cleared it. */
export interface SearchListQueryChangedDetail {
	query: string;
}

/** The events the element dispatches. Both bubble, cross shadow roots and cannot be canceled. */
export interface SearchListEventMap {
	'result-selected': CustomEvent<SearchListResultSelectedDetail>;
	'query-changed': CustomEvent<SearchListQueryChangedDetail>;
}

/** With an empty field, this many items show. */
const initialResultCount = 5;

/** A query this long that matches nothing shows the empty message. Shorter ones show an empty list. */
const emptyMessageMinLength = 3;

const labelKeys = Object.keys(defaultSearchListLabels);

/**
 * A text field cannot hold line breaks, so the field, the query and matching
 * all use this form of an item: a run of spaces, tabs and line breaks that holds
 * a line break becomes one space, as the result row shows it. Other runs stay,
 * because the field can hold them. Each run is read once, so the time this takes
 * grows with the length of the text, however much white space it holds.
 */
function singleLine(text: string): string {
	if (!/[\r\n]/.test(text)) {
		return text;
	}
	return text.replace(/[ \t\f\r\n]+/g, (run) => (/[\r\n]/.test(run) ? ' ' : run));
}

/**
 * Whether an item has nothing to show or name: only white space and characters
 * that render as nothing, such as a zero-width space or a soft hyphen. Text
 * with anything else in it, joiners included, is its own name.
 */
function isBlank(text: string): boolean {
	return /^[\s\p{Default_Ignorable_Code_Point}]*$/u.test(text);
}

function isLabelKey(key: string): key is keyof SearchListLabels {
	return labelKeys.includes(key);
}

/** One result row. Its text never changes; `itemIndex` follows the item it shows. */
interface Row {
	readonly item: HTMLLIElement;
	readonly button: HTMLButtonElement;
	readonly text: string;
	itemIndex: number;
}

/** Throws a TypeError unless `items` is an array of strings with no holes. Returns a copy. */
function parseItems(items: unknown): string[] {
	if (!Array.isArray(items)) {
		throw new TypeError('setItems() expects an array of strings.');
	}
	const parsed: string[] = [];
	for (let index = 0; index < items.length; index++) {
		const item: unknown = items[index];
		if (typeof item !== 'string') {
			throw new TypeError(`setItems() expects an array of strings. Item ${index} is ${index in items ? typeof item : 'missing'}.`);
		}
		parsed.push(item);
	}
	return parsed;
}

/** Throws a TypeError unless `labels` is an object of known label names with string values. */
function parseLabels(labels: unknown): SearchListLabels {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: SearchListLabels = { ...defaultSearchListLabels };
	for (const [key, value] of Object.entries(labels)) {
		if (!isLabelKey(key)) {
			throw new TypeError(`setLabels() does not know the label "${key}". Known labels: ${labelKeys.join(', ')}.`);
		}
		if (typeof value !== 'string') {
			throw new TypeError(`setLabels() expects a string for "${key}".`);
		}
		parsed[key] = value;
	}
	return parsed;
}

/**
 * The indices into `positions` of a longest strictly increasing run, ignoring
 * negative positions. When `pinned` is an index, the run includes it.
 */
function longestIncreasingRun(positions: readonly number[], pinned: number): Set<number> {
	const run = (indices: number[]): number[] => {
		// tails[k] is the index ending the best run of length k + 1 found so far.
		const tails: number[] = [];
		const previous = new Map<number, number>();
		for (const index of indices) {
			let low = 0;
			let high = tails.length;
			while (low < high) {
				const middle = (low + high) >> 1;
				if (positions[tails[middle]] < positions[index]) {
					low = middle + 1;
				} else {
					high = middle;
				}
			}
			if (low > 0) {
				previous.set(index, tails[low - 1]);
			}
			tails[low] = index;
		}
		const result: number[] = [];
		for (let index = tails.at(-1); index !== undefined; index = previous.get(index)) {
			result.push(index);
		}
		return result;
	};
	const kept = positions.map((_, index) => index).filter((index) => positions[index] >= 0);
	if (pinned < 0 || positions[pinned] < 0) {
		return new Set(run(kept));
	}
	const at = positions[pinned];
	return new Set([
		...run(kept.filter((index) => index < pinned && positions[index] < at)),
		pinned,
		...run(kept.filter((index) => index > pinned && positions[index] > at)),
	]);
}

/**
 * A search field over a list of strings. With an empty field the first five
 * items show. Typing filters every item by a case-insensitive substring match.
 * A query of three or more characters that matches nothing shows a message.
 * Choosing a result puts its text in the field. A text field cannot hold line
 * breaks, so the field, the query and matching read each line break in an
 * item as a space. A blank item's result is named by `blankResultLabel`.
 *
 * Host contract:
 * - `setItems(items)` supplies the strings. Before it is called the list is
 *   empty. Replacing the items keeps the query, and the field keeps its focus,
 *   caret and selection. The results are filtered again with the current query.
 *   No event fires.
 * - `setLabels(labels)` overrides any of the visible strings and accessible
 *   names. Each call starts from the defaults, so a label left out reverts.
 * - Both methods throw a TypeError for input of the wrong shape, and work
 *   before or after the element connects, once it is defined.
 * - `query-changed` fires with `{ query }` when the user edits or clears the
 *   field.
 * - `result-selected` fires with `{ item, index, query }` when the user chooses
 *   a result, and is the only event a choice fires. `item` is the string
 *   exactly as supplied, `index` its position in the items supplied when the
 *   user chose it, and `query` the text the choice put in the field. A host
 *   that tracks the query takes it from both events.
 *
 * Identity of results: items are strings and can repeat. A result row is
 * identified by its text and by how many rows with the same text come before
 * it in the results. A row whose identity is in the new results keeps its
 * node, and with it focus. Each row reports the index of the item it shows now.
 *
 * Pointer: a click by pointer chooses a result only if the press that ended in
 * it began on that result. If a replacement moves another result under the
 * pointer before it is released, or brings one in under a press that began on
 * none, nothing is chosen. Each pointer's press is its own. The keyboard, and a
 * click with no press of its own, choose the result they activate.
 *
 * Focus: when a replacement removes the focused result, focus moves to the
 * field before the result goes. Clearing the field also moves focus to it.
 * `setItems()` or `setLabels()` called from a focus event during an update
 * applies once that update has finished.
 *
 * `addEventListener()` knows the detail type of both events.
 */
@customElement('bui-search-list')
export class BuiSearchList extends BaseComponentElement {
	@bindTemplateElement('.field')
	private field: HTMLInputElement | null = null;

	@bindTemplateElement('.clear')
	private clearButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.empty')
	private empty: HTMLElement | null = null;

	@bindTemplateElement('.empty-title')
	private emptyTitle: HTMLElement | null = null;

	@bindTemplateElement('.empty-hint')
	private emptyHint: HTMLElement | null = null;

	@bindTemplateElement('.results')
	private results: HTMLElement | null = null;

	@bindTemplateElement('.menu')
	private menu: HTMLElement | null = null;

	@bindTemplateElement('.highlight')
	private highlight: HTMLElement | null = null;

	@bindTemplateElement('.result-list')
	private list: HTMLUListElement | null = null;

	@bindTemplateElement('.result-template')
	private rowTemplate: HTMLTemplateElement | null = null;

	private items: readonly string[] = [];

	/** Each item as the field shows it and lowercased, computed once per `setItems()` call for matching. */
	private matchText: readonly string[] = [];

	private labels: Readonly<SearchListLabels> = defaultSearchListLabels;

	private query = '';

	/** The result rows, in the order they appear. */
	private rows: Row[] = [];

	private readonly rowsByButton = new WeakMap<Element, Row>();

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	/**
	 * Where each pointer now held down began its press in this element: a
	 * result, or `null` for anywhere else. Kept by pointer ID, so one pointer's
	 * release never ends another's press.
	 */
	private readonly presses = new Map<number, Row | null>();

	/**
	 * The press of the pointer last released in this element, for the click that
	 * release causes. `undefined` when no release is waiting for its click.
	 * WebKit gives a touch's click another pointer ID than the touch, so the
	 * click is paired with the release before it, not by ID.
	 */
	private releasedPress: Row | null | undefined;

	/** Whether `updateResults()` is running, and whether a call made meanwhile, such as a host's from a focus event, asked for another pass. */
	private updating = false;
	private updateAgain = false;

	constructor() {
		super(template, style);
	}

	addEventListener<K extends keyof SearchListEventMap>(type: K, listener: (this: BuiSearchList, event: SearchListEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BuiSearchList, event: HTMLElementEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
	addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void {
		super.addEventListener(type, listener, options);
	}

	removeEventListener<K extends keyof SearchListEventMap>(type: K, listener: (this: BuiSearchList, event: SearchListEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BuiSearchList, event: HTMLElementEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void;
	removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void {
		super.removeEventListener(type, listener, options);
	}

	/** Supplies the strings to search. See the class description for what replacement keeps. */
	setItems(items: readonly string[]): void {
		this.items = parseItems(items);
		this.matchText = this.items.map((item) => singleLine(item).toLowerCase());
		if (this.live) {
			this.updateResults();
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<SearchListLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateLabels();
		}
	}

	protected render(): void {
		this.live = true;
		this.updateLabels();
		this.updateResults();
	}

	protected onConnected(): void {
		this.field?.addEventListener('input', this.onInput);
		this.clearButton?.addEventListener('click', this.onClear);
		// On the host itself, so a press anywhere in the element counts, and no
		// shadow root around the element can hide one.
		this.addEventListener('click', this.onClick);
		this.addEventListener('pointerdown', this.onPress);
		this.addEventListener('pointerup', this.onRelease);
		this.addEventListener('pointercancel', this.onPressCancel);
		this.menu?.addEventListener('mouseover', this.onMenuPointer);
		this.menu?.addEventListener('mouseleave', this.onMenuLeave);
		this.menu?.addEventListener('focusin', this.onMenuPointer);
		this.menu?.addEventListener('focusout', this.onMenuFocusOut);
	}

	protected onDisconnected(): void {
		this.live = false;
		// Neither the pointer nor focus is on a row of a detached element.
		this.resetHighlight();
		this.field?.removeEventListener('input', this.onInput);
		this.clearButton?.removeEventListener('click', this.onClear);
		this.removeEventListener('click', this.onClick);
		this.removeEventListener('pointerdown', this.onPress);
		this.removeEventListener('pointerup', this.onRelease);
		this.removeEventListener('pointercancel', this.onPressCancel);
		this.presses.clear();
		this.releasedPress = undefined;
		this.menu?.removeEventListener('mouseover', this.onMenuPointer);
		this.menu?.removeEventListener('mouseleave', this.onMenuLeave);
		this.menu?.removeEventListener('focusin', this.onMenuPointer);
		this.menu?.removeEventListener('focusout', this.onMenuFocusOut);
	}

	@bind
	private onInput(): void {
		this.changeQuery(this.field?.value ?? '');
	}

	@bind
	private onClear(): void {
		if (this.field) {
			this.field.value = '';
			this.field.focus();
		}
		this.changeQuery('');
	}

	/** The node an event began on inside this element. The element's own shadow root is open, so its listeners see it. */
	private origin(event: Event): EventTarget | null {
		return event.composedPath()[0] ?? null;
	}

	@bind
	private onPress(event: PointerEvent): void {
		this.presses.set(event.pointerId, this.rowFor(this.origin(event)) ?? null);
	}

	@bind
	private onRelease(event: PointerEvent): void {
		this.releasedPress = this.presses.get(event.pointerId);
		this.presses.delete(event.pointerId);
	}

	@bind
	private onPressCancel(event: PointerEvent): void {
		this.presses.delete(event.pointerId);
	}

	@bind
	private onClick(event: MouseEvent): void {
		const pressed = this.releasedPress;
		this.releasedPress = undefined;
		const row = this.rowFor(this.origin(event));
		if (!row) {
			return;
		}
		// A pointer click (detail 1 or more; the keyboard's is 0) after a press
		// that began elsewhere means the results changed under the pointer: a
		// replacement moved another result there, or brought one in under a press
		// on no result. The user never pressed this one. A click with no press
		// before it, as assistive technology may send, chooses.
		if (event.detail > 0 && pressed !== undefined && pressed !== row) {
			return;
		}
		// Read before anything a listener could change: a focus event during the
		// update below may run a host's setItems().
		const { text: item, itemIndex: index } = row;
		const query = singleLine(item);
		this.query = query;
		if (this.field) {
			this.field.value = query;
		}
		this.updateResults();
		// One event carries the whole choice, new query included, so no listener
		// can replace the items or remove the element between two halves of it.
		this.emitEvent('result-selected', { item, index, query } satisfies SearchListResultSelectedDetail);
	}

	/** GlideMenu moves its highlight to the row under the mouse or holding focus. */
	@bind
	private onMenuPointer(event: Event): void {
		const row = this.rowFor(event.target);
		if (!row || !this.menu || !this.highlight) {
			return;
		}
		const menuBox = this.menu.getBoundingClientRect();
		const rowBox = row.button.getBoundingClientRect();
		this.highlight.style.top = `${rowBox.top - menuBox.top}px`;
		this.highlight.style.height = `${rowBox.height}px`;
		this.highlight.toggleAttribute('data-visible', true);
	}

	@bind
	private onMenuLeave(): void {
		this.highlight?.toggleAttribute('data-visible', false);
	}

	/** Hides the highlight and forgets its position, so it next grows from the top, as a remounted GlideMenu does. */
	private resetHighlight(): void {
		this.highlight?.removeAttribute('data-visible');
		this.highlight?.style.removeProperty('top');
		this.highlight?.style.removeProperty('height');
	}

	@bind
	private onMenuFocusOut(event: FocusEvent): void {
		const next = event.relatedTarget;
		if (!(next instanceof Node) || !this.menu?.contains(next)) {
			this.onMenuLeave();
		}
	}

	private changeQuery(query: string): void {
		if (query === this.query) {
			return;
		}
		this.query = query;
		this.updateResults();
		this.emitEvent('query-changed', { query } satisfies SearchListQueryChangedDetail);
	}

	private rowFor(target: EventTarget | null): Row | undefined {
		const button = target instanceof Element ? target.closest('.result') : null;
		return button ? this.rowsByButton.get(button) : undefined;
	}

	private updateLabels(): void {
		const { field, clearButton, list, emptyTitle, emptyHint, labels } = this;
		field?.setAttribute('placeholder', labels.placeholder);
		field?.setAttribute('aria-label', labels.ariaLabel);
		clearButton?.setAttribute('aria-label', labels.clearLabel);
		list?.setAttribute('aria-label', labels.resultsLabel);
		if (emptyTitle) {
			emptyTitle.textContent = labels.emptyTitle;
		}
		if (emptyHint) {
			emptyHint.textContent = labels.emptyHint;
		}
		this.nameBlankRows(this.rows);
	}

	/** A result's text is its name. A blank item gets `blankResultLabel` instead, so no result is unnamed. */
	private nameBlankRows(rows: readonly Row[]): void {
		for (const row of rows) {
			if (isBlank(row.text)) {
				row.button.setAttribute('aria-label', this.labels.blankResultLabel);
			}
		}
	}

	/** The indices of the items that match the current query, in item order. */
	private matchingIndices(): number[] {
		const indices = this.items.map((_, index) => index);
		if (!this.query) {
			return indices.slice(0, initialResultCount);
		}
		const query = this.query.toLowerCase();
		return indices.filter((index) => this.matchText[index].includes(query));
	}

	/**
	 * Applies the query and items to the clear button, the empty message and the
	 * result rows. A call made while it runs, for example by a host from a focus
	 * event it causes, runs as another pass once this one has finished.
	 */
	private updateResults(): void {
		if (this.updating) {
			this.updateAgain = true;
			return;
		}
		this.updating = true;
		try {
			do {
				this.updateAgain = false;
				this.applyResults();
			} while (this.updateAgain);
		} finally {
			this.updating = false;
			this.updateAgain = false;
		}
	}

	private applyResults(): void {
		const matches = this.matchingIndices();
		const showEmpty = this.query.length >= emptyMessageMinLength && matches.length === 0;

		if (this.clearButton) {
			this.clearButton.hidden = !this.query;
		}
		if (this.empty && this.results) {
			this.empty.hidden = !showEmpty;
			if (showEmpty && !this.results.hidden) {
				// Upstream unmounts GlideMenu here, so its highlight starts over.
				this.resetHighlight();
			}
			this.results.hidden = showEmpty;
		}
		this.reconcileRows(matches);
	}

	/**
	 * Makes the rows show `matches` without clearing the list. Rows keep their
	 * node while their identity (text and occurrence) survives. Rows that stay
	 * in order are not moved, and the focused row is never moved, so it keeps
	 * focus. If the focused row is removed, focus moves to the field first, so
	 * the focus events this causes see the old rows intact.
	 */
	private reconcileRows(matches: readonly number[]): void {
		const { list } = this;
		if (!list) {
			return;
		}
		const focused = this.rowFor(this.contentRoot.activeElement);
		const oldPosition = new Map(this.rows.map((row, position) => [row, position]));
		const byText = new Map<string, Row[]>();
		for (const row of this.rows) {
			const bucket = byText.get(row.text);
			if (bucket) {
				bucket.push(row);
			} else {
				byText.set(row.text, [row]);
			}
		}
		const seen = new Map<string, number>();
		const next = matches.map((itemIndex) => {
			const text = this.items[itemIndex];
			const occurrence = seen.get(text) ?? 0;
			seen.set(text, occurrence + 1);
			const row = byText.get(text)?.[occurrence] ?? this.createRow(text);
			row.itemIndex = itemIndex;
			return row;
		});

		const kept = new Set(next);
		if (focused && !kept.has(focused)) {
			this.field?.focus();
		}
		for (const row of this.rows) {
			if (!kept.has(row)) {
				row.item.remove();
			}
		}
		const positions = next.map((row) => oldPosition.get(row) ?? -1);
		const stable = longestIncreasingRun(positions, focused ? next.indexOf(focused) : -1);
		let anchor: Node | null = null;
		for (let index = next.length - 1; index >= 0; index--) {
			const { item } = next[index];
			if (!stable.has(index)) {
				list.insertBefore(item, anchor);
			}
			anchor = item;
		}
		this.rows = next;
		this.nameBlankRows(next);
	}

	private createRow(text: string): Row {
		const fragment = this.rowTemplate?.content.cloneNode(true);
		const item = fragment instanceof DocumentFragment ? fragment.querySelector('li') : null;
		const button = item?.querySelector('button');
		if (!item || !button) {
			throw new Error('<bui-search-list> is missing its result row template.');
		}
		button.textContent = text;
		const row: Row = { item, button, text, itemIndex: -1 };
		this.rowsByButton.set(button, row);
		return row;
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-search-list': BuiSearchList;
	}
}
