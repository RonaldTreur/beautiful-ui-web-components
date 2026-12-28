// <bui-flowchart>: a workflow on a dotted canvas. Step cards and condition
// cards sit in rows, joined by connectors, and can be dragged.
// Ported from Beautiful UI at d89776f, components/primitives/Flowchart.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0033-flowchart.md.

import { BaseComponentElement, bind, bindAttribute, customElement } from '../../base/base-component.js';
import { GlideHighlight } from '../../internal/glide-highlight.js';
import { orderChildren } from '../../internal/keyed-list.js';
import { type PlacementOptions, placeOverlay } from '../../internal/placement.js';
import { isBlank, setText } from '../../internal/text.js';
import {
	type FlowchartFieldName,
	type FlowchartFlow,
	type ParsedCondition,
	type ParsedField,
	type ParsedFlow,
	type ParsedStep,
	edgeKey,
	fieldNames,
	parseFlow,
	withValue,
} from './flow.js';
import { type Offset, type Place, type Size, cardWidth, connectorPath, limitOffset, placeInRows } from './geometry.js';
import { type FlowchartLabels, defaultFlowchartLabels, parseLabels } from './labels.js';
import {
	type ConditionView,
	type OptionView,
	type StepView,
	createCondition,
	createOption,
	createStep,
	dropViews,
	part,
	updateCondition,
} from './views.js';
import template from './bui-flowchart.html?raw';
import style from './bui-flowchart.css?inline';

export type {
	FlowchartCondition,
	FlowchartEdge,
	FlowchartField,
	FlowchartFieldName,
	FlowchartFlow,
	FlowchartOption,
	FlowchartStep,
} from './flow.js';
export { type FlowchartLabels, defaultFlowchartLabels } from './labels.js';

/** Detail of `step-selected`: the id of the selected step card, or null once none is. */
export interface FlowchartStepSelectedDetail {
	id: string | null;
}

/** Detail of `step-moved`: the card's offset from its place in the row, in CSS pixels. */
export interface FlowchartStepMovedDetail {
	id: string;
	dx: number;
	dy: number;
}

/** Detail of `condition-changed`: the name of the option picked in one field of a condition row. */
export interface FlowchartConditionChangedDetail {
	stepId: string;
	rowId: string;
	field: FlowchartFieldName;
	value: string;
}

/** The events the element dispatches. Each bubbles, crosses shadow roots and cannot be canceled. */
export interface FlowchartEventMap {
	'step-selected': CustomEvent<FlowchartStepSelectedDetail>;
	'step-moved': CustomEvent<FlowchartStepMovedDetail>;
	'condition-changed': CustomEvent<FlowchartConditionChangedDetail>;
}

/** How far the pointer travels before a press counts as a drag, in CSS pixels. */
const dragThreshold = 3;

/** How far an arrow key moves a card, in CSS pixels. */
const keyStep = 8;

const arrows = new Map<string, Offset>([
	['ArrowLeft', { dx: -keyStep, dy: 0 }],
	['ArrowRight', { dx: keyStep, dy: 0 }],
	['ArrowUp', { dx: 0, dy: -keyStep }],
	['ArrowDown', { dx: 0, dy: keyStep }],
]);

/** Upstream's 6px above the chip, and at least 8px from the viewport's edges, as SidebarNav's menu has. */
const menuPlacement = { gap: 6, margin: 8, side: 'above' } as const satisfies PlacementOptions;

const noOffset: Offset = { dx: 0, dy: 0 };

/** Where a card is without its offset, and its measured sizes. */
interface Box extends Size {
	readonly place: Place;
	/** The top of the card itself, below its pill. */
	readonly cardTop: number;
}

/** A press on a card that has not ended. */
interface Drag {
	readonly pointerId: number;
	readonly id: string;
	/** The node that has the pointer capture. */
	readonly handle: HTMLElement;
	readonly startX: number;
	readonly startY: number;
	readonly startOffset: Offset;
}

/** The chip whose menu is open. */
interface OpenMenu {
	readonly stepId: string;
	readonly rowId: string;
	readonly field: FlowchartFieldName;
}

