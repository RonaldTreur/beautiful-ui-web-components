// <bui-credential-setup>: a form for connecting a service by hand. The host
// defines the fields. A value pasted into the wrong field moves to the field
// that recognises it. Connect checks the values and hands them to the host.
// Connected, the form folds away to a summary of masked hints.
// Ported from Beautiful UI at d89776f, components/primitives/CredentialSetup.tsx,
// with the Button and Shimmer atoms it renders. MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0028-credential-setup.md.

import { BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { orderChildren } from '../../internal/keyed-list.js';
import { linkHref } from '../../internal/link.js';
import { isBlank, setText } from '../../internal/text.js';
import template from './bui-credential-setup.html?raw';
import style from './bui-credential-setup.css?inline';

/** One field of the form. */
export interface CredentialField {
	/** Identity. Unique and not empty. The key in values, hints and errors. */
	readonly name: string;
	readonly label: string;
	/** Where to find the value, shown beside the label. */
	readonly where?: string;
	readonly placeholder?: string;
	/** A masked field with a show and hide control. Default false. */
	readonly masked?: boolean;
	/** True when a pasted value belongs in this field. Receives the pasted text, trimmed. */
	readonly recognize?: (value: string) => boolean;
	/** A display-safe message when the value is not acceptable, or null. Receives the trimmed value, which may be empty. */
	readonly check?: (value: string) => string | null;
	/** The note shown after a value was moved here. Default: the `movedNote` label. */
	readonly movedMessage?: string;
}

/** What the host's handler answers. Every string is display text and should hold no whole credential. */
export type ConnectResult =
	| { readonly status: 'connected'; readonly hints: Readonly<Record<string, string>> }
	| {
		readonly status: 'rejected';
		/** Messages by field name. */
		readonly fieldErrors?: Readonly<Record<string, string>>;
		/** A message about the form as a whole. */
		readonly message?: string;
	};

/** Receives the trimmed values by field name. The signal aborts once the element no longer wants the result. */
export type ConnectHandler = (
	values: Readonly<Record<string, string>>,
	context: { readonly signal: AbortSignal },
) => Promise<ConnectResult>;

export type CredentialSetupState = 'form' | 'checking' | 'connected';

/** Every string the element owns. `{service}` stands for the service's name and `{label}` for a field's label. */
export interface CredentialSetupLabels {
	/** The heading above the form. */
	connectTitle: string;
	/** The heading above the summary. */
	connectedTitle: string;
	setupLink: string;
	/** Shown while the handler's promise is pending. */
	checking: string;
	connect: string;
	cancel: string;
	replace: string;
	/** The note under a field that a pasted value was moved to. Knows `{label}`. */
	movedNote: string;
	/** The error of an empty field without a `check`. */
	emptyField: string;
	/** The error of a field whose `check` threw. */
	checkFailed: string;
	/** The error of an attempt that failed without a message to show. */
	connectFailed: string;
	/** The accessible names of a masked field's button. Know `{label}`. */
	showValue: string;
	hideValue: string;
}

/** The defaults for an element with a `service`. */
export const defaultCredentialSetupLabels: Readonly<CredentialSetupLabels> = Object.freeze({
	connectTitle: 'Connect {service}',
	connectedTitle: '{service} connected',
	setupLink: 'Open {service}',
	checking: 'Checking with {service}…',
	connect: 'Connect',
	cancel: 'Cancel',
	replace: 'Replace keys',
	movedNote: 'That was your {label}, so it\'s been moved here.',
	emptyField: 'Enter a value.',
	checkFailed: 'This value could not be checked.',
	connectFailed: 'The connection could not be made. Try again.',
	showValue: 'Show {label}',
	hideValue: 'Hide {label}',
});

/** The defaults that differ without a `service`. */
const defaultsWithoutService: Readonly<Partial<CredentialSetupLabels>> = {
	connectTitle: 'Connect',
	connectedTitle: 'Connected',
	setupLink: 'Open setup page',
	checking: 'Checking…',
};

/** The events the element dispatches. Each bubbles, crosses shadow roots, cannot be canceled and has no detail. */
export interface CredentialSetupEventMap {
	'credentials-connected': CustomEvent<null>;
	'credentials-replace-started': CustomEvent<null>;
	'credentials-replace-cancelled': CustomEvent<null>;
}

type Strings = ReadonlyMap<string, string>;

/** A valid `ConnectResult`, as the element reads it. */
type ParsedResult =
	| { readonly status: 'connected'; readonly hints: Strings }
	| { readonly status: 'rejected'; readonly fieldErrors: Strings; readonly message: string };

const labelKeys = Object.keys(defaultCredentialSetupLabels);

function isLabelKey(key: string): key is keyof CredentialSetupLabels {
	return labelKeys.includes(key);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOptionalString(value: unknown): value is string | undefined {
	return value === undefined || typeof value === 'string';
}

/** Trusts the signature of a function the host supplies. */
function isOptionalFunction<Fn extends (value: string) => unknown>(value: unknown): value is Fn | undefined {
	return value === undefined || typeof value === 'function';
}

/** Throws a TypeError unless `fields` is an array of fields with no holes and no repeated name. Returns copies. */
function parseFields(fields: unknown): CredentialField[] {
	if (!Array.isArray(fields)) {
		throw new TypeError('setFields() expects an array of fields.');
	}
	const names = new Set<string>();
	// Array.from() visits the holes of a sparse array too.
	return Array.from(fields, (field: unknown, index) => {
		if (!isRecord(field)) {
			throw new TypeError(`setFields() expects field ${index} to be an object.`);
		}
		const { name, label, where, placeholder, masked, recognize, check, movedMessage } = field;
		if (typeof name !== 'string' || name === '') {
			throw new TypeError(`setFields() expects the name of field ${index} to be a string that is not empty.`);
		}
		if (names.has(name)) {
			throw new TypeError(`setFields() expects every name once, and "${name}" is repeated.`);
		}
		names.add(name);
		if (typeof label !== 'string' || isBlank(label)) {
			throw new TypeError(`setFields() expects the label of field "${name}" to have visible text.`);
		}
		if (!isOptionalString(where) || !isOptionalString(placeholder) || !isOptionalString(movedMessage)) {
			throw new TypeError(`setFields() expects where, placeholder and movedMessage of field "${name}", if any, to be strings.`);
		}
		if (masked !== undefined && typeof masked !== 'boolean') {
			throw new TypeError(`setFields() expects masked of field "${name}", if any, to be a boolean.`);
		}
		if (!isOptionalFunction<NonNullable<CredentialField['recognize']>>(recognize) || !isOptionalFunction<NonNullable<CredentialField['check']>>(check)) {
			throw new TypeError(`setFields() expects recognize and check of field "${name}", if any, to be functions.`);
		}
		return { name, label, where, placeholder, masked, recognize, check, movedMessage };
	});
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): Partial<CredentialSetupLabels> {
	if (!isRecord(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: Partial<CredentialSetupLabels> = {};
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

/** The entries of an object of strings. Null for anything else. */
function parseStrings(value: unknown): Strings | null {
	if (!isRecord(value)) {
		return null;
	}
	const strings = new Map<string, string>();
	for (const [name, text] of Object.entries(value)) {
		if (typeof text !== 'string') {
			return null;
		}
		strings.set(name, text);
	}
	return strings;
}

/** Null for anything but a `ConnectResult`. */
function parseResult(result: unknown): ParsedResult | null {
	if (!isRecord(result)) {
		return null;
	}
	if (result.status === 'connected') {
		const hints = parseStrings(result.hints);
		return hints && { status: 'connected', hints };
	}
	const { status, fieldErrors = {}, message = '' } = result;
	const errors = parseStrings(fieldErrors);
	return status === 'rejected' && errors && typeof message === 'string'
		? { status, fieldErrors: errors, message }
		: null;
}

function isPromise(value: unknown): value is PromiseLike<unknown> {
	return typeof value === 'object' && value !== null && 'then' in value && typeof value.then === 'function';
}

/**
 * Reports that host code failed. The host's own error may repeat a value, so
 * this one says only which function it was.
 */
function reportHostError(what: string): void {
	reportError(new Error(`<bui-credential-setup>: ${what}. The original error is left out, because it may hold a credential.`));
}

/** The part of the element's own markup that matches `selector`. */
function part<Part extends HTMLElement = HTMLElement>(node: ParentNode, selector: string): Part {
	const found = node.querySelector<Part>(selector);
	if (!found) {
		throw new Error(`<bui-credential-setup> is missing "${selector}" in its template.`);
	}
	return found;
}

/** One field's nodes, in the form and in the summary, and its error. The value is in the input and nowhere else. */
interface FieldView {
	readonly node: HTMLElement;
	readonly label: HTMLElement;
	readonly where: HTMLElement;
	readonly input: HTMLInputElement;
	readonly reveal: HTMLButtonElement;
	readonly noteFold: HTMLElement;
	readonly note: HTMLElement;
	readonly savedNode: HTMLElement;
	readonly savedLabel: HTMLElement;
	readonly savedHint: HTMLElement;
	/** Reads the message, so one that is a label follows `setLabels()`. */
	error: (() => string) | null;
	/** Whether a masked field shows its value. */
	revealed: boolean;
}

/**
 * A form for connecting a service by hand.
 *
 * It protects credentials against accidental exposure: in attributes, in the
 * events it sends, in its error reports. It does not protect against a hostile
 * script on the page.
 *
 * Host contract:
 * - The `service` attribute and property: the service's name, for the labels.
 * - The `setup-href` attribute and `setupHref` property: the link in the
 *   header, opened in a new tab. For anything but an absolute http: or https:
 *   URL the link is hidden, with one warning in the console.
 * - The `logo` slot: an 18px mark before the heading.
 * - `setFields(fields)` supplies the fields, in order. Before it is called
 *   Connect does nothing.
 * - `setLabels(labels)` overrides labels, starting from the defaults, so a
 *   label left out reverts.
 * - `connectHandler` is called once per Connect press, after every field's
 *   check passed, with a frozen object of the trimmed values. It is the only
 *   way values leave the element for the host. Until its promise settles the
 *   fields are read-only. There is no timeout.
 * - `showConnected(hints)` shows the summary, and `showDisconnected()` an empty
 *   form. No method, property or attribute writes a value into a field.
 * - `state` and `hasSavedCredentials` say what the element shows.
 * - The methods throw a TypeError for input of the wrong shape and keep the
 *   state they had. They work before or after the element connects, once it is
 *   defined. The element keeps copies.
 * - `credentials-connected`, `credentials-replace-started` and
 *   `credentials-replace-cancelled` have no detail. Each fires after the change
 *   shows, and never for a change the host made.
 * - Host code that throws is reported with `reportError()`, as a new error that
 *   names the function and nothing else.
 *
 * `recognize` and `check` receive credentials before Connect is pressed. The
 * inputs' native events, such as `input` and `keydown`, cross the shadow root
 * and carry text. Every string the host gives may be seen and recorded.
 *
 * Identity: a field is its `name`, in the form and in the summary. While that
 * stays in the list, the field keeps its nodes, its value, its error and its
 * focus.
 *
 * A pending check ends, its signal aborts and its result is ignored, when the
 * element disconnects, and on `setFields()`, `showConnected()` and
 * `showDisconnected()`. Disconnecting also empties the fields.
 *
 * Focus: when a control that has focus goes, focus moves to Replace keys in the
 * summary, and else to a field.
 */
@customElement('bui-credential-setup')
export class BuiCredentialSetup extends BaseComponentElement<CredentialSetupEventMap> {
	/** The service's name. Reflects the `service` attribute. */
	@bindAttribute('service')
	accessor service = '';

	/** Where the user gets the credentials. Reflects the `setup-href` attribute. */
	@bindAttribute('setup-href')
	accessor setupHref = '';

	/** Receives the values when the user connects. A new one applies from the next press on. */
	connectHandler: ConnectHandler | null = null;

	@bindTemplateElement('.logo')
	private logo: HTMLElement | null = null;

	@bindTemplateElement('slot[name="logo"]')
	private logoSlot: HTMLSlotElement | null = null;

	@bindTemplateElement('.title')
	private heading: HTMLElement | null = null;

	@bindTemplateElement('.replace')
	private replaceButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.setup-link')
	private setupLink: HTMLAnchorElement | null = null;

	@bindTemplateElement('.setup-text')
	private setupText: HTMLElement | null = null;

	@bindTemplateElement('.form-fold')
	private formFold: HTMLElement | null = null;

	@bindTemplateElement('.form')
	private form: HTMLFormElement | null = null;

	@bindTemplateElement('.checking')
	private checkingText: HTMLElement | null = null;

	@bindTemplateElement('.form-error')
	private formErrorText: HTMLElement | null = null;

	@bindTemplateElement('.cancel')
	private cancelButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.connect')
	private connectButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.saved-fold')
	private savedFold: HTMLElement | null = null;

	@bindTemplateElement('.saved')
	private savedList: HTMLElement | null = null;

	private fields: readonly CredentialField[] = [];

	/** The labels the host set. */
	private labels: Readonly<Partial<CredentialSetupLabels>> = {};

	/** What the summary shows by field name. Null when nothing is saved. */
	private hints: Strings | null = null;

	private view: CredentialSetupState = 'form';

	/** The name of the field whose note says that a value was moved there. */
	private movedTo: string | null = null;

	private formError: (() => string) | null = null;

	/** The pending call of the handler. */
	private attempt: AbortController | null = null;

	/** The nodes of the fields by name. */
	private readonly views = new Map<string, FieldView>();

	/** How many fields were made. Numbers their ids. */
	private created = 0;

	/** The frame that focuses the first field. */
	private focusFrame = 0;

	/** The `setup-href` the link shows, or was hidden for. */
	private shownHref: string | null = null;

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	get state(): CredentialSetupState {
		return this.view;
	}

	/** Whether there are saved credentials, also while the user replaces them. */
	get hasSavedCredentials(): boolean {
		return this.hints !== null;
	}

	/** Supplies the fields. One that stays keeps its value. Ends a pending check. */
	setFields(fields: readonly CredentialField[]): void {
		this.fields = parseFields(fields);
		this.endCheck();
		if (!this.fields.some(({ name }) => name === this.movedTo)) {
			this.movedTo = null;
		}
		if (this.live) {
			this.updateFields();
			this.updateView();
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<CredentialSetupLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateTexts();
		}
	}

	/** Shows the summary with these hints, by field name, and empties the form. Ends a pending check. */
	showConnected(hints: Readonly<Record<string, string>>): void {
		const parsed = parseStrings(hints);
		if (!parsed) {
			throw new TypeError('showConnected() expects an object of strings.');
		}
		this.endCheck();
		this.hints = parsed;
		this.changeView('connected');
	}

	/** Shows an empty form with nothing saved. Ends a pending check. */
	showDisconnected(): void {
		this.endCheck();
		this.hints = null;
		this.changeView('form');
	}

	/** Runs on connection and whenever `service` or `setup-href` changes while connected. */
	protected render(): void {
		if (!this.live) {
			this.live = true;
			this.updateLogo();
			this.updateFields();
		}
		this.updateSetupLink();
		this.updateView();
	}

	protected onConnected(): void {
		this.form?.addEventListener('submit', this.onSubmit);
		this.form?.addEventListener('paste', this.onPaste);
		this.form?.addEventListener('input', this.onInput);
		this.form?.addEventListener('click', this.onFormClick);
		this.cancelButton?.addEventListener('click', this.onCancel);
		this.replaceButton?.addEventListener('click', this.onReplace);
	}

	protected onDisconnected(): void {
		this.live = false;
		this.form?.removeEventListener('submit', this.onSubmit);
		this.form?.removeEventListener('paste', this.onPaste);
		this.form?.removeEventListener('input', this.onInput);
		this.form?.removeEventListener('click', this.onFormClick);
		this.cancelButton?.removeEventListener('click', this.onCancel);
		this.replaceButton?.removeEventListener('click', this.onReplace);
		cancelAnimationFrame(this.focusFrame);
		this.endCheck();
		this.emptyDraft();
	}

	protected onSlotChange = (): void => {
		this.updateLogo();
	};

	// User actions

	@bind
	private onSubmit(event: SubmitEvent): void {
		event.preventDefault();
		if (this.view === 'form' && this.fields.length > 0) {
			this.connect();
		}
	}

	/** Moves a pasted value to the field that recognises it, when that is another one. Any other paste is native. */
	@bind
	private onPaste(event: ClipboardEvent): void {
		const text = event.clipboardData?.getData('text').trim() ?? '';
		if (this.view !== 'form' || text === '') {
			return;
		}
		const target = this.fields.find((field) => this.recognizes(field, text));
		const view = target && this.views.get(target.name);
		if (!view || view.input === event.target) {
			return;
		}
		event.preventDefault();
		// A masked field hides again before the value arrives.
		view.revealed = false;
		view.error = null;
		this.movedTo = target.name;
		this.formError = null;
		this.updateTexts();
		// Focused first, so the caret goes to the end of the new value, as upstream's does.
		view.input.focus({ preventScroll: true });
		view.input.value = text;
	}

	@bind
	private onInput(event: Event): void {
		for (const [name, view] of this.views) {
			if (view.input === event.target) {
				view.error = null;
				this.formError = null;
				if (this.movedTo === name) {
					this.movedTo = null;
				}
				this.updateTexts();
			}
		}
	}

	/** Shows or hides the value of a masked field. */
	@bind
	private onFormClick({ target }: MouseEvent): void {
		for (const view of this.views.values()) {
			if (target instanceof Node && view.reveal.contains(target)) {
				view.revealed = !view.revealed;
				this.updateTexts();
			}
		}
	}

	@bind
	private onCancel(): void {
		this.changeView('connected');
		this.emitEvent('credentials-replace-cancelled', null);
	}

	@bind
	private onReplace(): void {
		this.changeView('form');
		this.focusFirstField();
		this.emitEvent('credentials-replace-started', null);
	}

	// Host code

	private recognizes({ recognize }: CredentialField, text: string): boolean {
		try {
			return recognize?.(text) ?? false;
		} catch {
			reportHostError('recognize() threw an error');
			return false;
		}
	}

	/** Reads the error of a trimmed value. Null when it is acceptable. */
	private problemOf({ check }: CredentialField, value: string): (() => string) | null {
		if (!check) {
			return value === '' ? () => this.label('emptyField') : null;
		}
		try {
			const message = check(value) ?? null;
			return message === null ? null : () => message;
		} catch {
			reportHostError('check() threw an error');
			return () => this.label('checkFailed');
		}
	}

	/** Checks every field, and calls the handler when all of them pass. */
	private connect(): void {
		const values: Array<[name: string, value: string]> = [];
		let firstInvalid: HTMLInputElement | null = null;
		this.movedTo = null;
		this.formError = null;
		for (const field of this.fields) {
			const view = this.views.get(field.name);
			if (view) {
				const value = view.input.value.trim();
				values.push([field.name, value]);
				view.error = this.problemOf(field, value);
				firstInvalid ??= view.error && view.input;
			}
		}
		this.updateTexts();
		if (firstInvalid) {
			firstInvalid.focus({ preventScroll: true });
			return;
		}
		const { connectHandler } = this;
		if (!connectHandler) {
			console.error('<bui-credential-setup> has no connectHandler, so Connect cannot submit the values.');
			return;
		}
		const attempt = new AbortController();
		this.attempt = attempt;
		this.view = 'checking';
		this.updateView();
		let answer: unknown = null;
		try {
			answer = connectHandler(Object.freeze(Object.fromEntries(values)), { signal: attempt.signal });
		} catch {
			// No promise, so finish() treats it as a failure.
		}
		void this.finish(attempt, answer);
	}

	/** Waits for the handler's answer and shows it, unless the check has ended meanwhile. */
	private async finish(attempt: AbortController, answer: unknown): Promise<void> {
		let result: ParsedResult | null = null;
		try {
			result = isPromise(answer) ? parseResult(await answer) : null;
		} catch {
			// A failure, reported below.
		}
		if (this.attempt !== attempt) {
			return;
		}
		this.attempt = null;
		if (result?.status === 'connected') {
			this.hints = result.hints;
			this.changeView('connected');
			this.emitEvent('credentials-connected', null);
			return;
		}
		if (!result) {
			reportHostError('connectHandler() threw an error, was rejected or did not return a promise of a valid result');
		}
		this.showRejection(result?.fieldErrors ?? new Map<string, string>(), result?.message ?? '');
	}

	private showRejection(fieldErrors: Strings, message: string): void {
		let shown = !isBlank(message);
		this.formError = shown ? () => message : null;
		for (const [name, view] of this.views) {
			const error = fieldErrors.get(name) ?? '';
			if (!isBlank(error)) {
				view.error = () => error;
				shown = true;
			}
		}
		if (!shown) {
			this.formError = () => this.label('connectFailed');
		}
		this.view = 'form';
		this.updateView();
	}

	/** Ends a pending check. The caller updates the DOM. */
	private endCheck(): void {
		const { attempt } = this;
		if (attempt) {
			this.attempt = null;
			this.view = 'form';
			attempt.abort();
		}
	}

	/** Empties every input, hides what was revealed, and clears every error and the note. */
	private emptyDraft(): void {
		for (const view of this.views.values()) {
			view.input.value = '';
			view.revealed = false;
			view.error = null;
		}
		this.movedTo = null;
		this.formError = null;
	}

	/** Shows the form or the summary, with an empty form in either case. */
	private changeView(view: 'form' | 'connected'): void {
		cancelAnimationFrame(this.focusFrame);
		this.view = view;
		this.emptyDraft();
		if (this.live) {
			this.updateView();
		}
	}

	/** Focuses the first field on the next frame, as upstream does. */
	private focusFirstField(): void {
		cancelAnimationFrame(this.focusFrame);
		this.focusFrame = requestAnimationFrame(() => {
			const [first] = this.fields;
			const target = first && this.views.get(first.name)?.input;
			(target ?? this.connectButton)?.focus({ preventScroll: true });
		});
	}

	// DOM updates

	/** A label with its names filled in. The host's own replaces both defaults, unless it shows nothing without a service. */
	private label(key: keyof CredentialSetupLabels, field?: CredentialField): string {
		const service = isBlank(this.service) ? '' : this.service;
		const fill = (text: string): string => text.replace(/\{service\}|\{label\}/g, (name) => name === '{service}' ? service : field?.label ?? name);
		const own = fill(this.labels[key] ?? '');
		return isBlank(own) ? fill((service === '' ? defaultsWithoutService[key] : undefined) ?? defaultCredentialSetupLabels[key]) : own;
	}

	private updateLogo(): void {
		if (this.logo) {
			this.logo.hidden = (this.logoSlot?.assignedNodes().length ?? 0) === 0;
		}
	}

	/** Points the link at `setup-href`, and warns once about an address it does not take. */
	private updateSetupLink(): void {
		const href = this.getAttribute('setup-href');
		if (href === this.shownHref) {
			return;
		}
		this.shownHref = href;
		const url = href === null ? null : linkHref(href);
		if (url === null) {
			if (this.setupLink && this.contentRoot.activeElement === this.setupLink) {
				this.focusFirstField();
			}
			this.setupLink?.removeAttribute('href');
		} else {
			this.setupLink?.setAttribute('href', url);
		}
		if (href !== null && url === null) {
			console.warn('<bui-credential-setup> hides its link: setup-href is not an absolute http: or https: URL.');
		}
	}

	/** Adds, removes and orders the fields and the rows of the summary. */
	private updateFields(): void {
		const { fields, form, savedList, views } = this;
		if (!form || !savedList) {
			return;
		}
		const shown = fields.map(({ name }) => {
			const view = views.get(name) ?? this.createField();
			views.set(name, view);
			return view;
		});
		this.keepFocus(form, shown);
		for (const [name, view] of views) {
			if (!shown.includes(view)) {
				view.node.remove();
				view.savedNode.remove();
				views.delete(name);
			}
		}
		orderChildren(form, shown.map(({ node }) => node), null, this.contentRoot.activeElement);
		orderChildren(savedList, shown.map(({ savedNode }) => savedNode), null, null);
	}

	/**
	 * When the field that has focus is about to go, moves focus to the one that
	 * takes its place, to the last one, or to Connect. The field is still there,
	 * so focus never falls to the page.
	 */
	private keepFocus(form: HTMLFormElement, shown: readonly FieldView[]): void {
		const focused = this.contentRoot.activeElement;
		const nodes = [...form.children];
		const place = nodes.findIndex((node) => node.contains(focused));
		const leaving = [...this.views.values()].find((view) => view.node === nodes[place]);
		if (!focused || !leaving || shown.includes(leaving)) {
			return;
		}
		const next = shown.at(Math.min(place, shown.length - 1));
		if (next && next.node.parentNode !== form) {
			leaving.node.before(next.node);
		}
		(next?.input ?? this.connectButton)?.focus({ preventScroll: true });
	}

	/** A copy of the one element inside a template. */
	private copyTemplate(selector: string): HTMLElement {
		const node = part<HTMLTemplateElement>(this.contentRoot, selector).content.firstElementChild?.cloneNode(true);
		if (!(node instanceof HTMLElement)) {
			throw new Error(`<bui-credential-setup> has nothing in "${selector}".`);
		}
		return node;
	}

	private createField(): FieldView {
		const node = this.copyTemplate('.field-template');
		const savedNode = this.copyTemplate('.saved-template');
		const input = part<HTMLInputElement>(node, '.input');
		const note = part(node, '.note');
		input.id = `field-${this.created++}`;
		note.id = `${input.id}-note`;
		part<HTMLLabelElement>(node, '.label').htmlFor = input.id;
		input.setAttribute('aria-describedby', note.id);
		return {
			node,
			label: part(node, '.label-text'),
			where: part(node, '.where'),
			input,
			reveal: part<HTMLButtonElement>(node, '.reveal'),
			noteFold: part(node, '.note-fold'),
			note: part(node, '.note-text'),
			savedNode,
			savedLabel: part(savedNode, '.saved-label'),
			savedHint: part(savedNode, '.saved-hint'),
			error: null,
			revealed: false,
		};
	}

	/** Shows the form, the check or the summary, and moves focus out of the part that goes. */
	private updateView(): void {
		const { view, formFold, savedFold, replaceButton, setupLink, cancelButton, connectButton } = this;
		if (!formFold || !savedFold || !replaceButton || !setupLink || !cancelButton || !connectButton) {
			return;
		}
		const connected = view === 'connected';
		const cancels = view === 'form' && this.hints !== null;
		const focused = this.contentRoot.activeElement;
		this.updateTexts();
		if (connected) {
			replaceButton.hidden = false;
			if (focused) {
				replaceButton.focus({ preventScroll: true });
			}
		} else if (focused === replaceButton || (focused === cancelButton && !cancels)) {
			this.focusFirstField();
		}
		replaceButton.hidden = !connected;
		setupLink.hidden = connected || !setupLink.hasAttribute('href');
		cancelButton.hidden = !cancels;
		formFold.inert = connected;
		savedFold.inert = !connected;
		if (view === 'checking') {
			connectButton.setAttribute('aria-disabled', 'true');
		} else {
			connectButton.removeAttribute('aria-disabled');
		}
		for (const { input } of this.views.values()) {
			input.readOnly = view === 'checking';
		}
	}

	/** Writes every text, and what goes with it: each field's error, note and masking. */
	private updateTexts(): void {
		const { view, hints } = this;
		const texts: ReadonlyArray<[HTMLElement | null, string]> = [
			[this.heading, this.label(view === 'connected' ? 'connectedTitle' : 'connectTitle')],
			[this.setupText, this.label('setupLink')],
			[this.checkingText, view === 'checking' ? this.label('checking') : ''],
			[this.formErrorText, this.formError?.() ?? ''],
			[this.replaceButton, this.label('replace')],
			[this.cancelButton, this.label('cancel')],
			[this.connectButton, this.label('connect')],
		];
		for (const [node, text] of texts) {
			if (node) {
				setText(node, text);
			}
		}
		for (const field of this.fields) {
			const view = this.views.get(field.name);
			if (view) {
				this.updateField(view, field);
				setText(view.savedLabel, field.label);
				setText(view.savedHint, hints?.get(field.name) ?? '');
			}
		}
	}

	private updateField(view: FieldView, field: CredentialField): void {
		const { input, reveal, noteFold } = view;
		setText(view.label, field.label);
		setText(view.where, field.where ?? '');
		input.placeholder = field.placeholder ?? '';
		const type = field.masked && !view.revealed ? 'password' : 'text';
		// Browsers may drop the caret when the type is written.
		if (input.type !== type) {
			input.type = type;
		}
		if (!field.masked && this.contentRoot.activeElement === reveal) {
			input.focus({ preventScroll: true });
		}
		reveal.hidden = !field.masked;
		reveal.setAttribute('aria-label', this.label(view.revealed ? 'hideValue' : 'showValue', field));
		reveal.setAttribute('aria-pressed', String(view.revealed));
		const error = view.error?.() ?? null;
		const note = error ?? (this.movedTo === field.name ? field.movedMessage ?? this.label('movedNote', field) : null);
		setText(view.note, note ?? '');
		noteFold.inert = note === null;
		noteFold.toggleAttribute('data-error', error !== null);
		if (error === null) {
			input.removeAttribute('aria-invalid');
		} else {
			input.setAttribute('aria-invalid', 'true');
		}
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-credential-setup': BuiCredentialSetup;
	}
}
