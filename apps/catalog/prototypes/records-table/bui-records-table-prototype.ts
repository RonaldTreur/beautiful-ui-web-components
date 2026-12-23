// A prototype of RecordsTable's two riskiest interactions inside a shadow
// root: one column menu and one draggable column edge, in a scrolling region.
// Not shipped and not on the supported list. Decision 0008 records what it
// settles. The full port is a later issue.
//
// The element takes its data once, before its first render, and never
// reconciles. The full port must reconcile rows by `id` and columns by `key`.
//
// Ported from Beautiful UI at d89776f, components/primitives/RecordsTable.tsx
// and the records rules in app/globals.css. MIT, see THIRD_PARTY_NOTICES.md.

import { BaseComponentElement, bind, bindTemplateElement, customElement } from '../../../../packages/ui/src/base/base-component.ts';
import { type PrototypeColumn, type PrototypeData, parsePrototypeData } from './data.ts';
import { type PlacementOptions, placeOverlay } from '../../../../packages/ui/src/internal/placement.ts';
import template from './bui-records-table-prototype.html?raw';
import style from './bui-records-table-prototype.css?inline';

export type { PrototypeColumn, PrototypeData, PrototypeRow } from './data.ts';

interface Drag {
	readonly pointerId: number;
	readonly column: PrototypeColumn;
	readonly handle: HTMLElement;
	/** The pointer position and column width the width is measured from. */
	readonly startX: number;
	readonly startWidth: number;
}

interface Anchor {
	readonly column: PrototypeColumn;
	readonly trigger: HTMLButtonElement;
}

/** Upstream's numbers: 6px below the header, 16px from the viewport's edge. */
const columnMenuPlacement: PlacementOptions = { gap: 6, margin: 16 };

@customElement('bui-records-table-prototype')
export class BuiRecordsTablePrototype extends BaseComponentElement {
	@bindTemplateElement('.shell')
	private shell: HTMLElement | null = null;

	@bindTemplateElement('.scroll')
	private scrollRegion: HTMLElement | null = null;

	@bindTemplateElement('.table')
	private table: HTMLTableElement | null = null;

	@bindTemplateElement('colgroup')
	private colgroup: HTMLTableColElement | null = null;

	@bindTemplateElement('.header-row')
	private headerRow: HTMLTableRowElement | null = null;

	@bindTemplateElement('tbody')
	private body: HTMLTableSectionElement | null = null;

	@bindTemplateElement('.menu')
	private menu: HTMLElement | null = null;

	@bindTemplateElement('.menu-title')
	private menuTitle: HTMLElement | null = null;

	@bindTemplateElement('[data-action="pin"]')
	private pinButton: HTMLButtonElement | null = null;

	@bindTemplateElement('[data-action="pin"] .menu-row-label')
	private pinLabel: HTMLElement | null = null;

	private data: PrototypeData | null = null;
	/** Whether render() has built the table from `data`. */
	private built = false;
	/** Each column's `<col>`, by column key. */
	private readonly cols = new Map<string, HTMLTableColElement>();
	private readonly widths = new Map<string, number>();
	private readonly pinned = new Set<string>();
	private anchor: Anchor | null = null;
	private drag: Drag | null = null;
	private placementFrame = 0;
	private placement = '';

	constructor() {
		super(template, style);
	}

	/**
	 * Supplies the columns and rows. Call it once, before the element first
	 * connects: the prototype builds its table once and never replaces it.
	 */
	setData(data: PrototypeData): void {
		if (this.built) {
			throw new Error('setData: the prototype takes its data once, before it first renders.');
		}
		this.data = parsePrototypeData(data);
	}

