// <bui-approval-card>: questions answered one at a time, with a step counter and
// pill actions, for a human to approve what an agent proposes. Ported from
// Beautiful UI at d89776f, components/primitives/ApprovalCard.tsx, with the
// GlideMenu and Button atoms it renders. MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0007-approval-card.md.

import { BaseComponentElement, bind, bindTemplateElement, customElement } from '../../base/base-component.js';
import { GlideHighlight } from '../../internal/glide-highlight.js';
import template from './bui-approval-card.html?raw';
import style from './bui-approval-card.css?inline';

/** One question, in upstream's shape. Options are addressed by their index. */
export interface ApprovalQuestion {
	/** The question, shown as the heading of its options. */
	q: string;
	/** `radio` picks one option and moves on by itself. `check` picks any number and waits. */
	type: 'radio' | 'check';
	/**
	 * The option labels, each its option's accessible name, so each must show
	 * some text. A question may have none: then only a typed answer is possible.
	 */
	options: readonly string[];
}

/** Every visible string and accessible name the element owns. */
export interface ApprovalCardLabels {
	/** The button that skips a question, or dismisses the card on the last one. */
	skip: string;
	/** The button that moves to the next question once this one has an answer. */
	continue: string;
	/** That button on the last question, where it submits. */
	send: string;
	/** Placeholder of the field for a typed answer. */
	customPlaceholder: string;
	/** The message shown once the answers are submitted. */
	sentMessage: string;
	/** Accessible name of the button that dismisses the card. Upstream hard-codes it. */
	dismissLabel: string;
	/** Accessible name of the button that goes back a question. Upstream hard-codes it. */
	previousLabel: string;
	/** Accessible name of the button that goes forward a question. Upstream hard-codes it. */
	nextLabel: string;
	/** Accessible name of the field for a typed answer. Upstream hard-codes it. */
	customLabel: string;
	/**
	 * What the step counter shows between the question number and the count.
	 * Upstream hard-codes `' / '`, whose spaces collapse, so it shows 1/3. Spaces
	 * in this label are kept.
	 */
	stepSeparator: string;
}

/** The defaults. All are upstream's, as upstream shows them. */
export const defaultApprovalCardLabels: Readonly<ApprovalCardLabels> = Object.freeze({
	skip: 'Skip',
	continue: 'Continue',
	send: 'Send',
	customPlaceholder: 'Something else…',
	sentMessage: 'Answers sent',
	dismissLabel: 'Dismiss',
	previousLabel: 'Previous question',
	nextLabel: 'Next question',
	customLabel: 'Custom answer',
	stepSeparator: '/',
});

/** Detail of `answer-change`: the question and the indexes of its options now selected, in the order the user picked them. */
export interface ApprovalCardAnswerChangeDetail {
	questionIndex: number;
	answer: number[];
}

/**
 * Detail of `submitted`. `answers` maps every question's index to the indexes
 * of its selected options, in the order the user picked them, `[]` for none.
 * `customAnswers` maps the index of each question with a typed answer to that
 * text as typed. A question whose field is empty or holds only white space is
 * left out.
 */
export interface ApprovalCardSubmittedDetail {
	answers: Record<number, number[]>;
	customAnswers: Record<number, string>;
}

/** The events the element dispatches. All bubble, cross shadow roots and cannot be canceled. */
export interface ApprovalCardEventMap {
	'answer-change': CustomEvent<ApprovalCardAnswerChangeDetail>;
	'submitted': CustomEvent<ApprovalCardSubmittedDetail>;
	'dismissed': CustomEvent<null>;
}

/** A radio answer moves on after this long, as upstream's does. */
const autoAdvanceDelay = 480;

/** How long the step counter's digits roll: the 350ms transition plus upstream's margin. */
const rollDuration = 400;

const labelKeys = Object.keys(defaultApprovalCardLabels);

/** Whether the user asks for reduced motion. Read at each use, so a change takes effect at once. */
function prefersReducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Whether a label shows nothing: only white space and characters that render as nothing, such as a zero-width space. */
function isBlank(text: string): boolean {
	return /^[\s\p{Default_Ignorable_Code_Point}]*$/u.test(text);
}

function isLabelKey(key: string): key is keyof ApprovalCardLabels {
	return labelKeys.includes(key);
}