/**
 * A workflow on a dotted canvas. Step cards and condition cards sit in rows,
 * joined by connectors that follow the cards. Each card can be dragged, or
 * moved with the arrow keys on its move control. A step card can be selected,
 * and the chips of a condition card open menus.
 *
 * Host contract:
 * - `setFlow({ steps, edges })` supplies the whole chart. A step with
 *   `conditions` is a condition card, and any other a step card. `dx` and `dy`
 *   are a card's offset from its place in the row. A step that stays keeps the
 *   offset it has when they are left out.
 * - The `selected` attribute and property: the id of the selected step card.
 *   Any other value selects nothing. The element sets it when the person
 *   selects a card, and removes it when they clear the selection.
 * - Slots: `icon-<step id>` for the tile of a step card and
 *   `source-icon-<row id>` for the first chip of a condition row.
 * - `setLabels(labels)` overrides labels, starting from the defaults, so a
 *   label left out reverts.
 * - Both methods throw a TypeError for input they do not take and keep the
 *   state they had. They work before or after the element connects, once it
 *   is defined. The element keeps copies.
 * - `step-selected` fires with `{ id }`, null once the selection is cleared.
 *   `step-moved` fires with `{ id, dx, dy }` when a drag that moved the card
 *   ends, and for each keyboard move. `condition-changed` fires with
 *   `{ stepId, rowId, field, value }` when the person picks another option.
 *   Each fires once, after the element shows the change, and never for a
 *   change the host makes. Each detail is a new object.
 *
 * Pointer rules of a drag (decision 0029): only the primary button starts one,
 * and a second pointer does not join it. A card captures the pointer, so
 * nothing is added to the window or the document. Release, `pointercancel`,
 * lost capture and a move without the primary button end it and keep the
 * offset it reached. So do `setFlow()` and removing the element, without an
 * event.
 *
 * Identity: steps are matched by `id`, connectors by their two ends, condition
 * rows by `id` and options by `name` within their field. An entry keeps its
 * nodes while the chart holds its key, wherever it moves.
 *
 * Focus: an open menu has focus, and gives it back to its chip when it closes.
 * While the field has no options, its chip has focus. When the control that
 * has focus goes, focus moves to the first control of the next card that
 * stays, or else of the previous one, or else of its own.
 *
 * `addEventListener()` knows the detail type of each event.
 */
@customElement('bui-flowchart')
export class BuiFlowchart extends BaseComponentElement<FlowchartEventMap> {
	/** The id of the selected step card. Reflects the `selected` attribute. Any other value selects nothing. */
	@bindAttribute('selected')
	accessor selected = '';

	private readonly canvas = part(this.contentRoot, '.canvas');
	private readonly edgeList = part<SVGElement>(this.contentRoot, '.edges');
	/** As wide as the canvas and without a height, so watching it tells of a new width alone. */
	private readonly stepList = part(this.contentRoot, '.steps');
	private readonly menu = part(this.contentRoot, '.menu');
	private readonly optionList = part(this.contentRoot, '.options');
	private readonly highlight = part(this.contentRoot, '.highlight');
	private readonly stepTemplate = part<HTMLTemplateElement>(this.contentRoot, '.step-template');
	private readonly conditionTemplate = part<HTMLTemplateElement>(this.contentRoot, '.condition-template');
	private readonly optionTemplate = part<HTMLTemplateElement>(this.contentRoot, '.option-template');

	private flow: ParsedFlow = { steps: [], edges: [] };

	/** The offset of each step, by id. */
	private offsets = new Map<string, Offset>();

	private labels: Readonly<FlowchartLabels> = defaultFlowchartLabels;

	private readonly stepViews = new Map<string, StepView>();

	private readonly edgeViews = new Map<string, { readonly node: SVGPathElement }>();

	private readonly conditionViews = new Map<string, ConditionView>();

	/** The rows of the open menu, by the option's name. */
	private readonly optionViews = new Map<string, OptionView>();

	private readonly glide = new GlideHighlight(this.optionList, this.highlight, '.option');

	/** The measured layout. Empty until the canvas has a width. */
	private boxes = new Map<string, Box>();

	private canvasSize: Size = { width: 0, height: 0 };

