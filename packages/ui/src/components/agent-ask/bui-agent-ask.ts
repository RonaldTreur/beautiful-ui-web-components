// <bui-agent-ask>: a card in which an agent asks for one thing, with the asks
// that still wait as a stack behind it, and a pill it folds into.
// Ported from Beautiful UI at d89776f, components/primitives/AgentAsk.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0032-agent-ask.md.

import { AttributeType, BaseComponentElement, bind, bindAttribute, customElement } from '../../base/base-component.js';
import { resizeChildren } from '../../internal/indexed-list.js';
import { orderChildren } from '../../internal/keyed-list.js';
import { isBlank, setText } from '../../internal/text.js';
import { type Ask, type AskStatus, isAskStatus, parseAsks } from './asks.js';
import {
	type CardTemplates,
	type CardView,
	type WaitingView,
	createCard,
	createWaiting,
	setAttribute,
	setMark,
	showCardStatus,
	templatePart,
	writeCard,
} from './card.js';
import { type AgentAskLabels, defaultAgentAskLabels, fillLabel, parseLabels } from './labels.js';
import template from './bui-agent-ask.html?raw';
import style from './bui-agent-ask.css?inline';

export type { Ask, AskEvidence, AskEvidenceRow, AskStatus } from './asks.js';
export { type AgentAskLabels, defaultAgentAskLabels } from './labels.js';

/** Detail of `ask-accepted`, `ask-dismissed` and `ask-brought-forward`: which ask it was. */
export interface AgentAskAskDetail {
	id: string;
}

/** Detail of `folded-changed`: whether the pill shows now. */
export interface AgentAskFoldedChangedDetail {
	folded: boolean;
}

/** The events the element dispatches. Each bubbles, crosses shadow roots and cannot be canceled. */
export interface AgentAskEventMap {
	'ask-accepted': CustomEvent<AgentAskAskDetail>;
	'ask-dismissed': CustomEvent<AgentAskAskDetail>;
	'ask-brought-forward': CustomEvent<AgentAskAskDetail>;
	'folded-changed': CustomEvent<AgentAskFoldedChangedDetail>;
	'restore-requested': CustomEvent<null>;
}

/** Upstream's timing, in milliseconds. The stylesheet has the exit's 120 too. */
const exitMs = 120;
const openMs = 280;
const foldMs = 180;
const liftMs = 140;
const dropMs = 240;
const easing = 'cubic-bezier(0.23, 1, 0.32, 1)';

/** The fan opens above the first line and closes below the second, in pixels below the card's top edge. */
const fanOpen = 12;
const fanClose = 24;

/** How many waiting asks show behind the front one, and how many marks the pill has. */
const waitingShown = 2;
const marksShown = 3;

/** Where a waiting card is when it has lifted clear of the stack: upstream's 84px up, tilted by its side. */
const lifted = (depth: number): string => `translateY(-5.25rem) rotate(${depth === 0 ? -3.5 : 3.5}deg) scale(0.98)`;

function reducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A transition whose end changes what shows. `finish` makes that change. */
interface Transition {
	readonly kind: 'exit' | 'lift' | 'morph';
	readonly finish: () => void;
}

