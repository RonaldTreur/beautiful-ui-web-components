// <bui-recommendation-card>: one recommended option with a confidence meter
// and a primary action, and a drawer with the alternatives to it.
// Ported from Beautiful UI at d89776f, components/primitives/RecommendationCard.tsx,
// with the EntityChip, ValuePill and Button atoms it renders. MIT, see
// THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0025-recommendation-card.md.

import { AttributeType, BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { orderChildren } from '../../internal/keyed-list.js';
import { isBlank, setText } from '../../internal/text.js';
import template from './bui-recommendation-card.html?raw';
import style from './bui-recommendation-card.css?inline';

export type RecommendationTone = 'success' | 'warning' | 'danger' | 'accent' | 'neutral';

/** A piece of a recommendation's text: plain, a named entity with a monogram, a value in a pill, or strong. */
export type RecommendationBodyPart =
	| string
	| { readonly type: 'entity'; readonly name: string; readonly monogram?: string }
	| { readonly type: 'value'; readonly text: string; readonly tone?: RecommendationTone }
	| { readonly type: 'strong'; readonly text: string };

export interface RecommendationOption {
	/** Identifies the option. Not empty, and used once in the list. */
	readonly key: string;
	/** The text of the recommendation. */
	readonly body: string | readonly RecommendationBodyPart[];
	/** The option's text in the drawer. */
	readonly short: string;
	/** How many of the meter's three bars are lit, from 0 to 3. */
	readonly signal: number;
	/** The color of the lit bars. `neutral` when left out. */
	readonly tone?: RecommendationTone;
	/** The confidence in words, beside the meter. */
	readonly label: string;
	/** The primary button's text. The `accept` label when left out or blank. */
	readonly cta?: string;
	/** The primary button's look. `primary` when left out. */
	readonly ctaVariant?: 'primary' | 'accent';
}

/** Every string the element owns. */
export interface RecommendationCardLabels {
	/** The button that opens the drawer. */
	alternatives: string;
	/** The line above the drawer's entries. */
	otherOptions: string;
	/** The primary button once the recommendation is accepted. */
	accepted: string;
	/** The primary button of an option without a `cta`. */
	accept: string;
	/** The drawer entry of an option whose `short` is blank. */
	blankOptionLabel: string;
}

export const defaultRecommendationCardLabels: Readonly<RecommendationCardLabels> = Object.freeze({
	alternatives: 'Alternatives',
	otherOptions: 'Other options',
	accepted: 'Accepted',
	accept: 'Accept',
	blankOptionLabel: 'Untitled option',
});

/** Detail of `option-selected` and `option-accepted`: the option's key and its place in the list. */
export interface RecommendationCardOptionDetail {
	key: string;
	index: number;
}

/** Detail of `open-changed`: whether the drawer is open now. */
export interface RecommendationCardOpenChangedDetail {
	open: boolean;
}

/** The events the element dispatches. Each bubbles, crosses shadow roots and cannot be canceled. */
export interface RecommendationCardEventMap {
	'option-selected': CustomEvent<RecommendationCardOptionDetail>;
	'option-accepted': CustomEvent<RecommendationCardOptionDetail>;
	'open-changed': CustomEvent<RecommendationCardOpenChangedDetail>;
}

const tones: readonly unknown[] = ['success', 'warning', 'danger', 'accent', 'neutral'] satisfies RecommendationTone[];

const labelKeys = Object.keys(defaultRecommendationCardLabels);

function isLabelKey(key: string): key is keyof RecommendationCardLabels {
	return labelKeys.includes(key);
}

function isOptionalTone(value: unknown): value is RecommendationTone | undefined {
	return value === undefined || tones.includes(value);
}

function isOptionalString(value: unknown): value is string | undefined {
	return value === undefined || typeof value === 'string';
}

/** Throws a TypeError unless `part` is a string or one of the three part objects. Returns a copy. */
function parsePart(part: unknown, where: string): RecommendationBodyPart {
	if (typeof part === 'string') {
		return part;
	}
	if (typeof part !== 'object' || part === null) {
		throw new TypeError(`setOptions() expects ${where} to be a string or an object.`);
	}
	const { type, name, monogram, text, tone } = part as Record<string, unknown>;
	if (type === 'entity') {
		if (typeof name !== 'string' || !isOptionalString(monogram)) {
			throw new TypeError(`setOptions() expects ${where} to have a string name and, if any, a string monogram.`);
		}
		return { type, name, monogram };
	}
	if (type !== 'value' && type !== 'strong') {
		throw new TypeError(`setOptions() expects the type of ${where} to be "entity", "value" or "strong".`);
	}
	if (typeof text !== 'string') {
		throw new TypeError(`setOptions() expects the text of ${where} to be a string.`);
	}
	if (type === 'strong') {
		return { type, text };
	}
	if (!isOptionalTone(tone)) {
		throw new TypeError(`setOptions() expects the tone of ${where}, if any, to be one of ${tones.join(', ')}.`);
	}
	return { type, text, tone };
}

/** An option with its body as a list of parts. */
interface ParsedOption extends RecommendationOption {
	readonly body: readonly RecommendationBodyPart[];
}

/** Throws a TypeError unless `options` is an array of options with no holes and no repeated key. Returns copies. */
function parseOptions(options: unknown): ParsedOption[] {
	if (!Array.isArray(options)) {
		throw new TypeError('setOptions() expects an array of options.');
	}
	const keys = new Set<string>();
	// Array.from() visits the holes of a sparse array too.
	return Array.from(options, (option: unknown, index) => {
		if (typeof option !== 'object' || option === null) {
			throw new TypeError(`setOptions() expects option ${index} to be an object.`);
		}
		const { key, body, short, signal, tone, label, cta, ctaVariant } = option as Record<string, unknown>;
		if (typeof key !== 'string' || key === '') {
			throw new TypeError(`setOptions() expects the key of option ${index} to be a string that is not empty.`);
		}
		if (keys.has(key)) {
			throw new TypeError(`setOptions() expects every key once, and "${key}" is repeated.`);
		}
		keys.add(key);
		if (typeof body !== 'string' && !Array.isArray(body)) {
			throw new TypeError(`setOptions() expects the body of option ${index} to be a string or an array of parts.`);
		}
		if (typeof short !== 'string' || typeof label !== 'string' || !isOptionalString(cta)) {
			throw new TypeError(`setOptions() expects the short, the label and, if any, the cta of option ${index} to be strings.`);
		}
		if (typeof signal !== 'number' || !Number.isInteger(signal) || signal < 0 || signal > 3) {
			throw new TypeError(`setOptions() expects the signal of option ${index} to be a whole number from 0 to 3.`);
		}
		if (!isOptionalTone(tone)) {
			throw new TypeError(`setOptions() expects the tone of option ${index}, if any, to be one of ${tones.join(', ')}.`);
		}
		if (ctaVariant !== undefined && ctaVariant !== 'primary' && ctaVariant !== 'accent') {
			throw new TypeError(`setOptions() expects the ctaVariant of option ${index}, if any, to be "primary" or "accent".`);
		}
		const parts = typeof body === 'string'
			? [body]
			: Array.from(body, (part: unknown, at) => parsePart(part, `body part ${at} of option ${index}`));
		return { key, body: parts, short, signal, tone, label, cta, ctaVariant };
	});
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): RecommendationCardLabels {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: RecommendationCardLabels = { ...defaultRecommendationCardLabels };
	for (const [key, value] of Object.entries(labels)) {
		if (!isLabelKey(key)) {
			throw new TypeError(`setLabels() does not know the label "${key}". Known labels: ${labelKeys.join(', ')}.`);
		}
		if (typeof value !== 'string') {
			throw new TypeError(`setLabels() expects a string for "${key}".`);
		}
		if (isBlank(value)) {
			throw new TypeError(`setLabels() expects "${key}" to have visible text.`);
		}
		parsed[key] = value;
	}
	return parsed;
}

/** The part of the element's own markup that matches `selector`. */
function part(node: ParentNode, selector: string): HTMLElement {
	const found = node.querySelector<HTMLElement>(selector);
	if (!found) {
		throw new Error(`<bui-recommendation-card> is missing "${selector}" in its template.`);
	}
	return found;
}

function span(className: string): HTMLSpanElement {
	const element = document.createElement('span');
	element.className = className;
	return element;
}

/** An empty node for a body part. An element's class is the part's type. */
function createPart(bodyPart: RecommendationBodyPart): Node {
	if (typeof bodyPart === 'string') {
		return document.createTextNode('');
	}
	const element = span(bodyPart.type);
	if (bodyPart.type === 'entity') {
		element.append(span('monogram'), span('entity-name'));
	}
	return element;
}

/** Whether `node` is what `createPart()` makes for a part of this type. */
function fitsPart(node: Node | undefined, bodyPart: RecommendationBodyPart): node is Node {
	return typeof bodyPart === 'string'
		? node instanceof Text
		: node instanceof HTMLElement && node.className === bodyPart.type;
}

function fillPart(node: Node, bodyPart: RecommendationBodyPart): void {
	if (typeof bodyPart === 'string') {
		setText(node, bodyPart);
	} else if (bodyPart.type === 'entity') {
		const [monogram, name] = node.childNodes;
		// The string's iterator gives whole code points.
		setText(monogram, bodyPart.monogram ?? [...bodyPart.name][0] ?? '');
		setText(name, bodyPart.name);
	} else {
		setText(node, bodyPart.text);
		if (bodyPart.type === 'value' && node instanceof HTMLElement) {
			node.dataset.tone = bodyPart.tone ?? 'neutral';
		}
	}
}

function fillMeter(meter: HTMLElement, option: ParsedOption | undefined): void {
	meter.dataset.tone = option?.tone ?? 'neutral';
	for (const [index, bar] of [...meter.children].entries()) {
		bar.toggleAttribute('data-lit', index < (option?.signal ?? 0));
	}
}

/** Runs the element's entrance from its start again, as upstream does by mounting it again. */
function replayEntrance(element: HTMLElement): void {
	for (const animation of element.getAnimations()) {
		animation.cancel();
		animation.play();
	}
}

/** One drawer entry's nodes. */
interface EntryView {
	readonly node: HTMLElement;
	readonly meter: HTMLElement;
	readonly short: HTMLElement;
	readonly label: HTMLElement;
}

/**
 * One recommended option: its text, a three-bar confidence meter with a label
 * and a primary button. The Alternatives button opens a drawer with an entry
 * for every other option. Picking one makes it the recommendation.
 *
 * Host contract:
 * - The `heading` attribute and property: the line above the text. No default.
 * - `setOptions(options)` supplies the options, in order. Each has a `key`, not
 *   empty and used once, a `body`, `short` for its entry in the drawer, a
 *   `signal` from 0 to 3, a `label`, and optionally `tone`, `cta` and
 *   `ctaVariant`. A `body` is a string or a list of parts: strings and
 *   `entity`, `value` and `strong` objects. All of it shows as text.
 * - The `selected` attribute and property: the `key` of the option shown.
 *   Without it, or when it names no option, the first shows. The element sets
 *   it when the user picks an alternative.
 * - The `accepted` attribute and property: the primary button shows the
 *   `accepted` label in the success look. The element sets it when the user
 *   presses that button, and removes it when the user picks an alternative. A
 *   host removes it to offer the option's own button again.
 * - `setLabels(labels)` overrides labels, starting from the defaults, so a
 *   label left out reverts.
 * - Both methods throw a TypeError for input of the wrong shape and keep the
 *   state they had. They work before or after the element connects, once it is
 *   defined. The element keeps copies.
 * - `option-selected` fires with `{ key, index }` when the user picks an
 *   alternative, `option-accepted` with `{ key, index }` when they press the
 *   primary button of a card that is not accepted, and `open-changed` with
 *   `{ open }` when they press Alternatives. Each fires after the change, with
 *   a detail of its own. None fires for a change the host makes.
 *
 * Replacement: the option shown stays, and so does `accepted`, while its key is
 * in the new list. If another option would show, the element sets `selected` to
 * keep it. When it goes, the first option shows and both attributes are
 * removed. The drawer stays open or closed, but closes when fewer than two
 * options are left, and the Alternatives button is then disabled.
 *
 * Identity: an option is its `key`. A drawer entry keeps its node while its
 * option is in the list and is not the one shown. Body parts are matched by
 * position, and a part keeps its node while its type stays.
 *
 * Focus: when the entry that has focus goes, or the drawer closes over it,
 * focus moves to the Alternatives button first, where a held Enter does
 * nothing. When the button that has it is disabled, or Alternatives cannot
 * take it, focus moves to the card.
 *
 * `addEventListener()` knows the detail type of every event.
 */
@customElement('bui-recommendation-card')
export class BuiRecommendationCard extends BaseComponentElement<RecommendationCardEventMap> {
	/** The line above the text. Reflects the `heading` attribute. */
	@bindAttribute('heading')
	accessor heading = '';

	/** The key of the option shown. Reflects the `selected` attribute, and is empty without one. */
	@bindAttribute('selected')
	accessor selected = '';

	/** Whether the recommendation is accepted. Reflects the `accepted` attribute. */
	@bindAttribute('accepted', { type: AttributeType.Boolean })
	accessor accepted = false;

	@bindTemplateElement('.card')
	private card: HTMLElement | null = null;

	@bindTemplateElement('.heading')
	private headingText: HTMLElement | null = null;

	@bindTemplateElement('.body')
	private body: HTMLElement | null = null;

	@bindTemplateElement('.drawer')
	private drawer: HTMLElement | null = null;

	@bindTemplateElement('.other-options')
	private otherOptions: HTMLElement | null = null;

	@bindTemplateElement('.entries')
	private entryList: HTMLElement | null = null;

	@bindTemplateElement('.footer .meter')
	private meter: HTMLElement | null = null;

	@bindTemplateElement('.confidence-label')
	private confidenceLabel: HTMLElement | null = null;

	@bindTemplateElement('.alternatives')
	private alternativesButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.accept')
	private acceptButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.accept-label')
	private acceptLabel: HTMLElement | null = null;

	@bindTemplateElement('.accept-text')
	private acceptText: HTMLElement | null = null;

	@bindTemplateElement('.entry-template')
	private entryTemplate: HTMLTemplateElement | null = null;

	private options: readonly ParsedOption[] = [];

	private labels: Readonly<RecommendationCardLabels> = defaultRecommendationCardLabels;

	/** Whether the drawer is open. */
	private open = false;

	/** The drawer's entries by the key of their option. */
	private readonly entries = new Map<string, EntryView>();

	/** The key of the option the DOM shows. Undefined while it shows none. */
	private shownKey: string | undefined;

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	/** Supplies the options. The option shown stays while its key is in the list. The element keeps a copy. */
	setOptions(options: readonly RecommendationOption[]): void {
		const parsed = parseOptions(options);
		const before = this.shownOption()?.key;
		this.options = parsed;
		if (before !== undefined && this.shownOption()?.key !== before) {
			if (parsed.some(({ key }) => key === before)) {
				this.selected = before;
			} else {
				this.removeAttribute('selected');
				this.accepted = false;
			}
		}
		if (this.live) {
			this.updateOptions();
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<RecommendationCardLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateLabels();
			this.updateOptions();
		}
	}

	/** Runs on connection and whenever an attribute changes while connected. */
	protected render(): void {
		if (!this.live) {
			this.updateLabels();
		}
		if (this.headingText) {
			setText(this.headingText, this.heading);
		}
		this.updateOptions();
		this.live = true;
	}

	protected onConnected(): void {
		this.entryList?.addEventListener('click', this.onEntryClick);
		this.alternativesButton?.addEventListener('click', this.onAlternativesClick);
		this.alternativesButton?.addEventListener('keydown', this.onAlternativesKeyDown);
		this.acceptButton?.addEventListener('click', this.onAcceptClick);
	}

	protected onDisconnected(): void {
		this.live = false;
		this.entryList?.removeEventListener('click', this.onEntryClick);
		this.alternativesButton?.removeEventListener('click', this.onAlternativesClick);
		this.alternativesButton?.removeEventListener('keydown', this.onAlternativesKeyDown);
		this.acceptButton?.removeEventListener('click', this.onAcceptClick);
	}

	/** The option `selected` names, or the first. Undefined without options. */
	private shownOption(): ParsedOption | undefined {
		return this.options.find(({ key }) => key === this.selected) ?? this.options[0];
	}

	// User actions. Each dispatches last, so a listener sees a settled element.

	@bind
	private onEntryClick(event: MouseEvent): void {
		const { target } = event;
		const index = this.options.findIndex(({ key }) => target instanceof Node && this.entries.get(key)?.node.contains(target));
		if (index >= 0) {
			const { key } = this.options[index];
			// Safari does not focus a button that is clicked, so the entry may not have the focus.
			this.alternativesButton?.focus({ preventScroll: true });
			this.selected = key;
			this.accepted = false;
			this.emitEvent('option-selected', { key, index });
		}
	}

	@bind
	private onAlternativesClick(): void {
		this.open = !this.open;
		this.updateDrawer();
		this.emitEvent('open-changed', { open: this.open });
	}

	/** A held Enter that picked an alternative goes on here, where each repeat would press the button. */
	@bind
	private onAlternativesKeyDown(event: KeyboardEvent): void {
		if (event.repeat && event.key === 'Enter') {
			event.preventDefault();
		}
	}

	@bind
	private onAcceptClick(): void {
		const option = this.shownOption();
		if (option && !this.accepted) {
			this.accepted = true;
			this.emitEvent('option-accepted', { key: option.key, index: this.options.indexOf(option) });
		}
	}

	// DOM updates

	private updateLabels(): void {
		if (this.alternativesButton && this.otherOptions) {
			setText(this.alternativesButton, this.labels.alternatives);
			setText(this.otherOptions, this.labels.otherOptions);
		}
	}

	/** Shows the options as they are now: the one shown, the entries of the others and the buttons. */
	private updateOptions(): void {
		const option = this.shownOption();
		if (this.options.length < 2) {
			this.open = false;
		}
		this.keepFocus(option);
		this.updateDrawer();
		this.updateEntries(option);
		this.updateRecommendation(option);
		this.updateButtons(option);
	}

	/** Before an update to show `option`: moves focus off a control the update hides, removes or disables, so it never falls to the page. */
	private keepFocus(option: ParsedOption | undefined): void {
		const focused = this.contentRoot.activeElement;
		if (!focused) {
			return;
		}
		const canChoose = this.options.length > 1;
		if (this.entryList?.contains(focused)) {
			const stays = this.options.some(({ key }) => key !== option?.key && this.entries.get(key)?.node === focused);
			if (!stays) {
				(canChoose ? this.alternativesButton : this.card)?.focus({ preventScroll: true });
			}
		} else if ((focused === this.alternativesButton && !canChoose) || (focused === this.acceptButton && !option)) {
			this.card?.focus({ preventScroll: true });
		}
	}

	private updateDrawer(): void {
		const { drawer, alternativesButton, open } = this;
		if (!drawer || !alternativesButton) {
			return;
		}
		if (!open && drawer.contains(this.contentRoot.activeElement)) {
			// A press on a button does not take the focus in WebKit, so it can still be in the drawer.
			alternativesButton.focus({ preventScroll: true });
		}
		drawer.inert = !open;
		alternativesButton.setAttribute('aria-expanded', String(open));
	}

	private updateEntries(shown: ParsedOption | undefined): void {
		if (!this.entryList) {
			return;
		}
		const others = this.options.filter((option) => option !== shown);
		const keys = new Set(others.map(({ key }) => key));
		for (const [key, { node }] of this.entries) {
			if (!keys.has(key)) {
				node.remove();
				this.entries.delete(key);
			}
		}
		const nodes = others.map((option) => {
			const view = this.entries.get(option.key) ?? this.createEntry();
			this.entries.set(option.key, view);
			fillMeter(view.meter, option);
			setText(view.short, isBlank(option.short) ? this.labels.blankOptionLabel : option.short);
			setText(view.label, option.label);
			return view.node;
		});
		orderChildren(this.entryList, nodes, null, this.contentRoot.activeElement);
	}

	private createEntry(): EntryView {
		const node = this.entryTemplate?.content.firstElementChild?.cloneNode(true);
		if (!(node instanceof HTMLElement)) {
			throw new Error('<bui-recommendation-card> is missing its entry template.');
		}
		return { node, meter: part(node, '.meter'), short: part(node, '.entry-short'), label: part(node, '.entry-label') };
	}

	private updateRecommendation(option: ParsedOption | undefined): void {
		const { body, meter, confidenceLabel } = this;
		if (!body || !meter || !confidenceLabel) {
			return;
		}
		const parts = option?.body ?? [];
		while (body.childNodes.length > parts.length) {
			body.lastChild?.remove();
		}
		for (const [index, bodyPart] of parts.entries()) {
			const current = body.childNodes[index] as ChildNode | undefined;
			const node = fitsPart(current, bodyPart) ? current : createPart(bodyPart);
			if (node !== current) {
				body.insertBefore(node, current ?? null);
				current?.remove();
			}
			fillPart(node, bodyPart);
		}
		if (this.live && option?.key !== this.shownKey) {
			replayEntrance(body);
		}
		this.shownKey = option?.key;
		fillMeter(meter, option);
		setText(confidenceLabel, option?.label ?? '');
	}

	private updateButtons(option: ParsedOption | undefined): void {
		const { alternativesButton, acceptButton, accepted, labels } = this;
		if (!alternativesButton || !acceptButton) {
			return;
		}
		alternativesButton.disabled = this.options.length < 2;
		acceptButton.disabled = !option;
		acceptButton.dataset.variant = accepted ? 'success' : option?.ctaVariant ?? 'primary';
		const cta = option?.cta ?? '';
		this.updateAcceptText(accepted ? labels.accepted : isBlank(cta) ? labels.accept : cta);
	}

	/**
	 * Writes the primary button's text, and gives its box the text's width,
	 * which the stylesheet eases. As upstream does, it measures only when the
	 * text changes: `offsetWidth` leaves out the scale of a pressed button, and
	 * the extra pixel covers its rounding.
	 */
	private updateAcceptText(text: string): void {
		const { acceptLabel, acceptText } = this;
		if (!acceptLabel || !acceptText || (this.live && acceptText.textContent === text)) {
			return;
		}
		setText(acceptText, text);
		if (this.live) {
			replayEntrance(acceptText);
		}
		// Inside a hidden container the text has no width, and its box takes the text's own.
		const { offsetWidth } = acceptText;
		acceptLabel.style.width = offsetWidth > 0 ? `${offsetWidth + 1}px` : '';
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-recommendation-card': BuiRecommendationCard;
	}
}
