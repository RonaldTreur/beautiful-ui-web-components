// <bui-task-rows-plan>: a card in which an agent proposes a plan of steps. The
// person edits the plan and runs it, and the same card then shows the run.
// Ported from Beautiful UI at d89776f, components/primitives/TaskRowsPlan.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0039-task-rows-plan.md.

import { AttributeType, BaseComponentElement, bind, bindAttribute, customElement } from '../../base/base-component.js';
import { keepAnimationTimes, orderChildren } from '../../internal/keyed-list.js';
import { isBlank, setText } from '../../internal/text.js';
import { type TaskRowsPlanLabels, defaultTaskRowsPlanLabels, fillLabel, parseLabels } from './labels.js';
import { RowReorder, reducedMotion } from './reorder.js';
import { type RowView, createRow, setAttribute, templatePart, writeRow } from './row.js';
import { type ParsedStep, type PlanStatus, type PlanStep, type PlanStepDetail, detailOf, parseSteps, renamed, statusOf } from './steps.js';
import template from './bui-task-rows-plan.html?raw';
import style from './bui-task-rows-plan.css?inline';

export type { PlanStep, PlanStepDetail, PlanStepState } from './steps.js';
export { type TaskRowsPlanLabels, defaultTaskRowsPlanLabels } from './labels.js';

/** Detail of `plan-run-requested` and `plan-edited`: the whole list. */
export interface TaskRowsPlanStepsDetail {
	steps: PlanStepDetail[];
}

/** Detail of `step-approved` and `step-skipped`: which step it was. */
export interface TaskRowsPlanStepDetail {
	id: string;
}

/** The events the element dispatches. Each bubbles, crosses shadow roots and cannot be canceled. */
export interface TaskRowsPlanEventMap {
	'plan-run-requested': CustomEvent<TaskRowsPlanStepsDetail>;
	'step-approved': CustomEvent<TaskRowsPlanStepDetail>;
	'step-skipped': CustomEvent<TaskRowsPlanStepDetail>;
	'plan-stop-requested': CustomEvent<null>;
	'plan-reset-requested': CustomEvent<null>;
	'plan-edited': CustomEvent<TaskRowsPlanStepsDetail>;
}