	/** Builds the table once. Later renders, such as on reconnection, change nothing. */
	protected render(): void {
		const { data, scrollRegion, colgroup, headerRow, body, menu } = this;
		if (this.built || !data || !scrollRegion || !colgroup || !headerRow || !body || !menu) {
			return;
		}
		scrollRegion.setAttribute('aria-label', data.label);
		for (const column of data.columns) {
			const col = document.createElement('col');
			this.cols.set(column.key, col);
			this.widths.set(column.key, column.width);
			colgroup.append(col);
			headerRow.append(createHeader(column, menu));
		}
		for (const row of data.rows) {
			const tr = document.createElement('tr');
			for (const column of data.columns) {
				const td = document.createElement('td');
				td.dataset.key = column.key;
				td.textContent = row.cells[column.key] ?? '';
				tr.append(td);
			}
			body.append(tr);
		}
		for (const column of data.columns) {
			this.updateWidth(column.key);
		}
		this.built = true;
	}

	protected onConnected(): void {
		this.headerRow?.addEventListener('click', this.onHeaderClick);
		this.headerRow?.addEventListener('pointerdown', this.onPointerDown);
		this.headerRow?.addEventListener('pointermove', this.onPointerMove);
		this.headerRow?.addEventListener('pointerup', this.onPointerEnd);
		this.headerRow?.addEventListener('pointercancel', this.onPointerEnd);
		this.headerRow?.addEventListener('lostpointercapture', this.onPointerEnd);
		this.menu?.addEventListener('beforetoggle', this.onMenuBeforeToggle);
		this.pinButton?.addEventListener('click', this.onPinClick);
	}

	protected onDisconnected(): void {
		this.headerRow?.removeEventListener('click', this.onHeaderClick);
		this.headerRow?.removeEventListener('pointerdown', this.onPointerDown);
		this.headerRow?.removeEventListener('pointermove', this.onPointerMove);
		this.headerRow?.removeEventListener('pointerup', this.onPointerEnd);
		this.headerRow?.removeEventListener('pointercancel', this.onPointerEnd);
		this.headerRow?.removeEventListener('lostpointercapture', this.onPointerEnd);
		this.menu?.removeEventListener('beforetoggle', this.onMenuBeforeToggle);
		this.pinButton?.removeEventListener('click', this.onPinClick);
		// Removal hides an open popover without a toggle event, and releases
		// pointer capture. Clear the state those would have cleared.
		this.endDrag();
		this.menuClosed();
	}

	/** Writes one column's width and the table's total width. */
	private updateWidth(key: string): void {
		const col = this.cols.get(key);
		if (col) {
			col.style.width = `${this.widths.get(key) ?? 0}px`;
		}
		if (this.table) {
			let total = 0;
			for (const width of this.widths.values()) {
				total += width;
			}
			this.table.style.width = `${total}px`;
		}
	}

	private column(key: string | undefined): PrototypeColumn | undefined {
		return this.data?.columns.find((column) => column.key === key);
	}

	// ── Column menu ──────────────────────────────────────────

	/**
	 * Records which header opens the menu. The click listener runs before the
	 * button's popover toggle, which is the click's default action.
	 */
	@bind
	private onHeaderClick(event: MouseEvent): void {
		const trigger = event.target instanceof Element ? event.target.closest('button[aria-haspopup]') : null;
		const column = trigger instanceof HTMLButtonElement ? this.column(trigger.dataset.key) : undefined;
		if (trigger instanceof HTMLButtonElement && column && !this.menu?.matches(':popover-open')) {
			this.anchor = { column, trigger };
		}
	}

	@bind
	private onMenuBeforeToggle(event: ToggleEvent): void {
		if (event.newState === 'open') {
			if (!this.anchor) {
				event.preventDefault();
				return;
			}
			this.menuOpening(this.anchor);
		} else {
			// An outside click or the trigger closes the menu. Focus goes back to
			// the trigger only when it is inside the menu, so a control the user
			// clicked outside keeps the focus it took. Escape is handled in
			// onDocumentKeyDown(), wherever focus is.
			const focused = this.contentRoot.activeElement;
			if (focused && this.menu?.contains(focused)) {
				this.anchor?.trigger.focus({ preventScroll: true });
			}
			this.menuClosed();
		}
	}