/**
 * A card in which an agent asks for one thing: a title, the reason, one action
 * and, on the right, a small well of evidence. The next two asks peek out
 * behind it and fan open at its top edge. The card folds into a pill that
 * shows how many asks there are.
 *
 * Host contract:
 * - `setAsks(asks)` sets the asks, front first. Each is `{ id, title, reason,
 *   action, workingText, doneText, mark?, evidence? }`. Before the first call
 *   the element shows nothing. With an empty list it shows the empty state.
 *   Later calls keep the order the user left: asks that stay keep their
 *   relative order, new ones join at the back, and missing ones leave. When
 *   the front ask leaves, the card drops away and the next comes forward. An
 *   order the host wants comes from `bringForward()`.
 * - `mark` is the address of a small image. It loads only if it resolves to an
 *   http: or https: URL, relative ones included, or is an image data: URL.
 *   Without one that loads, the pill shows the first character of the title.
 * - `setAskStatus(id, status)`: `idle` shows the buttons, `working` the
 *   `workingText` and `done` the `doneText`. The primary button sets `working`
 *   itself, and the element never leaves it: the host sets `done` or `idle`,
 *   and removes the ask with `setAsks()`. A status stays with its `id`. An
 *   unknown `id` does nothing.
 * - `bringForward(id)` trades places between an ask and the front one. It does
 *   nothing for the front ask, for an unknown `id` and while the front ask is
 *   `working` or `done`.
 * - The `folded` attribute and property: the pill shows instead of the card.
 *   The empty state shows either way.
 * - The `restorable` attribute and property: the empty state has a button that
 *   asks the host for the asks again.
 * - `setLabels(labels)` overrides the element's own strings, starting from the
 *   defaults.
 * - The methods work before or after the element connects, once it is defined.
 *   They throw a TypeError for input of the wrong shape and keep the state
 *   they had. A change the host makes fires no event.
 *
 * Events, once per action: `ask-accepted`, `ask-dismissed` and
 * `ask-brought-forward` with `{ id }`, `folded-changed` with `{ folded }` and
 * `restore-requested` with null. Each fires at the press, with the element's
 * state already changed. The motion it starts goes on after that. Details are
 * new objects, so a listener cannot change the element through them.
 *
 * Identity: an ask is its `id`. The card in front and each waiting card keep
 * their nodes while their ask stays in its place. Evidence rows and the marks
 * of the pill are matched by position.
 *
 * Transitions: new data, folding and `bringForward()` finish a transition that
 * runs, at once, and then apply. So does removing the element.
 *
 * Focus: when the control that has focus goes, focus moves first. It goes to
 * the card while the ask is `working` or `done` or drops away, else to the
 * primary button, to the pill while folded, and with no ask left to the
 * restore button or the text of the empty state.
 *
 * Keyboard: Escape anywhere inside folds the card. A held Enter counts once.
 */
@customElement('bui-agent-ask')
export class BuiAgentAsk extends BaseComponentElement<AgentAskEventMap> {
	/** Whether the pill shows instead of the card. Reflects the `folded` attribute. */
	@bindAttribute('folded', { type: AttributeType.Boolean })
	accessor folded = false;

	/** Whether the empty state has a button that asks for the asks again. Reflects the `restorable` attribute. */
	@bindAttribute('restorable', { type: AttributeType.Boolean })
	accessor restorable = false;

	private readonly root = templatePart(this.contentRoot, '.root');
	private readonly stage = templatePart(this.contentRoot, '.stage');
	private readonly frontBox = templatePart(this.contentRoot, '.front');
	private readonly surface = templatePart(this.contentRoot, '.surface');
	private readonly pill = templatePart<HTMLButtonElement>(this.contentRoot, '.pill');
	private readonly pillMarks = templatePart(this.contentRoot, '.pill-marks');
	private readonly pillText = templatePart(this.contentRoot, '.pill-text');
	private readonly empty = templatePart(this.contentRoot, '.empty');
	private readonly emptyText = templatePart(this.contentRoot, '.empty-text');
	private readonly restoreButton = templatePart<HTMLButtonElement>(this.contentRoot, '.restore');
	private readonly tileTemplate = templatePart<HTMLTemplateElement>(this.contentRoot, '.tile-template');
	private readonly cardTemplates: CardTemplates = {
		card: templatePart<HTMLTemplateElement>(this.contentRoot, '.card-template'),
		row: templatePart<HTMLTemplateElement>(this.contentRoot, '.row-template'),
		waiting: templatePart<HTMLTemplateElement>(this.contentRoot, '.waiting-template'),
	};

	private labels: Readonly<AgentAskLabels> = defaultAgentAskLabels;

	/** The asks in the user's order, front first. Null before the first `setAsks()`. */
	private asks: readonly Ask[] | null = null;

