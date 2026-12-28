// <bui-prompt-bar>: a composer with attachments, an @ menu of data sources, a
// / menu of commands, a model picker, a dictation button and send.
// Ported from Beautiful UI at d89776f, components/primitives/PromptBar.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0017-prompt-bar.md
// and, for the sweep, in docs/decisions/0036-prompt-bar-sweep.md.

import { AttributeType, BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { orderChildren } from '../../internal/keyed-list.js';
import { isBlank, setText } from '../../internal/text.js';
import template from './bui-prompt-bar.html?raw';
import style from './bui-prompt-bar.css?inline';

/** A row of the `@` menu and of the menu behind the plus button. */
export interface PromptBarSource {
	key: string;
	/** Shown in the row, matched against what follows `@`, and written into the draft after an `@`. */
	name: string;
	desc: string;
	/** Picking the row asks the host for attachments instead of writing its name. */
	attach?: boolean;
	/** The source needs a connection: until `connected`, picking the row asks the host for one. */
	connect?: boolean;
	connected?: boolean;
}

/** A row of the `/` menu. */
export interface PromptBarCommand {
	key: string;
	/** Shown in the row and written into the draft as it is, such as `/compare`. */
	name: string;
	desc: string;
}

/** A row of the model menu. */
export interface PromptBarModel {
	key: string;
	name: string;
	/** Shown after the name, in the muted ink. */
	tag: string;
}

/** A chip above the field. */
export interface PromptBarAttachment {
	id: string;
	name: string;
}

/** Every visible string and accessible name the element owns. */
export interface PromptBarLabels {
	/** The field's placeholder, unless the `placeholder` attribute gives one. */
	placeholder: string;
	/** The field's placeholder while `listening`. */
	listening: string;
	/** The field's name. */
	field: string;
	/** The name of the plus button. */
	add: string;
	/** The name of the model button. `{name}` stands for the selected model's name. */
	model: string;
	/** The name of the dictation button while it is not listening. */
	startDictation: string;
	/** The name of the dictation button while it is listening. */
	stopDictation: string;
	/** The name of the send button. */
	send: string;
	/** The name of a chip's remove button. `{name}` stands for the attachment's name. */
	removeAttachment: string;
	/** Shown in the row of a source that needs a connection. */
	connect: string;
	/** Shown in the row of a source that has its connection. */
	connected: string;
	/** Shown when no row matches. `{query}` stands for what was typed after `@` or `/`. */
	noMatches: string;
	/** The line under the sources. */
	sourcesHint: string;
	/** The line under the commands. */
	commandsHint: string;
	/** Shown in place of an attachment's name that shows nothing. */
	blankAttachment: string;
}

/** The defaults. All but `model` and `blankAttachment` are upstream's. */
export const defaultPromptBarLabels: Readonly<PromptBarLabels> = Object.freeze({
	placeholder: 'Write a message…',
	listening: 'Listening…',
	field: 'Prompt',
	add: 'Add attachments and sources',
	model: 'Choose model: {name}',
	startDictation: 'Start dictation',
	stopDictation: 'Stop dictation',
	send: 'Send',
	removeAttachment: 'Remove {name}',
	connect: 'Connect',
	connected: 'Connected',
	noMatches: 'No matches for “{query}”',
	sourcesHint: 'Type to search sources & files',
	commandsHint: 'Type to search commands',
	blankAttachment: 'Untitled file',
});

/** Detail of `prompt-sent`: the trimmed draft, the ids of the attachments and the key of the selected model, or null without models. */
export interface PromptBarPromptSentDetail {
	text: string;
	attachments: string[];
	model: string | null;
}

/** Detail of `model-selected`: the key of the model the user picked. */
export interface PromptBarModelSelectedDetail {
	key: string;
}

/** Detail of `attachment-removed`: the id of the attachment whose chip the user removed. */
export interface PromptBarAttachmentRemovedDetail {
	id: string;
}

/** Detail of `source-connect-requested`: the key of the source the user wants connected. */
export interface PromptBarSourceConnectRequestedDetail {
	key: string;
}

/** Detail of `dictation-toggled`: whether the element is listening now. */
export interface PromptBarDictationToggledDetail {
	listening: boolean;
}

/** The events the element dispatches. Each bubbles, crosses shadow roots and cannot be canceled. */
export interface PromptBarEventMap {
	'prompt-sent': CustomEvent<PromptBarPromptSentDetail>;
	'model-selected': CustomEvent<PromptBarModelSelectedDetail>;
	'attach-requested': CustomEvent<null>;
	'attachment-removed': CustomEvent<PromptBarAttachmentRemovedDetail>;
	'source-connect-requested': CustomEvent<PromptBarSourceConnectRequestedDetail>;
	'dictation-toggled': CustomEvent<PromptBarDictationToggledDetail>;
}

const labelKeys = Object.keys(defaultPromptBarLabels);

function isLabelKey(key: string): key is keyof PromptBarLabels {
	return labelKeys.includes(key);
}

/** The entries of a list a setter was given, each as a record. Throws a TypeError for anything else. */
function parseEntries(method: string, entries: unknown): Record<string, unknown>[] {
	if (!Array.isArray(entries)) {
		throw new TypeError(`${method}() expects an array.`);
	}
	const parsed: Record<string, unknown>[] = [];
	for (let index = 0; index < entries.length; index++) {
		const entry: unknown = entries[index];
		if (typeof entry !== 'object' || entry === null) {
			throw new TypeError(`${method}() expects entry ${index} to be an object.`);
		}
		parsed.push(entry as Record<string, unknown>);
	}
	return parsed;
}

/** Throws a TypeError unless `value` is a string that is not empty and is not in `seen`, then adds it. */
function parseIdentity(method: string, name: string, index: number, value: unknown, seen: Set<string>): string {
	if (typeof value !== 'string' || value === '') {
		throw new TypeError(`${method}() expects the ${name} of entry ${index} to be a string that is not empty.`);
	}
	if (seen.has(value)) {
		throw new TypeError(`${method}() got the ${name} "${value}" more than once.`);
	}
	seen.add(value);
	return value;
}

/** Throws a TypeError unless `value` is a string that shows some text: the host writes these names itself. */
function parseOwnName(method: string, index: number, value: unknown): string {
	if (typeof value !== 'string' || isBlank(value)) {
		throw new TypeError(`${method}() expects the name of entry ${index} to be a string with visible text.`);
	}
	return value;
}

function parseText(method: string, name: string, index: number, value: unknown): string {
	if (typeof value !== 'string') {
		throw new TypeError(`${method}() expects the ${name} of entry ${index} to be a string.`);
	}
	return value;
}

function parseFlag(method: string, name: string, index: number, value: unknown): boolean {
	if (value !== undefined && typeof value !== 'boolean') {
		throw new TypeError(`${method}() expects the ${name} of entry ${index} to be a boolean, if any.`);
	}
	return value === true;
}

function parseSources(sources: unknown): PromptBarSource[] {
	const method = 'setSources';
	const seen = new Set<string>();
	return parseEntries(method, sources).map(({ key, name, desc, attach, connect, connected }, index) => ({
		key: parseIdentity(method, 'key', index, key, seen),
		name: parseOwnName(method, index, name),
		desc: parseText(method, 'desc', index, desc),
		attach: parseFlag(method, 'attach', index, attach),
		connect: parseFlag(method, 'connect', index, connect),
		connected: parseFlag(method, 'connected', index, connected),
	}));
}

function parseCommands(commands: unknown): PromptBarCommand[] {
	const method = 'setCommands';
	const seen = new Set<string>();
	return parseEntries(method, commands).map(({ key, name, desc }, index) => ({
		key: parseIdentity(method, 'key', index, key, seen),
		name: parseOwnName(method, index, name),
		desc: parseText(method, 'desc', index, desc),
	}));
}

function parseModels(models: unknown): PromptBarModel[] {
	const method = 'setModels';
	const seen = new Set<string>();
	return parseEntries(method, models).map(({ key, name, tag }, index) => ({
		key: parseIdentity(method, 'key', index, key, seen),
		name: parseOwnName(method, index, name),
		tag: parseText(method, 'tag', index, tag),
	}));
}

/** Attachments are data: a name that shows nothing is kept, and shown under the `blankAttachment` label. */
function parseAttachments(attachments: unknown): PromptBarAttachment[] {
	const method = 'setAttachments';
	const seen = new Set<string>();
	return parseEntries(method, attachments).map(({ id, name }, index) => ({
		id: parseIdentity(method, 'id', index, id, seen),
		name: parseText(method, 'name', index, name),
	}));
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): Partial<PromptBarLabels> {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: Partial<PromptBarLabels> = {};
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

/** The last `@word` or `/word` of a draft, if the draft ends in one. */
interface Token {
	readonly kind: 'at' | 'slash';
	/** What follows the `@` or `/`, in lower case. */
	readonly query: string;
	/** Where the `@` or `/` is in the draft. */
	readonly start: number;
}

/** Upstream's `parseToken`: the token must start the draft or follow white space, and must end the draft. */
function parseToken(draft: string): Token | null {
	const match = /(^|\s)([@/])([\w-]*)$/.exec(draft);
	if (!match) {
		return null;
	}
	return {
		kind: match[2] === '@' ? 'at' : 'slash',
		query: match[3].toLowerCase(),
		start: match.index + match[1].length,
	};
}

/** Puts `value` where `placeholder` stands in `pattern`. A pattern without the placeholder shows as it is. */
function fill(pattern: string, placeholder: string, value: string): string {
	const at = pattern.indexOf(placeholder);
	return at < 0 ? pattern : pattern.slice(0, at) + value + pattern.slice(at + placeholder.length);
}

/** The first element on the event's path that matches `selector`. The path, since an icon the host slots into a row is no descendant of the row. */
function pressed(event: Event, selector: string): Element | null {
	return event.composedPath().find((node): node is Element => node instanceof Element && node.matches(selector)) ?? null;
}

function setAttribute(element: Element, name: string, value: string): void {
	if (element.getAttribute(name) !== value) {
		element.setAttribute(name, value);
	}
}

function setHidden(element: HTMLElement, hidden: boolean): void {
	if (element.hidden !== hidden) {
		element.hidden = hidden;
	}
}

/** A copy of the one element a template of the element's own holds. */
function instantiate(source: HTMLTemplateElement | null): HTMLElement {
	const node = source?.content.firstElementChild?.cloneNode(true);
	if (!(node instanceof HTMLElement)) {
		throw new Error('<bui-prompt-bar> is missing one of its templates.');
	}
	return node;
}

/** The part of a template's copy that matches `selector`. */
function part<Part extends Element = HTMLElement>(node: HTMLElement, selector: string): Part {
	const found = node.querySelector<Part>(selector);
	if (!found) {
		throw new Error(`<bui-prompt-bar> is missing "${selector}" in one of its templates.`);
	}
	return found;
}

/** The inline padding of the field beside the controls, in CSS pixels. Upstream adds it to the draft's width, also when tall. */
const fieldInlinePadding = 8;

/**
 * Shows a menu's highlight or not, and moves it over `row`, which lies in the
 * same menu. It keeps its place while its menu is closed, so in a menu that
 * opens it glides, unseen, from where it last was, as upstream's does.
 */
function placeHighlight(highlight: HTMLElement, row: HTMLElement | undefined, visible: boolean): void {
	// Before a box is read: a menu that opens then starts from this state, with nothing to fade.
	highlight.toggleAttribute('data-visible', visible);
	if (row) {
		highlight.style.top = `${row.offsetTop}px`;
		highlight.style.height = `${row.offsetHeight}px`;
	}
}

/** The nodes of a source or command row. Sources have a connect text, commands do not. */
interface RowView {
	readonly node: HTMLButtonElement;
	readonly name: HTMLElement;
	readonly desc: HTMLElement;
	readonly connect: HTMLElement | null;
}

interface ModelView {
	readonly node: HTMLButtonElement;
	readonly name: HTMLElement;
	readonly tag: HTMLElement;
}

interface ChipView {
	readonly node: HTMLElement;
	readonly name: HTMLElement;
	readonly remove: HTMLButtonElement;
}

/**
 * A composer: a field that grows with its draft, chips for attachments, a
 * plus button and an `@` menu of sources, a `/` menu of commands, a model
 * picker, a dictation button and send.
 *
 * Host contract:
 * - Attributes, each reflected by a property: `variant` is `rounded` (the
 *   default, and any other value) or `pill`. `tall` (boolean) is the
 *   multi-line layout, with the controls on a row of their own. `placeholder`
 *   replaces the `placeholder` label. `model` holds the key of the selected
 *   model; without it, or with a key no model has, the first model is
 *   selected. `listening` (boolean) shows the dictation button as active.
 * - `setSources(sources)` fills the `@` menu and the menu behind the plus
 *   button, `{ key, name, desc, attach?, connect?, connected? }` each. The
 *   host slots a source's icon as `source-icon-<key>`.
 * - `setCommands(commands)` fills the `/` menu, `{ key, name, desc }` each.
 * - `setModels(models)` fills the model menu, `{ key, name, tag }` each.
 *   Without models there is no model button.
 * - `setAttachments(attachments)` shows a chip for each, `{ id, name }`.
 * - `insertText(text)` adds a transcript at the end of the draft, after one
 *   space when there is a draft, and moves focus to the field, as upstream
 *   does when its sentence lands. It fires nothing and leaves `listening`
 *   alone.
 * - `setLabels(labels)` overrides labels, starting from the defaults, so a
 *   label left out reverts.
 * - `playSweep()` plays upstream's rainbow sweep once across the composer, for
 *   example from a `model-selected` listener for the models the host chooses.
 *   Its code is loaded by the first call that plays. It does nothing while a
 *   sweep plays or loads, while the element is not connected, under reduced
 *   motion and in a browser without WebGL. It fires nothing, and touches
 *   neither the draft, focus nor an open menu.
 * - Typing `@` or `/` at the start of the draft or after white space opens the
 *   matching menu while the draft ends in that word. It lists the sources
 *   whose name holds what follows, or the commands whose name starts with it,
 *   whatever the case. Arrow keys move, Enter or Tab picks, Escape dismisses.
 *   A picked source writes `@` and its name into the draft in place of the
 *   word; a picked command writes its name.
 * - `attach-requested` fires when the user picks a source marked `attach`.
 *   The host answers with `setAttachments()`.
 * - `source-connect-requested` fires with `{ key }` when the user picks a
 *   source marked `connect` that is not `connected`. Nothing is written and
 *   the menu stays open. The host answers with `setSources()`.
 * - `attachment-removed` fires with `{ id }` when the user removes a chip.
 *   The element has removed it from its list by then.
 * - `model-selected` fires with `{ key }` when the user picks a model other
 *   than the selected one. The element has set `model` by then.
 * - `dictation-toggled` fires with `{ listening }` when the user presses the
 *   dictation button. The element has set or removed `listening` by then. The
 *   host does the listening, calls `insertText()` and removes `listening`.
 * - `prompt-sent` fires with `{ text, attachments, model }`, once per send:
 *   Enter in the field without Shift, or the send button. The element has
 *   emptied the draft and the attachments and closed the menus by then. Send
 *   is disabled, and Enter sends nothing, while the trimmed draft is empty and
 *   there is no attachment. Shift+Enter adds a line.
 * - The setters throw a TypeError for input of the wrong shape and keep the
 *   state they had: for an empty or repeated key or id, and for a source,
 *   command, model or label whose name shows nothing. An attachment whose
 *   name shows nothing is kept and shown as the `blankAttachment` label. They
 *   work before or after the element connects, once it is defined. The
 *   element keeps copies. None fires an event, and neither does an attribute.
 * - Each event fires once per action, after the element shows the change.
 *   Each detail is a new object, so a listener cannot change the element's
 *   state through it.
 *
 * Identity: sources, commands and models are matched by `key`, attachments by
 * `id`. An entry keeps its nodes while a list holds its key, wherever it
 * moves, and only a new attachment animates in. A row the query filters out is
 * hidden, not removed.
 *
 * The draft is the field's own value. Only the user's typing, a pick,
 * `insertText()` and a send write to it, so the draft, the caret, a selection
 * and an open menu survive every other method and attribute.
 *
 * Focus: the field keeps focus while the `@` and `/` menus are used. The model
 * menu takes focus when it opens: arrow keys move through it, and Escape
 * closes it and returns focus to the model button. When a control that has
 * focus goes or is disabled, focus moves to the field first: a removed chip,
 * a row an update removes, the send button after a send.
 *
 * Layout: a draft that no longer fits beside the controls, or that has a
 * line break, moves the field above them, where it grows with its lines and
 * then scrolls. The element measures this when the draft changes, as upstream
 * does, and when the models or the labels change. It does not follow its own
 * width.
 *
 * Reduced motion: the menus, a new chip and every transition show at once, and
 * no sweep plays.
 *
 * `addEventListener()` knows the detail type of every event.
 */
@customElement('bui-prompt-bar')
export class BuiPromptBar extends BaseComponentElement<PromptBarEventMap> {
	/** `rounded` or `pill`. Reflects the `variant` attribute. Any other value is `rounded`. */
	@bindAttribute('variant')
	accessor variant = 'rounded';

	/** The multi-line layout: a taller field, with the controls on a row of their own. Reflects the `tall` attribute. */
	@bindAttribute('tall', { type: AttributeType.Boolean })
	accessor tall = false;

	/** The field's placeholder. Reflects the `placeholder` attribute. Without the attribute the `placeholder` label shows. */
	@bindAttribute('placeholder')
	accessor placeholder = '';

	/** The key of the selected model. Reflects the `model` attribute. Without it, or with a key no model has, the first model is selected. */
	@bindAttribute('model')
	accessor model = '';

	/** Whether the dictation button shows as listening. Reflects the `listening` attribute. */
	@bindAttribute('listening', { type: AttributeType.Boolean })
	accessor listening = false;

	@bindTemplateElement('.anchor')
	private anchor: HTMLElement | null = null;

	@bindTemplateElement('.menu')
	private menu: HTMLElement | null = null;

	@bindTemplateElement('.menu .highlight')
	private highlight: HTMLElement | null = null;

	@bindTemplateElement('.source-rows')
	private sourceList: HTMLElement | null = null;

	@bindTemplateElement('.command-rows')
	private commandList: HTMLElement | null = null;

	@bindTemplateElement('.empty')
	private empty: HTMLElement | null = null;

	@bindTemplateElement('.hint')
	private hint: HTMLElement | null = null;

	@bindTemplateElement('.model-menu')
	private modelMenu: HTMLElement | null = null;

	@bindTemplateElement('.model-menu .highlight')
	private modelHighlight: HTMLElement | null = null;

	@bindTemplateElement('.model-rows')
	private modelList: HTMLElement | null = null;

	@bindTemplateElement('.composer')
	private composer: HTMLElement | null = null;

	@bindTemplateElement('.measure')
	private measure: HTMLElement | null = null;

	@bindTemplateElement('.attachments')
	private attachmentList: HTMLElement | null = null;

	@bindTemplateElement('.controls')
	private controls: HTMLElement | null = null;

	@bindTemplateElement('.add')
	private addButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.field')
	private field: HTMLTextAreaElement | null = null;

	@bindTemplateElement('.model')
	private modelButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.model-name')
	private modelName: HTMLElement | null = null;

	@bindTemplateElement('.dictate')
	private dictateButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.send')
	private sendButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.source-template')
	private sourceTemplate: HTMLTemplateElement | null = null;

	@bindTemplateElement('.command-template')
	private commandTemplate: HTMLTemplateElement | null = null;

	@bindTemplateElement('.model-template')
	private modelTemplate: HTMLTemplateElement | null = null;

	@bindTemplateElement('.chip-template')
	private chipTemplate: HTMLTemplateElement | null = null;

	private sources: readonly PromptBarSource[] = [];

	private commands: readonly PromptBarCommand[] = [];

	private models: readonly PromptBarModel[] = [];

	private attachments: readonly PromptBarAttachment[] = [];

	private labels: Readonly<Partial<PromptBarLabels>> = {};

	private readonly sourceViews = new Map<string, RowView>();

	private readonly commandViews = new Map<string, RowView>();

	private readonly modelViews = new Map<string, ModelView>();

	private readonly chipViews = new Map<string, ChipView>();

	/** Escape dismissed the menu of the word being typed. The next edit or pick brings it back. */
	private dismissed = false;

	/** The plus button's menu is open. */
	private plusOpen = false;

	private modelOpen = false;

	/** The place of the active row among the rows that show. Enter and Tab pick it. */
	private active = 0;

	/** The pointer or an arrow key has pointed at a row, so the highlight shows. */
	private engaged = false;

	/** Which menu shows and for which query, to tell when either changes. */
	private shown: { kind: 'at' | 'slash' | null; query: string } = { kind: null, query: '' };

	/** The key of the model the pointer is over. */
	private hoveredModel: string | null = null;

	/** The draft wraps or holds a line break, so the field has a row of its own. */
	private expanded = false;

	/** Whether the document is listened to for a press outside. */
	private watchingOutside = false;

	/** Stops the sweep that plays or whose code is loading. Null without one. */
	private sweep: AbortController | null = null;

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	/** Supplies the sources. A source keeps its row while the list holds its key. The element keeps a copy. */
	setSources(sources: readonly PromptBarSource[]): void {
		this.sources = parseSources(sources);
		if (this.live) {
			this.reconcileSources();
			this.updateMenu();
		}
	}

	/** Supplies the commands. A command keeps its row while the list holds its key. The element keeps a copy. */
	setCommands(commands: readonly PromptBarCommand[]): void {
		this.commands = parseCommands(commands);
		if (this.live) {
			this.reconcileCommands();
			this.updateMenu();
		}
	}

	/** Supplies the models. A model keeps its row while the list holds its key. The element keeps a copy. */
	setModels(models: readonly PromptBarModel[]): void {
		this.models = parseModels(models);
		if (this.live) {
			this.reconcileModels();
			this.updateModel();
			// The model button is as wide as its name, and the field has the room it leaves.
			this.measureField();
		}
	}

	/** Supplies the attachments. An attachment keeps its chip while the list holds its id. The element keeps a copy. */
	setAttachments(attachments: readonly PromptBarAttachment[]): void {
		this.attachments = parseAttachments(attachments);
		if (this.live) {
			this.reconcileAttachments();
			this.updateSend();
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<PromptBarLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateLabels();
			// The placeholder is a label, and the field is as tall as it needs.
			this.measureField();
		}
	}

	/**
	 * Adds `text` at the end of the draft, after one space when there is a
	 * draft, and moves focus to the field, as upstream does when its dictated
	 * sentence lands.
	 */
	insertText(text: string): void {
		if (typeof text !== 'string') {
			throw new TypeError('insertText() expects a string.');
		}
		// The field is in the tree from the start. Its binding is set when the element connects.
		const field = this.field ?? this.contentRoot.querySelector<HTMLTextAreaElement>('.field');
		if (!field) {
			return;
		}
		field.value = field.value ? `${field.value.trimEnd()} ${text}` : text;
		if (this.live) {
			this.updateDraft();
			field.focus();
		}
	}

	/** Plays one rainbow sweep across the composer, unless one plays already, the element is not connected or the person prefers reduced motion. */
	playSweep(): void {
		if (this.sweep || !this.live || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			return;
		}
		this.sweep = new AbortController();
		void this.runSweep(this.sweep);
	}

	private async runSweep(sweep: AbortController): Promise<void> {
		// The code did not load: nothing plays, and the next call asks for it again.
		const code = await import('./sweep.js').catch(() => null);
		if (code && this.composer && !sweep.signal.aborted) {
			await code.sweepAcross(this.composer, sweep.signal);
		}
		// Not when the element left meanwhile: a new sweep may play by now.
		if (this.sweep === sweep) {
			this.sweep = null;
		}
	}

	/**
	 * Runs on connection and for each change to a bound attribute. Every step
	 * writes only what differs. An attribute does not measure the field again:
	 * upstream measures it when the draft changes, and so does the element.
	 */
	protected render(): void {
		if (!this.live) {
			this.live = true;
			this.reconcileSources();
			this.reconcileCommands();
			this.reconcileModels();
			this.reconcileAttachments();
			this.updateLabels();
			this.updateDraft();
			return;
		}
		this.updateListening();
		this.updateModel();
		this.updateWide();
	}

	protected onConnected(): void {
		this.menu?.addEventListener('click', this.onMenuClick);
		this.menu?.addEventListener('mousedown', this.onMenuMouseDown);
		this.menu?.addEventListener('mouseover', this.onMenuMouseOver);
		this.menu?.addEventListener('mouseleave', this.onMenuMouseLeave);
		this.modelMenu?.addEventListener('click', this.onModelMenuClick);
		this.modelMenu?.addEventListener('mouseover', this.onModelMenuMouseOver);
		this.modelMenu?.addEventListener('mouseleave', this.onModelMenuMouseLeave);
		this.modelMenu?.addEventListener('keydown', this.onModelMenuKeyDown);
		this.attachmentList?.addEventListener('click', this.onAttachmentsClick);
		this.attachmentList?.addEventListener('animationend', this.onChipEntered);
		this.attachmentList?.addEventListener('animationcancel', this.onChipEntered);
		this.addButton?.addEventListener('click', this.onAddClick);
		this.field?.addEventListener('input', this.onFieldInput);
		this.field?.addEventListener('keydown', this.onFieldKeyDown);
		this.modelButton?.addEventListener('click', this.onModelClick);
		this.modelButton?.addEventListener('keydown', this.onModelMenuKeyDown);
		this.dictateButton?.addEventListener('click', this.onDictateClick);
		this.sendButton?.addEventListener('click', this.onSendClick);
	}

	protected onDisconnected(): void {
		this.live = false;
		// A menu left open would be open without its listener for a press outside.
		this.plusOpen = false;
		this.modelOpen = false;
		this.watchOutside(false);
		this.sweep?.abort();
		this.sweep = null;
		this.menu?.removeEventListener('click', this.onMenuClick);
		this.menu?.removeEventListener('mousedown', this.onMenuMouseDown);
		this.menu?.removeEventListener('mouseover', this.onMenuMouseOver);
		this.menu?.removeEventListener('mouseleave', this.onMenuMouseLeave);
		this.modelMenu?.removeEventListener('click', this.onModelMenuClick);
		this.modelMenu?.removeEventListener('mouseover', this.onModelMenuMouseOver);
		this.modelMenu?.removeEventListener('mouseleave', this.onModelMenuMouseLeave);
		this.modelMenu?.removeEventListener('keydown', this.onModelMenuKeyDown);
		this.attachmentList?.removeEventListener('click', this.onAttachmentsClick);
		this.attachmentList?.removeEventListener('animationend', this.onChipEntered);
		this.attachmentList?.removeEventListener('animationcancel', this.onChipEntered);
		this.addButton?.removeEventListener('click', this.onAddClick);
		this.field?.removeEventListener('input', this.onFieldInput);
		this.field?.removeEventListener('keydown', this.onFieldKeyDown);
		this.modelButton?.removeEventListener('click', this.onModelClick);
		this.modelButton?.removeEventListener('keydown', this.onModelMenuKeyDown);
		this.dictateButton?.removeEventListener('click', this.onDictateClick);
		this.sendButton?.removeEventListener('click', this.onSendClick);
	}

	// User actions

	@bind
	private onFieldInput(): void {
		this.dismissed = false;
		this.plusOpen = false;
		this.updateDraft();
	}

	/**
	 * Upstream's key handling. With rows showing, the arrows move the active
	 * row and Enter without Shift, or Tab, picks it. Escape dismisses the menus.
	 * Otherwise Enter without Shift sends, and Shift+Enter adds a line.
	 */
	@bind
	private onFieldKeyDown(event: KeyboardEvent): void {
		// A key that an input method takes to compose text belongs to that text.
		if (event.isComposing) {
			return;
		}
		const rows = this.matchingRows();
		if (rows.length > 0) {
			if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
				event.preventDefault();
				this.engaged = true;
				this.active = (this.active + (event.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length;
				this.updateHighlight();
				return;
			}
			if ((event.key === 'Enter' && !event.shiftKey) || event.key === 'Tab') {
				event.preventDefault();
				this.pick(rows[this.active].key);
				return;
			}
		}
		if (event.key === 'Escape') {
			this.dismissed = true;
			this.closeMenus();
			return;
		}
		if (event.key === 'Enter' && !event.shiftKey) {
			event.preventDefault();
			this.send();
		}
	}

	@bind
	private onMenuClick(event: MouseEvent): void {
		const key = this.rowKey(event);
		if (key !== null) {
			this.pick(key);
		}
	}

	/** A press on a row leaves focus, and so the caret, in the field. */
	@bind
	private onMenuMouseDown(event: MouseEvent): void {
		if (this.rowKey(event) !== null) {
			event.preventDefault();
		}
	}

	@bind
	private onMenuMouseOver(event: MouseEvent): void {
		const key = this.rowKey(event);
		const index = this.matchingRows().findIndex((row) => row.key === key);
		if (index >= 0) {
			this.active = index;
			this.engaged = true;
			this.updateHighlight();
		}
	}

	@bind
	private onMenuMouseLeave(): void {
		this.engaged = false;
		this.updateHighlight();
	}

	/** The plus button closes the model menu, opens or closes the menu of sources and moves focus to the field. */
	@bind
	private onAddClick(): void {
		this.modelOpen = false;
		this.plusOpen = !this.plusOpen;
		this.field?.focus();
		this.updateMenu();
		this.updateModelMenu();
	}

	/** The model button closes the plus button's menu and opens or closes its own, which takes focus as it opens. */
	@bind
	private onModelClick(): void {
		this.plusOpen = false;
		this.modelOpen = !this.modelOpen;
		this.updateMenu();
		this.updateModelMenu();
		if (this.modelOpen) {
			const selected = this.selectedModel();
			(selected ? this.modelViews.get(selected.key) : undefined)?.node.focus();
		}
	}

	@bind
	private onModelMenuClick(event: MouseEvent): void {
		const key = this.modelKey(event);
		if (key === null) {
			return;
		}
		const changed = key !== this.selectedModel()?.key;
		this.modelOpen = false;
		// Focus moves before the menu hides the row that has it.
		this.field?.focus();
		this.updateModelMenu();
		if (changed) {
			this.model = key;
			this.emitEvent('model-selected', { key } satisfies PromptBarModelSelectedDetail);
		}
	}

	@bind
	private onModelMenuMouseOver(event: MouseEvent): void {
		const key = this.modelKey(event);
		if (key !== null) {
			this.hoveredModel = key;
			this.updateModelHighlight();
		}
	}

	@bind
	private onModelMenuMouseLeave(): void {
		this.hoveredModel = null;
		this.updateModelHighlight();
	}

	/** On the model button and in its menu: Escape closes the menu and returns focus to the button, and the arrows move through the rows. */
	@bind
	private onModelMenuKeyDown(event: KeyboardEvent): void {
		if (!this.modelOpen) {
			return;
		}
		if (event.key === 'Escape') {
			this.modelOpen = false;
			this.modelButton?.focus();
			this.updateModelMenu();
			return;
		}
		if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
			return;
		}
		event.preventDefault();
		const rows = this.models.map(({ key }) => this.modelViews.get(key)?.node);
		const from = rows.findIndex((row) => row === this.contentRoot.activeElement);
		const step = event.key === 'ArrowDown' ? 1 : rows.length - 1;
		// From the button, down goes to the first row and up to the last.
		const to = from < 0 ? (event.key === 'ArrowDown' ? 0 : rows.length - 1) : (from + step) % rows.length;
		rows[to]?.focus();
	}

	@bind
	private onAttachmentsClick(event: MouseEvent): void {
		const button = pressed(event, '.chip-remove');
		const removed = [...this.chipViews].find(([, view]) => view.remove === button);
		if (!removed) {
			return;
		}
		const [id] = removed;
		// Before the button goes. Not every browser gives a pressed button focus, so it may be on the page already.
		this.field?.focus();
		this.attachments = this.attachments.filter((attachment) => attachment.id !== id);
		this.reconcileAttachments();
		this.updateSend();
		this.emitEvent('attachment-removed', { id } satisfies PromptBarAttachmentRemovedDetail);
	}

	/** A chip's entrance is over. Without its mark, a later move does not play it again. */
	@bind
	private onChipEntered(event: AnimationEvent): void {
		if (event.target instanceof HTMLElement) {
			event.target.removeAttribute('data-entering');
		}
	}

	@bind
	private onDictateClick(): void {
		const listening = !this.listening;
		this.listening = listening;
		this.emitEvent('dictation-toggled', { listening } satisfies PromptBarDictationToggledDetail);
	}

	@bind
	private onSendClick(): void {
		this.send(true);
	}

	/** A press outside the element closes the plus button's menu and the model menu. */
	@bind
	private onDocumentPointerDown(event: PointerEvent): void {
		if (!event.composedPath().includes(this)) {
			this.closeMenus();
		}
	}

	/** The key of the source or command row an event landed in, or null. */
	private rowKey(event: Event): string | null {
		const row = pressed(event, '.row');
		const views = this.menuKind() === 'slash' ? this.commandViews : this.sourceViews;
		return [...views].find(([, view]) => view.node === row)?.[0] ?? null;
	}

	/** The key of the model row an event landed in, or null. */
	private modelKey(event: Event): string | null {
		const row = pressed(event, '.model-row');
		return [...this.modelViews].find(([, view]) => view.node === row)?.[0] ?? null;
	}

	/**
	 * Picks a row of the open menu, as upstream's `pick` does. A source marked
	 * `attach` asks the host for attachments and takes the typed word away. A
	 * source that still needs its connection asks for that, and nothing else
	 * changes. Any other source writes `@` and its name in place of the typed
	 * word, and a command its name. Then the menu closes and focus is in the field.
	 */
	private pick(key: string): void {
		const { field } = this;
		const kind = this.menuKind();
		if (!field || kind === null) {
			return;
		}
		const source = kind === 'at' ? this.sources.find((entry) => entry.key === key) : undefined;
		const command = kind === 'slash' ? this.commands.find((entry) => entry.key === key) : undefined;
		if (source?.connect && !source.connected && !source.attach) {
			this.emitEvent('source-connect-requested', { key } satisfies PromptBarSourceConnectRequestedDetail);
			return;
		}
		const token = this.token();
		const before = token ? field.value.slice(0, token.start) : field.value;
		if (source?.attach) {
			if (token) {
				field.value = before;
			}
		} else if (source) {
			field.value = `${before}@${source.name} `;
		} else if (command) {
			field.value = `${before}${command.name} `;
		} else {
			return;
		}
		this.plusOpen = false;
		this.dismissed = false;
		field.focus();
		this.updateDraft();
		if (source?.attach) {
			this.emitEvent('attach-requested', null);
		}
	}

	/** Sends the trimmed draft and the attachments, if there is either: both are emptied, the menus close and the host is told once. */
	private send(fromButton = false): void {
		const { field } = this;
		if (!field || !this.canSend()) {
			return;
		}
		const detail: PromptBarPromptSentDetail = {
			text: field.value.trim(),
			attachments: this.attachments.map(({ id }) => id),
			model: this.selectedModel()?.key ?? null,
		};
		field.value = '';
		this.attachments = [];
		this.plusOpen = false;
		this.modelOpen = false;
		this.reconcileAttachments();
		this.updateDraft();
		this.updateModelMenu();
		if (fromButton) {
			// The button is disabled now. Not every browser gave it focus when it was pressed.
			field.focus();
		}
		this.emitEvent('prompt-sent', detail);
	}

	/** Closes the plus button's menu and the model menu. The menu of a typed word stays until it is dismissed. */
	private closeMenus(): void {
		this.plusOpen = false;
		this.modelOpen = false;
		this.updateMenu();
		this.updateModelMenu();
	}

	// State

	private token(): Token | null {
		return this.dismissed || !this.field ? null : parseToken(this.field.value);
	}

	/** Which menu shows: the sources behind the plus button, else the one the typed word asks for. */
	private menuKind(): 'at' | 'slash' | null {
		return this.plusOpen ? 'at' : this.token()?.kind ?? null;
	}

	/** What the rows are matched against. The plus button's menu lists every source. */
	private query(): string {
		return this.plusOpen ? '' : this.token()?.query ?? '';
	}

	/**
	 * The rows that show, in order: the sources whose name holds the query, or
	 * the commands whose name starts with it, after the slash if it has one.
	 * Case is ignored. Upstream compares a command's name as written, so a
	 * capital in one hides it for good (decision 0017).
	 */
	private matchingRows(): ReadonlyArray<PromptBarSource | PromptBarCommand> {
		const query = this.query();
		switch (this.menuKind()) {
			case 'at':
				return this.sources.filter(({ name }) => name.toLowerCase().includes(query));
			case 'slash':
				return this.commands.filter(({ name }) => name.replace(/^\//, '').toLowerCase().startsWith(query));
			default:
				return [];
		}
	}

	/** The model `model` names, else the first one, else none. */
	private selectedModel(): PromptBarModel | undefined {
		const key = this.getAttribute('model');
		return this.models.find((model) => model.key === key) ?? this.models[0];
	}

	private canSend(): boolean {
		return (this.field?.value.trim() ?? '') !== '' || this.attachments.length > 0;
	}

	// Focus

	/** Moves focus to the field if the control that has it is about to go: one for which `losing` is true. It moves first, so focus never falls to the page. */
	private keepFocus(losing: (focused: Element) => boolean): void {
		const focused = this.live ? this.contentRoot.activeElement : null;
		if (focused && focused !== this.field && losing(focused)) {
			this.field?.focus({ preventScroll: true });
		}
	}

	// DOM updates

	private label(key: keyof PromptBarLabels): string {
		return this.labels[key] ?? defaultPromptBarLabels[key];
	}

	/** Everything that follows from the draft: whether it can be sent, which menu it asks for and how much room it needs. */
	private updateDraft(): void {
		this.updateSend();
		this.updateMenu();
		this.measureField();
	}

	/** Send is disabled while there is neither a draft nor an attachment. Focus leaves the button before it is disabled. */
	private updateSend(): void {
		const { sendButton, composer } = this;
		if (!sendButton || !composer) {
			return;
		}
		const disabled = !this.canSend();
		if (disabled) {
			this.keepFocus((focused) => focused === sendButton);
		}
		sendButton.disabled = disabled;
		composer.toggleAttribute('data-attached', this.attachments.length > 0);
	}

	/** Shows the menu the draft or the plus button asks for, with the rows that match, the message when none does, and its hint. */
	private updateMenu(): void {
		const { menu, empty, hint, addButton } = this;
		if (!menu || !empty || !hint || !addButton) {
			return;
		}
		const kind = this.menuKind();
		const query = this.query();
		if (kind !== this.shown.kind || query !== this.shown.query) {
			// A new menu or a new query starts from its first row, with no highlight, as upstream's does.
			this.shown = { kind, query };
			this.active = 0;
			this.engaged = false;
		}
		const rows = new Set(this.matchingRows().map(({ key }) => key));
		if (this.active >= rows.size) {
			this.active = 0;
		}
		const views = kind === 'slash' ? this.commandViews : this.sourceViews;
		this.keepFocus((focused) => menu.contains(focused) && (kind === null || ![...views].some(([key, view]) => rows.has(key) && view.node === focused)));
		setAttribute(addButton, 'aria-expanded', String(this.plusOpen));
		this.watchOutside(this.plusOpen || this.modelOpen);
		setHidden(menu, kind === null);
		if (kind === null) {
			return;
		}
		setAttribute(menu, 'data-kind', kind);
		for (const [key, view] of views) {
			setHidden(view.node, !rows.has(key));
		}
		setHidden(empty, rows.size > 0);
		setText(empty, fill(this.label('noMatches'), '{query}', query));
		setText(hint, this.label(kind === 'at' ? 'sourcesHint' : 'commandsHint'));
		this.updateHighlight();
	}

	/** Puts the highlight on the active row. It shows once the pointer or an arrow key has pointed at a row. */
	private updateHighlight(): void {
		const { highlight } = this;
		const kind = this.menuKind();
		if (!highlight || kind === null) {
			return;
		}
		const rows = this.matchingRows();
		const views = kind === 'slash' ? this.commandViews : this.sourceViews;
		const row = rows[this.active] ? views.get(rows[this.active].key)?.node : undefined;
		placeHighlight(highlight, row, this.engaged && rows.length > 0);
	}

	/** Shows which model is selected: on the model button and in the menu. Without models there is no button. */
	private updateModel(): void {
		const { modelButton, modelName } = this;
		if (!modelButton || !modelName) {
			return;
		}
		const selected = this.selectedModel();
		if (!selected) {
			this.modelOpen = false;
			this.keepFocus((focused) => focused === modelButton);
		}
		setHidden(modelButton, !selected);
		setText(modelName, selected?.name ?? '');
		setAttribute(modelButton, 'aria-label', fill(this.label('model'), '{name}', selected?.name ?? ''));
		for (const [key, view] of this.modelViews) {
			if (key === selected?.key) {
				setAttribute(view.node, 'aria-current', 'true');
			} else if (view.node.hasAttribute('aria-current')) {
				view.node.removeAttribute('aria-current');
			}
		}
		this.updateModelMenu();
	}

	private updateModelMenu(): void {
		const { modelMenu, modelButton } = this;
		if (!modelMenu || !modelButton) {
			return;
		}
		if (!this.modelOpen) {
			this.hoveredModel = null;
			this.keepFocus((focused) => modelMenu.contains(focused));
		}
		setAttribute(modelButton, 'aria-expanded', String(this.modelOpen));
		this.watchOutside(this.plusOpen || this.modelOpen);
		setHidden(modelMenu, !this.modelOpen);
		this.placeModelMenu();
		this.updateModelHighlight();
	}

	/**
	 * Puts the open model menu above the model button, its left edge on the
	 * button's, and inside the element's own width, as upstream measures it.
	 */
	private placeModelMenu(): void {
		const { anchor, modelMenu, modelButton } = this;
		if (!anchor || !modelMenu || !modelButton || !this.modelOpen) {
			return;
		}
		const box = anchor.getBoundingClientRect();
		const trigger = modelButton.getBoundingClientRect();
		modelMenu.style.left = `${Math.max(0, Math.min(trigger.left - box.left, box.width - modelMenu.offsetWidth))}px`;
		modelMenu.style.bottom = `${box.bottom - trigger.top}px`;
	}

	/** The model menu's highlight lies on the row under the pointer, and without one, unseen, on the selected model's. */
	private updateModelHighlight(): void {
		const { modelHighlight } = this;
		if (!modelHighlight || !this.modelOpen) {
			return;
		}
		if (this.hoveredModel !== null && !this.modelViews.has(this.hoveredModel)) {
			this.hoveredModel = null;
		}
		const row = this.modelViews.get(this.hoveredModel ?? this.selectedModel()?.key ?? '')?.node;
		placeHighlight(modelHighlight, row, this.hoveredModel !== null);
	}

	private updateListening(): void {
		const { field, dictateButton } = this;
		if (!field || !dictateButton) {
			return;
		}
		const { listening } = this;
		const placeholder = this.getAttribute('placeholder') ?? this.label('placeholder');
		setAttribute(field, 'placeholder', listening ? this.label('listening') : placeholder);
		setAttribute(dictateButton, 'aria-pressed', String(listening));
		setAttribute(dictateButton, 'aria-label', this.label(listening ? 'stopDictation' : 'startDictation'));
	}

	/**
	 * Upstream's layout step, which runs when the draft changes. The draft
	 * moves above the controls once it holds a line break or is wider than the
	 * room beside them. The field is as tall as what it holds, between the
	 * least and the greatest height its style sets, and scrolls beyond that.
	 * It also runs when the host supplies models or labels, which upstream has
	 * fixed in its source. Nothing is measured while the element takes no room.
	 */
	private measureField(): void {
		const { field, controls, measure, addButton, modelButton, dictateButton, sendButton } = this;
		if (!this.live || !field || !controls || !measure || !addButton || !modelButton || !dictateButton || !sendButton || controls.clientWidth === 0) {
			return;
		}
		setText(measure, field.value);
		const taken = addButton.offsetWidth + modelButton.offsetWidth + dictateButton.offsetWidth + sendButton.offsetWidth;
		const gaps = 4 * parseFloat(getComputedStyle(controls).columnGap);
		this.expanded = field.value.includes('\n') || measure.offsetWidth + fieldInlinePadding > controls.clientWidth - taken - gaps;
		this.updateWide();
		field.style.height = '0';
		const height = field.scrollHeight;
		field.style.height = `${height}px`;
		field.toggleAttribute('data-scrolls', height > parseFloat(getComputedStyle(field).maxHeight));
	}

	/** The field has a row of its own above the controls when its draft needs one, and always when tall. */
	private updateWide(): void {
		const { composer } = this;
		const wide = this.expanded || this.tall;
		if (composer && wide !== composer.hasAttribute('data-wide')) {
			composer.toggleAttribute('data-wide', wide);
			// The model button has moved to another row.
			this.placeModelMenu();
		}
	}

	private updateLabels(): void {
		const { field, addButton, sendButton } = this;
		if (field) {
			setAttribute(field, 'aria-label', this.label('field'));
		}
		if (addButton) {
			setAttribute(addButton, 'aria-label', this.label('add'));
		}
		if (sendButton) {
			setAttribute(sendButton, 'aria-label', this.label('send'));
		}
		for (const source of this.sources) {
			this.labelSource(source);
		}
		for (const attachment of this.attachments) {
			this.labelAttachment(attachment);
		}
		this.updateListening();
		this.updateModel();
		this.updateMenu();
	}

	/** The connect text of a source's row, which a label decides. */
	private labelSource({ key, connect, connected }: PromptBarSource): void {
		const text = this.sourceViews.get(key)?.connect;
		if (text) {
			setHidden(text, !connect);
			setText(text, connect ? this.label(connected ? 'connected' : 'connect') : '');
			text.toggleAttribute('data-connected', connect === true && connected === true);
		}
	}

	/** The texts of a chip that a label decides: its name when blank, and the name of its remove button. */
	private labelAttachment({ id, name }: PromptBarAttachment): void {
		const view = this.chipViews.get(id);
		if (view) {
			const shown = isBlank(name) ? this.label('blankAttachment') : name;
			setText(view.name, shown);
			setAttribute(view.remove, 'aria-label', fill(this.label('removeAttachment'), '{name}', shown));
		}
	}

	// Lists. Each is matched by key or id: nodes that are gone are removed, new
	// ones are made, and the rest stay. No list is ever cleared and filled again.

	/**
	 * Gives `list` the nodes of `keys`, in order: removes those of `views`
	 * whose key is gone, makes those that are new and moves only what is out of
	 * place, never the node that holds focus.
	 */
	private reconcile<View extends { readonly node: HTMLElement }>(list: HTMLElement | null, views: Map<string, View>, keys: readonly string[], create: (key: string) => View): void {
		if (!list) {
			return;
		}
		const kept = new Set(keys);
		this.keepFocus((focused) => [...views].some(([key, view]) => !kept.has(key) && view.node.contains(focused)));
		for (const [key, view] of views) {
			if (!kept.has(key)) {
				view.node.remove();
				views.delete(key);
			}
		}
		const nodes = keys.map((key) => {
			let view = views.get(key);
			if (!view) {
				view = create(key);
				views.set(key, view);
			}
			return view.node;
		});
		orderChildren(list, nodes, null, this.live ? this.contentRoot.activeElement : null);
	}

	private reconcileSources(): void {
		this.reconcile(this.sourceList, this.sourceViews, this.sources.map(({ key }) => key), (key) => {
			const node = instantiate(this.sourceTemplate) as HTMLButtonElement;
			part<HTMLSlotElement>(node, 'slot').name = `source-icon-${key}`;
			return { node, name: part(node, '.row-name'), desc: part(node, '.row-desc'), connect: part(node, '.row-connect') };
		});
		for (const source of this.sources) {
			const view = this.sourceViews.get(source.key);
			if (view) {
				setText(view.name, source.name);
				setText(view.desc, source.desc);
				this.labelSource(source);
			}
		}
	}

	private reconcileCommands(): void {
		this.reconcile(this.commandList, this.commandViews, this.commands.map(({ key }) => key), () => {
			const node = instantiate(this.commandTemplate) as HTMLButtonElement;
			return { node, name: part(node, '.row-name'), desc: part(node, '.row-desc'), connect: null };
		});
		for (const { key, name, desc } of this.commands) {
			const view = this.commandViews.get(key);
			if (view) {
				setText(view.name, name);
				setText(view.desc, desc);
			}
		}
	}

	private reconcileModels(): void {
		this.reconcile(this.modelList, this.modelViews, this.models.map(({ key }) => key), () => {
			const node = instantiate(this.modelTemplate) as HTMLButtonElement;
			return { node, name: part(node, '.model-row-name'), tag: part(node, '.model-tag') };
		});
		for (const { key, name, tag } of this.models) {
			const view = this.modelViews.get(key);
			if (view) {
				setText(view.name, name);
				setText(view.tag, tag);
			}
		}
	}

	private reconcileAttachments(): void {
		const { attachmentList } = this;
		this.reconcile(attachmentList, this.chipViews, this.attachments.map(({ id }) => id), () => {
			const node = instantiate(this.chipTemplate);
			node.toggleAttribute('data-entering', true);
			return { node, name: part(node, '.chip-name'), remove: part<HTMLButtonElement>(node, '.chip-remove') };
		});
		for (const attachment of this.attachments) {
			this.labelAttachment(attachment);
		}
		if (attachmentList) {
			setHidden(attachmentList, this.attachments.length === 0);
		}
	}

	/** Listens on the document for a press outside while the plus button's menu or the model menu is open, as upstream does. */
	private watchOutside(watch: boolean): void {
		if (watch === this.watchingOutside) {
			return;
		}
		this.watchingOutside = watch;
		if (watch) {
			document.addEventListener('pointerdown', this.onDocumentPointerDown);
		} else {
			document.removeEventListener('pointerdown', this.onDocumentPointerDown);
		}
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-prompt-bar': BuiPromptBar;
	}
}