	/** Watches the width of the canvas and the size of every step while connected. */
	private readonly observer = new ResizeObserver(() => this.updateLayout());

	private drag: Drag | null = null;

	/** Whether the last press went on to drag the card, so the click that ends it selects nothing. */
	private dragged = false;

	private openMenu: OpenMenu | null = null;

	private placementFrame = 0;

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	/** Replaces the chart. A drag ends where it is, and an open menu stays while its field does. The element keeps a copy. */
	setFlow(flow: FlowchartFlow): void {
		const next = parseFlow(flow);
		this.endDrag();
		const before = this.flow.steps;
		this.offsets = new Map(next.steps.map(({ id, dx, dy }) => {
			const kept = this.offsetOf(id);
			return [id, { dx: dx ?? kept.dx, dy: dy ?? kept.dy }];
		}));
		this.flow = next;
		if (!this.openField()) {
			// While its chip is still there to take focus.
			this.closeMenu();
		}
		if (this.live) {
			this.reconcile(before);
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<FlowchartLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.reconcile(this.flow.steps);
		}
	}

	/** Runs on connection and whenever `selected` changes while connected. */
	protected render(): void {
		if (!this.live) {
			this.live = true;
			this.reconcile([]);
		} else {
			this.updateSelection();
		}
	}

	protected onConnected(): void {
		this.observer.observe(this.stepList);
		for (const { node } of this.stepViews.values()) {
			this.observer.observe(node);
		}
		this.glide.connect();
		this.stepList.addEventListener('pointerdown', this.onPointerDown);
		this.stepList.addEventListener('pointermove', this.onPointerMove);
		this.stepList.addEventListener('pointerup', this.onPointerEnd);
		this.stepList.addEventListener('pointercancel', this.onPointerEnd);
		this.stepList.addEventListener('lostpointercapture', this.onPointerEnd);
		this.stepList.addEventListener('click', this.onClick);
		this.stepList.addEventListener('keydown', this.onKeyDown);
		this.menu.addEventListener('mousedown', this.onMenuMouseDown);
		this.menu.addEventListener('click', this.onMenuClick);
		this.menu.addEventListener('keydown', this.onMenuKeyDown);
	}

	protected onDisconnected(): void {
		this.live = false;
		this.endDrag();
		this.closeMenu();
		this.observer.disconnect();
		this.glide.disconnect();
		this.stepList.removeEventListener('pointerdown', this.onPointerDown);
		this.stepList.removeEventListener('pointermove', this.onPointerMove);
		this.stepList.removeEventListener('pointerup', this.onPointerEnd);
		this.stepList.removeEventListener('pointercancel', this.onPointerEnd);
		this.stepList.removeEventListener('lostpointercapture', this.onPointerEnd);
		this.stepList.removeEventListener('click', this.onClick);
		this.stepList.removeEventListener('keydown', this.onKeyDown);
		this.menu.removeEventListener('mousedown', this.onMenuMouseDown);
		this.menu.removeEventListener('click', this.onMenuClick);
		this.menu.removeEventListener('keydown', this.onMenuKeyDown);
	}

	// State

	private offsetOf(id: string): Offset {
		return this.offsets.get(id) ?? noOffset;
	}

	private selectedId(): string | null {
		return this.flow.steps.find(({ id, conditions }) => id === this.selected && conditions === null)?.id ?? null;
	}

	/** The step on the path of an event. */
	private stepAt(event: Event): { step: ParsedStep; view: StepView } | null {
		const path = event.composedPath();
		for (const step of this.flow.steps) {
			const view = this.stepViews.get(step.id);
			if (view && path.includes(view.node)) {
				return { step, view };
			}
		}
		return null;
	}

	/** The chip on the path of an event. */
	private chipAt(event: Event): OpenMenu | null {
		const path = event.composedPath();
		for (const { id: stepId, conditions } of this.flow.steps) {
			for (const { id: rowId } of conditions ?? []) {
				const field = fieldNames.find((name) => {
					const button = this.chip({ rowId, field: name });
					return button !== undefined && path.includes(button);
				});
				if (field) {
					return { stepId, rowId, field };
				}
			}
		}
		return null;
	}