	/** The status of each ask that was given one, by its id. The others are idle. */
	private readonly statuses = new Map<string, AskStatus>();

	/** The card in front. During an exit or a lift it still shows the ask that was in front. */
	private front: CardView | null = null;

	/** The cards behind it, nearest first. */
	private waiting: WaitingView[] = [];

	/** The face that shows, which follows `folded` when a morph starts. */
	private showsPill = false;

	private fanned = false;

	private transition: Transition | null = null;

	private timer: number | undefined;

	/** The lift and the drops that run. */
	private readonly motions = new Set<Animation>();

	/** The user pressed something that folds or unfolds, so focus follows. */
	private userFolds = false;

	/** The element moves focus itself, which leaves the fan as it is. */
	private movesFocus = false;

	/** Whether the element is connected and shows its state. */
	private live = false;

	constructor() {
		super(template, style);
	}

	/** Replaces the asks, front first. Asks that stay keep the user's order and their status. */
	setAsks(asks: readonly Ask[]): void {
		const given = new Map(parseAsks(asks).map((ask) => [ask.id, ask]));
		this.settle();
		const before = this.asks;
		const kept = (before ?? []).flatMap(({ id }) => given.get(id) ?? []);
		const keptIds = new Set(kept.map(({ id }) => id));
		this.asks = [...kept, ...[...given.values()].filter(({ id }) => !keptIds.has(id))];
		for (const id of this.statuses.keys()) {
			if (!keptIds.has(id)) {
				this.statuses.delete(id);
			}
		}
		if (!this.live) {
			return;
		}
		if (before?.length && !keptIds.has(before[0].id) && !this.showsPill) {
			this.leave();
		} else {
			// Asks that follow the empty state enter, as upstream's do when they are shown again.
			this.showAsks(before?.length === 0);
		}
	}

	/** Sets the status of one ask. An unknown `id` does nothing. */
	setAskStatus(id: string, status: AskStatus): void {
		if (!isAskStatus(status)) {
			throw new TypeError('setAskStatus() expects a status of idle, working or done.');
		}
		if (!this.asks?.some((ask) => ask.id === id)) {
			return;
		}
		this.statuses.set(id, status);
		if (this.live) {
			this.showStatus(id);
		}
	}

	/** Trades places between the ask `id` and the front one, unless that one is `working` or `done`. */
	bringForward(id: string): void {
		const place = this.asks?.findIndex((ask) => ask.id === id) ?? -1;
		if (place > 0 && this.frontIsIdle()) {
			this.settle();
			this.trade(place);
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<AgentAskLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateLabels();
		}
	}

	/** Runs on connection and whenever `folded` or `restorable` changes while connected. */
	protected render(): void {
		if (!this.live) {
			this.live = true;
			this.showsPill = this.folded;
			this.updateRestorable();
			this.updateLabels();
			this.showAsks(false);
			return;
		}
		this.updateRestorable();
		if (this.showsPill !== this.folded) {
			this.morph();
		}
	}

	protected onConnected(): void {
		this.root.addEventListener('click', this.onClick);
		this.root.addEventListener('keydown', this.onKeyDown);
		this.root.addEventListener('error', this.onMarkError, true);
		this.stage.addEventListener('pointerenter', this.onPointer);
		this.stage.addEventListener('pointermove', this.onPointer);
		this.stage.addEventListener('pointerleave', this.onPointerLeave);
		this.stage.addEventListener('focusin', this.onFocusIn);
		this.stage.addEventListener('focusout', this.onFocusOut);
		// A mark that failed while the element was detached told nobody. Loading it again does.
		for (const image of this.contentRoot.querySelectorAll('.mark:not([hidden]) img')) {
			image.setAttribute('src', image.getAttribute('src') ?? '');
		}
	}

