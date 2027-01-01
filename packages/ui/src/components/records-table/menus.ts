// The two menus of the last header cell of <bui-records-table>: the types a
// new column can have, and what can be done with the whole table.

import { GlideHighlight } from '../../internal/glide-highlight.js';
import { orderChildren } from '../../internal/keyed-list.js';
import type { PlacementOptions } from '../../internal/placement.js';
import { setText } from '../../internal/text.js';
import type { RecordsTableColumnType } from './config.js';
import type { RecordsTableLabels } from './labels.js';
import { Overlay, focusAtFullSize } from './overlay.js';
import { type Templates, part, setAttribute } from './views.js';

/** What the menus ask of the element. */
export interface MenusOwner {
	addColumn(type: string): void;
	compactColumns(): void;
	resetWidths(): void;
	clearSelection(): void;
}

/** Upstream's numbers: 6px below the button, the menu of types 16px from the viewport's edge and the table's 8px. */
const placements = {
	types: { gap: 6, margin: 16 },
	table: { gap: 6, margin: 8, align: 'end' },
} as const satisfies Record<string, PlacementOptions>;

/** One menu with its button: a dialog with a heading and rows to press. */
class Menu {
	readonly list: HTMLElement;
	readonly highlight: HTMLElement;
	private readonly heading: HTMLElement;
	private readonly glide: GlideHighlight;
	private readonly overlay: Overlay;

	constructor(readonly node: HTMLElement, readonly button: HTMLButtonElement, placement: PlacementOptions, private readonly onPick: (row: Element) => void) {
		this.heading = part(node, '.menu-heading');
		this.list = part(node, '.menu-rows');
		this.highlight = part(node, '.highlight');
		this.glide = new GlideHighlight(this.list, this.highlight, '.menu-row');
		this.overlay = new Overlay(node, placement, { closed: () => this.glide.reset() });
		// As the menu's invoker, a press on it does not count as one outside the menu.
		button.popoverTargetElement = node;
	}

	connect(): void {
		this.glide.connect();
		this.overlay.connect();
		this.button.addEventListener('click', this.onButtonClick);
		this.node.addEventListener('click', this.onClick);
		this.node.addEventListener('keydown', this.onKeyDown);
	}

	disconnect(): void {
		this.overlay.disconnect();
		this.glide.disconnect();
		this.button.removeEventListener('click', this.onButtonClick);
		this.node.removeEventListener('click', this.onClick);
		this.node.removeEventListener('keydown', this.onKeyDown);
	}

	/** Opens the menu and moves focus to its first row. */
	open(): void {
		this.overlay.show(this.button, this.button);
		focusAtFullSize(this.node, this.highlight, () => this.focusFirst());
	}

	/** Closes the menu. Focus moves from it to its button. */
	close(): void {
		this.overlay.close();
	}

	setHeading(text: string): void {
		setText(this.heading, text);
		setAttribute(this.button, 'aria-label', text);
	}

	/** Runs `change`, which may take rows away. When the one with focus goes, focus moves to the first. */
	updateRows(change: () => void): void {
		const hadFocus = this.focused() !== null;
		change();
		if (hadFocus && !this.rows().some((row) => row === this.focused())) {
			this.focusFirst();
		}
	}

	/** What has focus in the menu. */
	focused(): Element | null {
		return this.node.querySelector(':focus');
	}

	private rows(): HTMLElement[] {
		return [...this.list.querySelectorAll<HTMLElement>('.menu-row:not([hidden])')];
	}

	private focusFirst(): void {
		this.rows().at(0)?.focus({ preventScroll: true });
	}

	private readonly onButtonClick = (event: MouseEvent): void => {
		// The browser would only toggle the popover.
		event.preventDefault();
		if (this.overlay.isOpen) {
			this.close();
		} else {
			this.open();
		}
	};

	private readonly onClick = ({ target }: MouseEvent): void => {
		const row = target instanceof Element ? target.closest('.menu-row') : null;
		if (row) {
			this.overlay.dismiss();
			this.onPick(row);
		}
	};

	private readonly onKeyDown = (event: KeyboardEvent): void => {
		if (event.key === 'Enter' && event.repeat) {
			// The Enter that opened the menu is still held.
			event.preventDefault();
		} else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			const rows = this.rows();
			const from = rows.findIndex((row) => row === this.focused());
			rows[(from + (event.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length]?.focus();
		}
	};
}

export class Menus {
	private readonly types: Menu;
	private readonly table: Menu;

	/** The rows of the menu of types, by key. */
	private readonly typeRows = new Map<string, HTMLElement>();

	private readonly rows: Readonly<Record<'add' | 'compact' | 'reset' | 'clear', HTMLElement>>;

	constructor(root: ParentNode, private readonly templates: Templates, private readonly owner: MenusOwner) {
		this.types = new Menu(part(root, '.types-menu'), part(root, '.new-column'), placements.types, (row) => this.pickType(row));
		this.table = new Menu(part(root, '.table-menu'), part(root, '.table-options'), placements.table, (row) => this.pickOption(row));
		const { list } = this.table;
		this.rows = { add: part(list, '.add'), compact: part(list, '.compact'), reset: part(list, '.reset'), clear: part(list, '.clear') };
	}

	connect(): void {
		this.types.connect();
		this.table.connect();
	}

	/** Closes the menus and leaves nothing running or listening. */
	disconnect(): void {
		this.types.disconnect();
		this.table.disconnect();
	}

	close(): void {
		this.types.close();
		this.table.close();
	}

	/** Shows the types and the labels. A type that stays keeps its row, and focus. */
	update(types: readonly RecordsTableColumnType[], labels: Readonly<RecordsTableLabels>): void {
		this.types.setHeading(labels.newColumn);
		this.table.setHeading(labels.tableOptions);
		for (const [name, label] of [['add', labels.addColumn], ['compact', labels.compactColumns], ['reset', labels.resetWidths], ['clear', labels.clearSelection]] as const) {
			setText(part(this.rows[name], '.menu-label'), label);
		}
		if (types.length === 0) {
			this.types.close();
		}
		// With its button hidden, focus that was on it or in its menu goes to the region.
		this.types.button.hidden = types.length === 0;
		this.table.updateRows(() => {
			this.rows.add.hidden = types.length === 0;
		});
		this.types.updateRows(() => this.showTypes(types));
	}

	private showTypes(types: readonly RecordsTableColumnType[]): void {
		const keys = new Set(types.map(({ key }) => key));
		for (const [key, row] of this.typeRows) {
			if (!keys.has(key)) {
				row.remove();
				this.typeRows.delete(key);
			}
		}
		const rows = types.map(({ key, label, icon }) => {
			const row = this.typeRows.get(key) ?? this.templates.copy('menu-row');
			this.typeRows.set(key, row);
			setText(part(row, '.menu-label'), label);
			this.templates.showIcon(part(row, '.menu-icon'), icon);
			return row;
		});
		orderChildren(this.types.list, rows, this.types.highlight, this.types.focused());
	}

	private pickType(row: Element): void {
		for (const [key, node] of this.typeRows) {
			if (node === row) {
				this.owner.addColumn(key);
				return;
			}
		}
	}

	private pickOption(row: Element): void {
		const { add, compact, reset, clear } = this.rows;
		if (row === add) {
			this.types.open();
		} else if (row === compact) {
			this.owner.compactColumns();
		} else if (row === reset) {
			this.owner.resetWidths();
		} else if (row === clear) {
			this.owner.clearSelection();
		}
	}
}