	private menuOpening({ column, trigger }: Anchor): void {
		if (this.menuTitle) {
			this.menuTitle.textContent = column.label;
		}
		this.updatePin();
		trigger.setAttribute('aria-expanded', 'true');
		this.updateSelectedColumn(column.key);
		if (this.menu) {
			this.menu.dataset.placement = 'pending';
		}
		this.placement = '';
		cancelAnimationFrame(this.placementFrame);
		this.trackPlacement();
		// Focus can leave the open menu, for example to scroll a container by
		// keyboard, so Escape is heard on the document while the menu is open.
		document.addEventListener('keydown', this.onDocumentKeyDown, true);
	}

	/** Clears the open state. Safe to call when the menu is already closed. */
	private menuClosed(): void {
		document.removeEventListener('keydown', this.onDocumentKeyDown, true);
		cancelAnimationFrame(this.placementFrame);
		this.placementFrame = 0;
		this.anchor?.trigger.setAttribute('aria-expanded', 'false');
		this.updateSelectedColumn(null);
		this.anchor = null;
	}

	/**
	 * Escape closes the open menu and returns focus to its trigger, wherever
	 * focus is on the page. The key is cancelled, so the browser's own close
	 * request does not also close the next layer, such as a host's dialog.
	 */
	@bind
	private onDocumentKeyDown(event: KeyboardEvent): void {
		const { menu, anchor } = this;
		if (event.key !== 'Escape' || !menu?.matches(':popover-open') || !anchor) {
			return;
		}
		event.preventDefault();
		menu.hidePopover();
		anchor.trigger.focus({ preventScroll: true });
	}

	/**
	 * Places the menu before every frame while it is open, so it follows its
	 * trigger through any scrolling, resizing or layout change, wherever the
	 * scrolling element is.
	 */
	private trackPlacement(): void {
		this.placementFrame = requestAnimationFrame(() => {
			this.trackPlacement();
			this.placeMenu();
		});
	}

	private placeMenu(): void {
		const { menu, anchor } = this;
		if (!menu || !anchor) {
			return;
		}
		if (!menu.matches(':popover-open')) {
			// Closed without a toggle event. Stop following and clear the state.
			this.menuClosed();
			return;
		}
		const root = document.documentElement;
		const viewport = { width: root.clientWidth, height: root.clientHeight };
		// The menu never grows past the viewport less both margins, and scrolls
		// inside when its content is taller. The limits are written before the
		// menu is measured, so placement sees the limited size.
		const { margin } = columnMenuPlacement;
		setStyle(menu, 'max-width', `${Math.max(0, viewport.width - 2 * margin)}px`);
		setStyle(menu, 'max-height', `${Math.max(0, viewport.height - 2 * margin)}px`);
		// offsetWidth and offsetHeight ignore the entrance animation's scale.
		const { top, left, side } = placeOverlay(
			anchor.trigger.getBoundingClientRect(),
			{ width: menu.offsetWidth, height: menu.offsetHeight },
			viewport,
			columnMenuPlacement,
		);
		const placement = `${top} ${left} ${side}`;
		if (placement !== this.placement) {
			this.placement = placement;
			menu.style.top = `${top}px`;
			menu.style.left = `${left}px`;
			menu.dataset.side = side;
		}
		if (menu.dataset.placement === 'pending') {
			delete menu.dataset.placement;
			this.pinButton?.focus();
		}
	}

	@bind
	private onPinClick(): void {
		const key = this.anchor?.column.key;
		if (key === undefined) {
			return;
		}
		if (!this.pinned.delete(key)) {
			this.pinned.add(key);
		}
		this.updatePin();
	}

	private updatePin(): void {
		const pinned = this.anchor !== null && this.pinned.has(this.anchor.column.key);
		this.pinButton?.setAttribute('aria-pressed', String(pinned));
		if (this.pinLabel) {
			// Upstream changes the text as well as the pressed state.
			this.pinLabel.textContent = pinned ? 'Unpin' : 'Pin';
		}
	}