	protected onDisconnected(): void {
		this.settle();
		this.live = false;
		this.fanned = false;
		this.updateStack();
		// A card that is put back is there. It does not arrive again.
		this.front?.section.removeAttribute('data-arrived');
		this.root.removeEventListener('click', this.onClick);
		this.root.removeEventListener('keydown', this.onKeyDown);
		this.root.removeEventListener('error', this.onMarkError, true);
		this.stage.removeEventListener('pointerenter', this.onPointer);
		this.stage.removeEventListener('pointermove', this.onPointer);
		this.stage.removeEventListener('pointerleave', this.onPointerLeave);
		this.stage.removeEventListener('focusin', this.onFocusIn);
		this.stage.removeEventListener('focusout', this.onFocusOut);
	}

	// What the user does

	@bind
	private onClick(event: Event): void {
		const button = event.target instanceof Element ? event.target.closest('button') : null;
		if (!button) {
			return;
		}
		if (button === this.restoreButton) {
			this.emitEvent('restore-requested', null);
		} else if (button === this.pill) {
			this.foldByUser(false);
		} else if (button === this.front?.fold) {
			this.foldByUser(true);
		} else if (this.transition?.kind === 'lift') {
			// The card in front is on its way out, and another cover is too late.
			return;
		} else if (button === this.front?.accept) {
			this.accept(this.front.ask.id);
		} else if (button === this.front?.notNow) {
			this.dismiss(this.front.ask.id);
		} else {
			const depth = this.waiting.findIndex(({ cover }) => cover === button);
			if (depth >= 0) {
				const { id } = this.waiting[depth].card.ask;
				this.trade(depth + 1);
				this.emitEvent('ask-brought-forward', { id });
			}
		}
	}

	@bind
	private onKeyDown(event: KeyboardEvent): void {
		if (event.key === 'Enter' && event.repeat) {
			// Focus moves to the next control after a press, which a held Enter would press too.
			event.preventDefault();
		} else if (event.key === 'Escape' && !this.showsPill && this.asks?.length) {
			event.preventDefault();
			this.foldByUser(true);
		}
	}

	private accept(id: string): void {
		this.statuses.set(id, 'working');
		this.showStatus(id);
		this.emitEvent('ask-accepted', { id });
	}

	private dismiss(id: string): void {
		this.settle();
		this.asks = (this.asks ?? []).filter((ask) => ask.id !== id);
		this.statuses.delete(id);
		this.leave();
		this.emitEvent('ask-dismissed', { id });
	}

	private foldByUser(folded: boolean): void {
		this.userFolds = true;
		this.folded = folded;
		this.userFolds = false;
		this.emitEvent('folded-changed', { folded });
	}

	/** An image that does not load gives its place to the first character of the title, or to nothing. */
	@bind
	private onMarkError(event: Event): void {
		const mark = event.target instanceof HTMLImageElement ? event.target.closest<HTMLElement>('.mark') : null;
		if (mark) {
			mark.hidden = true;
		}
	}

	// The fan answers to the card's top edge only, with some slack so that it does not flicker.

	@bind
	private onPointer(event: PointerEvent): void {
		const y = event.clientY - this.surface.getBoundingClientRect().top;
		if (y < fanOpen) {
			this.fan(true);
		} else if (y > fanClose) {
			this.fan(false);
		}
	}

	@bind
	private onPointerLeave(event: PointerEvent): void {
		if (event.pointerType !== 'touch') {
			this.fan(false);
		}
	}

	@bind
	private onFocusIn(event: FocusEvent): void {
		if (event.target instanceof Element && event.target.matches('.cover:focus-visible')) {
			this.fan(true);
		}
	}

	@bind
	private onFocusOut(event: FocusEvent): void {
		if (!this.movesFocus && event.target instanceof Element && event.target.matches('.cover') && !this.stage.matches(':hover')) {
			this.fan(false);
		}
	}

	private fan(fanned: boolean): void {
		if (this.fanned !== fanned) {
			this.fanned = fanned;
			this.updateStack();
		}
	}

	// Transitions