/** Upstream's timing: how long a row takes to grow in or shrink away, and how often the clock is read. */
const resizeTiming = { duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' };
const tickMs = 250;

/** `m:ss` */
function clockText(ms: number): string {
	const seconds = Math.max(0, Math.floor(ms / 1000));
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Writes `pattern` into `node`, with its time in the mono face. */
function writeTimed(node: HTMLElement, pattern: string, values: Readonly<Record<'summary' | 'time', string>>): void {
	if (node.textContent === fillLabel(pattern, values)) {
		return;
	}
	node.replaceChildren(...pattern.split(/(\{time\})/).map((part) => {
		if (part !== '{time}') {
			return fillLabel(part, values);
		}
		const time = document.createElement('span');
		time.className = 'time';
		time.textContent = values.time;
		return time;
	}));
}

/** A row that grows from nothing to `height`. Reversed, one that shrinks away. */
const growth = (height: number): Keyframe[] => [
	{ height: '0px', opacity: 0, overflow: 'clip' },
	{ height: `${height}px`, opacity: 1, overflow: 'clip' },
];

/**
 * A card in which an agent proposes a plan of steps. The person can edit,
 * reorder, add and remove steps, and run the plan. The same card then shows
 * the run, and folds to one line once it is done.
 *
 * Host contract:
 * - The `heading` attribute and property: the plan's title.
 * - `setSteps(steps)` sets the steps and their states. Each is `{ id, title,
 *   doing?, result?, ask?, state? }`. The host drives the run: the element
 *   shows the states it is given, and changes and times none itself.
 * - The status of the plan follows from the states, the first that holds:
 *   `waiting` or `running` when a step is, `stopped` when a step is,
 *   `proposed` when every step is `todo`, `running` when a `todo` step remains,
 *   and otherwise `done`.
 * - The clock counts from the moment the status leaves `proposed` until it is
 *   `done` or `stopped`. While the `elapsed-ms` attribute is present, the
 *   element shows that time instead. The `elapsedMs` property reflects it, and
 *   reads 0 without it.
 * - `setLabels(labels)` overrides the element's own strings, starting from the
 *   defaults.
 * - The methods work before or after the element connects, once it is defined.
 *   They throw a TypeError for input of the wrong shape and keep the state
 *   they had. The element keeps copies.
 *
 * Events, once per action and never for a change the host makes:
 * - `plan-run-requested` with `{ steps }`, `step-approved` and `step-skipped`
 *   with `{ id }`, `plan-stop-requested` and `plan-reset-requested` with null.
 *   The element shows no change until the host's `setSteps()`, and its
 *   controls keep working until then. So a host that takes time to answer
 *   can get another request first, such as Skip after Approve.
 * - `plan-edited` with `{ steps }` after each edit: a typed change, an added
 *   step, a removed one once its row has gone, a moved one once its row has
 *   landed, and when the end of editing removes steps without a title.
 * Details are new objects, so a listener cannot change the element through them.
 *
 * Identity: a step is its `id`. It keeps its row, and with it focus, the caret
 * and typed text, while the list holds the `id`, wherever it moves.
 *
 * Replacement: `setSteps()` lands a drag at once, without an event. While
 * editing, the row whose field has focus keeps its text. A step on its way out
 * still leaves, and is reported then. Editing ends when the status leaves
 * `proposed`. Removing the element ends a drag and a removal at once, and
 * reports them.
 *
 * Focus: when the control that has focus goes, focus first moves to the first
 * button of the footer, or to the fold line when the card folds.
 *
 * Keyboard: Enter in a title adds a step below, Backspace in an empty one
 * removes it, and the up and down arrow keys move the step whose handle has
 * focus. Escape ends editing, asks to stop a run or folds a finished plan. A
 * held Escape counts once, and so does a held Enter on a button.
 */
@customElement('bui-task-rows-plan')
export class BuiTaskRowsPlan extends BaseComponentElement<TaskRowsPlanEventMap> {
	/** The plan's title. Reflects the `heading` attribute. */
	@bindAttribute('heading')
	accessor heading = '';

	/** The time to show, in milliseconds. Reflects the `elapsed-ms` attribute, which stops the count while it is present. */
	@bindAttribute('elapsed-ms', { type: AttributeType.Number })
	accessor elapsedMs = 0;

	private readonly root = templatePart(this.contentRoot, '.root');
	private readonly announcement = templatePart(this.contentRoot, '.announcement');
	private readonly foldFace = templatePart(this.contentRoot, '.fold-face');
	private readonly foldLine = templatePart<HTMLButtonElement>(this.contentRoot, '.fold-line');
	private readonly foldText = templatePart(this.contentRoot, '.fold-text');
	private readonly planFace = templatePart(this.contentRoot, '.plan-face');
	private readonly headingText = templatePart(this.contentRoot, '.heading');
	private readonly count = templatePart(this.contentRoot, '.count');
	private readonly foldButton = templatePart<HTMLButtonElement>(this.contentRoot, '.fold');
	private readonly clock = templatePart(this.contentRoot, '.clock');
	private readonly list = templatePart(this.contentRoot, '.rows');
	private readonly addFold = templatePart(this.contentRoot, '.add-fold');
	private readonly addButton = templatePart<HTMLButtonElement>(this.contentRoot, '.add');
	private readonly progress = templatePart(this.contentRoot, '.progress');
	private readonly editButton = templatePart<HTMLButtonElement>(this.contentRoot, '.edit');
	private readonly runButton = templatePart<HTMLButtonElement>(this.contentRoot, '.run');
	private readonly stopButton = templatePart<HTMLButtonElement>(this.contentRoot, '.stop');
	private readonly resetButton = templatePart<HTMLButtonElement>(this.contentRoot, '.reset');
	private readonly rowTemplate = templatePart<HTMLTemplateElement>(this.contentRoot, '.row-template');

	private labels: Readonly<TaskRowsPlanLabels> = defaultTaskRowsPlanLabels;

	/** The list the host last supplied. */
	private given: readonly ParsedStep[] = [];

	/** The list that shows: the host's, with the person's edits. */
	private steps: readonly ParsedStep[] = [];

	private status: PlanStatus = 'proposed';

	/** Only while the status is `proposed`. */
	private editing = false;

	/** A finished plan was opened again. */
	private reopened = false;

	private startedAt: number | null = null;

	private endedAt: number | null = null;

	/** The interval that reads the clock. */
	private ticking: number | undefined;

	/** What the live region says about an edit. */
	private said = '';

	/** Numbers the steps the person adds. */
	private added = 0;

	/** The nodes of the steps, by id. */
	private readonly views = new Map<string, RowView>();

	/** The steps on their way out, by id, with the motion of their row. They are in `steps` until it ends. */
	private readonly leaving = new Map<string, Animation>();

	private readonly reorder = new RowReorder((from, to) => this.moveStep(from, to));

	/** Whether the element is connected and shows its state. */
	private live = false;

	constructor() {
		super(template, style);
	}

	/** Sets the steps and their states. The element keeps a copy. */
	setSteps(steps: readonly PlanStep[]): void {
		const given = parseSteps(steps);
		this.reorder.finish(false);
		const status = statusOf(given);
		if (status !== 'proposed') {
			this.editing = false;
			this.said = '';
		}
		const typed = this.editing ? this.steps.find(({ id }) => this.views.get(id)?.field === this.contentRoot.activeElement) : undefined;
		this.given = given;
		this.steps = given.map((step) => step.id === typed?.id && step.title !== typed.title ? renamed(step, typed.title) : step);
		this.reviewLeaving();
		this.changeStatus(status);
		if (this.live) {
			this.showPlan();
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<TaskRowsPlanLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateLabels();
			this.showPlan();
		}
	}

	/** Runs on connection and whenever `heading` or `elapsed-ms` changes while connected. */
	protected render(): void {
		setText(this.headingText, this.heading);
		this.headingText.hidden = isBlank(this.heading);
		if (this.live) {
			this.updateClock();
		} else {
			this.live = true;
			this.updateLabels();
			this.showPlan();
		}
	}

	protected onConnected(): void {
		this.root.addEventListener('click', this.onClick);
		this.root.addEventListener('keydown', this.onKeyDown);
		this.list.addEventListener('input', this.onInput);
		this.list.addEventListener('pointerdown', this.onPointerDown);
		this.list.addEventListener('pointermove', this.onPointerMove);
		this.list.addEventListener('pointerup', this.onPointerEnd);
		this.list.addEventListener('pointercancel', this.onPointerEnd);
		this.list.addEventListener('lostpointercapture', this.onPointerEnd);
	}

	protected onDisconnected(): void {
		this.root.removeEventListener('click', this.onClick);
		this.root.removeEventListener('keydown', this.onKeyDown);
		this.list.removeEventListener('input', this.onInput);
		this.list.removeEventListener('pointerdown', this.onPointerDown);
		this.list.removeEventListener('pointermove', this.onPointerMove);
		this.list.removeEventListener('pointerup', this.onPointerEnd);
		this.list.removeEventListener('pointercancel', this.onPointerEnd);
		this.list.removeEventListener('lostpointercapture', this.onPointerEnd);
		this.live = false;
		this.stopTicking();
		for (const { growing } of this.views.values()) {
			growing?.cancel();
		}
		this.settle();
	}

	// State

	private get folded(): boolean {
		return this.status === 'done' && !this.reopened;
	}

	private changeStatus(status: PlanStatus): void {
		this.status = status;
		if (status !== 'done') {
			this.reopened = false;
		}
		if (status === 'proposed') {
			this.startedAt = null;
			this.endedAt = null;
			return;
		}
		this.startedAt ??= Date.now();
		this.endedAt = status === 'running' || status === 'waiting' ? null : this.endedAt ?? Date.now();
	}

	/** The id and the nodes of the step an event landed in. */
	private stepAt({ target }: Event): [id: string, view: RowView] | undefined {
		return [...this.views].find(([, { node }]) => target instanceof Node && node.contains(target));
	}

	// What the person does. Each change dispatches last, so a listener sees a settled element and may call setSteps().

	private emitEdited(): void {
		this.emitEvent('plan-edited', { steps: detailOf(this.steps) });
	}

	/** Shows `steps`, the person's edit, and reports it. */
	private edit(steps: readonly ParsedStep[]): void {
		this.steps = steps;
		if (this.live) {
			this.showPlan();
		}
		this.emitEdited();
	}

	@bind
	private onClick(event: Event): void {
		const button = event.target instanceof Element ? event.target.closest('button') : null;
		switch (button) {
			case null:
				return;
			case this.foldLine:
				this.reopened = true;
				this.showPlan(this.foldButton);
				return;
			case this.foldButton:
				this.fold();
				return;
			case this.editButton:
				if (this.editing) {
					this.finishEditing();
				} else {
					this.editing = true;
					this.showPlan();
				}
				return;
			case this.runButton:
				this.run();
				return;
			case this.stopButton:
				this.emitEvent('plan-stop-requested', null);
				return;
			case this.resetButton:
				this.emitEvent('plan-reset-requested', null);
				return;
			case this.addButton:
				this.addStep();
				return;
		}
		const [id, view] = this.stepAt(event) ?? [];
		if (id === undefined) {
			return;
		}
		if (button === view?.approve) {
			this.emitEvent('step-approved', { id });
		} else if (button === view?.skip) {
			this.emitEvent('step-skipped', { id });
		} else if (button === view?.remove) {
			this.removeStep(id);
		}
	}

	@bind
	private onKeyDown(event: KeyboardEvent): void {
		// A key that an input method takes to compose text belongs to that text.
		if (event.isComposing) {
			return;
		}
		const { key, repeat, target } = event;
		if (key === 'Escape') {
			if (!repeat && this.escape()) {
				event.preventDefault();
			}
			return;
		}
		if (key === 'Enter' && repeat && target instanceof HTMLButtonElement) {
			// Focus moves to another button after some presses, which a held Enter would press too.
			event.preventDefault();
			return;
		}
		const [id, view] = this.stepAt(event) ?? [];
		if (id === undefined) {
			return;
		}
		if (target === view?.handle && (key === 'ArrowUp' || key === 'ArrowDown')) {
			event.preventDefault();
			this.nudge(id, key === 'ArrowUp' ? -1 : 1);
		} else if (target === view?.field && key === 'Enter') {
			event.preventDefault();
			if (!isBlank(view.field.value)) {
				this.addStep(id);
			}
		} else if (target === view?.field && key === 'Backspace' && view.field.value === '' && this.steps.length > 1) {
			event.preventDefault();
			this.removeStep(id);
		}
	}

	/** Says whether there was something to end. */
	private escape(): boolean {
		if (this.editing) {
			this.finishEditing();
		} else if (this.status === 'running' || this.status === 'waiting') {
			this.emitEvent('plan-stop-requested', null);
		} else if (this.status === 'done' && this.reopened) {
			this.fold();
		} else {
			return false;
		}
		return true;
	}

	private fold(): void {
		this.reopened = false;
		this.showPlan();
	}

	private run(): void {
		this.finishEditing();
		this.emitEvent('plan-run-requested', { steps: detailOf(this.steps) });
	}

	// Editing

	/** Lands a drag and takes away the steps on their way out, at once. */
	private settle(): void {
		this.reorder.finish();
		for (const id of [...this.leaving.keys()]) {
			this.finishRemoval(id);
		}
	}

	/** Ends editing. Steps without a title go, and if none is left the host's list returns. */
	private finishEditing(): void {
		this.settle();
		if (!this.editing) {
			return;
		}
		this.editing = false;
		this.said = '';
		const titled = this.steps.filter(({ title }) => !isBlank(title));
		if (titled.length === this.steps.length) {
			this.showPlan();
		} else {
			this.edit(titled.length > 0 ? titled : this.given);
		}
	}

	@bind
	private onInput(event: Event): void {
		const [id, view] = this.stepAt(event) ?? [];
		if (view) {
			this.edit(this.steps.map((step) => step.id === id ? renamed(step, view.field.value) : step));
		}
	}

	/** Adds an empty step after the step `after`, or at the end, and puts the caret in it. */
	private addStep(after?: string): void {
		this.settle();
		let id: string;
		do {
			id = `added-${this.added++}`;
		} while (this.steps.some((step) => step.id === id));
		const place = after === undefined ? this.steps.length : this.steps.findIndex((step) => step.id === after) + 1;
		this.steps = this.steps.toSpliced(place, 0, { id, title: '', doing: '', result: this.labels.addedResult, ask: undefined, state: 'todo' });
		this.showPlan();
		const view = this.views.get(id);
		if (view) {
			if (!reducedMotion()) {
				view.growing = view.node.animate(growth(view.node.offsetHeight), resizeTiming);
			}
			view.field.focus({ preventScroll: true });
		}
		this.emitEdited();
	}

	/** Moves focus to the title above, or else below, and lets the row shrink away. The last step stays. */
	private removeStep(id: string): void {
		this.reorder.finish();
		const staying = this.steps.filter((step) => !this.leaving.has(step.id));
		const place = staying.findIndex((step) => step.id === id);
		const near = staying.at(place === 0 ? 1 : place - 1);
		const node = this.views.get(id)?.node;
		if (place < 0 || staying.length < 2 || !near || !node) {
			return;
		}
		this.views.get(near.id)?.field.focus({ preventScroll: true });
		if (reducedMotion()) {
			this.edit(this.steps.filter((step) => step.id !== id));
			return;
		}
		const motion = node.animate(growth(node.offsetHeight).reverse(), { ...resizeTiming, fill: 'forwards' });
		motion.onfinish = () => this.finishRemoval(id);
		this.leaving.set(id, motion);
		this.showPlan();
	}

	private finishRemoval(id: string): void {
		if (this.stopLeaving(id)) {
			this.edit(this.steps.filter((step) => step.id !== id));
		}
	}

	private stopLeaving(id: string): boolean {
		this.leaving.get(id)?.cancel();
		return this.leaving.delete(id);
	}

	/** Stops the removals that a new list makes void: it cannot be edited, has dropped the step already, or has no step that stays. */
	private reviewLeaving(): void {
		for (const id of [...this.leaving.keys()]) {
			if (!this.editing || !this.steps.some((step) => step.id === id)) {
				this.stopLeaving(id);
			}
		}
		if (this.leaving.size === this.steps.length) {
			[...this.leaving.keys()].forEach((id) => this.stopLeaving(id));
		}
	}

	/** An arrow key moves a step by one place, and says where it is now. */
	private nudge(id: string, by: number): void {
		this.settle();
		const from = this.steps.findIndex((step) => step.id === id);
		const to = from + by;
		if (from < 0 || to < 0 || to >= this.steps.length) {
			return;
		}
		const { labels, steps } = this;
		const title = isBlank(steps[from].title) ? labels.blankStep : steps[from].title;
		this.said = fillLabel(labels.moved, { title, number: to + 1, count: steps.length });
		this.moveStep(from, to);
	}

	private moveStep(from: number, to: number): void {
		this.edit(this.steps.toSpliced(from, 1).toSpliced(to, 0, this.steps[from]));
	}

	@bind
	private onPointerDown(event: PointerEvent): void {
		const [, view] = this.stepAt(event) ?? [];
		if (!view || !(event.target instanceof Node) || !view.handle.contains(event.target) || event.button !== 0 || this.reorder.held) {
			return;
		}
		// Without this WebKit starts to select text (decision 0029). So the handle takes focus here.
		event.preventDefault();
		this.settle();
		if (!this.editing || !view.node.isConnected) {
			// A listener of what that reported ended it.
			return;
		}
		view.handle.focus({ preventScroll: true, focusVisible: false });
		this.reorder.start(event, view.handle, view.node, this.rowNodes());
	}

	@bind
	private onPointerMove(event: PointerEvent): void {
		this.reorder.move(event);
	}

	/** Release, cancel and lost capture. */
	@bind
	private onPointerEnd(event: PointerEvent): void {
		this.reorder.land(event);
	}

	// What shows

	/** The nodes of the steps, in order. */
	private rowNodes(): HTMLElement[] {
		return this.steps.flatMap(({ id }) => this.views.get(id)?.node ?? []);
	}

	/** Where focus goes when the control that has it goes. */
	private mainControl(): HTMLElement {
		switch (this.status) {
			case 'proposed':
				return this.editButton;
			case 'running':
			case 'waiting':
				return this.stopButton;
			case 'stopped':
				return this.resetButton;
			case 'done':
				return this.reopened ? this.resetButton : this.foldLine;
		}
	}

	/**
	 * Shows the current state. What appears does so first. Then, if the control
	 * that has focus is about to go, focus moves to `next`, and only then the
	 * rest goes. So focus never falls to the page.
	 */
	private showPlan(next: HTMLElement = this.mainControl()): void {
		const { labels, list, status, steps, views } = this;
		const going: Array<[node: HTMLElement, take: () => void]> = [];
		const show = (node: HTMLElement, shown: boolean, attribute: 'hidden' | 'inert' | 'disabled' = 'hidden'): void => {
			if (shown) {
				node.removeAttribute(attribute);
			} else if (!node.hasAttribute(attribute)) {
				going.push([node, () => node.setAttribute(attribute, '')]);
			}
		};

		setAttribute(this.root, 'data-status', status);
		show(this.foldFace, this.folded, 'inert');
		show(this.planFace, !this.folded, 'inert');
		show(this.foldButton, status === 'done');
		show(this.editButton, status === 'proposed');
		show(this.runButton, status === 'proposed');
		show(this.stopButton, status === 'running' || status === 'waiting');
		show(this.resetButton, status === 'stopped' || status === 'done');
		show(this.addFold, this.editing, 'inert');
		if (this.editing) {
			list.setAttribute('data-editing', '');
		} else if (list.hasAttribute('data-editing')) {
			going.push([list, () => list.removeAttribute('data-editing')]);
		}

		const canRemove = steps.length - this.leaving.size > 1;
		for (const [index, step] of steps.entries()) {
			const view = views.get(step.id) ?? createRow(this.rowTemplate);
			views.set(step.id, view);
			writeRow(view, step, index + 1, labels);
			show(view.ask, step.state === 'waiting', 'inert');
			show(view.remove, canRemove, 'disabled');
			show(view.node, !this.leaving.has(step.id), 'inert');
		}
		const ids = new Set(steps.map(({ id }) => id));
		for (const [id, { node }] of views) {
			if (!ids.has(id)) {
				views.delete(id);
				going.push([node, () => node.remove()]);
			}
		}

		const focused = this.contentRoot.activeElement;
		if (focused && going.some(([node]) => node.contains(focused))) {
			next.focus({ preventScroll: true });
		}
		for (const [, take] of going) {
			take();
		}
		const nodes = this.rowNodes();
		if (nodes.some((node, index) => list.children.item(index) !== node)) {
			keepAnimationTimes(list, () => orderChildren(list, nodes, null, this.contentRoot.activeElement));
		}

		setText(this.count, fillLabel(steps.length === 1 ? labels.countOne : labels.countMany, { count: steps.length }));
		setText(this.editButton, this.editing ? labels.finishEditing : labels.edit);
		setText(this.announcement, this.announced());
		if (status !== 'done') {
			setText(this.progress, this.progressText());
		}
		this.updateClock();
	}

	private announced(): string {
		const { labels, status, steps } = this;
		switch (status) {
			case 'proposed':
				return this.said;
			case 'waiting': {
				const title = steps.find(({ state }) => state === 'waiting')?.title ?? '';
				return fillLabel(labels.waitingFor, { title: isBlank(title) ? labels.blankStep : title });
			}
			default:
				return labels[status];
		}
	}

	/** The footer's line. That of a finished plan has a time in it, and `updateClock()` writes it. */
	private progressText(): string {
		const { labels, status, steps } = this;
		const place = (state: ParsedStep['state']): number => steps.findIndex((step) => step.state === state) + 1;
		switch (status) {
			case 'waiting':
				return fillLabel(labels.paused, { number: place('waiting') });
			case 'running':
				// Between two steps none runs, and the next one counts.
				return fillLabel(labels.progress, { number: place('running') || place('todo'), count: steps.length });
			case 'stopped':
				return fillLabel(labels.stoppedAfter, { done: this.doneCount(), count: steps.length });
			default:
				return '';
		}
	}

	private doneCount(): number {
		return this.steps.filter(({ state }) => state === 'done').length;
	}

	/** Shows the time, and reads it again every so often while it counts. */
	private updateClock(): void {
		const given = this.hasAttribute('elapsed-ms');
		if (!given && this.startedAt !== null && this.endedAt === null) {
			this.ticking ??= window.setInterval(this.writeTime, tickMs);
		} else {
			this.stopTicking();
		}
		this.writeTime();
	}

	private stopTicking(): void {
		window.clearInterval(this.ticking);
		this.ticking = undefined;
	}

	@bind
	private writeTime(): void {
		const { labels, startedAt } = this;
		const counted = startedAt === null ? 0 : (this.endedAt ?? Date.now()) - startedAt;
		const time = clockText(this.hasAttribute('elapsed-ms') ? this.elapsedMs : counted);
		setText(this.clock, time);
		if (this.status === 'done') {
			const done = this.doneCount();
			const count = this.steps.length;
			const summary = fillLabel(done < count ? labels.summary : count === 1 ? labels.countOne : labels.countMany, { done, count });
			writeTimed(this.foldText, labels.foldLine, { time, summary });
			writeTimed(this.progress, labels.finished, { time, summary });
		}
	}

	private updateLabels(): void {
		const { labels } = this;
		setText(templatePart(this.contentRoot, '.tag-running'), labels.running);
		setText(templatePart(this.contentRoot, '.tag-waiting'), labels.waiting);
		setText(templatePart(this.contentRoot, '.tag-stopped'), labels.stopped);
		setText(templatePart(this.contentRoot, '.add-text'), labels.addStep);
		setText(templatePart(this.contentRoot, '.run-text'), labels.run);
		setText(templatePart(this.contentRoot, '.stop-text'), labels.stop);
		setText(this.resetButton, labels.reset);
		setAttribute(this.foldButton, 'aria-label', labels.fold);
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-task-rows-plan': BuiTaskRowsPlan;
	}
}