	/** Whether an event is on a source chip or a chip with a menu. A press there starts no drag and closes no menu, as upstream. */
	private isOnChip(event: Event): boolean {
		return event.composedPath().some((node) => node instanceof Element && node.matches('.source, .chip') && this.stepList.contains(node));
	}

	private chip({ rowId, field }: Omit<OpenMenu, 'stepId'>): HTMLElement | undefined {
		return this.conditionViews.get(rowId)?.chips[field].button;
	}

	/** The field whose menu is open, or undefined when none is or the chart no longer has it. */
	private openField(): ParsedField | undefined {
		const { openMenu } = this;
		if (!openMenu) {
			return undefined;
		}
		const step = this.flow.steps.find(({ id }) => id === openMenu.stepId);
		return step?.conditions?.find(({ id }) => id === openMenu.rowId)?.[openMenu.field];
	}

	/** What names a card: its title, or the kind of a condition card without one. */
	private nameOf({ title = '', kind = '', conditions }: ParsedStep): string {
		return [title, conditions ? kind : ''].find((text) => !isBlank(text)) ?? this.labels.blankStep;
	}

	// Moving a card

	/** Moves a card to the offset nearest to `offset` that the canvas has room for, in front of the others. Returns whether it moved. */
	private moveStep(id: string, offset: Offset): boolean {
		const box = this.boxes.get(id);
		if (!box) {
			return false;
		}
		const before = this.offsetOf(id);
		const next = limitOffset(offset, box.place, box, this.canvasSize);
		this.offsets.set(id, next);
		for (const [key, { node }] of this.stepViews) {
			node.toggleAttribute('data-front', key === id);
		}
		this.updatePositions();
		return next.dx !== before.dx || next.dy !== before.dy;
	}

	private emitMove(id: string): void {
		this.emitEvent('step-moved', { id, ...this.offsetOf(id) });
	}

	/** Starts a press on a card. It captures the pointer, so every later event of the gesture reaches the list's listeners. */
	@bind
	private onPointerDown(event: PointerEvent): void {
		if (this.isOnChip(event)) {
			if (!this.chipAt(event)) {
				// A source chip takes no focus, and must not take it from an open menu.
				event.preventDefault();
			}
			return;
		}
		const { step, view } = this.stepAt(event) ?? {};
		if (!step || !view || event.button !== 0 || this.drag) {
			return;
		}
		// No text selection starts here, also not when the drag ends before the release (decision 0029).
		event.preventDefault();
		this.dragged = false;
		// The browser sends the click to the node that has the capture. On the wrapper, as upstream has it, the click never reaches the button.
		const onButton = event.composedPath().includes(view.button);
		const handle = onButton ? view.button : view.node;
		if (onButton) {
			view.button.focus({ preventScroll: true, focusVisible: false });
		}
		handle.setPointerCapture(event.pointerId);
		this.drag = {
			pointerId: event.pointerId,
			id: step.id,
			handle,
			startX: event.clientX,
			startY: event.clientY,
			startOffset: this.offsetOf(step.id),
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
			this.finishDrag();
			return;
		}
		const x = event.clientX - drag.startX;
		const y = event.clientY - drag.startY;
		if (this.dragged || Math.hypot(x, y) >= dragThreshold) {
			this.dragged = true;
			this.moveStep(drag.id, { dx: drag.startOffset.dx + x, dy: drag.startOffset.dy + y });
		}
	}

	/** Release, cancel and lost capture all end the drag where it is. */
	@bind
	private onPointerEnd(event: PointerEvent): void {
		if (event.pointerId === this.drag?.pointerId) {
			this.finishDrag();
		}
	}

	/** Ends the drag, and reports it when the card is not where it was. */
	private finishDrag(): void {
		const { drag } = this;
		this.endDrag();
		if (drag) {
			const { dx, dy } = this.offsetOf(drag.id);
			if (dx !== drag.startOffset.dx || dy !== drag.startOffset.dy) {
				this.emitMove(drag.id);
			}
		}
	}