	/** Ends every motion at once. A transition that runs makes its change now. */
	private settle(): void {
		window.clearTimeout(this.timer);
		this.timer = undefined;
		const { transition } = this;
		this.transition = null;
		for (const motion of this.motions) {
			motion.cancel();
		}
		this.motions.clear();
		transition?.finish();
	}

	/** Drops the front card down and out, then shows the asks. Their list no longer has its ask. */
	private leave(): void {
		const { front } = this;
		if (!front || reducedMotion()) {
			this.showAsks(true);
			return;
		}
		if (this.contentRoot.activeElement) {
			// Its buttons and the covers are disabled while it leaves.
			this.moveFocus(front.section);
		}
		for (const button of [front.accept, front.notNow, front.fold]) {
			button.disabled = true;
		}
		this.frontBox.toggleAttribute('data-leaving', true);
		this.transition = {
			kind: 'exit',
			finish: () => {
				this.frontBox.removeAttribute('data-leaving');
				this.showAsks(true);
			},
		};
		this.timer = window.setTimeout(() => this.settle(), exitMs);
		this.updateStack();
	}

	/** Trades places between the ask at `place` and the front one: its card lifts clear, then the two drop into place. */
	private trade(place: number): void {
		const asks = [...this.asks ?? []];
		const was = asks[0].id;
		[asks[0], asks[place]] = [asks[place], asks[0]];
		this.asks = asks;
		const depth = place - 1;
		if (this.showsPill || reducedMotion()) {
			this.showAsks(false);
			return;
		}
		const picked = this.waiting.at(depth);
		if (!picked) {
			// It waits unseen, so there is no card to lift.
			this.showAsks(false);
			this.drop(depth, was);
			return;
		}
		this.transition = { kind: 'lift', finish: () => this.showAsks(false) };
		this.move(picked.node, [getComputedStyle(picked.node).transform, lifted(depth)], { duration: liftMs, easing: 'ease-out', fill: 'forwards' }, () => {
			this.settle();
			this.drop(depth, was);
		});
	}

	/** The new front card comes down from where it was lifted to, and the old one goes from the front to its place behind. */
	private drop(depth: number, was: string): void {
		const timing = { duration: dropMs, easing };
		this.move(this.surface, [lifted(depth), 'none'], timing);
		const back = this.waiting.find(({ card }) => card.ask.id === was)?.node;
		if (back) {
			this.move(back, ['none', getComputedStyle(back).transform], timing);
		}
	}

	private move(node: HTMLElement, transforms: [from: string, to: string], timing: KeyframeAnimationOptions, done?: () => void): void {
		const motion = node.animate(transforms.map((transform) => ({ transform })), timing);
		this.motions.add(motion);
		motion.onfinish = () => {
			// The end of a lift stays in `motions`, because it holds its card up until it is settled.
			if (done) {
				done();
			} else {
				this.motions.delete(motion);
			}
		};
	}

	/** Turns the card into the pill or back: one surface that eases from its old size to its new one, while the faces fade. */
	private morph(): void {
		const { surface, pill } = this;
		const from = { width: surface.offsetWidth, height: surface.offsetHeight };
		this.settle();
		this.showsPill = this.folded;
		this.fanned = false;
		const card = this.front?.section;
		if (!card) {
			return;
		}
		const [incoming, outgoing] = this.showsPill ? [pill, card] : [card, pill];
		incoming.hidden = false;
		if (this.userFolds || this.contentRoot.activeElement) {
			this.focusFace();
		}
		// Upstream mounts a copy of the old face, which starts its animations again. Appending it does the same.
		surface.append(outgoing);
		outgoing.inert = true;
		outgoing.setAttribute('aria-hidden', 'true');
		outgoing.dataset.face = 'out';
		incoming.dataset.face = 'in';
		surface.toggleAttribute('data-pill', this.showsPill);
		this.transition = {
			kind: 'morph',
			finish: () => {
				surface.removeAttribute('style');
				outgoing.hidden = true;
				outgoing.inert = false;
				outgoing.removeAttribute('aria-hidden');
				outgoing.removeAttribute('data-face');
				incoming.removeAttribute('data-face');
				// The waiting cards may still be on their way out when new data cuts the morph short.
				for (const motion of this.waiting.flatMap(({ node }) => node.getAnimations())) {
					motion.finish();
				}
				this.updateStack();
			},
		};
		if (reducedMotion()) {
			this.settle();
			return;
		}
		this.updateStack();
		const duration = this.showsPill ? foldMs : openMs;
		const to = { width: surface.offsetWidth, height: surface.offsetHeight };
		surface.style.width = `${from.width}px`;
		surface.style.height = `${from.height}px`;
		// Reading the size makes the browser start from it.
		void surface.offsetWidth;
		surface.style.transition = `width ${duration}ms ${easing}, height ${duration}ms ${easing}`;
		surface.style.width = `${to.width}px`;
		surface.style.height = `${to.height}px`;
		this.timer = window.setTimeout(() => this.settle(), duration);
	}

