// A prototype of RecordsTable's two riskiest interactions inside a shadow
// root: one column menu and one draggable column edge, in a scrolling region.
// Not shipped and not on the supported list. Decision 0005 records what it
// settles. The full port is a later issue.
//
// Ported from Beautiful UI at d89776f, components/primitives/RecordsTable.tsx
// and the records rules in app/globals.css. MIT, see THIRD_PARTY_NOTICES.md.

import { BaseComponentElement, bind, bindTemplateElement, customElement } from '../../../../packages/ui/src/base/base-component.js';
import { type PrototypeColumn, type PrototypeData, parsePrototypeData } from './data.js';
import { columnMenuPlacement, placeOverlay } from './placement.js';
import { type HeaderParts, type RowParts, canKeep, createHeader, placeInOrder, setText, updateHeader } from './table-dom.js';
import template from './bui-records-table-prototype.html?raw';
import style from './bui-records-table-prototype.css?inline';

export type { PrototypeColumn, PrototypeData, PrototypeRow } from './data.js';

interface Drag {
	readonly pointerId: number;
	readonly column: PrototypeColumn;
	readonly handle: HTMLElement;
	/** The pointer position and column width the width is measured from. */
	readonly startX: number;
	readonly startWidth: number;
	/** The pointer's latest position. */
	readonly lastX: number;
}