	private endDrag(): void {
		const { drag } = this;
		this.drag = null;
		if (drag?.handle.hasPointerCapture(drag.pointerId)) {
			drag.handle.releasePointerCapture(drag.pointerId);
		}
	}

	@bind
	private onKeyDown(event: KeyboardEvent): void {
		if (event.key === 'Enter' && event.repeat && this.chipAt(event)) {
			// Focus moves as the menu opens and closes. A held Enter would go on to press what it moves to.
			event.preventDefault();
			return;
		}
		const { step, view } = this.stepAt(event) ?? {};
		const arrow = arrows.get(event.key);
		if (step && arrow && event.target === view?.move) {
			event.preventDefault();
			const { dx, dy } = this.offsetOf(step.id);
			if (this.moveStep(step.id, { dx: dx + arrow.dx, dy: dy + arrow.dy })) {
				this.emitMove(step.id);
			}
		}
	}

	// Selecting a card and opening a menu

	@bind
	private onClick(event: MouseEvent): void {
		const chip = this.chipAt(event);
		if (chip) {
			this.toggleMenu(chip);
			return;
		}
		const { step, view } = this.stepAt(event) ?? {};
		// A click from the keyboard has a detail of 0, and no press before it.
		if (!step || !view || !event.composedPath().includes(view.button) || (event.detail > 0 && this.dragged)) {
			return;
		}
		const id = step.id === this.selectedId() ? null : step.id;
		if (id === null) {
			this.removeAttribute('selected');
		} else {
			this.selected = id;
		}
		this.emitEvent('step-selected', { id });
	}

	private toggleMenu(chip: OpenMenu): void {
		const { openMenu } = this;
		const isOpen = openMenu?.rowId === chip.rowId && openMenu.field === chip.field;
		// Not every browser gives a pressed button focus.
		this.chip(chip)?.focus({ preventScroll: true });
		this.closeMenu();
		if (!isOpen) {
			this.showMenu(chip);
		}
	}

	// The menu. It is in the top layer, as decision 0008 has it, and a manual
	// popover, because one menu serves every chip.

	private showMenu(chip: OpenMenu): void {
		this.openMenu = chip;
		const field = this.openField();
		if (!field?.options.length) {
			// There is nothing to show.
			this.openMenu = null;
			return;
		}
		this.menu.showPopover();
		this.chip(chip)?.setAttribute('aria-expanded', 'true');
		this.updateMenu();
		this.placeMenu();
		this.trackPlacement();
		document.addEventListener('pointerdown', this.onDocumentPointerDown);
		document.addEventListener('keydown', this.onDocumentKeyDown, true);
		// The highlight measures the row that takes focus, so that happens at full size, before the entrance scales the menu.
		const entrances = this.menu.getAnimations();
		entrances.forEach((entrance) => entrance.cancel());
		this.focusOption(field);
		// It starts on that row, and glides from there.
		this.highlight.getAnimations().forEach((glide) => glide.finish());
		entrances.forEach((entrance) => entrance.play());
	}

	/** Moves focus to the checked row, or the first one, or the chip while there is none. */
	private focusOption({ value, options }: ParsedField): void {
		const name = options.find((option) => option.name === value)?.name ?? options.at(0)?.name;
		const row = name === undefined ? undefined : this.optionViews.get(name)?.node;
		(row ?? (this.openMenu && this.chip(this.openMenu)))?.focus();
	}

	/** Closes the menu. Focus moves from it to its chip first, so it never falls to the page. */
	private closeMenu(): void {
		const { openMenu, menu } = this;
		if (!openMenu) {
			return;
		}
		const chip = this.chip(openMenu);
		if (menu.contains(this.contentRoot.activeElement)) {
			chip?.focus({ preventScroll: true });
		}
		this.openMenu = null;
		chip?.setAttribute('aria-expanded', 'false');
		cancelAnimationFrame(this.placementFrame);
		document.removeEventListener('pointerdown', this.onDocumentPointerDown);
		document.removeEventListener('keydown', this.onDocumentKeyDown, true);
		if (menu.matches(':popover-open')) {
			menu.hidePopover();
		}
		this.glide.reset();
		// The next menu can have rows of the same names.
		dropViews(this.optionViews, new Set());
	}