	// Focus

	private moveFocus(target: HTMLElement): void {
		this.movesFocus = true;
		target.focus({ preventScroll: true });
		this.movesFocus = false;
	}

	/** Puts focus on the main control of the face that shows. */
	private focusFace(): void {
		const { front } = this;
		if (!front) {
			this.moveFocus(this.restorable ? this.restoreButton : this.emptyText);
		} else if (this.showsPill) {
			this.moveFocus(this.pill);
		} else {
			this.moveFocus(this.frontIsIdle() ? front.accept : front.section);
		}
	}

	/** Runs `remove`, which takes `nodes` away. Focus inside them moves first. */
	private takeAway(nodes: readonly HTMLElement[], remove: () => void): void {
		const { activeElement } = this.contentRoot;
		if (activeElement && nodes.some((node) => node.contains(activeElement))) {
			this.focusFace();
		}
		remove();
	}

	// What shows

	private statusOf(id: string): AskStatus {
		return this.statuses.get(id) ?? 'idle';
	}

	/** Whether the ask in front has its buttons, so it can be answered and another can come forward. */
	private frontIsIdle(): boolean {
		const front = this.asks?.[0];
		return front !== undefined && this.statusOf(front.id) === 'idle';
	}

	/** Shows the asks as they are now. With `arrives`, a card that is new in front plays its entrance. */
	private showAsks(arrives: boolean): void {
		const { asks, surface, front: old } = this;
		if (!asks) {
			return;
		}
		this.root.hidden = false;
		const ask = asks.at(0);
		if (!ask) {
			this.front = null;
		} else if (old?.ask.id === ask.id) {
			writeCard(old, ask, this.labels, this.cardTemplates);
			// The host may have set it while the element was detached.
			showCardStatus(old, this.statusOf(ask.id));
		} else {
			this.front = createCard(this.cardTemplates);
			writeCard(this.front, ask, this.labels, this.cardTemplates);
			showCardStatus(this.front, this.statusOf(ask.id));
			this.front.section.toggleAttribute('data-arrived', arrives);
			surface.append(this.front.section);
		}
		this.updatePill();

		const card = this.front?.section;
		const face = !card ? this.empty : this.showsPill ? this.pill : card;
		face.hidden = false;
		surface.toggleAttribute('data-pill', face === this.pill);
		const others = [this.empty, this.pill, ...card ? [card] : []].filter((other) => other !== face);
		const gone = old && old !== this.front ? [old.section] : [];
		this.takeAway([...others, ...gone], () => {
			for (const other of others) {
				other.toggleAttribute('hidden', true);
			}
			gone[0]?.remove();
		});
		this.showWaiting(asks.slice(1, 1 + waitingShown));
		this.updateStack();
	}

