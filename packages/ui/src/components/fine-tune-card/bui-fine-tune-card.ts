// <bui-fine-tune-card>: a compact inspector card with a layout control, number
// fields that are dragged, stepped or typed, and a menu of options.
// Ported from Beautiful UI at d89776f, components/primitives/FineTuneCard.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0029-fine-tune-card.md.

import { BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { GlideHighlight } from '../../internal/glide-highlight.js';
import { orderChildren } from '../../internal/keyed-list.js';
import { isBlank, setText } from '../../internal/text.js';
import template from './bui-fine-tune-card.html?raw';
import style from './bui-fine-tune-card.css?inline';

export type FineTuneLayout = 'row' | 'col' | 'grid';

/** A number the person can change. Every value is a whole number from `min` to `max`. */
export interface FineTuneField {
	/** Identifies the field. Not empty, and used once in the list. */
	readonly key: string;
	/** The text that is dragged, and the slider's name. */
	readonly label: string;
	/** The starting value. */
	readonly value: number;
	readonly min: number;
	readonly max: number;
	/** What an arrow key adds or takes off, and what 2px of a drag do. 1 when left out. */
	readonly step?: number;
	/** Shown after the value, such as `%`. */
	readonly suffix?: string;
}

/** A row of the menu. */
export interface FineTuneOption {
	/** Identifies the option. Not empty, and used once in the list. */
	readonly key: string;
	readonly label: string;
}

/** Every string the element owns. */
export interface FineTuneCardLabels {
	/** The line above the layout control. */
	layout: string;
	/** The text beside the menu's button. */
	type: string;
	/** The menu's button while no option is selected. */
	placeholder: string;
	/** The header while everything has its starting value. */
	adjust: string;
	/** The header once something differs. */
	edited: string;
	/** The names of the layout buttons. */
	rowLayout: string;
	colLayout: string;
	gridLayout: string;
	/** The name of a field's input. `{label}` stands for the field's label. */
	fieldValue: string;
}

/** The defaults, which are upstream's. */
export const defaultFineTuneCardLabels: Readonly<FineTuneCardLabels> = Object.freeze({
	layout: 'Layout',
	type: 'Type',
	placeholder: 'Select type',
	adjust: 'Adjust',
	edited: 'Edited',
	rowLayout: 'row layout',
	colLayout: 'col layout',
	gridLayout: 'grid layout',
	fieldValue: '{label} value',
});

/** Detail of `fine-tune-changed`: the whole state after the edit. */
export interface FineTuneChangedDetail {
	layout: FineTuneLayout;
	/** Every field's value by its key. */
	values: Record<string, number>;
	/** The key of the selected option, or null. */
	option: string | null;
}

/** The event the element dispatches. It bubbles, crosses shadow roots and cannot be canceled. */
export interface FineTuneCardEventMap {
	'fine-tune-changed': CustomEvent<FineTuneChangedDetail>;
}

const layoutLabels = { row: 'rowLayout', col: 'colLayout', grid: 'gridLayout' } as const satisfies Record<FineTuneLayout, keyof FineTuneCardLabels>;

const labelKeys = Object.keys(defaultFineTuneCardLabels);

/** How far the pointer travels for one step, in CSS pixels. */
const pixelsPerStep = 2;

function isLayout(value: string | undefined): value is FineTuneLayout {
	return value !== undefined && Object.hasOwn(layoutLabels, value);
}

function isLabelKey(key: string): key is keyof FineTuneCardLabels {
	return labelKeys.includes(key);
}

function isFiniteNumber(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}

/** The whole number nearest to `value` that the field can hold. Adding 0 turns -0 into 0. */
function fit(value: number, { min, max }: Pick<FineTuneField, 'min' | 'max'>): number {
	return Math.min(max, Math.max(min, Math.round(value))) + 0;
}

/** The entries of a list the host writes itself, each with a key of its own and a label that shows some text. Throws a TypeError for anything else. */
function parseEntries(method: string, entries: unknown): Array<Record<string, unknown> & { key: string; label: string }> {
	if (!Array.isArray(entries)) {
		throw new TypeError(`${method}() expects an array.`);
	}
	const keys = new Set<string>();
	// Array.from() visits the holes of a sparse array too.
	return Array.from(entries, (entry: unknown, index) => {
		if (typeof entry !== 'object' || entry === null) {
			throw new TypeError(`${method}() expects entry ${index} to be an object.`);
		}
		const { key, label, ...rest } = entry as Record<string, unknown>;
		if (typeof key !== 'string' || key === '') {
			throw new TypeError(`${method}() expects the key of entry ${index} to be a string that is not empty.`);
		}
		if (keys.has(key)) {
			throw new TypeError(`${method}() expects every key once, and "${key}" is repeated.`);
		}
		keys.add(key);
		if (typeof label !== 'string' || isBlank(label)) {
			throw new TypeError(`${method}() expects the label of entry ${index} to be a string with visible text.`);
		}
		return { ...rest, key, label };
	});
}

/** A field with its defaults filled in. */
type ParsedField = Required<FineTuneField>;

function parseFields(fields: unknown): ParsedField[] {
	return parseEntries('setFields', fields).map(({ key, label, value, min, max, step = 1, suffix = '' }) => {
		if (!isFiniteNumber(value) || !isFiniteNumber(min) || !isFiniteNumber(max) || !isFiniteNumber(step)) {
			throw new TypeError(`setFields() expects the value, min, max and, if any, step of "${key}" to be finite numbers.`);
		}
		if (step <= 0) {
			throw new TypeError(`setFields() expects the step of "${key}" to be above 0.`);
		}
		if (min > max || value < min || value > max) {
			throw new TypeError(`setFields() expects the min of "${key}" to be at most its max, and its value to lie between them.`);
		}
		if (typeof suffix !== 'string') {
			throw new TypeError(`setFields() expects the suffix of "${key}", if any, to be a string.`);
		}
		return { key, label, value: fit(value, { min, max }), min, max, step, suffix };
	});
}

function parseOptions(options: unknown): FineTuneOption[] {
	return parseEntries('setOptions', options).map(({ key, label }) => ({ key, label }));
}

/** Throws a TypeError unless `values` is an object of finite numbers whose keys are all keys of `fields`. */
function parseValues(values: unknown, fields: readonly ParsedField[]): Map<string, number> {
	if (typeof values !== 'object' || values === null || Array.isArray(values)) {
		throw new TypeError('setValues() expects an object.');
	}
	const parsed = new Map<string, number>();
	for (const [key, value] of Object.entries(values) as Array<[string, unknown]>) {
		const field = fields.find((candidate) => candidate.key === key);
		if (!field) {
			throw new TypeError(`setValues() does not know the field "${key}".`);
		}
		if (!isFiniteNumber(value)) {
			throw new TypeError(`setValues() expects a finite number for "${key}".`);
		}
		parsed.set(key, fit(value, field));
	}
	return parsed;
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): FineTuneCardLabels {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: FineTuneCardLabels = { ...defaultFineTuneCardLabels };
	for (const [key, value] of Object.entries(labels) as Array<[string, unknown]>) {
		if (!isLabelKey(key)) {
			throw new TypeError(`setLabels() does not know the label "${key}". Known labels: ${labelKeys.join(', ')}.`);
		}
		if (typeof value !== 'string' || isBlank(value)) {
			// Several labels name a control, so a blank one would leave it unnamed.
			throw new TypeError(`setLabels() expects "${key}" to be a string with visible text.`);
		}
		parsed[key] = value;
	}
	return parsed;
}

/** The nodes of a field. */
interface FieldView {
	readonly node: HTMLElement;
	readonly slider: HTMLElement;
	readonly input: HTMLInputElement;
	readonly suffix: HTMLElement;
	/** The person typed something that is not committed yet. */
	draft: boolean;
}

/** A drag in progress. */
interface Drag {
	readonly pointerId: number;
	readonly field: ParsedField;
	readonly view: FieldView;
	/** The pointer's position and the field's value the drag is measured from. */
	readonly startX: number;
	readonly startValue: number;
}

/** A copy of the one element a template of the element's own holds. */
function instantiate(source: HTMLTemplateElement | null): HTMLElement {
	const node = source?.content.firstElementChild?.cloneNode(true);
	if (!(node instanceof HTMLElement)) {
		throw new Error('<bui-fine-tune-card> is missing one of its templates.');
	}
	return node;
}

/** The part of a template's copy that matches `selector`. */
function part<Part extends HTMLElement = HTMLElement>(node: HTMLElement, selector: string): Part {
	const found = node.querySelector<Part>(selector);
	if (!found) {
		throw new Error(`<bui-fine-tune-card> is missing "${selector}" in one of its templates.`);
	}
	return found;
}

/** Removes the node of every key in `views` that `entries` no longer has. */
function dropViews(views: Map<string, { readonly node: HTMLElement }>, entries: ReadonlyArray<{ readonly key: string }>): void {
	const keys = new Set(entries.map(({ key }) => key));
	for (const [key, { node }] of views) {
		if (!keys.has(key)) {
			node.remove();
			views.delete(key);
		}
	}
}

/**
 * A compact inspector card: a three-way layout control, number fields shown
 * two to a row and a menu of options. The header says whether anything
 * differs from the starting state.
 *
 * Host contract:
 * - The `heading` attribute and property: the title in the header. No default.
 * - `setFields(fields)` supplies the number fields, in order. Every value is a
 *   whole number from `min` to `max`. It resets every value to its field's
 *   `value`.
 * - `setValues(values)` sets current values by field key. Each is rounded and
 *   clamped, and a key left out keeps its value.
 * - `setOptions(options)` supplies the rows of the menu. Without options the
 *   menu's row is not shown.
 * - The `option` attribute and property: the key of the selected option.
 *   Without it, or with a key no option has, none is selected and the
 *   placeholder shows. The element sets it when the person picks one.
 * - The `layout` attribute and property: `row`, `col` or `grid`. Without it, or
 *   with another value, it is `row`. The element sets it when the person
 *   presses a layout button.
 * - `setLabels(labels)` overrides labels, starting from the defaults, so a
 *   label left out reverts.
 * - Every method throws a TypeError for input it does not take and keeps the
 *   state it had. They work before or after the element connects, once it is
 *   defined. The element keeps copies.
 * - `fine-tune-changed` fires with `{ layout, values, option }`, the whole
 *   state, once per change the person makes, after the element shows it. It
 *   does not fire when an action leaves the state as it was, nor for a change
 *   the host makes. Each detail is a new object.
 *
 * Editing a field: dragging its label changes the value by one step for each
 * 2px of horizontal travel. On the label, arrow up and right add a step, and
 * arrow down and left take one off, ten with Shift. In the input the typed
 * text is a draft until Enter or leaving the field commits it. A draft that is
 * not a number puts the value back.
 *
 * Pointer rules of a drag: only the primary button starts one, and a second
 * pointer does not join it. The label captures the pointer, so nothing is
 * added to the window or the document. Release, `pointercancel`, lost capture
 * and a move without the primary button end it and keep the value it reached.
 * So does removing the element.
 *
 * Replacement: `setFields()` ends a drag and discards a draft. `setValues()`
 * does so for the fields it names. `setOptions()` leaves the menu open.
 * `setLabels()` and the attributes disturb none of them.
 *
 * Identity: fields and options are matched by `key`. An entry keeps its nodes
 * while the list holds its key, wherever it moves.
 *
 * Focus: when the field that has focus goes, focus moves to the first layout
 * button, and so it does when the menu's row goes. When the menu's row that
 * has focus goes, and when the menu closes, focus moves to the menu's button.
 *
 * `addEventListener()` knows the detail type of the event.
 */
@customElement('bui-fine-tune-card')
export class BuiFineTuneCard extends BaseComponentElement<FineTuneCardEventMap> {
	/** The title in the header. Reflects the `heading` attribute. */
	@bindAttribute('heading')
	accessor heading = '';

	/** `row`, `col` or `grid`. Reflects the `layout` attribute. Any other value is `row`. */
	@bindAttribute('layout')
	accessor layout = 'row';

	/** The key of the selected option. Reflects the `option` attribute, and is empty without one. */
	@bindAttribute('option')
	accessor option = '';

	@bindTemplateElement('.heading')
	private headingText: HTMLElement | null = null;

	@bindTemplateElement('.adjust')
	private adjust: HTMLElement | null = null;

	@bindTemplateElement('.adjust-label')
	private adjustLabel: HTMLElement | null = null;

	@bindTemplateElement('.edited')
	private edited: HTMLElement | null = null;

	@bindTemplateElement('.edited-label')
	private editedLabel: HTMLElement | null = null;

	@bindTemplateElement('.layout-label')
	private layoutLabel: HTMLElement | null = null;

	@bindTemplateElement('.layouts')
	private layouts: HTMLElement | null = null;

	@bindTemplateElement('.fields')
	private fieldList: HTMLElement | null = null;

	@bindTemplateElement('.footer')
	private footer: HTMLElement | null = null;

	@bindTemplateElement('.type-label')
	private typeLabel: HTMLElement | null = null;

	@bindTemplateElement('.picker')
	private picker: HTMLElement | null = null;

	@bindTemplateElement('.trigger')
	private trigger: HTMLButtonElement | null = null;

	@bindTemplateElement('.selected')
	private selectedText: HTMLElement | null = null;

	@bindTemplateElement('.menu')
	private menu: HTMLElement | null = null;

	@bindTemplateElement('.options')
	private optionList: HTMLElement | null = null;

	@bindTemplateElement('.highlight')
	private highlight: HTMLElement | null = null;

	@bindTemplateElement('.field-template')
	private fieldTemplate: HTMLTemplateElement | null = null;

	@bindTemplateElement('.option-template')
	private optionTemplate: HTMLTemplateElement | null = null;

	private fields: readonly ParsedField[] = [];

	/** The current value of every field by its key. */
	private readonly values = new Map<string, number>();

	private options: readonly FineTuneOption[] = [];

	private labels: Readonly<FineTuneCardLabels> = defaultFineTuneCardLabels;

	private readonly fieldViews = new Map<string, FieldView>();

	private readonly optionViews = new Map<string, { readonly node: HTMLElement }>();

	private drag: Drag | null = null;

	private menuOpen = false;

	/** The gliding highlight of the menu. Made on the first connection. */
	private glide: GlideHighlight | null = null;

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	/** Supplies the fields and resets every value. A drag ends and a draft is discarded. The element keeps a copy. */
	setFields(fields: readonly FineTuneField[]): void {
		this.fields = parseFields(fields);
		this.endDrag();
		this.values.clear();
		for (const { key, value } of this.fields) {
			this.values.set(key, value);
		}
		this.discardDrafts();
		if (this.live) {
			this.reconcileFields();
			this.updateEdited();
		}
	}

	/** Sets current values by field key. A drag of a field it names ends, and a draft in it is replaced. */
	setValues(values: Readonly<Record<string, number>>): void {
		const parsed = parseValues(values, this.fields);
		if (this.drag && parsed.has(this.drag.field.key)) {
			this.endDrag();
		}
		for (const field of this.fields) {
			const value = parsed.get(field.key);
			if (value === undefined) {
				continue;
			}
			this.values.set(field.key, value);
			const view = this.fieldViews.get(field.key);
			if (view) {
				view.draft = false;
				this.updateField(field, view);
			}
		}
		if (this.live) {
			this.updateEdited();
		}
	}

	/** Supplies the options. An open menu stays open while there are any. The element keeps a copy. */
	setOptions(options: readonly FineTuneOption[]): void {
		this.options = parseOptions(options);
		if (this.live) {
			this.reconcileOptions();
			this.updateOption();
			this.updateEdited();
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<FineTuneCardLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateLabels();
		}
	}

	/** Runs on connection and whenever an attribute changes while connected. */
	protected render(): void {
		if (!this.live) {
			this.live = true;
			this.reconcileFields();
			this.reconcileOptions();
			this.updateLabels();
		}
		if (this.headingText) {
			setText(this.headingText, this.heading);
		}
		this.updateLayout();
		this.updateOption();
		this.updateEdited();
	}

	protected onConnected(): void {
		if (!this.glide && this.optionList && this.highlight) {
			this.glide = new GlideHighlight(this.optionList, this.highlight, '.option');
		}
		this.glide?.connect();
		this.layouts?.addEventListener('click', this.onLayoutClick);
		this.fieldList?.addEventListener('pointerdown', this.onPointerDown);
		this.fieldList?.addEventListener('pointermove', this.onPointerMove);
		this.fieldList?.addEventListener('pointerup', this.onPointerEnd);
		this.fieldList?.addEventListener('pointercancel', this.onPointerEnd);
		this.fieldList?.addEventListener('lostpointercapture', this.onPointerEnd);
		this.fieldList?.addEventListener('keydown', this.onFieldKeyDown);
		this.fieldList?.addEventListener('input', this.onInput);
		this.fieldList?.addEventListener('focusout', this.onFocusOut);
		this.trigger?.addEventListener('click', this.onTriggerClick);
		this.optionList?.addEventListener('click', this.onOptionClick);
		this.picker?.addEventListener('keydown', this.onPickerKeyDown);
	}

	protected onDisconnected(): void {
		this.live = false;
		this.endDrag();
		this.discardDrafts();
		this.closeMenu();
		this.glide?.disconnect();
		this.layouts?.removeEventListener('click', this.onLayoutClick);
		this.fieldList?.removeEventListener('pointerdown', this.onPointerDown);
		this.fieldList?.removeEventListener('pointermove', this.onPointerMove);
		this.fieldList?.removeEventListener('pointerup', this.onPointerEnd);
		this.fieldList?.removeEventListener('pointercancel', this.onPointerEnd);
		this.fieldList?.removeEventListener('lostpointercapture', this.onPointerEnd);
		this.fieldList?.removeEventListener('keydown', this.onFieldKeyDown);
		this.fieldList?.removeEventListener('input', this.onInput);
		this.fieldList?.removeEventListener('focusout', this.onFocusOut);
		this.trigger?.removeEventListener('click', this.onTriggerClick);
		this.optionList?.removeEventListener('click', this.onOptionClick);
		this.picker?.removeEventListener('keydown', this.onPickerKeyDown);
	}

	// State

	private shownLayout(): FineTuneLayout {
		return isLayout(this.layout) ? this.layout : 'row';
	}

	private selectedOption(): FineTuneOption | undefined {
		return this.options.find(({ key }) => key === this.option);
	}

	private valueOf(field: ParsedField): number {
		return this.values.get(field.key) ?? field.value;
	}

	/** The field an event landed in, with its nodes. */
	private fieldAt({ target }: Event): { field: ParsedField; view: FieldView } | null {
		for (const field of this.fields) {
			const view = this.fieldViews.get(field.key);
			if (view && target instanceof Node && view.node.contains(target)) {
				return { field, view };
			}
		}
		return null;
	}

	// User actions. Each dispatches last, so a listener sees a settled element.

	private emitChange(): void {
		this.emitEvent('fine-tune-changed', {
			layout: this.shownLayout(),
			values: Object.fromEntries(this.values),
			option: this.selectedOption()?.key ?? null,
		});
	}

	/** Gives `field` the value nearest to `value` that it can hold. */
	private changeValue(field: ParsedField, view: FieldView, value: number): void {
		const next = fit(value, field);
		if (next !== this.valueOf(field)) {
			this.values.set(field.key, next);
			this.updateField(field, view);
			this.updateEdited();
			this.emitChange();
		}
	}

	@bind
	private onLayoutClick(event: MouseEvent): void {
		const button = event.target instanceof Element ? event.target.closest<HTMLElement>('.layout') : null;
		const layout = button?.dataset.layout;
		if (isLayout(layout) && layout !== this.shownLayout()) {
			this.layout = layout;
			this.emitChange();
		}
	}

	/** Starts a drag on a field's label, which captures the pointer: every later event of the gesture reaches the list's listeners. */
	@bind
	private onPointerDown(event: PointerEvent): void {
		const { field, view } = this.fieldAt(event) ?? {};
		if (!field || !view || event.target !== view.slider || event.button !== 0 || this.drag) {
			return;
		}
		// WebKit selects text from here despite `user-select: none`. When a drag ends before the release, the
		// selection grows over the next field, and can give its input focus.
		event.preventDefault();
		// Before the drag, as a draft that loses focus is committed. The canceled press does not move focus by itself.
		view.slider.focus({ preventScroll: true, focusVisible: false });
		view.slider.setPointerCapture(event.pointerId);
		this.drag = {
			pointerId: event.pointerId,
			field,
			view,
			startX: event.clientX,
			startValue: this.valueOf(field),
		};
	}

	@bind
	private onPointerMove(event: PointerEvent): void {
		const { drag } = this;
		if (!drag || event.pointerId !== drag.pointerId) {
			return;
		}
		if ((event.buttons & 1) === 0) {
			// The primary button is up while another is down, which sends no pointerup.
			this.endDrag();
			return;
		}
		this.changeValue(drag.field, drag.view, drag.startValue + (event.clientX - drag.startX) / pixelsPerStep * drag.field.step);
	}

	/** Release, cancel and lost capture all end the drag and keep the value it reached. */
	@bind
	private onPointerEnd(event: PointerEvent): void {
		if (event.pointerId === this.drag?.pointerId) {
			this.endDrag();
		}
	}

	private endDrag(): void {
		const { drag } = this;
		this.drag = null;
		if (drag?.view.slider.hasPointerCapture(drag.pointerId)) {
			drag.view.slider.releasePointerCapture(drag.pointerId);
		}
	}

	@bind
	private onFieldKeyDown(event: KeyboardEvent): void {
		const { field, view } = this.fieldAt(event) ?? {};
		if (!field || !view) {
			return;
		}
		if (event.target === view.input) {
			// A key that an input method takes to compose text belongs to that text.
			if (event.key === 'Enter' && !event.isComposing) {
				this.commitDraft(field, view);
			}
			return;
		}
		const adds = event.key === 'ArrowUp' || event.key === 'ArrowRight';
		if (adds || event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
			event.preventDefault();
			const steps = (adds ? 1 : -1) * (event.shiftKey ? 10 : 1);
			this.changeValue(field, view, this.valueOf(field) + steps * field.step);
		}
	}

	@bind
	private onInput(event: Event): void {
		const { view } = this.fieldAt(event) ?? {};
		if (view) {
			view.draft = true;
		}
	}

	@bind
	private onFocusOut(event: FocusEvent): void {
		const { field, view } = this.fieldAt(event) ?? {};
		if (field && view && event.target === view.input) {
			this.commitDraft(field, view);
		}
	}

	/** Takes what was typed as the field's value, or puts the value back when it is not a number. */
	private commitDraft(field: ParsedField, view: FieldView): void {
		if (!view.draft) {
			return;
		}
		view.draft = false;
		const text = view.input.value.trim();
		const typed = text === '' ? NaN : Number(text);
		// The text may need writing even when the value stays, as after "120.4".
		this.updateField(field, view);
		if (Number.isFinite(typed)) {
			this.changeValue(field, view, typed);
		}
	}

	private discardDrafts(): void {
		for (const view of this.fieldViews.values()) {
			view.draft = false;
		}
	}

	@bind
	private onTriggerClick(): void {
		if (this.menuOpen) {
			// WebKit gives a pressed button no focus, and the press took it from the row.
			this.trigger?.focus({ preventScroll: true });
			this.closeMenu();
		} else {
			this.openMenu();
		}
	}

	@bind
	private onOptionClick(event: MouseEvent): void {
		const { target } = event;
		const picked = this.options.find(({ key }) => target instanceof Node && this.optionViews.get(key)?.node.contains(target));
		if (!picked) {
			return;
		}
		const changed = picked !== this.selectedOption();
		// Not every browser gives a pressed button focus, so the row may not have it.
		this.trigger?.focus({ preventScroll: true });
		this.closeMenu();
		if (changed) {
			this.option = picked.key;
			this.emitChange();
		}
	}

	/** On the menu's button and in the menu: Escape closes the menu, and the arrow keys move through its rows. */
	@bind
	private onPickerKeyDown(event: KeyboardEvent): void {
		if (event.key === 'Enter' && event.repeat) {
			// Focus moves as the menu opens and closes. A held Enter would go on to press what it moves to.
			event.preventDefault();
			return;
		}
		if (!this.menuOpen) {
			return;
		}
		if (event.key === 'Escape') {
			// Cancelled, so that a dialog around the element stays open.
			event.preventDefault();
			this.trigger?.focus({ preventScroll: true });
			this.closeMenu();
		} else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			const rows = this.options.map(({ key }) => this.optionViews.get(key)?.node);
			const from = rows.findIndex((row) => row === this.contentRoot.activeElement);
			const down = event.key === 'ArrowDown';
			// From the button, down goes to the first row and up to the last.
			const to = from < 0 && !down ? rows.length - 1 : (from + (down ? 1 : rows.length - 1)) % rows.length;
			rows[to]?.focus();
		}
	}

	/** A press outside the menu and its button closes the menu. */
	@bind
	private onDocumentPointerDown(event: PointerEvent): void {
		if (this.picker && !event.composedPath().includes(this.picker)) {
			this.closeMenu();
		}
	}

	// The menu

	private openMenu(): void {
		const { menu, trigger } = this;
		const row = this.optionViews.get((this.selectedOption() ?? this.options[0]).key)?.node;
		if (!menu || !trigger) {
			return;
		}
		this.menuOpen = true;
		document.addEventListener('pointerdown', this.onDocumentPointerDown);
		menu.hidden = false;
		trigger.setAttribute('aria-expanded', 'true');
		// The highlight measures the row that takes focus, so that happens at full size, before the entrance scales the menu.
		const entrances = menu.getAnimations();
		entrances.forEach((entrance) => entrance.cancel());
		row?.focus();
		entrances.forEach((entrance) => entrance.play());
	}

	/** Closes the menu. Focus moves from a row to the menu's button first, so it never falls to the page. */
	private closeMenu(): void {
		const { menu, trigger } = this;
		if (!this.menuOpen || !menu || !trigger) {
			return;
		}
		if (menu.contains(this.contentRoot.activeElement)) {
			trigger.focus({ preventScroll: true });
		}
		this.menuOpen = false;
		document.removeEventListener('pointerdown', this.onDocumentPointerDown);
		menu.hidden = true;
		trigger.setAttribute('aria-expanded', 'false');
		// Upstream's menu is new each time it opens, and so is its highlight.
		this.glide?.reset();
	}

	// DOM updates

	private updateLabels(): void {
		const { labels } = this;
		const texts = [
			[this.adjustLabel, labels.adjust],
			[this.editedLabel, labels.edited],
			[this.layoutLabel, labels.layout],
			[this.typeLabel, labels.type],
		] as const;
		for (const [node, text] of texts) {
			if (node) {
				setText(node, text);
			}
		}
		for (const button of this.layoutButtons()) {
			if (isLayout(button.dataset.layout)) {
				button.setAttribute('aria-label', labels[layoutLabels[button.dataset.layout]]);
			}
		}
		this.updateFields();
		this.updateOption();
	}

	private layoutButtons(): HTMLElement[] {
		return [...this.layouts?.querySelectorAll<HTMLElement>('.layout') ?? []];
	}

	private updateLayout(): void {
		const shown = this.shownLayout();
		if (this.layouts) {
			this.layouts.dataset.shown = shown;
		}
		for (const button of this.layoutButtons()) {
			button.setAttribute('aria-pressed', String(button.dataset.layout === shown));
		}
	}

	/** The header: whether anything differs from the starting state. */
	private updateEdited(): void {
		const { adjust, edited } = this;
		if (adjust && edited) {
			const differs = this.shownLayout() !== 'row'
				|| this.selectedOption() !== undefined
				|| this.fields.some((field) => this.valueOf(field) !== field.value);
			adjust.hidden = differs;
			edited.hidden = !differs;
		}
	}

	private reconcileFields(): void {
		const { fieldList } = this;
		if (!fieldList) {
			return;
		}
		const focused = this.contentRoot.activeElement;
		if (focused && fieldList.contains(focused) && !this.fields.some(({ key }) => this.fieldViews.get(key)?.node.contains(focused))) {
			this.layoutButtons()[0]?.focus({ preventScroll: true });
		}
		dropViews(this.fieldViews, this.fields);
		const nodes = this.fields.map(({ key }) => {
			const view = this.fieldViews.get(key) ?? this.createField();
			this.fieldViews.set(key, view);
			return view.node;
		});
		orderChildren(fieldList, nodes, null, this.contentRoot.activeElement);
		this.updateFields();
	}

	private createField(): FieldView {
		const node = instantiate(this.fieldTemplate);
		return { node, slider: part(node, '.slider'), input: part<HTMLInputElement>(node, '.input'), suffix: part(node, '.suffix'), draft: false };
	}

	private updateFields(): void {
		for (const field of this.fields) {
			const view = this.fieldViews.get(field.key);
			if (view) {
				this.updateField(field, view);
			}
		}
	}

	private updateField(field: ParsedField, { node, slider, input, suffix, draft }: FieldView): void {
		const { label, min, max } = field;
		const value = this.valueOf(field);
		node.toggleAttribute('data-changed', value !== field.value);
		setText(slider, label);
		slider.setAttribute('aria-label', label);
		slider.setAttribute('aria-valuemin', String(min));
		slider.setAttribute('aria-valuemax', String(max));
		slider.setAttribute('aria-valuenow', String(value));
		// A function, as `$` in a replacement string has a meaning of its own.
		input.setAttribute('aria-label', this.labels.fieldValue.replace('{label}', () => label));
		// Writing a value moves the caret, so only when it differs.
		if (!draft && input.value !== String(value)) {
			input.value = String(value);
		}
		setText(suffix, field.suffix);
	}

	private reconcileOptions(): void {
		const { footer, optionList, highlight } = this;
		if (!footer || !optionList || !highlight) {
			return;
		}
		if (this.options.length === 0) {
			this.closeMenu();
			if (footer.contains(this.contentRoot.activeElement)) {
				this.layoutButtons()[0]?.focus({ preventScroll: true });
			}
		}
		footer.hidden = this.options.length === 0;
		const focused = this.contentRoot.activeElement;
		if (focused && optionList.contains(focused) && !this.options.some(({ key }) => this.optionViews.get(key)?.node === focused)) {
			this.trigger?.focus({ preventScroll: true });
		}
		dropViews(this.optionViews, this.options);
		const nodes = this.options.map(({ key, label }) => {
			const view = this.optionViews.get(key) ?? { node: instantiate(this.optionTemplate) };
			this.optionViews.set(key, view);
			setText(view.node, label);
			return view.node;
		});
		orderChildren(optionList, nodes, highlight, this.contentRoot.activeElement);
	}

	private updateOption(): void {
		const selected = this.selectedOption();
		if (this.selectedText) {
			setText(this.selectedText, selected?.label ?? this.labels.placeholder);
			this.selectedText.toggleAttribute('data-placeholder', !selected);
		}
		for (const [key, { node }] of this.optionViews) {
			if (key === selected?.key) {
				node.setAttribute('aria-current', 'true');
			} else {
				node.removeAttribute('aria-current');
			}
		}
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-fine-tune-card': BuiFineTuneCard;
	}
}