	/** Places the menu before every frame while it is open, so it follows its chip through any scrolling or layout change. */
	private trackPlacement(): void {
		this.placementFrame = requestAnimationFrame(() => {
			this.trackPlacement();
			this.placeMenu();
		});
	}

	private placeMenu(): void {
		const { menu, openMenu } = this;
		const field = this.openField();
		const chip = openMenu && this.chip(openMenu);
		if (!field || !chip) {
			return;
		}
		const { clientWidth: width, clientHeight: height } = document.documentElement;
		// The menu never grows past the viewport less both margins, and scrolls inside when it is taller.
		menu.style.width = `${field.menuWidth}px`;
		menu.style.maxWidth = `${Math.max(0, width - 2 * menuPlacement.margin)}px`;
		menu.style.maxHeight = `${Math.max(0, height - 2 * menuPlacement.margin)}px`;
		// offsetWidth and offsetHeight ignore the entrance's scale.
		const { top, left, side } = placeOverlay(
			chip.getBoundingClientRect(),
			{ width: menu.offsetWidth, height: menu.offsetHeight },
			{ width, height },
			{ ...menuPlacement, align: field.menuAlign === 'right' ? 'end' : 'start' },
		);
		menu.style.top = `${top}px`;
		menu.style.left = `${left}px`;
		menu.dataset.side = side;
		menu.dataset.align = field.menuAlign;
	}

	@bind
	private onMenuMouseDown(event: MouseEvent): void {
		// Focus stays on its row, also after a press between the rows.
		event.preventDefault();
	}

	@bind
	private onMenuClick({ target }: MouseEvent): void {
		const { openMenu } = this;
		const field = this.openField();
		const picked = field?.options.find(({ name }) => target instanceof Node && this.optionViews.get(name)?.node.contains(target));
		if (!openMenu || !field || !picked) {
			return;
		}
		this.chip(openMenu)?.focus({ preventScroll: true });
		this.closeMenu();
		if (picked.name !== field.value) {
			this.flow = withValue(this.flow, openMenu.rowId, openMenu.field, picked.name);
			this.updateConditions();
			this.emitEvent('condition-changed', { ...openMenu, value: picked.name });
		}
	}

