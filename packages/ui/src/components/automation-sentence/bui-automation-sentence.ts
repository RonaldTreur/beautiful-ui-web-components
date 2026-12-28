// <bui-automation-sentence>: a card in which a person writes an automation as
// a sentence. Phrases it recognizes are completed and become tags.
// Ported from Beautiful UI at d89776f, components/primitives/AutomationSentence.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0031-automation-sentence.md.

import { BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { orderChildren } from '../../internal/keyed-list.js';
import { type PlacementOptions, placeOverlay } from '../../internal/placement.js';
import { isBlank, setText } from '../../internal/text.js';
import {
	type AutomationKind,
	type AutomationOption,
	type AutomationRule,
	type AutomationTextPart,
	type Completion,
	type Part,
	type Sentence,
	type TokenPart,
	accept,
	appendText,
	deleteBack,
	removeToken,
	replaceToken,
	suggest,
	textOf,
	typeDraft,
} from './sentence.js';
import template from './bui-automation-sentence.html?raw';
import style from './bui-automation-sentence.css?inline';

export type { AutomationKind, AutomationOption, AutomationRule, AutomationTextPart };

/** A tag, as `setSentence()` takes it. */
export interface AutomationTokenInput {
	readonly type: 'token';
	readonly optionId: string;
}

/** A tag, as `getSentence()` and the events report it. */
export interface AutomationTokenPart extends AutomationTokenInput {
	readonly kind: AutomationKind;
	readonly label: string;
}

/** The sentence at one moment. */
export interface AutomationSentenceValue {
	/** The sentence as shown, with each tag as its label and the draft at the end. */
	text: string;
	parts: Array<AutomationTextPart | AutomationTokenPart>;
}

/** Detail of `automation-toggled`. */
export interface AutomationToggledDetail extends AutomationSentenceValue {
	on: boolean;
}

/** The events the element dispatches. Each bubbles, crosses shadow roots and cannot be canceled. */
export interface AutomationSentenceEventMap {
	'sentence-changed': CustomEvent<AutomationSentenceValue>;
	'automation-toggled': CustomEvent<AutomationToggledDetail>;
}

/** Every string the element owns. The five kinds have the names of their own keys. */
export interface AutomationSentenceLabels extends Record<AutomationKind, string> {
	/** The line at the top of the card. */
	title: string;
	/** Shown while the sentence is empty. */
	placeholder: string;
	/** The field's name. */
	field: string;
	/** The name of the list of suggestions. */
	suggestions: string;
	/** Shown at the bottom while there is a completion to take. */
	completeHint: string;
	turnOn: string;
	/** The text beside the switch when it is on. */
	on: string;
	/** The text beside the switch when it is off. */
	off: string;
	/** The switch's name. */
	switch: string;
	/** The last row of a tag's menu. */
	remove: string;
	/** A tag's name. `{kind}` stands for its kind's name and `{label}` for its phrase. */
	token: string;
	/** The name of a tag's menu. `{kind}` stands for the kind's name in lower case. */
	changeKind: string;
}

/** The defaults, upstream's texts. */
export const defaultAutomationSentenceLabels: Readonly<AutomationSentenceLabels> = Object.freeze({
	title: 'New automation',
	placeholder: 'When something happens, do something…',
	field: 'Automation sentence',
	suggestions: 'Suggestions',
	completeHint: 'Tab to complete',
	turnOn: 'Turn on',
	on: 'On',
	off: 'Off',
	switch: 'Automation on',
	remove: 'Remove',
	trigger: 'Trigger',
	filter: 'Filter',
	action: 'Action',
	channel: 'Channel',
	schedule: 'Schedule',
	token: '{kind}: {label}. Change or remove',
	changeKind: 'Change {kind}',
});

const kinds: readonly string[] = ['trigger', 'filter', 'action', 'channel', 'schedule'] satisfies AutomationKind[];

const labelKeys = Object.keys(defaultAutomationSentenceLabels);

/** Upstream's 6px below the tag, and at least 8px from the viewport's edges, as SidebarNav's menu has. */
const menuPlacement: PlacementOptions = { gap: 6, margin: 8 };

function isKind(value: unknown): value is AutomationKind {
	return typeof value === 'string' && kinds.includes(value);
}

function isLabelKey(key: string): key is keyof AutomationSentenceLabels {
	return labelKeys.includes(key);
}

/** The entries of a list, each as a record. Throws a TypeError for anything else. */
function parseEntries(method: string, entries: unknown): Array<Record<string, unknown>> {
	if (!Array.isArray(entries)) {
		throw new TypeError(`${method}() expects an array.`);
	}
	// Array.from() visits the holes of a sparse array too.
	return Array.from(entries, (entry: unknown, index) => {
		if (typeof entry !== 'object' || entry === null) {
			throw new TypeError(`${method}() expects entry ${index} to be an object.`);
		}
		return entry as Record<string, unknown>;
	});
}

function parseKind(method: string, index: number, kind: unknown): AutomationKind {
	if (!isKind(kind)) {
		throw new TypeError(`${method}() expects the kind of entry ${index} to be one of ${kinds.join(', ')}.`);
	}
	return kind;
}

function parseOptions(options: unknown): AutomationOption[] {
	const method = 'setOptions';
	const ids = new Set<string>();
	return parseEntries(method, options).map(({ id, kind, label, hint = '' }, index) => {
		if (typeof id !== 'string' || id === '') {
			throw new TypeError(`${method}() expects the id of entry ${index} to be a string that is not empty.`);
		}
		if (ids.has(id)) {
			throw new TypeError(`${method}() expects every id once, and "${id}" is repeated.`);
		}
		ids.add(id);
		if (typeof label !== 'string' || isBlank(label)) {
			throw new TypeError(`${method}() expects the label of entry ${index} to be a string with visible text.`);
		}
		if (typeof hint !== 'string') {
			throw new TypeError(`${method}() expects the hint of entry ${index}, if any, to be a string.`);
		}
		return { id, kind: parseKind(method, index, kind), label, hint };
	});
}

function parseRules(rules: unknown): AutomationRule[] {
	const method = 'setRules';
	return parseEntries(method, rules).map(({ kind, after, min = 1 }, index) => {
		if (!(after instanceof RegExp) || after.global || after.sticky) {
			throw new TypeError(`${method}() expects the after of entry ${index} to be a RegExp without the g and y flags.`);
		}
		if (typeof min !== 'number' || !Number.isInteger(min) || min < 1) {
			throw new TypeError(`${method}() expects the min of entry ${index}, if any, to be a whole number above 0.`);
		}
		return { kind: parseKind(method, index, kind), after, min };
	});
}

/** The parts of a new sentence, given as an array or as what `getSentence()` returns, with the option of each tag. Throws a TypeError for an id no option has. */
function parseSentence(sentence: unknown, options: readonly AutomationOption[]): Array<{ text: string } | { option: AutomationOption }> {
	const method = 'setSentence';
	const isValue = typeof sentence === 'object' && sentence !== null && 'parts' in sentence && 'text' in sentence && typeof sentence.text === 'string';
	const parts = isValue ? sentence.parts : sentence;
	return parseEntries(method, parts).map((part, index) => {
		if (part.type === 'text') {
			if (typeof part.text !== 'string') {
				throw new TypeError(`${method}() expects the text of entry ${index} to be a string.`);
			}
			return { text: part.text };
		}
		if (part.type !== 'token') {
			throw new TypeError(`${method}() expects the type of entry ${index} to be text or token.`);
		}
		const option = options.find(({ id }) => id === part.optionId);
		if (!option) {
			throw new TypeError(`${method}() expects the optionId of entry ${index} to be the id of an option.`);
		}
		return { option };
	});
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): AutomationSentenceLabels {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: AutomationSentenceLabels = { ...defaultAutomationSentenceLabels };
	for (const [key, value] of Object.entries(labels) as Array<[string, unknown]>) {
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

/** A copy of the one element a template of the element's own holds. */
function instantiate(source: HTMLTemplateElement | null): HTMLElement {
	const node = source?.content.firstElementChild?.cloneNode(true);
	if (!(node instanceof HTMLElement)) {
		throw new Error('<bui-automation-sentence> is missing one of its templates.');
	}
	return node;
}

/** The part of a template's copy that matches `selector`. */
function part(node: HTMLElement, selector: string): HTMLElement {
	const found = node.querySelector<HTMLElement>(selector);
	if (!found) {
		throw new Error(`<bui-automation-sentence> is missing "${selector}" in one of its templates.`);
	}
	return found;
}

/** Removes the node of every key in `views` that is not in `keys`. */
function dropViews<Key>(views: Map<Key, { readonly node: HTMLElement }>, keys: readonly Key[]): void {
	for (const [key, { node }] of views) {
		if (!keys.includes(key)) {
			node.remove();
			views.delete(key);
		}
	}
}

/**
 * Shows a list's highlight on `row`. It keeps its place while its list is not
 * shown, so in a list that opens it glides from where it last was. Reading the
 * row's box first makes that place the start of the transition.
 */
function placeHighlight(highlight: HTMLElement | null, row: HTMLElement | undefined): void {
	if (highlight && row) {
		const { offsetTop, offsetHeight } = row;
		highlight.style.top = `${offsetTop}px`;
		highlight.style.height = `${offsetHeight}px`;
		highlight.toggleAttribute('data-visible', true);
	}
}

function preventDefault(event: Event): void {
	event.preventDefault();
}

interface TokenView {
	readonly node: HTMLElement;
	readonly icon: HTMLElement;
	/** Replaced when the tag takes another option, so its entrance plays again. */
	words: HTMLElement;
	optionId: string;
}

interface SuggestionView {
	readonly node: HTMLElement;
	readonly icon: HTMLElement;
	readonly typed: HTMLElement;
	readonly rest: HTMLElement;
	readonly hint: HTMLElement;
}

interface ChoiceView {
	readonly node: HTMLElement;
	readonly label: HTMLElement;
}

/** The menu of the tag `key`. `active` is the id of the option highlighted in it, or null for "Remove". */
interface OpenMenu {
	readonly key: number;
	readonly active: string | null;
}

/**
 * A card in which a person writes an automation as a sentence. The field
 * completes the phrases it recognizes as faint text, and a completed phrase
 * becomes a tag with a menu to change or remove it. With a trigger and an
 * action in the sentence, "Turn on" can be pressed, and a switch replaces it.
 *
 * Host contract:
 * - `setOptions(options)` supplies the phrases that can become tags,
 *   `{ id, kind, label, hint? }` each.
 * - `setRules(rules)` says when a phrase may be completed, `{ kind, after,
 *   min? }` each, in order of priority. Without rules nothing is completed.
 * - `setSentence(parts)` replaces the sentence and empties the field. A part is
 *   `{ type: 'text', text }` or `{ type: 'token', optionId }`. It also takes
 *   what `getSentence()` returns.
 * - `getSentence()` returns `{ text, parts }`, the draft in the field included.
 * - The `activation` attribute and property: `on` or `off` shows the switch in
 *   that position. Without it, or with another value, "Turn on" shows. The
 *   element sets it when the person turns the automation on or off. An edit of
 *   the sentence leaves it as it is.
 * - `setLabels(labels)` overrides labels, starting from the defaults, so a
 *   label left out reverts.
 * - Every method throws a TypeError for input it does not take and keeps the
 *   state it had. They work before or after the element connects, once it is
 *   defined. The element keeps copies.
 * - `sentence-changed` fires with `{ text, parts }` once for each edit the
 *   person makes. `automation-toggled` fires with `{ on, text, parts }` when
 *   the person turns the automation on or off. Both fire after the element
 *   shows the change, and never for a change the host makes. Each detail is a
 *   new object.
 *
 * Replacement: `setOptions()`, `setRules()`, `setLabels()` and `activation`
 * keep the draft, the caret, focus and an open menu. A tag takes the new
 * version of its option, and stays as it is when its option is gone.
 * `setSentence()` closes the menu and gives every tag a new node.
 *
 * Identity: options are matched by `id`. A tag has a key of the element's own
 * and keeps its node while it is in the sentence. The text between tags is
 * matched by position.
 *
 * Focus: a pick in a tag's menu returns focus to the field, and Escape and Tab
 * return it to the tag. When the control that has focus goes, focus moves to
 * the one in its place: from "Turn on" to the switch, and from a tag that
 * `setSentence()` replaces to the field.
 *
 * `addEventListener()` knows the detail type of each event.
 */
@customElement('bui-automation-sentence')
export class BuiAutomationSentence extends BaseComponentElement<AutomationSentenceEventMap> {
	/** `on` or `off` shows the switch. Reflects the `activation` attribute. With any other value "Turn on" shows. */
	@bindAttribute('activation')
	accessor activation = '';

	@bindTemplateElement('.card')
	private card: HTMLElement | null = null;

	@bindTemplateElement('.title')
	private titleText: HTMLElement | null = null;

	@bindTemplateElement('.line')
	private line: HTMLElement | null = null;

	@bindTemplateElement('.measure')
	private measure: HTMLElement | null = null;

	@bindTemplateElement('.field')
	private field: HTMLInputElement | null = null;

	@bindTemplateElement('.ghost')
	private ghost: HTMLElement | null = null;

	@bindTemplateElement('.placeholder')
	private placeholder: HTMLElement | null = null;

	@bindTemplateElement('.suggestions')
	private suggestions: HTMLElement | null = null;

	@bindTemplateElement('.suggestions .highlight')
	private suggestionHighlight: HTMLElement | null = null;

	@bindTemplateElement('.hint')
	private hint: HTMLElement | null = null;

	@bindTemplateElement('.turn-on')
	private turnOnButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.activation')
	private activationGroup: HTMLElement | null = null;

	@bindTemplateElement('.status-text')
	private statusText: HTMLElement | null = null;

	@bindTemplateElement('.switch')
	private switchButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.menu')
	private menu: HTMLElement | null = null;

	@bindTemplateElement('.menu-kind')
	private menuKind: HTMLElement | null = null;

	@bindTemplateElement('.choices')
	private choices: HTMLElement | null = null;

	@bindTemplateElement('.choices .highlight')
	private choiceHighlight: HTMLElement | null = null;

	@bindTemplateElement('.remove')
	private removeRow: HTMLElement | null = null;

	@bindTemplateElement('.remove-label')
	private removeLabel: HTMLElement | null = null;

	@bindTemplateElement('.token-template')
	private tokenTemplate: HTMLTemplateElement | null = null;

	@bindTemplateElement('.suggestion-template')
	private suggestionTemplate: HTMLTemplateElement | null = null;

	@bindTemplateElement('.choice-template')
	private choiceTemplate: HTMLTemplateElement | null = null;

	@bindTemplateElement('.glyph-templates')
	private glyphTemplates: HTMLTemplateElement | null = null;

	private options: readonly AutomationOption[] = [];

	private rules: readonly AutomationRule[] = [];

	private labels: Readonly<AutomationSentenceLabels> = defaultAutomationSentenceLabels;

	private sentence: Sentence = { parts: [], draft: '' };

	/** The id of the option an arrow key or the pointer moved to. Without it the first one is active. */
	private activeId: string | null = null;

	/** Escape put the completion away until the next typed change. */
	private dismissed = false;

	private focused = false;

	private openMenu: OpenMenu | null = null;

	private placementFrame = 0;

	/** Numbers the tags and the rows of the menu. */
	private nextKey = 1;

	private readonly tokenViews = new Map<number, TokenView>();

	private readonly textNodes: HTMLElement[] = [];

	private readonly suggestionViews = new Map<string, SuggestionView>();

	private readonly choiceViews = new Map<string, ChoiceView>();

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	/** Supplies the phrases that can become tags. The element keeps a copy. */
	setOptions(options: readonly AutomationOption[]): void {
		this.options = parseOptions(options);
		const { parts, draft } = this.sentence;
		this.sentence = {
			parts: parts.map((part) => part.type === 'token'
				? { ...part, option: this.options.find(({ id }) => id === part.option.id) ?? part.option }
				: part),
			draft,
		};
		if (this.live) {
			this.updateSentence();
			this.updateMenu();
		}
	}

	/** Says when a phrase may be completed, in order of priority. The element keeps a copy. */
	setRules(rules: readonly AutomationRule[]): void {
		this.rules = parseRules(rules);
		if (this.live) {
			this.updateCompletion();
		}
	}

	/** Replaces the sentence and empties the field. Takes parts, or what `getSentence()` returned. */
	setSentence(sentence: ReadonlyArray<AutomationTextPart | AutomationTokenInput> | Readonly<AutomationSentenceValue>): void {
		const parts = parseSentence(sentence, this.options).reduce<readonly Part[]>(
			(parts, part) => 'text' in part ? appendText(parts, part.text) : [...parts, { type: 'token', key: this.nextKey++, option: part.option }],
			[],
		);
		// Focus in the menu goes to its tag, and from there to the field, before the tag goes.
		this.closeMenu();
		if (this.focusedToken()) {
			this.focusField();
		}
		this.sentence = { parts, draft: '' };
		this.activeId = null;
		this.dismissed = false;
		if (this.live) {
			this.updateSentence();
		}
	}

	/** The sentence as it is now, the draft in the field included. A new object each time. */
	getSentence(): AutomationSentenceValue {
		const parts = appendText(this.sentence.parts, this.sentence.draft);
		return {
			text: textOf(parts),
			parts: parts.map((part) => part.type === 'text'
				? { type: 'text', text: part.text }
				: { type: 'token', optionId: part.option.id, kind: part.option.kind, label: part.option.label }),
		};
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<AutomationSentenceLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateLabels();
		}
	}

	/** Runs on connection and whenever `activation` changes while connected. */
	protected render(): void {
		if (!this.live) {
			this.live = true;
			this.updateSentence();
			this.updateLabels();
			return;
		}
		this.updateActivation();
		this.updateCompletion();
	}

	protected onConnected(): void {
		this.card?.addEventListener('keydown', this.onKeyDown);
		this.line?.addEventListener('mousedown', this.onLineMouseDown);
		this.line?.addEventListener('click', this.onLineClick);
		this.field?.addEventListener('input', this.onInput);
		this.field?.addEventListener('focus', this.onFocusChange);
		this.field?.addEventListener('blur', this.onFocusChange);
		this.field?.addEventListener('selectionchange', this.onCaretChange);
		this.field?.addEventListener('keyup', this.onCaretChange);
		this.field?.addEventListener('mouseup', this.onCaretChange);
		this.suggestions?.addEventListener('mousedown', preventDefault);
		this.suggestions?.addEventListener('mouseover', this.onSuggestionHover);
		this.suggestions?.addEventListener('click', this.onSuggestionClick);
		this.menu?.addEventListener('mousedown', preventDefault);
		this.menu?.addEventListener('mouseover', this.onMenuHover);
		this.menu?.addEventListener('click', this.onMenuClick);
		this.turnOnButton?.addEventListener('click', this.onTurnOnClick);
		this.switchButton?.addEventListener('click', this.onSwitchClick);
	}

	protected onDisconnected(): void {
		this.live = false;
		this.focused = false;
		this.closeMenu();
		this.card?.removeEventListener('keydown', this.onKeyDown);
		this.line?.removeEventListener('mousedown', this.onLineMouseDown);
		this.line?.removeEventListener('click', this.onLineClick);
		this.field?.removeEventListener('input', this.onInput);
		this.field?.removeEventListener('focus', this.onFocusChange);
		this.field?.removeEventListener('blur', this.onFocusChange);
		this.field?.removeEventListener('selectionchange', this.onCaretChange);
		this.field?.removeEventListener('keyup', this.onCaretChange);
		this.field?.removeEventListener('mouseup', this.onCaretChange);
		this.suggestions?.removeEventListener('mousedown', preventDefault);
		this.suggestions?.removeEventListener('mouseover', this.onSuggestionHover);
		this.suggestions?.removeEventListener('click', this.onSuggestionClick);
		this.menu?.removeEventListener('mousedown', preventDefault);
		this.menu?.removeEventListener('mouseover', this.onMenuHover);
		this.menu?.removeEventListener('click', this.onMenuClick);
		this.turnOnButton?.removeEventListener('click', this.onTurnOnClick);
		this.switchButton?.removeEventListener('click', this.onSwitchClick);
	}

	// State

	@bind
	private suggest(sentence: Sentence): Completion | null {
		return suggest(sentence, this.options, this.rules);
	}

	/** What the draft can be completed to, whether or not the field has focus. */
	private completion(): Completion | null {
		return this.dismissed ? null : this.suggest(this.sentence);
	}

	private activeOption({ options }: Completion): AutomationOption {
		return options.find(({ id }) => id === this.activeId) ?? options[0];
	}

	/** The list shows when there is a choice, and only while the field has focus. */
	private listShows(completion: Completion | null): completion is Completion {
		return completion !== null && completion.options.length > 1 && this.focused;
	}

	private tokens(): TokenPart[] {
		return this.sentence.parts.filter((part) => part.type === 'token');
	}

	private menuToken(): TokenPart | undefined {
		return this.tokens().find(({ key }) => key === this.openMenu?.key);
	}

	/** The options a tag can change to: those of its kind. */
	private alternatives(token: TokenPart): AutomationOption[] {
		return this.options.filter(({ kind }) => kind === token.option.kind);
	}

	/** A trigger and an action make an automation that can be turned on. */
	private isReady(): boolean {
		const tokens = this.tokens();
		return (['trigger', 'action'] as const).every((kind) => tokens.some(({ option }) => option.kind === kind));
	}

	private shownActivation(): 'on' | 'off' | null {
		return this.activation === 'on' || this.activation === 'off' ? this.activation : null;
	}

	private focusedToken(): TokenPart | undefined {
		return this.tokenAt(this.contentRoot.activeElement);
	}

	private tokenAt(target: EventTarget | null): TokenPart | undefined {
		return this.tokens().find(({ key }) => target instanceof Node && this.tokenViews.get(key)?.node.contains(target));
	}

	private focusField(): void {
		this.field?.focus({ preventScroll: true });
	}

	// User actions. Each dispatches last, so a listener sees a settled element.

	/** Shows the sentence an edit made, with the caret at `caret` if the edit moves it, and reports it. */
	private edit(sentence: Sentence, caret?: number): void {
		this.sentence = sentence;
		this.updateSentence(caret);
		this.emitEvent('sentence-changed', this.getSentence());
	}

	private take(completion: Completion, option: AutomationOption): void {
		this.activeId = null;
		this.edit(accept(this.sentence, completion, option, this.nextKey++), 0);
	}

	private toggle(on: boolean): void {
		this.activation = on ? 'on' : 'off';
		this.emitEvent('automation-toggled', { on, ...this.getSentence() });
	}

	@bind
	private onInput(event: Event): void {
		const { field } = this;
		if (field) {
			// Words settle by a new value for the field, which would end what an input method is composing.
			const composing = event instanceof InputEvent && event.isComposing;
			this.activeId = null;
			this.dismissed = false;
			this.closeMenu();
			this.edit(typeDraft(this.sentence, field.value, !composing && field.selectionStart === field.value.length, this.suggest));
		}
	}

	@bind
	private onKeyDown(event: KeyboardEvent): void {
		// A key that an input method takes to compose text belongs to that text.
		if (event.isComposing) {
			return;
		}
		if (event.key === 'Enter' && event.repeat) {
			// Enter moves focus, and a held one would go on to press what has it: it would turn the automation on, and off again.
			event.preventDefault();
			return;
		}
		if (event.target === this.field) {
			this.onFieldKeyDown(event);
		} else if (event.target === this.menu) {
			this.onMenuKeyDown(event);
		}
	}

	private onFieldKeyDown(event: KeyboardEvent): void {
		const { field } = this;
		if (!field) {
			return;
		}
		const completion = this.completion();
		const listShows = this.listShows(completion);
		const { selectionStart, selectionEnd, value } = field;
		if (listShows && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
			event.preventDefault();
			const { options } = completion;
			const step = event.key === 'ArrowDown' ? 1 : options.length - 1;
			this.activeId = options[(options.indexOf(this.activeOption(completion)) + step) % options.length].id;
			this.updateCompletion();
		} else if (completion && (event.key === 'Tab'
			|| (event.key === 'Enter' && listShows)
			|| (event.key === 'ArrowRight' && selectionStart === value.length && this.ghostText(completion) !== ''))) {
			event.preventDefault();
			this.take(completion, this.activeOption(completion));
		} else if (event.key === 'Escape') {
			if (completion) {
				// Used up, so that a dialog around the element stays open.
				event.preventDefault();
			}
			this.dismissed = true;
			this.closeMenu();
			this.updateCompletion();
		} else if (event.key === 'Backspace' && selectionStart === 0 && selectionEnd === 0) {
			const deleted = deleteBack(this.sentence);
			if (deleted) {
				event.preventDefault();
				this.activeId = null;
				this.dismissed = false;
				this.closeMenu();
				this.edit(deleted.sentence, deleted.caret);
			}
		} else if (event.key === 'Enter') {
			event.preventDefault();
			if (this.isReady() && this.shownActivation() !== 'on') {
				this.toggle(true);
			}
		}
	}

	@bind
	private onFocusChange(event: FocusEvent): void {
		this.focused = event.type === 'focus';
		this.updateCompletion();
	}

	/** The faint text shows only while the caret is at the end. */
	@bind
	private onCaretChange(): void {
		this.updateCompletion();
	}

	@bind
	private onLineMouseDown(event: MouseEvent): void {
		if (event.target === this.line) {
			// The empty part of the line stands for the end of the sentence.
			event.preventDefault();
			this.focusField();
			this.field?.setSelectionRange(this.sentence.draft.length, this.sentence.draft.length);
			this.updateCompletion();
		} else if (this.tokenAt(event.target)) {
			event.preventDefault();
		}
	}

	@bind
	private onLineClick(event: MouseEvent): void {
		const token = this.tokenAt(event.target);
		if (!token) {
			return;
		}
		const wasOpen = this.openMenu?.key === token.key;
		this.closeMenu();
		if (!wasOpen) {
			this.showMenu(token);
		}
	}

	@bind
	private onSuggestionHover({ target }: MouseEvent): void {
		const option = this.completion()?.options.find(({ id }) => target instanceof Node && this.suggestionViews.get(id)?.node.contains(target));
		if (option) {
			this.activeId = option.id;
			this.updateCompletion();
		}
	}

	@bind
	private onSuggestionClick({ target }: MouseEvent): void {
		const completion = this.completion();
		const option = completion?.options.find(({ id }) => target instanceof Node && this.suggestionViews.get(id)?.node.contains(target));
		if (completion && option) {
			this.take(completion, option);
		}
	}

	@bind
	private onTurnOnClick(): void {
		// Not every browser gives a pressed button focus. From here it moves on to the switch.
		this.turnOnButton?.focus({ preventScroll: true });
		this.toggle(true);
	}

	@bind
	private onSwitchClick(): void {
		this.toggle(this.shownActivation() !== 'on');
	}

	// A tag's menu. It is in the top layer, as decision 0008 has it. It is a
	// manual popover, because one menu serves every tag, and a press on another
	// tag moves it there.

	private showMenu(token: TokenPart): void {
		const { menu } = this;
		if (!menu) {
			return;
		}
		const options = this.alternatives(token);
		this.openMenu = { key: token.key, active: (options.find(({ id }) => id === token.option.id) ?? options.at(0))?.id ?? null };
		menu.showPopover();
		this.updateMenu();
		this.updateTokenStates();
		this.placeMenu();
		this.trackPlacement();
		document.addEventListener('pointerdown', this.onDocumentPointerDown);
		menu.focus({ preventScroll: true });
	}

	/** Closes the menu. Focus moves from it to its tag first, so it never falls to the page. */
	private closeMenu(): void {
		const { menu, openMenu } = this;
		if (!openMenu) {
			return;
		}
		if (menu && this.contentRoot.activeElement === menu) {
			this.tokenViews.get(openMenu.key)?.node.focus({ preventScroll: true });
		}
		this.openMenu = null;
		cancelAnimationFrame(this.placementFrame);
		document.removeEventListener('pointerdown', this.onDocumentPointerDown);
		if (menu?.matches(':popover-open')) {
			menu.hidePopover();
		}
		this.updateTokenStates();
	}

	/** Places the menu before every frame while it is open, so it follows its tag through any scrolling or layout change. */
	private trackPlacement(): void {
		this.placementFrame = requestAnimationFrame(() => {
			this.trackPlacement();
			this.placeMenu();
		});
	}

	private placeMenu(): void {
		const { menu, openMenu } = this;
		const token = openMenu && this.tokenViews.get(openMenu.key)?.node;
		if (!menu || !token) {
			return;
		}
		const { clientWidth: width, clientHeight: height } = document.documentElement;
		// The menu never grows past the viewport less both margins, and scrolls inside when it is taller.
		menu.style.maxWidth = `${Math.max(0, width - 2 * menuPlacement.margin)}px`;
		menu.style.maxHeight = `${Math.max(0, height - 2 * menuPlacement.margin)}px`;
		// offsetWidth and offsetHeight ignore the entrance's scale.
		const { top, left, side } = placeOverlay(token.getBoundingClientRect(), { width: menu.offsetWidth, height: menu.offsetHeight }, { width, height }, menuPlacement);
		menu.style.top = `${top}px`;
		// On a whole pixel, as upstream's is. A tag ends where its text does, so the next one starts between two.
		menu.style.left = `${Math.round(left)}px`;
		menu.dataset.side = side;
	}

	private onMenuKeyDown(event: KeyboardEvent): void {
		const { openMenu } = this;
		const token = this.menuToken();
		if (!openMenu || !token) {
			return;
		}
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			const rows = [...this.alternatives(token).map(({ id }) => id), null];
			const step = event.key === 'ArrowDown' ? 1 : rows.length - 1;
			this.activateChoice(rows[(rows.indexOf(openMenu.active) + step) % rows.length]);
		} else if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			this.pick(token, openMenu.active);
		} else if (event.key === 'Escape' || event.key === 'Tab') {
			event.preventDefault();
			this.closeMenu();
		}
	}

	/** The row of the menu an event landed in: an option's id, null for "Remove", or undefined for neither. */
	private choiceAt({ target }: Event): string | null | undefined {
		if (!(target instanceof Node)) {
			return undefined;
		}
		return this.removeRow?.contains(target) ? null : [...this.choiceViews].find(([, { node }]) => node.contains(target))?.[0];
	}

	@bind
	private onMenuHover(event: MouseEvent): void {
		const choice = this.choiceAt(event);
		if (choice !== undefined) {
			this.activateChoice(choice);
		}
	}

	@bind
	private onMenuClick(event: MouseEvent): void {
		const token = this.menuToken();
		const choice = this.choiceAt(event);
		if (token && choice !== undefined) {
			this.pick(token, choice);
		}
	}

	private activateChoice(active: string | null): void {
		if (this.openMenu) {
			this.openMenu = { ...this.openMenu, active };
			this.updateMenu();
		}
	}

	/** Gives the tag another option, or removes it for null. Picking the option it has changes nothing. */
	private pick(token: TokenPart, choice: string | null): void {
		const option = this.options.find(({ id }) => id === choice);
		this.closeMenu();
		this.focusField();
		if (!option) {
			this.edit(removeToken(this.sentence, token.key));
		} else if (option.id !== token.option.id) {
			this.edit(replaceToken(this.sentence, token.key, option));
		}
	}

	/** A press outside the menu closes it. A press on a tag is left to its click, which can move the menu. */
	@bind
	private onDocumentPointerDown(event: PointerEvent): void {
		const path = event.composedPath();
		if (this.menu && !path.includes(this.menu) && ![...this.tokenViews.values()].some(({ node }) => path.includes(node))) {
			this.closeMenu();
		}
	}

	// DOM updates

	private updateLabels(): void {
		const { labels } = this;
		const texts = [
			[this.titleText, labels.title],
			[this.placeholder, labels.placeholder],
			[this.turnOnButton, labels.turnOn],
			[this.removeLabel, labels.remove],
		] as const;
		for (const [node, text] of texts) {
			if (node) {
				setText(node, text);
			}
		}
		this.field?.setAttribute('aria-label', labels.field);
		this.suggestions?.setAttribute('aria-label', labels.suggestions);
		this.switchButton?.setAttribute('aria-label', labels.switch);
		this.updateTokens();
		this.updateActivation();
		this.updateCompletion();
		this.updateMenu();
	}

	/** The text, the tags, the field and what follows from them. `caret` moves the caret if the field has focus. */
	private updateSentence(caret?: number): void {
		const { line, field, measure, placeholder } = this;
		const { parts, draft } = this.sentence;
		if (!line || !field || !measure || !placeholder) {
			return;
		}
		dropViews(this.tokenViews, this.tokens().map(({ key }) => key));
		this.textNodes.splice(parts.length - this.tokens().length).forEach((node) => node.remove());
		let texts = 0;
		const nodes = parts.map((part) => {
			if (part.type === 'text') {
				const node = this.textNodes[texts] ??= this.createText();
				texts++;
				setText(node, part.text);
				return node;
			}
			const view = this.tokenViews.get(part.key) ?? this.createToken(part);
			this.tokenViews.set(part.key, view);
			return view.node;
		});
		orderChildren(line, nodes, null, this.contentRoot.activeElement);
		this.updateTokens();
		// Writing a value moves the caret, so only when it differs.
		if (field.value !== draft) {
			field.value = draft;
		}
		setText(measure, draft);
		if (caret !== undefined && this.contentRoot.activeElement === field) {
			field.setSelectionRange(caret, caret);
		}
		placeholder.hidden = parts.length > 0 || draft !== '';
		this.updateActivation();
		this.updateCompletion();
	}

	private createText(): HTMLElement {
		const node = document.createElement('span');
		node.className = 'text';
		return node;
	}

	private createToken({ option }: TokenPart): TokenView {
		const node = instantiate(this.tokenTemplate);
		return { node, icon: part(node, '.token-icon'), words: part(node, '.words'), optionId: option.id };
	}

	private updateTokens(): void {
		for (const { key, option } of this.tokens()) {
			const view = this.tokenViews.get(key);
			if (!view) {
				continue;
			}
			if (view.optionId !== option.id) {
				const words = view.words.cloneNode();
				view.words.replaceWith(words);
				view.words = words as HTMLElement;
				view.optionId = option.id;
			}
			setText(view.words, option.label);
			view.node.dataset.kind = option.kind;
			this.updateGlyph(view.icon, option.kind);
			const names: Record<string, string> = { kind: this.labels[option.kind], label: option.label };
			view.node.setAttribute('aria-label', this.labels.token.replace(/\{(kind|label)\}/g, (_, name: string) => names[name]));
		}
	}

	private updateTokenStates(): void {
		for (const [key, { node }] of this.tokenViews) {
			node.setAttribute('aria-expanded', String(key === this.openMenu?.key));
		}
	}

	private updateGlyph(holder: HTMLElement, kind: AutomationKind): void {
		if (holder.firstElementChild?.getAttribute('data-kind') !== kind) {
			const glyph = this.glyphTemplates?.content.querySelector(`[data-kind="${kind}"]`);
			holder.replaceChildren(...glyph ? [glyph.cloneNode(true)] : []);
		}
	}

	/** The rest of the active option, which shows as faint text after a caret at the end of the draft. */
	private ghostText(completion: Completion): string {
		const { field } = this;
		const atEnd = field?.selectionStart === field?.value.length && field?.selectionEnd === field?.value.length;
		return this.focused && atEnd ? this.activeOption(completion).label.slice(completion.typed.length) : '';
	}

	/** The faint text, the list and the hint. */
	private updateCompletion(): void {
		const { ghost, hint, suggestions, field } = this;
		if (!ghost || !hint || !suggestions || !field) {
			return;
		}
		const completion = this.completion();
		const ghostText = completion ? this.ghostText(completion) : '';
		setText(ghost, ghostText);
		setText(hint, ghostText !== '' && this.shownActivation() === null ? this.labels.completeHint : '');
		const listShows = this.listShows(completion);
		field.setAttribute('aria-expanded', String(listShows));
		suggestions.hidden = !listShows;
		if (listShows) {
			this.updateSuggestions(suggestions, completion);
		}
	}

	private updateSuggestions(list: HTMLElement, completion: Completion): void {
		const { options, typed } = completion;
		const active = this.activeOption(completion);
		dropViews(this.suggestionViews, options.map(({ id }) => id));
		const nodes = options.map((option) => {
			const view = this.suggestionViews.get(option.id) ?? this.createSuggestion();
			this.suggestionViews.set(option.id, view);
			this.updateGlyph(view.icon, option.kind);
			setText(view.typed, option.label.slice(0, typed.length));
			setText(view.rest, option.label.slice(typed.length));
			setText(view.hint, option.hint ?? '');
			view.node.setAttribute('aria-selected', String(option === active));
			return view.node;
		});
		orderChildren(list, nodes, this.suggestionHighlight, null);
		placeHighlight(this.suggestionHighlight, this.suggestionViews.get(active.id)?.node);
	}

	private createSuggestion(): SuggestionView {
		const node = instantiate(this.suggestionTemplate);
		return { node, icon: part(node, '.suggestion-icon'), typed: part(node, '.typed'), rest: part(node, '.rest'), hint: part(node, '.suggestion-hint') };
	}

	/** The rows of the open menu. Its active row stays while its option does, and is the first one otherwise. */
	private updateMenu(): void {
		const { menu, menuKind, choices, openMenu, removeRow } = this;
		const token = this.menuToken();
		if (!menu || !menuKind || !choices || !openMenu || !token) {
			return;
		}
		const options = this.alternatives(token);
		const active = openMenu.active === null ? null : (options.find(({ id }) => id === openMenu.active) ?? options.at(0))?.id ?? null;
		this.openMenu = { ...openMenu, active };
		const kind = this.labels[token.option.kind];
		setText(menuKind, kind);
		menu.setAttribute('aria-label', this.labels.changeKind.replaceAll('{kind}', () => kind.toLowerCase()));
		dropViews(this.choiceViews, options.map(({ id }) => id));
		const nodes = options.map(({ id, label }) => {
			const view = this.choiceViews.get(id) ?? this.createChoice();
			this.choiceViews.set(id, view);
			setText(view.label, label);
			view.node.setAttribute('aria-checked', String(id === token.option.id));
			return view.node;
		});
		orderChildren(choices, nodes, this.choiceHighlight, null);
		const row = active === null ? removeRow : this.choiceViews.get(active)?.node;
		if (row) {
			menu.setAttribute('aria-activedescendant', row.id);
			placeHighlight(this.choiceHighlight, row);
		}
	}

	private createChoice(): ChoiceView {
		const node = instantiate(this.choiceTemplate);
		node.id = `choice-${this.nextKey++}`;
		return { node, label: part(node, '.choice-label') };
	}

	/** "Turn on" or the switch. Focus moves from the one that goes to the one that comes. */
	private updateActivation(): void {
		const { turnOnButton, activationGroup, statusText, switchButton } = this;
		if (!turnOnButton || !activationGroup || !statusText || !switchButton) {
			return;
		}
		const shown = this.shownActivation();
		const ready = this.isReady();
		setText(statusText, shown === 'on' ? this.labels.on : this.labels.off);
		switchButton.setAttribute('aria-checked', String(shown === 'on'));
		const focused = this.contentRoot.activeElement;
		const losesFocus = (focused === turnOnButton && (shown !== null || !ready)) || (focused === switchButton && shown === null);
		if (shown !== null) {
			activationGroup.hidden = false;
		} else {
			turnOnButton.hidden = false;
			if (ready) {
				turnOnButton.disabled = false;
			}
		}
		if (losesFocus) {
			(shown !== null ? switchButton : ready ? turnOnButton : this.field)?.focus({ preventScroll: true });
		}
		activationGroup.hidden = shown === null;
		turnOnButton.hidden = shown !== null;
		turnOnButton.disabled = !ready;
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-automation-sentence': BuiAutomationSentence;
	}
}