	/** Marks the header and cells of the column whose menu is open. */
	private updateSelectedColumn(key: string | null): void {
		for (const cell of this.table?.querySelectorAll<HTMLElement>('th[data-key], td[data-key]') ?? []) {
			cell.toggleAttribute('data-selected', cell.dataset.key === key);
		}
	}

	// ── Column resize ────────────────────────────────────────

	/**
	 * Starts a drag on a resize handle. The handle captures the pointer, so
	 * every later event of the gesture reaches the header row's listeners, and
	 * nothing is added to the window or the document.
	 */
	@bind
	private onPointerDown(event: PointerEvent): void {
		const handle = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('.resize-handle') : null;
		const column = this.column(handle?.dataset.key);
		if (!handle || !column || event.button !== 0 || this.drag) {
			return;
		}
		// No text selection and no focus change, as upstream.
		event.preventDefault();
		if (this.menu?.matches(':popover-open')) {
			this.menu.hidePopover();
		}
		handle.setPointerCapture(event.pointerId);
		this.drag = {
			pointerId: event.pointerId,
			column,
			handle,
			startX: event.clientX,
			startWidth: this.widths.get(column.key) ?? column.width,
		};
		this.shell?.toggleAttribute('data-resizing', true);
		handle.toggleAttribute('data-active', true);
	}

	@bind
	private onPointerMove(event: PointerEvent): void {
		const { drag } = this;
		if (!drag || event.pointerId !== drag.pointerId) {
			return;
		}
		const width = Math.max(drag.column.minWidth, drag.startWidth + event.clientX - drag.startX);
		this.widths.set(drag.column.key, width);
		this.updateWidth(drag.column.key);
	}

	/**
	 * Release, cancel and lost capture all end the drag and keep the width it
	 * reached, as upstream's pointerup and pointercancel do.
	 */
	@bind
	private onPointerEnd(event: PointerEvent): void {
		if (this.drag && event.pointerId === this.drag.pointerId) {
			this.endDrag();
		}
	}

	/** Ends the drag in progress, if any. */
	private endDrag(): void {
		const { drag } = this;
		if (!drag) {
			return;
		}
		this.drag = null;
		if (drag.handle.hasPointerCapture(drag.pointerId)) {
			drag.handle.releasePointerCapture(drag.pointerId);
		}
		drag.handle.removeAttribute('data-active');
		this.shell?.removeAttribute('data-resizing');
	}
}

/**
 * One header cell. A column with a menu gets a trigger button whose popover
 * target is the menu. A resizable column gets a handle on its right edge.
 */
function createHeader(column: PrototypeColumn, menu: HTMLElement): HTMLTableCellElement {
	const th = document.createElement('th');
	th.scope = 'col';
	th.dataset.key = column.key;
	const label = document.createElement('span');
	label.className = 'header-label';
	label.textContent = column.label;
	let content: HTMLElement;
	if (column.menu) {
		const trigger = document.createElement('button');
		trigger.type = 'button';
		trigger.dataset.key = column.key;
		trigger.setAttribute('aria-haspopup', 'dialog');
		trigger.setAttribute('aria-expanded', 'false');
		trigger.popoverTargetElement = menu;
		content = trigger;
	} else {
		content = document.createElement('div');
	}
	content.className = 'header-content';
	content.append(label);
	th.append(content);
	if (column.resizable) {
		const handle = document.createElement('span');
		handle.className = 'resize-handle';
		handle.dataset.key = column.key;
		handle.setAttribute('role', 'separator');
		handle.setAttribute('aria-orientation', 'vertical');
		handle.setAttribute('aria-label', `Resize ${column.label} column`);
		th.append(handle);
	}
	return th;
}

/** Writes an inline style only when it differs. */
function setStyle(element: HTMLElement, property: string, value: string): void {
	if (element.style.getPropertyValue(property) !== value) {
		element.style.setProperty(property, value);
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-records-table-prototype': BuiRecordsTablePrototype;
	}
}