	@bind
	private onMenuKeyDown(event: KeyboardEvent): void {
		if (event.key === 'Enter' && event.repeat) {
			// The Enter that opened the menu is still held.
			event.preventDefault();
		} else if (event.key === 'Tab') {
			event.preventDefault();
			this.closeMenu();
		} else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			const rows = this.openField()?.options.map(({ name }) => this.optionViews.get(name)?.node) ?? [];
			const from = rows.findIndex((row) => row === this.contentRoot.activeElement);
			rows[(from + (event.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length]?.focus();
		}
	}

	/** A press outside the menu closes it. A press on a chip is left to its click, which can move the menu. */
	@bind
	private onDocumentPointerDown(event: PointerEvent): void {
		if (!event.composedPath().includes(this.menu) && !this.isOnChip(event)) {
			this.closeMenu();
		}
	}

	/** Escape closes the menu and returns focus to its chip, wherever focus is on the page. Used up, so that a dialog around the element stays open. */
	@bind
	private onDocumentKeyDown(event: KeyboardEvent): void {
		if (event.key === 'Escape' && this.openMenu) {
			event.preventDefault();
			this.chip(this.openMenu)?.focus({ preventScroll: true });
			this.closeMenu();
		}
	}

	// DOM updates

	/** Shows the whole chart. `before` is the list of steps shown until now. */
	private reconcile(before: readonly ParsedStep[]): void {
		const { steps, edges } = this.flow;
		const focused = this.contentRoot.activeElement;
		const holder = before.findIndex(({ id }) => this.stepViews.get(id)?.node.contains(focused));

		for (const [id, { node }] of this.stepViews) {
			if (!steps.some((step) => step.id === id)) {
				this.observer.unobserve(node);
			}
		}
		dropViews(this.stepViews, new Set(steps.map(({ id }) => id)));
		orderChildren(this.stepList, steps.map(({ id }) => {
			const view = this.stepViews.get(id) ?? createStep(this.stepTemplate, id);
			if (!this.stepViews.has(id)) {
				this.stepViews.set(id, view);
				this.observer.observe(view.node);
			}
			return view.node;
		}), null, focused);

		dropViews(this.edgeViews, new Set(edges.map(edgeKey)));
		orderChildren(this.edgeList, edges.map((edge) => {
			const view = this.edgeViews.get(edgeKey(edge)) ?? { node: document.createElementNS('http://www.w3.org/2000/svg', 'path') };
			this.edgeViews.set(edgeKey(edge), view);
			return view.node;
		}), null, null);

		dropViews(this.conditionViews, new Set(steps.flatMap(({ conditions }) => conditions?.map(({ id }) => id) ?? [])));
		for (const { id, conditions } of steps) {
			const list = this.stepViews.get(id)?.conditions;
			if (list) {
				const rows = (conditions ?? []).map((row) => {
					const view = this.conditionViews.get(row.id) ?? createCondition(this.conditionTemplate, row.id);
					this.conditionViews.set(row.id, view);
					return view.node;
				});
				orderChildren(list, rows, null, list.contains(focused) ? focused : null);
			}
		}

		this.canvas.setAttribute('aria-label', this.labels.canvas);
		this.menu.setAttribute('aria-label', this.labels.menu);
		this.updateSteps();
		this.updateConditions();
		this.updateSelection();
		this.updateLayout();
		if (focused instanceof HTMLElement && holder >= 0) {
			this.restoreFocus(focused, [...before.slice(holder + 1), ...before.slice(0, holder).reverse(), before[holder]]);
		}
		const field = this.openField();
		const wasEmpty = this.optionViews.size === 0;
		this.updateMenu();
		if (field && wasEmpty && this.openMenu && this.contentRoot.activeElement === this.chip(this.openMenu)) {
			// The chip had focus while the open menu had no rows.
			this.focusOption(field);
		}
	}

	private updateSteps(): void {
		for (const step of this.flow.steps) {
			const view = this.stepViews.get(step.id);
			if (!view) {
				continue;
			}
			const { kind = '', hue, title = '', caption = '', conditions } = step;
			if (hue === undefined) {
				view.node.style.removeProperty('--hue');
			} else {
				view.node.style.setProperty('--hue', hue);
			}
			setText(view.kind, kind);
			view.kind.hidden = isBlank(kind);
			setText(view.title, isBlank(title) ? this.labels.blankStep : title);
			setText(view.caption, caption);
			view.button.hidden = conditions !== null;
			view.conditions.hidden = conditions === null;
			// A function, as `$` in a replacement string has a meaning of its own.
			view.move.setAttribute('aria-label', this.labels.moveStep.replaceAll('{title}', () => this.nameOf(step)));
		}
	}

	private conditionRows(): ParsedCondition[] {
		return this.flow.steps.flatMap(({ conditions }) => conditions ?? []);
	}

	private updateConditions(): void {
		for (const row of this.conditionRows()) {
			const view = this.conditionViews.get(row.id);
			if (view) {
				updateCondition(view, row, this.labels.menu);
			}
		}
	}

	/** Takes the card that was moved last back between the others, as upstream does at its next render. */
	private lowerSteps(): void {
		if (!this.drag) {
			for (const { node } of this.stepViews.values()) {
				node.removeAttribute('data-front');
			}
		}
	}

	/** The selected card, and the connectors at its two ends. */
	private updateSelection(): void {
		this.lowerSteps();
		const selected = this.selectedId();
		for (const [id, { button }] of this.stepViews) {
			button.setAttribute('aria-pressed', String(id === selected));
		}
		for (const edge of this.flow.edges) {
			this.edgeViews.get(edgeKey(edge))?.node.toggleAttribute('data-lit', edge.from === selected || edge.to === selected);
		}
	}

	/** Measures the canvas and the cards, and puts the cards in their rows. While the canvas has no width, as in a hidden container, nothing changes. */
	private updateLayout(): void {
		const { clientWidth: width } = this.stepList;
		if (width === 0) {
			return;
		}
		this.lowerSteps();
		const shown = this.flow.steps.flatMap((step) => {
			const view = this.stepViews.get(step.id);
			return view ? [{ step, view }] : [];
		});
		// Every width first, as the heights follow from them.
		for (const { step, view } of shown) {
			view.node.style.width = `${cardWidth(step.width, width)}px`;
		}
		const cards = shown.map(({ step: { id, row, x, width: wanted, conditions }, view }) => ({
			id,
			row,
			x,
			width: cardWidth(wanted, width),
			height: view.node.offsetHeight,
			cardTop: (conditions ? view.conditions : view.button).offsetTop,
		}));
		const { places, height } = placeInRows(cards, width);
		this.canvasSize = { width, height };
		this.boxes = new Map(cards.map(({ id, width, height, cardTop }, index) => [id, { width, height, cardTop, place: places[index] }]));
		this.canvas.style.height = `${height}px`;
		this.updatePositions();
	}

	/** Writes where each card and each connector is. */
	private updatePositions(): void {
		for (const [id, { place }] of this.boxes) {
			const { dx, dy } = this.offsetOf(id);
			const node = this.stepViews.get(id)?.node;
			if (node) {
				node.style.left = `${place.x + dx}px`;
				node.style.top = `${place.y + dy}px`;
			}
		}
		for (const edge of this.flow.edges) {
			const [from, to] = [this.boxes.get(edge.from), this.boxes.get(edge.to)];
			if (from && to) {
				const [start, end] = [this.offsetOf(edge.from), this.offsetOf(edge.to)];
				this.edgeViews.get(edgeKey(edge))?.node.setAttribute('d', connectorPath(
					{ x: from.place.x + start.dx, y: from.place.y + start.dy + from.height },
					{ x: to.place.x + end.dx, y: to.place.y + end.dy + to.cardTop },
				));
			}
		}
	}

	/** The rows of the open menu. When the row that has focus goes, focus moves to the checked row, or the first one. */
	private updateMenu(): void {
		const field = this.openField();
		if (!field) {
			return;
		}
		const focused = this.contentRoot.activeElement;
		const hadFocus = this.menu.contains(focused);
		const row = focused instanceof HTMLElement && this.optionList.contains(focused) ? focused : null;
		// The mouse can have taken the highlight to another row.
		const isLit = row !== null && Math.abs(Number.parseFloat(this.highlight.style.top) - row.offsetTop) < 1;
		dropViews(this.optionViews, new Set(field.options.map(({ name }) => name)));
		const rows = field.options.map(({ name, tag = '' }) => {
			const view = this.optionViews.get(name) ?? createOption(this.optionTemplate);
			this.optionViews.set(name, view);
			setText(view.name, name);
			setText(view.tag, tag);
			view.node.setAttribute('aria-checked', String(name === field.value));
			return view.node;
		});
		orderChildren(this.optionList, rows, this.highlight, focused);
		if (hadFocus && !this.menu.contains(this.contentRoot.activeElement)) {
			this.focusOption(field);
		} else if (row && isLit) {
			// The row can have moved without a focus event, which is what moves the highlight.
			this.highlight.style.top = `${row.offsetTop}px`;
		}
		if (rows.length === 0) {
			this.glide.reset();
		}
	}

	/**
	 * Gives focus back to `focused`, which an update can have moved. When it is
	 * gone, focus goes to the first control of the first step of `nearest` that
	 * the chart still has, or else of the chart.
	 */
	private restoreFocus(focused: HTMLElement, nearest: readonly ParsedStep[]): void {
		if (this.stepList.contains(focused) && !focused.closest('[hidden]')) {
			focused.focus({ preventScroll: true });
			return;
		}
		const { steps } = this.flow;
		const step = nearest.flatMap(({ id }) => steps.find((step) => step.id === id) ?? []).at(0) ?? steps.at(0);
		const view = step && this.stepViews.get(step.id);
		if (view) {
			const first = step.conditions?.at(0);
			const card = step.conditions ? first && this.chip({ rowId: first.id, field: 'property' }) : view.button;
			(card ?? view.move).focus({ preventScroll: true });
		}
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-flowchart': BuiFlowchart;
	}
}