/** Throws a TypeError unless `questions` is a non-empty array of questions. Returns a deep copy. */
function parseQuestions(questions: unknown): ApprovalQuestion[] {
	if (!Array.isArray(questions) || questions.length === 0) {
		throw new TypeError('setQuestions() expects a non-empty array of questions.');
	}
	const parsed: ApprovalQuestion[] = [];
	for (let index = 0; index < questions.length; index++) {
		const question: unknown = questions[index];
		if (typeof question !== 'object' || question === null) {
			throw new TypeError(`setQuestions() expects question ${index} to be an object.`);
		}
		const { q, type, options } = question as Record<string, unknown>;
		if (typeof q !== 'string') {
			throw new TypeError(`setQuestions() expects question ${index} to have a string q.`);
		}
		if (type !== 'radio' && type !== 'check') {
			throw new TypeError(`setQuestions() expects question ${index} to have the type "radio" or "check".`);
		}
		if (!Array.isArray(options)) {
			throw new TypeError(`setQuestions() expects question ${index} to have an array of options.`);
		}
		const labels: string[] = [];
		for (let option = 0; option < options.length; option++) {
			const label: unknown = options[option];
			if (typeof label !== 'string') {
				throw new TypeError(`setQuestions() expects option ${option} of question ${index} to be a string. It is ${option in options ? typeof label : 'missing'}.`);
			}
			if (isBlank(label)) {
				// An option's label is its accessible name, so a blank one would make an unnamed button.
				throw new TypeError(`setQuestions() expects option ${option} of question ${index} to have visible text.`);
			}
			labels.push(label);
		}
		parsed.push({ q, type, options: labels });
	}
	return parsed;
}

