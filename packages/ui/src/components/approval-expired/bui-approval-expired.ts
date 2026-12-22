// <bui-approval-expired>: one approval request that can lapse. The card shows
// why it was asked and counts down; expired, timed out or failed, it offers
// exactly one way on; answered, it folds to a single line with Undo.
// Ported from Beautiful UI at d89776f, components/primitives/ApprovalExpired.tsx,
// with the Button and Shimmer atoms it renders. MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0013-approval-expired.md.

import { AttributeType, BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { isBlank, setText } from '../../internal/text.js';
import template from './bui-approval-expired.html?raw';
import style from './bui-approval-expired.css?inline';

/** What the card shows. `timed-out` is upstream's `timedout`. */
export type ApprovalExpiredStatus = 'waiting' | 'sending' | 'expired' | 'timed-out' | 'failed' | 'approved' | 'declined';

/** The three states in which the approval has lapsed. Each offers one action. */
export type ApprovalExpiredLapsedStatus = 'expired' | 'timed-out' | 'failed';

/** The two states in which the card is folded to one line. */
export type ApprovalExpiredFoldedStatus = 'approved' | 'declined';

/** Every visible string and accessible name the element owns. The question is the `heading` attribute. */
export interface ApprovalExpiredLabels {
	/** The strip above the card while the approval waits or is being sent: its label and its text. */
	whyLabel: string;
	whyText: string;
	/** The strip when the approval has expired. */
	expiredLabel: string;
	expiredText: string;
	/** The strip when the approval has timed out. */
	timedOutLabel: string;
	timedOutText: string;
	/** The strip when sending the approval has failed. */
	failedLabel: string;
	failedText: string;
	/** The one button of each lapsed state. */
	expiredAction: string;
	timedOutAction: string;
	failedAction: string;
	approve: string;
	decline: string;
	/** The button of the folded line. */
	undo: string;
	/** Before the countdown, as in "Expires in 0:12". */
	expiresIn: string;
	/** Shown in the footer while the approval is being sent. */
	sending: string;
	/** Shown in the footer of a lapsed state. Its figures are set in the mono face, as upstream's time is. */
	askedAt: string;
	/** The folded line once approved, and once declined. */
	approvedMessage: string;
	declinedMessage: string;
	/** Accessible name of the card. Upstream hard-codes it. */
	groupLabel: string;
}

/** The defaults. They suit any approval; upstream's own text names its demo's order. */
export const defaultApprovalExpiredLabels: Readonly<ApprovalExpiredLabels> = Object.freeze({
	whyLabel: 'Why',
	whyText: 'This needs your approval',
	expiredLabel: 'Expired',
	expiredText: 'Nobody answered in time',
	timedOutLabel: 'Timed out',
	timedOutText: 'The request was put on hold',
	failedLabel: 'Failed',
	failedText: 'The approval could not be sent',
	expiredAction: 'Ask again',
	timedOutAction: 'Resume',
	failedAction: 'Retry',
	approve: 'Approve',
	decline: 'Decline',
	undo: 'Undo',
	expiresIn: 'Expires in',
	sending: 'Sending…',
	askedAt: 'Asked earlier',
	approvedMessage: 'Approved',
	declinedMessage: 'Declined',
	groupLabel: 'Approval request',
});

/** Detail of `recovery-requested`: the lapsed state the person pressed its action in. */
export interface ApprovalExpiredRecoveryRequestedDetail {
	from: ApprovalExpiredLapsedStatus;
}

/** Detail of `undo-requested`: the answer the person took back. */
export interface ApprovalExpiredUndoRequestedDetail {
	from: ApprovalExpiredFoldedStatus;
}

/** The events the element dispatches. All bubble, cross shadow roots and cannot be canceled. */
export interface ApprovalExpiredEventMap {
	'approve-requested': CustomEvent<null>;
	'decline-requested': CustomEvent<null>;
	'recovery-requested': CustomEvent<ApprovalExpiredRecoveryRequestedDetail>;
	'undo-requested': CustomEvent<ApprovalExpiredUndoRequestedDetail>;
	'countdown-ended': CustomEvent<null>;
}

const statuses: readonly ApprovalExpiredStatus[] = ['waiting', 'sending', 'expired', 'timed-out', 'failed', 'approved', 'declined'];

/** The countdown turns urgent when this many seconds are left, as upstream's does. */
const urgentSeconds = 5;

const labelKeys = Object.keys(defaultApprovalExpiredLabels);

function isLabelKey(key: string): key is keyof ApprovalExpiredLabels {
	return labelKeys.includes(key);
}

function isLapsed(status: ApprovalExpiredStatus): status is ApprovalExpiredLapsedStatus {
	return status === 'expired' || status === 'timed-out' || status === 'failed';
}

function isFolded(status: ApprovalExpiredStatus): status is ApprovalExpiredFoldedStatus {
	return status === 'approved' || status === 'declined';
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): ApprovalExpiredLabels {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: ApprovalExpiredLabels = { ...defaultApprovalExpiredLabels };
	for (const [key, value] of Object.entries(labels)) {
		if (!isLabelKey(key)) {
			throw new TypeError(`setLabels() does not know the label "${key}". Known labels: ${labelKeys.join(', ')}.`);
		}
		if (typeof value !== 'string') {
			throw new TypeError(`setLabels() expects a string for "${key}".`);
		}
		if (isBlank(value)) {
			// Several labels name a button, so a blank one would make an unnamed control.
			throw new TypeError(`setLabels() expects "${key}" to have visible text.`);
		}
		parsed[key] = value;
	}
	return parsed;
}

/**
 * Upstream's format, with the minutes it leaves out: "0:12", "1:05". In two
 * parts, as upstream writes it: the minutes with the colon, and the seconds.
 */
function countdownParts(seconds: number): [string, string] {
	return [`${Math.floor(seconds / 60)}:`, String(seconds % 60).padStart(2, '0')];
}

/** The lines of the strip above the card: why the approval was asked, or what became of it. */
type StripName = 'why' | ApprovalExpiredLapsedStatus;

/** The label and the text of each strip line. */
const stripLabels: Record<StripName, readonly [keyof ApprovalExpiredLabels, keyof ApprovalExpiredLabels]> = {
	'why': ['whyLabel', 'whyText'],
	'expired': ['expiredLabel', 'expiredText'],
	'timed-out': ['timedOutLabel', 'timedOutText'],
	'failed': ['failedLabel', 'failedText'],
};

const stripNames: readonly StripName[] = ['why', 'expired', 'timed-out', 'failed'];

/** The one action of each lapsed state. */
const actionLabels: Record<ApprovalExpiredLapsedStatus, keyof ApprovalExpiredLabels> = {
	'expired': 'expiredAction',
	'timed-out': 'timedOutAction',
	'failed': 'failedAction',
};

/** One line of the strip. Each keeps its nodes; the state shows one of them. */
interface StripLine {
	readonly name: StripName;
	readonly line: HTMLElement;
	readonly label: HTMLElement;
	readonly text: HTMLElement;
}

/**
 * One approval request that can lapse. While it waits, the card shows why it
 * was asked, a countdown, Decline and Approve. While it is sent, both buttons
 * are disabled. Expired, timed out or failed, the strip above the card says
 * what became of it and the footer has one button. Approved or declined, the
 * card folds to one line with Undo.
 *
 * Host contract:
 * - The `status` attribute and property: `waiting`, `sending`, `expired`,
 *   `timed-out`, `failed`, `approved` or `declined`. Left out, or any other
 *   value, it shows `waiting`. The host may set it at any time, which fires no
 *   event.
 * - The element sets `status` itself on these actions, and fires one event for
 *   each, after the change:
 *   - Approve, or Enter while waiting: `sending`, `approve-requested`.
 *   - Decline, or Escape while waiting: `declined`, `decline-requested`.
 *   - The one button while `expired` or `timed-out`: `waiting`,
 *     `recovery-requested` with `{ from }`.
 *   - The one button while `failed`: `sending`, `recovery-requested` with
 *     `{ from }`.
 *   - Undo: `waiting`, `undo-requested` with `{ from }`.
 *   - The countdown reaches zero: `expired`, `countdown-ended`.
 *   It never leaves `sending` by itself: the host sets `approved` or `failed`.
 * - The `heading` attribute and property: the question, shown as text.
 * - The `detail` slot: the line below the question. The `icon` slot: the glyph
 *   in the tile beside them. Without one, its place is not shown.
 * - The `expires-at` attribute and `expiresAt` property: a time in milliseconds
 *   since the epoch. While waiting, the footer counts down to it as `m:ss`,
 *   and turns urgent in the last 5 seconds. A time that has passed ends the
 *   countdown at the next turn of the clock. Each time ends once: after
 *   `countdown-ended`, a card that waits again shows no countdown until the
 *   host sets another time. Without the attribute no countdown shows and
 *   nothing expires by itself. `expiresAt` reads NaN then.
 * - `setLabels(labels)` overrides any other visible string and accessible
 *   name, starting from the defaults, so a label left out reverts. It throws a
 *   TypeError for input of the wrong shape, and for a label that shows no
 *   text, and keeps the state it had. It works before or after the element
 *   connects, once it is defined. No event fires.
 * - Event details are new objects, so a listener cannot change the element's
 *   state through them. State and DOM are settled before an event is
 *   dispatched.
 *
 * Keyboard: while waiting, Enter on the card or on Approve approves, and
 * Escape anywhere in the card declines. A key that is held down does neither.
 *
 * Identity: the element has no list of data. Every node stays for the
 * element's life. A state shows and hides them.
 *
 * Focus: when a change of state hides or disables the control that has focus,
 * focus moves to the card, or to the folded line when the card folds. It moves
 * first, so it never falls to the page.
 *
 * Detaching stops the countdown, the observer and every listener. A detached
 * element fires nothing. Reconnecting counts down to the same time.
 *
 * `addEventListener()` knows the detail type of every event.
 */
@customElement('bui-approval-expired')
export class BuiApprovalExpired extends BaseComponentElement {
	/** What the card shows. Reflects the `status` attribute. */
	@bindAttribute<ApprovalExpiredStatus>('status')
	accessor status: ApprovalExpiredStatus = 'waiting';

	/** The question. Reflects the `heading` attribute. */
	@bindAttribute('heading')
	accessor heading = '';

	/** When the approval expires, in milliseconds since the epoch. Reflects the `expires-at` attribute. NaN without one. */
	@bindAttribute('expires-at', { type: AttributeType.Number })
	accessor expiresAt = NaN;

	@bindTemplateElement('.frame')
	private frame: HTMLElement | null = null;

	@bindTemplateElement('.body')
	private body: HTMLElement | null = null;

	@bindTemplateElement('.folded')
	private folded: HTMLElement | null = null;

	@bindTemplateElement('.disc')
	private disc: HTMLElement | null = null;

	@bindTemplateElement('.folded-text')
	private foldedText: HTMLElement | null = null;

	@bindTemplateElement('.undo')
	private undoButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.unfolded')
	private unfolded: HTMLElement | null = null;

	@bindTemplateElement('.strip')
	private strip: HTMLElement | null = null;

	@bindTemplateElement('.card')
	private card: HTMLElement | null = null;

	@bindTemplateElement('.tile')
	private tile: HTMLElement | null = null;

	@bindTemplateElement('slot[name="icon"]')
	private iconSlot: HTMLSlotElement | null = null;

	@bindTemplateElement('.heading')
	private headingText: HTMLElement | null = null;

	@bindTemplateElement('.detail')
	private detail: HTMLElement | null = null;

	@bindTemplateElement('slot[name="detail"]')
	private detailSlot: HTMLSlotElement | null = null;

	@bindTemplateElement('.info-live')
	private infoLive: HTMLElement | null = null;

	@bindTemplateElement('.countdown')
	private countdown: HTMLElement | null = null;

	@bindTemplateElement('.expires-in')
	private expiresIn: HTMLElement | null = null;

	@bindTemplateElement('.time')
	private time: HTMLElement | null = null;

	@bindTemplateElement('.sending')
	private sending: HTMLElement | null = null;

	@bindTemplateElement('.info-lapsed')
	private infoLapsed: HTMLElement | null = null;

	@bindTemplateElement('.asked')
	private asked: HTMLElement | null = null;

	@bindTemplateElement('.actions-two')
	private actionsTwo: HTMLElement | null = null;

	@bindTemplateElement('.decline')
	private declineButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.approve')
	private approveButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.approve-label')
	private approveLabel: HTMLElement | null = null;

	@bindTemplateElement('.actions-one')
	private actionsOne: HTMLElement | null = null;

	@bindTemplateElement('.recover')
	private recoverButton: HTMLButtonElement | null = null;

	/** The four lines of the strip, found once. */
	private stripLines: StripLine[] = [];

	private labels: Readonly<ApprovalExpiredLabels> = defaultApprovalExpiredLabels;

	/** The state the DOM shows. Null before the first render. */
	private shown: ApprovalExpiredStatus | null = null;

	/** The `expires-at` value whose countdown has ended. It does not count again. */
	private endedAt: string | null = null;

	private timer: number | undefined;

	private resizeObserver: ResizeObserver | null = null;

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	addEventListener<K extends keyof ApprovalExpiredEventMap>(type: K, listener: (this: BuiApprovalExpired, event: ApprovalExpiredEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BuiApprovalExpired, event: HTMLElementEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
	addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void {
		super.addEventListener(type, listener, options);
	}

	removeEventListener<K extends keyof ApprovalExpiredEventMap>(type: K, listener: (this: BuiApprovalExpired, event: ApprovalExpiredEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BuiApprovalExpired, event: HTMLElementEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void;
	removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void {
		super.removeEventListener(type, listener, options);
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<ApprovalExpiredLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateLabels();
			this.syncHeight();
		}
	}

	/** Runs on connection and whenever `status`, `heading` or `expires-at` changes while connected. */
	protected render(): void {
		if (!this.live) {
			this.live = true;
			if (this.stripLines.length === 0) {
				this.stripLines = this.findStripLines();
			}
			this.updateLabels();
			this.updateSlots();
		}
		this.updateHeading();
		this.updateStatus();
		this.updateCountdown();
		this.syncHeight();
	}

	protected onConnected(): void {
		this.body?.addEventListener('keydown', this.onKeyDown);
		this.approveButton?.addEventListener('click', this.onApprove);
		this.declineButton?.addEventListener('click', this.onDecline);
		this.recoverButton?.addEventListener('click', this.onRecover);
		this.undoButton?.addEventListener('click', this.onUndo);
		if (this.body) {
			// The card's height follows its content, such as a question that wraps in a narrower host.
			this.resizeObserver = new ResizeObserver(this.syncHeight);
			this.resizeObserver.observe(this.body);
		}
	}

	protected onDisconnected(): void {
		this.live = false;
		window.clearTimeout(this.timer);
		this.timer = undefined;
		this.resizeObserver?.disconnect();
		this.resizeObserver = null;
		this.body?.removeEventListener('keydown', this.onKeyDown);
		this.approveButton?.removeEventListener('click', this.onApprove);
		this.declineButton?.removeEventListener('click', this.onDecline);
		this.recoverButton?.removeEventListener('click', this.onRecover);
		this.undoButton?.removeEventListener('click', this.onUndo);
	}

	protected onSlotChange = (): void => {
		if (this.live) {
			this.updateSlots();
			this.syncHeight();
		}
	};

	// User actions. Each sets `status`, which renders the new state at once, and
	// dispatches last, so a listener sees a settled element.

	@bind
	private onKeyDown(event: KeyboardEvent): void {
		// A held key repeats. After Undo, focus is on the card, where a repeated Enter would approve.
		if (this.shown !== 'waiting' || event.repeat) {
			return;
		}
		// On Decline, Enter is the button's own. On slotted content, such as a link, it is that content's.
		const [target] = event.composedPath();
		if (event.key === 'Enter' && (target === this.card || target === this.approveButton)) {
			event.preventDefault();
			this.onApprove();
		} else if (event.key === 'Escape') {
			event.preventDefault();
			this.onDecline();
		}
	}

	@bind
	private onApprove(): void {
		if (this.shown === 'waiting') {
			this.status = 'sending';
			this.emitEvent('approve-requested', null);
		}
	}

	@bind
	private onDecline(): void {
		if (this.shown === 'waiting') {
			this.status = 'declined';
			this.emitEvent('decline-requested', null);
		}
	}

	@bind
	private onRecover(): void {
		const from = this.shown;
		if (from !== null && isLapsed(from)) {
			this.status = from === 'failed' ? 'sending' : 'waiting';
			this.emitEvent('recovery-requested', { from } satisfies ApprovalExpiredRecoveryRequestedDetail);
		}
	}

	@bind
	private onUndo(): void {
		const from = this.shown;
		if (from !== null && isFolded(from)) {
			this.status = 'waiting';
			this.emitEvent('undo-requested', { from } satisfies ApprovalExpiredUndoRequestedDetail);
		}
	}

	/** The countdown's timer: shows the next second, or ends the countdown once its time has passed. */
	@bind
	private onTick(): void {
		this.timer = undefined;
		const deadline = this.deadline();
		if (this.shown === 'waiting' && deadline !== null && deadline <= Date.now()) {
			this.endedAt = this.getAttribute('expires-at');
			this.status = 'expired';
			this.emitEvent('countdown-ended', null);
		} else {
			this.updateCountdown();
		}
	}

	// Updates

	/** The state shown: `waiting` for a value that is none of the seven. */
	private get shownStatus(): ApprovalExpiredStatus {
		const status = this.status;
		return statuses.includes(status) ? status : 'waiting';
	}

	/** The time the countdown runs to. Null without one, and for one whose countdown has ended. */
	private deadline(): number | null {
		const value = this.getAttribute('expires-at');
		if (value !== this.endedAt) {
			this.endedAt = null;
		}
		const time = this.expiresAt;
		return this.endedAt === null && Number.isFinite(time) ? time : null;
	}

	private findStripLines(): StripLine[] {
		return stripNames.map((name) => {
			const line = this.contentRoot.querySelector<HTMLElement>(`.strip-line[data-strip="${name}"]`);
			const label = line?.querySelector<HTMLElement>('.strip-label');
			const text = line?.querySelector<HTMLElement>('.strip-text');
			if (!line || !label || !text) {
				throw new Error(`<bui-approval-expired> is missing its "${name}" strip line.`);
			}
			return { name, line, label, text };
		});
	}

	private updateHeading(): void {
		if (this.headingText) {
			setText(this.headingText, this.heading);
		}
	}

	/** Shows the tile and the detail line only when something is slotted into them. */
	private updateSlots(): void {
		if (this.tile) {
			this.tile.hidden = (this.iconSlot?.assignedNodes().length ?? 0) === 0;
		}
		if (this.detail) {
			this.detail.hidden = (this.detailSlot?.assignedNodes().length ?? 0) === 0;
		}
	}

	private updateLabels(): void {
		const { labels } = this;
		for (const { name, label, text } of this.stripLines) {
			const [labelKey, textKey] = stripLabels[name];
			setText(label, labels[labelKey]);
			setText(text, labels[textKey]);
		}
		this.card?.setAttribute('aria-label', labels.groupLabel);
		const texts: ReadonlyArray<[HTMLElement | null, string]> = [
			[this.expiresIn, labels.expiresIn],
			[this.sending, labels.sending],
			[this.declineButton, labels.decline],
			[this.approveLabel, labels.approve],
			[this.undoButton, labels.undo],
		];
		for (const [node, text] of texts) {
			if (node) {
				setText(node, text);
			}
		}
		this.updateAsked();
		this.updateStatusLabels();
	}

	/** Writes the "asked at" line, with each run of figures in a node of its own, which the stylesheet sets in the mono face. */
	private updateAsked(): void {
		const { asked, labels } = this;
		if (!asked || asked.textContent === labels.askedAt) {
			return;
		}
		// With a capturing group, split() puts each run of figures at an odd index.
		asked.replaceChildren(...labels.askedAt.split(/(\d+(?:[:.,]\d+)*)/).map((part, index) => {
			if (index % 2 === 0) {
				return part;
			}
			const figures = document.createElement('span');
			figures.className = 'figures';
			figures.textContent = part;
			return figures;
		}));
	}

	/** The labels that depend on the state shown: the folded line and the one action. */
	private updateStatusLabels(): void {
		const { shown, labels } = this;
		if (shown === null) {
			return;
		}
		if (this.foldedText && isFolded(shown)) {
			setText(this.foldedText, shown === 'approved' ? labels.approvedMessage : labels.declinedMessage);
		}
		if (this.recoverButton && isLapsed(shown)) {
			setText(this.recoverButton, labels[actionLabels[shown]]);
		}
	}

	/** Shows the state `status` names. Does nothing while the DOM already shows it. */
	private updateStatus(): void {
		const status = this.shownStatus;
		if (status === this.shown) {
			return;
		}
		const folded = isFolded(status);
		const lapsed = isLapsed(status);
		this.moveFocus(status);
		this.shown = status;
		this.updateStatusLabels();
		if (this.folded) {
			this.folded.hidden = !folded;
		}
		if (this.unfolded) {
			this.unfolded.hidden = folded;
		}
		if (folded) {
			this.disc?.setAttribute('data-answer', status);
			return;
		}
		const tone: StripName = lapsed ? status : 'why';
		if (this.strip) {
			this.strip.dataset.tone = tone;
		}
		for (const { name, line } of this.stripLines) {
			line.hidden = name !== tone;
		}
		if (status === 'waiting') {
			this.card?.setAttribute('aria-keyshortcuts', 'Enter Escape');
		} else {
			this.card?.removeAttribute('aria-keyshortcuts');
		}
		if (this.infoLive) {
			this.infoLive.hidden = lapsed;
		}
		if (this.infoLapsed) {
			this.infoLapsed.hidden = !lapsed;
		}
		if (this.sending) {
			this.sending.hidden = status !== 'sending';
		}
		if (this.actionsTwo) {
			this.actionsTwo.hidden = lapsed;
		}
		if (this.actionsOne) {
			this.actionsOne.hidden = !lapsed;
		}
		for (const button of [this.declineButton, this.approveButton]) {
			if (button) {
				button.disabled = status === 'sending';
			}
		}
	}

	/**
	 * Before the DOM changes to show `next`: if focus is on a control that state
	 * hides or disables, moves it to the card, or to the folded line when the
	 * card folds. It moves first, so focus never falls to the page.
	 */
	private moveFocus(next: ApprovalExpiredStatus): void {
		const focused = this.contentRoot.activeElement;
		// Focus on slotted content is in the page's tree, not in this one.
		const slotted = focused === null && this.matches(':focus-within');
		if (focused === null && !slotted) {
			return;
		}
		const folds = isFolded(next);
		const stays = folds
			? focused === this.folded || focused === this.undoButton
			: slotted
				|| focused === this.card
				|| (next === 'waiting' && (focused === this.declineButton || focused === this.approveButton))
				|| (isLapsed(next) && focused === this.recoverButton);
		const [shownPart, target] = folds ? [this.folded, this.folded] : [this.unfolded, this.card];
		if (!stays && shownPart && target) {
			shownPart.hidden = false;
			target.focus({ preventScroll: true });
		}
	}

	/** Shows the time left while the card waits for a time that has not ended, and sets the timer for the next second. */
	private updateCountdown(): void {
		window.clearTimeout(this.timer);
		this.timer = undefined;
		const deadline = this.deadline();
		const counting = this.live && this.shown === 'waiting' && deadline !== null;
		if (this.countdown) {
			this.countdown.hidden = !counting;
		}
		if (!counting) {
			return;
		}
		// The clock decides, not the number of ticks, so a timer the browser slowed down still shows the right time.
		const left = deadline - Date.now();
		const seconds = Math.max(0, Math.ceil(left / 1000));
		if (this.time) {
			// One text node for each part, as React writes upstream's time. Chromium measures a text
			// that is split in two a fraction of a pixel wider, and the narrow card's layout follows that width.
			const parts = countdownParts(seconds);
			if (this.time.childNodes.length !== parts.length) {
				this.time.replaceChildren(...parts);
			}
			for (const [index, part] of parts.entries()) {
				setText(this.time.childNodes[index], part);
			}
		}
		this.countdown?.toggleAttribute('data-urgent', seconds <= urgentSeconds);
		this.timer = window.setTimeout(this.onTick, left <= 0 ? 0 : left % 1000 || 1000);
	}

	/**
	 * Gives the frame the height of what it holds, as upstream's measured height
	 * does. The stylesheet eases the change between card and folded line.
	 */
	@bind
	private syncHeight(): void {
		if (this.live && this.frame && this.body) {
			this.frame.style.height = `${this.body.offsetHeight}px`;
		}
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-approval-expired': BuiApprovalExpired;
	}
}