	/** Shows the asks behind the front one. An ask that stays there keeps its node, at whatever depth. */
	private showWaiting(asks: readonly Ask[]): void {
		const old = this.waiting;
		this.waiting = asks.map((ask, depth) => {
			const view = old.find(({ card }) => card.ask.id === ask.id) ?? createWaiting(this.cardTemplates);
			writeCard(view.card, ask, this.labels, this.cardTemplates);
			showCardStatus(view.card, this.statusOf(ask.id));
			this.nameCover(view);
			setAttribute(view.node, 'data-depth', String(depth));
			return view;
		});
		const gone = old.filter((view) => !this.waiting.includes(view)).map(({ node }) => node);
		this.takeAway(gone, () => gone.forEach((node) => node.remove()));
		orderChildren(this.stage, this.waiting.map(({ node }) => node), null, this.contentRoot.activeElement);
	}

	private nameCover({ card, cover }: WaitingView): void {
		const title = isBlank(card.ask.title) ? this.labels.untitled : card.ask.title;
		setAttribute(cover, 'aria-label', fillLabel(this.labels.bringForward, 'title', title));
	}

	private showStatus(id: string): void {
		const card = [this.front, ...this.waiting.map(({ card }) => card)].find((view) => view?.ask.id === id);
		if (!card) {
			return;
		}
		if (this.statusOf(id) !== 'idle' && card.actions.contains(this.contentRoot.activeElement)) {
			this.moveFocus(card.section);
		}
		showCardStatus(card, this.statusOf(id));
		this.updateStack();
	}

	/** Where the waiting cards are: at rest behind the front one, fanned out, or away while it leaves or folds. */
	private updateStack(): void {
		const kind = this.transition?.kind;
		const away = this.showsPill || kind === 'exit' || kind === 'morph';
		const idle = this.front !== null && this.statusOf(this.front.ask.id) === 'idle';
		setAttribute(this.stage, 'data-stack', away ? 'away' : this.fanned && idle ? 'fan' : 'rest');
		const covers = this.waiting.map(({ cover }) => cover);
		const disabled = away || !idle;
		this.takeAway(disabled ? covers : [], () => {
			for (const cover of covers) {
				cover.toggleAttribute('disabled', disabled);
			}
		});
	}

	private updatePill(): void {
		const { labels, pill, pillText } = this;
		const asks = this.asks ?? [];
		const [name, text] = asks.length === 1 ? [labels.showOne, labels.countOne] : [labels.showMany, labels.countMany];
		const count = String(asks.length);
		setAttribute(pill, 'aria-label', fillLabel(name, 'count', count));
		if (pillText.textContent !== fillLabel(text, 'count', count)) {
			// The number is set in the mono face.
			pillText.replaceChildren(...text.split('{count}').flatMap((part, index) => {
				if (index === 0) {
					return [part];
				}
				const number = document.createElement('span');
				number.className = 'count';
				number.textContent = count;
				return [number, part];
			}));
		}
		const shown = asks.slice(0, marksShown);
		const tiles = resizeChildren(this.pillMarks, shown.length, () => templatePart(document.importNode(this.tileTemplate.content, true), '.tile'));
		for (const [index, { mark, title }] of shown.entries()) {
			setMark(tiles[index], mark);
			const [first] = new Intl.Segmenter().segment((isBlank(title) ? labels.untitled : title).trim());
			setText(templatePart(tiles[index], '.initial'), first.segment);
		}
	}

	private updateRestorable(): void {
		if (this.restorable) {
			this.restoreButton.hidden = false;
		} else {
			this.takeAway([this.restoreButton], () => {
				this.restoreButton.hidden = true;
			});
		}
	}

	private updateLabels(): void {
		const { labels } = this;
		setText(this.emptyText, labels.empty);
		setText(this.restoreButton, labels.restore);
		this.updatePill();
		if (this.front) {
			writeCard(this.front, this.front.ask, labels, this.cardTemplates);
		}
		for (const view of this.waiting) {
			writeCard(view.card, view.card.ask, labels, this.cardTemplates);
			this.nameCover(view);
		}
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-agent-ask': BuiAgentAsk;
	}
}