/** Throws a TypeError unless `labels` is an object of known label names with string values. */
function parseLabels(labels: unknown): ApprovalCardLabels {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: ApprovalCardLabels = { ...defaultApprovalCardLabels };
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

/** One option button. Its node stays while its question keeps an option at its index. */
interface OptionView {
	readonly button: HTMLButtonElement;
	readonly label: HTMLElement;
}

/** One question's nodes. They stay while the questions have one at its index. */
interface QuestionView {
	readonly root: HTMLElement;
	readonly text: HTMLElement;
	readonly menu: HTMLElement;
	readonly customRow: HTMLElement;
	readonly input: HTMLInputElement;
	readonly glide: GlideHighlight;
	readonly options: OptionView[];
}

/** What the card shows: nothing before questions, the questions, the sent message, or nothing after dismissal. */
type Phase = 'empty' | 'asking' | 'sent' | 'dismissed';

/**
 * Questions answered one at a time. The questions slide as the user moves
 * between them, the step counter rolls, and the footer has a quiet Skip and an
 * accent Continue, which reads Send on the last question. A radio answer moves
 * on by itself after 480ms; checkbox answers wait for Continue. Each question
 * also takes a typed answer.
 *
 * Host contract:
 * - `setQuestions(questions)` supplies the questions, in upstream's shape.
 *   Before it is called the element shows nothing. Replacing the questions
 *   starts over: every answer and typed text is cleared, a pending radio
 *   advance is canceled, the first question shows without sliding, and the
 *   card shows again after it was submitted or dismissed. If focus was inside
 *   the element, it moves to the first question. No event fires.
 * - `setLabels(labels)` overrides any visible string and accessible name. Each
 *   call starts from the defaults, so a label left out reverts. Focus and typed
 *   text stay. No event fires.
 * - Both methods throw a TypeError for input of the wrong shape, including an
 *   option label that shows no text, keep the state they had, and work before
 *   or after the element connects, once it is defined.
 * - `answer-change` fires with `{ questionIndex, answer }` each time the user
 *   changes which options of a question are selected: by choosing an option,
 *   or by typing into a radio question's field, which clears its selection.
 *   Choosing the option already selected changes nothing and fires nothing.
 * - `submitted` fires once with `{ answers, customAnswers }`, when the user
 *   sends: with Send, Enter in the field on the last question, or a radio
 *   answer on the last question after 480ms. It carries the latest selection
 *   of every question and every typed answer.
 * - `dismissed` fires when the user dismisses the card, with its close button
 *   or Skip on the last question. The answers are not sent. The element then
 *   shows nothing until `setQuestions()` is called again.
 * - Event details are new objects, so a listener cannot change the element's
 *   state through them.
 *
 * Identity: questions are addressed by index, and so are the options of a
 * question. A question or option keeps its node while the questions have one
 * at its index.
 *
 * Focus: inactive questions are inert. When the active question changes, focus
 * on a control of the old question, or on a footer button that becomes
 * disabled, moves to the new question, which is announced by its text. When
 * the answers are sent, focus inside the card moves to the sent message. When
 * the card is dismissed, focus inside it leaves the element: the host decides
 * where it goes.
 *
 * Detaching cancels a pending radio advance and the counter's roll, and stops
 * every listener and observer. Reconnecting starts the advance again with its
 * full delay, so a detached element sends nothing.
 *
 * `addEventListener()` knows the detail type of every event.
 */
@customElement('bui-approval-card')
export class BuiApprovalCard extends BaseComponentElement {
	@bindTemplateElement('.card')
	private card: HTMLElement | null = null;

	@bindTemplateElement('.dismiss')
	private dismissButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.viewport')
	private viewport: HTMLElement | null = null;

	@bindTemplateElement('.track')
	private track: HTMLElement | null = null;

	@bindTemplateElement('.previous')
	private previousButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.next')
	private nextButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.counter')
	private counter: HTMLElement | null = null;

	@bindTemplateElement('.skip')
	private skipButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.primary')
	private primaryButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.done')
	private done: HTMLElement | null = null;

	@bindTemplateElement('.sent-message')
	private sentMessage: HTMLElement | null = null;

	@bindTemplateElement('.question-template')
	private questionTemplate: HTMLTemplateElement | null = null;

	@bindTemplateElement('.option-template')
	private optionTemplate: HTMLTemplateElement | null = null;

	private questions: readonly ApprovalQuestion[] = [];

	private labels: Readonly<ApprovalCardLabels> = defaultApprovalCardLabels;

	private phase: Phase = 'empty';

	/** The question shown. */
	private index = 0;

	/** Each question's selected option indexes, in the order they were picked. */
	private answers: number[][] = [];

	/** Each question's typed answer, as typed. */
	private custom: string[] = [];

	/** The question nodes, by question index. */
	private views: QuestionView[] = [];

	/** Whether the slide animates. False until the user first moves between questions, and again after the questions are replaced. */
	private slideAnimates = false;

	private advanceTimer: number | undefined;

	/** A radio answer's advance is due. It survives detaching, which only stops its timer. */
	private advancePending = false;

	/** The counter text shown, and its roll in progress. */
	private counterValue = '';

	private rollFrames: number[] = [];

	private rollTimer: number | undefined;

	private resizeObserver: ResizeObserver | null = null;

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	addEventListener<K extends keyof ApprovalCardEventMap>(type: K, listener: (this: BuiApprovalCard, event: ApprovalCardEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BuiApprovalCard, event: HTMLElementEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
	addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void {
		super.addEventListener(type, listener, options);
	}

	removeEventListener<K extends keyof ApprovalCardEventMap>(type: K, listener: (this: BuiApprovalCard, event: ApprovalCardEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BuiApprovalCard, event: HTMLElementEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void;
	removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void {
		super.removeEventListener(type, listener, options);
	}

	/** Supplies the questions and starts over. See the class description for what replacement resets. */
	setQuestions(questions: readonly ApprovalQuestion[]): void {
		const parsed = parseQuestions(questions);
		const hadFocus = this.live && this.contentRoot.activeElement !== null;
		this.cancelAdvance();
		this.questions = parsed;
		this.phase = 'asking';
		this.index = 0;
		this.answers = parsed.map(() => []);
		this.custom = parsed.map(() => '');
		this.slideAnimates = false;
		if (!this.live) {
			return;
		}
		if (hadFocus && this.views[0]) {
			// Focus moves before anything that holds it is hidden or removed, so it never falls to the page.
			if (this.card) {
				this.card.hidden = false;
			}
			this.focusQuestion(0);
		}
		this.reconcileQuestions();
		this.updateQuestions();
		this.setCounter(this.counterText(1));
		this.updatePhase();
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<ApprovalCardLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateLabels();
		}
	}

	protected render(): void {
		this.live = true;
		this.reconcileQuestions();
		this.updateLabels();
		this.updateQuestions();
		this.updatePhase();
	}

	protected onConnected(): void {
		this.dismissButton?.addEventListener('click', this.onDismiss);
		this.previousButton?.addEventListener('click', this.onPrevious);
		this.nextButton?.addEventListener('click', this.onNext);
		this.skipButton?.addEventListener('click', this.onSkip);
		this.primaryButton?.addEventListener('click', this.onPrimary);
		this.track?.addEventListener('click', this.onOptionClick);
		this.track?.addEventListener('input', this.onCustomInput);
		this.track?.addEventListener('keydown', this.onCustomKeyDown);
		this.resizeObserver = new ResizeObserver(this.onResize);
		for (const view of this.views) {
			view.glide.connect();
			this.resizeObserver.observe(view.root);
		}
		if (this.advancePending) {
			this.scheduleAdvance();
		}
	}

	protected onDisconnected(): void {
		this.live = false;
		window.clearTimeout(this.advanceTimer);
		this.advanceTimer = undefined;
		this.finishRoll();
		this.resizeObserver?.disconnect();
		this.resizeObserver = null;
		for (const view of this.views) {
			view.glide.disconnect();
		}
		this.dismissButton?.removeEventListener('click', this.onDismiss);
		this.previousButton?.removeEventListener('click', this.onPrevious);
		this.nextButton?.removeEventListener('click', this.onNext);
		this.skipButton?.removeEventListener('click', this.onSkip);
		this.primaryButton?.removeEventListener('click', this.onPrimary);
		this.track?.removeEventListener('click', this.onOptionClick);
		this.track?.removeEventListener('input', this.onCustomInput);
		this.track?.removeEventListener('keydown', this.onCustomKeyDown);
	}

	// User actions

	@bind
	private onOptionClick(event: MouseEvent): void {
		const button = event.target instanceof Element ? event.target.closest('.option') : null;
		const view = this.views[this.index];
		const option = view?.options.findIndex((candidate) => candidate.button === button) ?? -1;
		if (this.phase === 'asking' && option >= 0) {
			this.toggle(option);
		}
	}

	@bind
	private onCustomInput(event: Event): void {
		const view = this.views[this.index];
		if (this.phase !== 'asking' || !view || event.target !== view.input) {
			return;
		}
		const questionIndex = this.index;
		this.custom[questionIndex] = view.input.value;
		const cleared = this.questions[questionIndex].type === 'radio' && this.answers[questionIndex].length > 0;
		if (cleared) {
			// Typing replaces a radio choice, and with it the advance that choice started.
			this.answers[questionIndex] = [];
			this.cancelAdvance();
			this.updateOptions(questionIndex);
		}
		this.updateFooter();
		if (cleared) {
			this.emitEvent('answer-change', { questionIndex, answer: [] } satisfies ApprovalCardAnswerChangeDetail);
		}
	}

	@bind
	private onCustomKeyDown(event: KeyboardEvent): void {
		const view = this.views[this.index];
		if (event.key !== 'Enter' || event.isComposing || !view || event.target !== view.input || !this.hasAnswer(this.index)) {
			return;
		}
		event.preventDefault();
		this.advance();
	}

	@bind
	private onDismiss(): void {
		this.dismiss();
	}

	@bind
	private onPrevious(): void {
		this.goTo(this.index - 1);
	}

	@bind
	private onNext(): void {
		this.goTo(this.index + 1);
	}

	@bind
	private onSkip(): void {
		if (this.isLast()) {
			this.dismiss();
		} else {
			this.goTo(this.index + 1);
		}
	}

	@bind
	private onPrimary(): void {
		if (this.hasAnswer(this.index)) {
			this.advance();
		}
	}

	@bind
	private onResize(): void {
		if (this.live && this.phase === 'asking') {
			this.syncSlide();
		}
	}

	// State changes. Each applies its state and DOM first and dispatches last,
	// so a listener that replaces the questions or removes the element sees a
	// settled element, and a timer it cancels stays canceled.

	private toggle(option: number): void {
		const questionIndex = this.index;
		const { type } = this.questions[questionIndex];
		const picked = this.answers[questionIndex];
		const next = type === 'radio'
			? [option]
			: picked.includes(option) ? picked.filter((item) => item !== option) : [...picked, option];
		const changed = next.length !== picked.length || next.some((item, at) => item !== picked[at]);
		this.answers[questionIndex] = next;
		if (type === 'radio') {
			// A radio choice clears the typed answer and moves on after a pause,
			// counted again from each click, as upstream's does.
			this.custom[questionIndex] = '';
			const view = this.views[questionIndex];
			if (view) {
				view.input.value = '';
			}
			this.cancelAdvance();
			this.advancePending = true;
			this.scheduleAdvance();
		}
		this.updateOptions(questionIndex);
		this.updateFooter();
		if (changed) {
			this.emitEvent('answer-change', { questionIndex, answer: [...next] } satisfies ApprovalCardAnswerChangeDetail);
		}
	}

	private scheduleAdvance(): void {
		window.clearTimeout(this.advanceTimer);
		this.advanceTimer = window.setTimeout(() => {
			this.advanceTimer = undefined;
			this.advancePending = false;
			this.advance();
		}, autoAdvanceDelay);
	}

	private cancelAdvance(): void {
		window.clearTimeout(this.advanceTimer);
		this.advanceTimer = undefined;
		this.advancePending = false;
	}

	private advance(): void {
		if (this.isLast()) {
			this.send();
		} else {
			this.goTo(this.index + 1);
		}
	}

	private goTo(next: number): void {
		this.cancelAdvance();
		const index = Math.min(Math.max(next, 0), this.questions.length - 1);
		if (this.phase !== 'asking' || index === this.index) {
			return;
		}
		const from = this.index;
		this.index = index;
		this.slideAnimates = true;
		this.moveFocusFrom(from);
		this.rollCounter(from + 1, index + 1);
		this.updateQuestions();
	}

	private send(): void {
		if (this.phase !== 'asking') {
			return;
		}
		this.cancelAdvance();
		const hadFocus = this.contentRoot.activeElement !== null;
		this.phase = 'sent';
		if (hadFocus && this.done) {
			// Shown and focused before the card hides, so focus never falls to the page.
			this.done.hidden = false;
			this.done.focus({ preventScroll: true });
		}
		this.updatePhase();
		const answers: Record<number, number[]> = {};
		const customAnswers: Record<number, string> = {};
		this.answers.forEach((answer, index) => {
			answers[index] = [...answer];
			if (this.custom[index].trim()) {
				customAnswers[index] = this.custom[index];
			}
		});
		this.emitEvent('submitted', { answers, customAnswers } satisfies ApprovalCardSubmittedDetail);
	}

	private dismiss(): void {
		if (this.phase !== 'asking') {
			return;
		}
		this.cancelAdvance();
		const focused = this.contentRoot.activeElement;
		if (focused instanceof HTMLElement) {
			focused.blur();
		}
		this.phase = 'dismissed';
		this.updatePhase();
		this.emitEvent('dismissed', null);
	}

	private isLast(): boolean {
		return this.index === this.questions.length - 1;
	}

	/** Upstream's rule: a selected option or a typed answer that is not only white space. */
	private hasAnswer(questionIndex: number): boolean {
		return (this.answers[questionIndex]?.length ?? 0) > 0 || Boolean(this.custom[questionIndex]?.trim());
	}

	/**
	 * Before question `from` gives way to the active one: moves focus to the
	 * active question if it is on a control of another question, or on a footer
	 * button that the new question disables. It moves first, so focus never
	 * falls to the page.
	 */
	private moveFocusFrom(from: number): void {
		const focused = this.contentRoot.activeElement;
		if (!focused) {
			return;
		}
		const inOldQuestion = this.views[from]?.root.contains(focused) ?? false;
		const disabledNow = (focused === this.previousButton && this.index === 0)
			|| (focused === this.nextButton && this.isLast())
			|| (focused === this.primaryButton && !this.hasAnswer(this.index));
		if (inOldQuestion || disabledNow) {
			this.focusQuestion(this.index);
		}
	}

	/** Makes a question reachable and focuses it, without scrolling: the slide places it. */
	private focusQuestion(questionIndex: number): void {
		const view = this.views[questionIndex];
		if (view) {
			view.root.inert = false;
			view.root.removeAttribute('aria-hidden');
			view.root.focus({ preventScroll: true });
		}
	}

	// DOM updates

	private updatePhase(): void {
		const { card, done, phase } = this;
		if (card) {
			// Showing the card again restarts its entrance, as upstream's remount does.
			card.hidden = phase !== 'asking';
		}
		if (done) {
			done.hidden = phase !== 'sent';
		}
		if (phase === 'asking') {
			this.syncSlide();
		}
	}

	private updateLabels(): void {
		const { labels } = this;
		this.dismissButton?.setAttribute('aria-label', labels.dismissLabel);
		this.previousButton?.setAttribute('aria-label', labels.previousLabel);
		this.nextButton?.setAttribute('aria-label', labels.nextLabel);
		if (this.skipButton) {
			this.skipButton.textContent = labels.skip;
		}
		if (this.sentMessage) {
			this.sentMessage.textContent = labels.sentMessage;
		}
		for (const view of this.views) {
			view.input.setAttribute('aria-label', labels.customLabel);
			view.input.setAttribute('placeholder', labels.customPlaceholder);
		}
		this.updateFooter();
		this.setCounter(this.counterText(this.index + 1));
		this.syncSlide();
	}

	/** Applies the questions' text, the active question and every answer. */
	private updateQuestions(): void {
		this.views.forEach((view, questionIndex) => {
			const { q, type, options } = this.questions[questionIndex];
			view.text.textContent = q;
			view.root.dataset.type = type;
			view.options.forEach((option, at) => {
				option.label.textContent = options[at];
			});
			if (view.input.value !== this.custom[questionIndex]) {
				view.input.value = this.custom[questionIndex];
			}
			this.updateOptions(questionIndex);
			const active = questionIndex === this.index;
			view.root.inert = !active;
			if (active) {
				view.root.removeAttribute('aria-hidden');
			} else {
				view.root.setAttribute('aria-hidden', 'true');
			}
		});
		this.updateFooter();
		this.syncSlide();
	}

	private updateOptions(questionIndex: number): void {
		const picked = this.answers[questionIndex] ?? [];
		this.views[questionIndex]?.options.forEach((option, at) => {
			option.button.setAttribute('aria-pressed', String(picked.includes(at)));
		});
	}

	private updateFooter(): void {
		const { previousButton, nextButton, primaryButton, labels } = this;
		const last = this.isLast();
		if (previousButton) {
			previousButton.disabled = this.index <= 0;
		}
		if (nextButton) {
			nextButton.disabled = last;
		}
		if (primaryButton) {
			primaryButton.textContent = last ? labels.send : labels.continue;
			primaryButton.disabled = !this.hasAnswer(this.index);
		}
	}

	/**
	 * Sizes the viewport to the active question and moves the track so that
	 * question is in view, as upstream's sync() does from offsetHeight and
	 * offsetTop. The slide animates once the user has moved between questions,
	 * unless the user asks for reduced motion, as upstream's does.
	 */
	private syncSlide(): void {
		const view = this.views[this.index];
		const { viewport, track } = this;
		if (!this.live || !view || !viewport || !track || this.phase !== 'asking') {
			return;
		}
		viewport.toggleAttribute('data-animate', this.slideAnimates && !prefersReducedMotion());
		viewport.style.height = `${view.root.offsetHeight}px`;
		track.style.transform = `translate3d(0, ${-view.root.offsetTop}px, 0)`;
	}

	// The step counter

	private counterText(step: number): string {
		return `${step}${this.labels.stepSeparator}${this.questions.length}`;
	}

	/** Shows `value` at rest: one span per character, as upstream's counter has between rolls. */
	private setCounter(value: string): void {
		this.finishRoll();
		this.counterValue = value;
		this.counter?.replaceChildren(...[...value].map((char) => {
			const span = document.createElement('span');
			span.textContent = char;
			return span;
		}));
	}

	/**
	 * Rolls each character that changes, as upstream's RollingDigits does: up
	 * when the step grows, down when it shrinks. Each such character becomes a
	 * one-character window over a column of the old and new character, which
	 * slides two frames later and settles after 400ms. Under reduced motion the
	 * new text shows at once.
	 */
	private rollCounter(fromStep: number, toStep: number): void {
		const from = this.counterValue;
		const to = this.counterText(toStep);
		this.finishRoll();
		if (!this.counter || from === to || prefersReducedMotion()) {
			this.setCounter(to);
			return;
		}
		const down = toStep < fromStep;
		const columns: HTMLElement[] = [];
		this.counterValue = to;
		this.counter.replaceChildren(...[...to].map((next, at) => {
			const old = from[at] ?? '';
			const span = document.createElement('span');
			if (old === next) {
				span.textContent = next;
				return span;
			}
			span.className = 'roll';
			const column = document.createElement('span');
			column.className = 'roll-column';
			column.toggleAttribute('data-down', down);
			const top = document.createElement('span');
			const bottom = document.createElement('span');
			top.textContent = down ? next : old;
			bottom.textContent = down ? old : next;
			// Only the new character is read out.
			(down ? bottom : top).setAttribute('aria-hidden', 'true');
			column.append(top, bottom);
			span.append(column);
			columns.push(column);
			return span;
		}));
		const first = requestAnimationFrame(() => {
			const second = requestAnimationFrame(() => {
				this.rollFrames = [];
				for (const column of columns) {
					column.toggleAttribute('data-shifted', true);
				}
			});
			this.rollFrames = [second];
		});
		this.rollFrames = [first];
		this.rollTimer = window.setTimeout(() => {
			this.rollTimer = undefined;
			this.setCounter(to);
		}, rollDuration);
	}

	/** Stops a roll in progress. The counter keeps its spans until the caller sets it. */
	private finishRoll(): void {
		for (const frame of this.rollFrames) {
			cancelAnimationFrame(frame);
		}
		this.rollFrames = [];
		if (this.rollTimer !== undefined) {
			window.clearTimeout(this.rollTimer);
			this.rollTimer = undefined;
			this.setCounter(this.counterValue);
		}
	}

	// Question nodes

	/**
	 * Makes the question nodes match the questions by index, without clearing
	 * the track: a question keeps its node while there is one at its index, and
	 * so does each option of it. Only nodes past the new ends are removed.
	 */
	private reconcileQuestions(): void {
		const { track } = this;
		if (!track) {
			return;
		}
		this.views.splice(this.questions.length).forEach((view) => {
			view.glide.disconnect();
			this.resizeObserver?.unobserve(view.root);
			view.root.remove();
		});
		this.questions.forEach((question, questionIndex) => {
			let view = this.views[questionIndex];
			if (!view) {
				view = this.createQuestion(questionIndex);
				this.views.push(view);
				track.append(view.root);
				view.input.setAttribute('aria-label', this.labels.customLabel);
				view.input.setAttribute('placeholder', this.labels.customPlaceholder);
				if (this.isConnected) {
					view.glide.connect();
					this.resizeObserver?.observe(view.root);
				}
			}
			for (const option of view.options.splice(question.options.length)) {
				option.button.remove();
			}
			while (view.options.length < question.options.length) {
				const option = this.createOption();
				view.menu.insertBefore(option.button, view.customRow);
				view.options.push(option);
			}
		});
	}

	private createQuestion(questionIndex: number): QuestionView {
		const root = this.questionTemplate?.content.firstElementChild?.cloneNode(true);
		if (!(root instanceof HTMLElement)) {
			throw new Error('<bui-approval-card> is missing its question template.');
		}
		const text = root.querySelector<HTMLElement>('.question-text');
		const menu = root.querySelector<HTMLElement>('.menu');
		const highlight = root.querySelector<HTMLElement>('.highlight');
		const customRow = root.querySelector<HTMLElement>('.custom');
		const input = root.querySelector('input');
		if (!text || !menu || !highlight || !customRow || !input) {
			throw new Error('<bui-approval-card> has an incomplete question template.');
		}
		text.id = `question-${questionIndex}`;
		root.setAttribute('aria-labelledby', text.id);
		return { root, text, menu, customRow, input, glide: new GlideHighlight(menu, highlight, '.row'), options: [] };
	}

	private createOption(): OptionView {
		const button = this.optionTemplate?.content.firstElementChild?.cloneNode(true);
		const label = button instanceof HTMLButtonElement ? button.querySelector<HTMLElement>('.option-label') : null;
		if (!(button instanceof HTMLButtonElement) || !label) {
			throw new Error('<bui-approval-card> is missing its option template.');
		}
		return { button, label };
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-approval-card': BuiApprovalCard;
	}
}