interface Anchor {
	readonly column: PrototypeColumn;
	readonly trigger: HTMLButtonElement;
}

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

	private data: PrototypeData | null = null;
	/** Whether the table shows `data`. */
	private dataShown = false;
	/** Counts calls of setData(), so a pass can tell it has been superseded. */
	private dataVersion = 0;
	/** True while showData() runs. A nested call leaves the work to it. */
	private reconciling = false;
	/** Header nodes by column key, and row nodes by row id. */
	private readonly headers = new Map<string, HeaderParts>();
	private readonly rows = new Map<string, RowParts>();
	private widths = new Map<string, number>();
	private readonly pinned = new Set<string>();
	private anchor: Anchor | null = null;
	private drag: Drag | null = null;
	private placementFrame = 0;
	private placement = '';

	constructor() {
		super(template, style);
	}

	/**
	 * Supplies the columns and rows. Works before or after connection, and as
	 * often as the host likes. Columns are matched by `key` and rows by `id`:
	 * a surviving column or row keeps its nodes, so a focused trigger keeps
	 * focus, an open menu stays open and a drag continues. A surviving column
	 * keeps the width it has, at least its new `minWidth`. `width` is the
	 * starting width of a new column. A menu or drag whose column is gone, or
	 * no longer has a menu or an edge, ends.
	 *
	 * Closing the menu or removing a focused trigger moves focus, so a host's
	 * focus listener can call setData() again during a call. The running call
	 * then starts over with the later data, which wins.
	 */
	setData(data: PrototypeData): void {
		this.data = parsePrototypeData(data);
		this.dataVersion += 1;
		this.dataShown = false;
		if (this.shell) {
			this.showData();
		}
	}

	protected render(): void {
		if (!this.dataShown) {
			this.showData();
		}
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
		// A move that keeps the popover open can still call this, where the
		// browser does not call connectedMoveCallback(). Close it, so the menu
		// never stays open without its state.
		if (this.isConnected && this.menu?.matches(':popover-open')) {
			this.menu.hidePopover();
		}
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

	/**
	 * A state-preserving move (`moveBefore()`) keeps the open menu, its
	 * placement loop and any drag, so there is nothing to do. Defining this
	 * stops the browser from calling the disconnect and connect callbacks.
	 */
	connectedMoveCallback(): void {
		// Intentionally empty.
	}

	/**
	 * Shows `data`. The only owner of reconciliation: a call made while it runs
	 * returns at once, and the running pass repeats until it has shown the
	 * latest data.
	 */
	private showData(): void {
		if (this.reconciling) {
			return;
		}
		this.reconciling = true;
		try {
			let version: number;
			do {
				version = this.dataVersion;
				this.reconcile(version);
			} while (version !== this.dataVersion);
		} finally {
			this.reconciling = false;
		}
	}

	private reconcile(version: number): void {
		const { data, scrollRegion, colgroup, headerRow, body, menu } = this;
		if (!data || !scrollRegion || !colgroup || !headerRow || !body || !menu) {
			return;
		}
		this.endStaleGestures();
		if (version !== this.dataVersion) {
			// Closing the menu moved focus, and a listener supplied newer data.
			return;
		}
		if (scrollRegion.getAttribute('aria-label') !== data.label) {
			scrollRegion.setAttribute('aria-label', data.label);
		}
		this.showColumns(data, colgroup, headerRow, menu);
		if (version !== this.dataVersion) {
			// Removing a focused trigger fired focusout, and a listener supplied
			// newer data. Keep the widths and pins for the pass that shows it.
			return;
		}
		this.showRows(data, body);

		const widths = new Map<string, number>();
		for (const column of data.columns) {
			widths.set(column.key, Math.max(column.minWidth, this.widths.get(column.key) ?? column.width));
		}
		const { drag } = this;
		const dragged = drag ? widths.get(drag.column.key) : undefined;
		if (drag && dragged !== undefined && dragged !== this.widths.get(drag.column.key)) {
			// The update changed the dragged width, for example to meet a new
			// minimum. Measure from here on, so the next move follows the pointer.
			this.drag = { ...drag, startX: drag.lastX, startWidth: dragged };
		}
		this.widths = widths;
		for (const column of data.columns) {
			this.updateWidth(column.key);
		}
		for (const key of this.pinned) {
			if (!widths.has(key)) {
				this.pinned.delete(key);
			}
		}
		if (this.anchor) {
			if (this.menuTitle) {
				setText(this.menuTitle, this.anchor.column.label);
			}
			this.updatePin();
		}
		this.updateSelectedColumn(this.anchor?.column.key ?? null);
		this.dataShown = true;
	}

	/**
	 * Before nodes change: ends a drag and closes the menu whose column is gone
	 * or lost its edge or menu, and points the survivors at the new columns.
	 */
	private endStaleGestures(): void {
		if (this.drag) {
			const column = this.column(this.drag.column.key);
			if (column?.resizable) {
				this.drag = { ...this.drag, column };
			} else {
				this.endDrag();
			}
		}
		if (this.anchor) {
			const column = this.column(this.anchor.column.key);
			if (column?.menu) {
				this.anchor = { ...this.anchor, column };
			} else if (this.menu?.matches(':popover-open')) {
				this.menu.hidePopover();
			} else {
				this.menuClosed();
			}
		}
	}

	private showColumns(data: PrototypeData, colgroup: HTMLElement, headerRow: HTMLElement, menu: HTMLElement): void {
		const keys = new Set(data.columns.map((column) => column.key));
		for (const [key, parts] of this.headers) {
			if (!keys.has(key)) {
				parts.col.remove();
				parts.th.remove();
				this.headers.delete(key);
			}
		}
		const ordered = data.columns.map((column) => {
			const parts = this.headers.get(column.key) ?? createHeader(column.key);
			this.headers.set(column.key, parts);
			updateHeader(parts, column, menu);
			return parts;
		});
		placeInOrder(colgroup, ordered.map((parts) => parts.col));
		const cells = ordered.map((parts) => parts.th);
		placeInOrder(headerRow, cells, this.activeHeaderCells(headerRow, cells));
	}

	private showRows(data: PrototypeData, body: HTMLElement): void {
		const ids = new Set(data.rows.map((row) => row.id));
		for (const [id, parts] of this.rows) {
			if (!ids.has(id)) {
				parts.tr.remove();
				this.rows.delete(id);
			}
		}
		const keys = new Set(data.columns.map((column) => column.key));
		const ordered = data.rows.map((row) => {
			const parts = this.rows.get(row.id) ?? { tr: document.createElement('tr'), cells: new Map() };
			this.rows.set(row.id, parts);
			for (const [key, td] of parts.cells) {
				if (!keys.has(key)) {
					td.remove();
					parts.cells.delete(key);
				}
			}
			placeInOrder(parts.tr, data.columns.map((column) => {
				let td = parts.cells.get(column.key);
				if (!td) {
					td = document.createElement('td');
					td.dataset.key = column.key;
					parts.cells.set(column.key, td);
				}
				setText(td, row.cells[column.key] ?? '');
				return td;
			}));
			return parts.tr;
		});
		placeInOrder(body, ordered);
	}

	/**
	 * The header cells that must not move: the one holding focus and the one
	 * whose handle has the pointer. If the new order cannot keep both in place,
	 * the drag ends first, because moving its handle would drop the capture
	 * without an event that reaches the table.
	 */
	private activeHeaderCells(headerRow: HTMLElement, cells: readonly HTMLElement[]): Set<HTMLElement> {
		const focused = this.contentRoot.activeElement?.closest('th');
		const dragged = this.drag?.handle.closest('th');
		const keep = new Set<HTMLElement>();
		if (focused && focused.parentNode === headerRow) {
			keep.add(focused);
		}
		if (dragged && dragged.parentNode === headerRow) {
			if (canKeep(headerRow, cells, new Set([...keep, dragged]))) {
				keep.add(dragged);
			} else {
				this.endDrag();
			}
		}
		return keep;
	}

	/** Writes one column's width and the table's total width. */
	private updateWidth(key: string): void {
		const col = this.headers.get(key)?.col;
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
			// Escape, an outside click or the trigger closes the menu. Focus goes
			// back to the trigger only when it is inside the menu, so a control
			// the user clicked outside keeps the focus it took.
			const focused = this.contentRoot.activeElement;
			if (focused && this.menu?.contains(focused)) {
				this.anchor?.trigger.focus({ preventScroll: true });
			}
			this.menuClosed();
		}
	}

	private menuOpening({ column, trigger }: Anchor): void {
		if (this.menuTitle) {
			setText(this.menuTitle, column.label);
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
	}

	/** Clears the open state. Safe to call when the menu is already closed. */
	private menuClosed(): void {
		cancelAnimationFrame(this.placementFrame);
		this.placementFrame = 0;
		this.anchor?.trigger.setAttribute('aria-expanded', 'false');
		this.updateSelectedColumn(null);
		this.anchor = null;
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
			// Closed without a toggle event, for example by a move the browser
			// did not preserve it through. Stop following and clear the state.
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
		const label = this.pinButton?.querySelector('.menu-row-label');
		if (label) {
			// Upstream changes the text as well as the pressed state.
			setText(label, pinned ? 'Unpin' : 'Pin');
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
		const key = handle?.dataset.key;
		if (!handle || !this.column(key) || event.button !== 0 || this.drag) {
			return;
		}
		// No text selection and no focus change, as upstream.
		event.preventDefault();
		if (this.menu?.matches(':popover-open')) {
			// Closing can move focus to the trigger, and a host's focus listener
			// can remove the table or replace its data. Check again afterwards.
			this.menu.hidePopover();
		}
		const column = this.column(key);
		if (!this.isConnected || !handle.isConnected || this.headers.get(key ?? '')?.handle !== handle || !column?.resizable || this.drag) {
			return;
		}
		handle.setPointerCapture(event.pointerId);
		this.drag = {
			pointerId: event.pointerId,
			column,
			handle,
			startX: event.clientX,
			startWidth: this.widths.get(column.key) ?? column.width,
			lastX: event.clientX,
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
		if ((event.buttons & 1) === 0) {
			// No button down, but no release reached the table. Firefox reports a
			// pointer leaving the viewport with the button held as such a move,
			// placed outside the viewport: ignore it, the drag may come back.
			// Firefox also sends no release for a button let go outside the
			// viewport, only such a move inside it on return: that one ends the
			// drag at the width the last move with the button held gave it.
			if (insideViewport(event)) {
				this.endDrag();
			}
			return;
		}
		this.drag = { ...drag, lastX: event.clientX };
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

/** Whether a pointer event lies inside the window's viewport. */
function insideViewport({ clientX, clientY }: PointerEvent): boolean {
	return clientX >= 0 && clientY >= 0 && clientX < window.innerWidth && clientY < window.innerHeight;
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
