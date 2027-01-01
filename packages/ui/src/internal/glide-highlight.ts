// The row highlight of upstream's GlideMenu: one layer that glides to the row
// under the mouse or holding focus. Ported from Beautiful UI at d89776f,
// components/primitives/GlideMenu.tsx. MIT, see THIRD_PARTY_NOTICES.md.
//
// SearchList, ApprovalCard, SidebarNav, FineTuneCard, Flowchart and
// RecordsTable's column panel and menus share it. Each keeps the highlight's CSS in its
// own stylesheet, because its corners and inset differ, and sets the
// transition there: top and height 220ms, opacity 150ms.

/**
 * Moves `highlight` over the row of `menu` that the mouse is over or that
 * holds focus, as upstream's GlideMenu does:
 * - `mouseover` and `focusin` on a row move the highlight there and show it;
 * - `mouseleave` hides it, and so does `focusout` to anywhere outside `menu`;
 * - a row is the first element on the event's path that matches
 *   `rowSelector` and lies inside `menu`. The path, and not the target's
 *   ancestors, so that the mouse over content slotted into a row finds it.
 *
 * The highlight's `top` and `height` are inline styles in pixels, relative to
 * `menu`, which must be its positioned container. `data-visible` shows it.
 * Nothing else moves it, so it stays where it is when rows change under a
 * still pointer, as upstream's does.
 */
export class GlideHighlight {
	private listening = false;

	constructor(
		private readonly menu: HTMLElement,
		private readonly highlight: HTMLElement,
		private readonly rowSelector: string,
	) {}

	/** Starts following the mouse and focus. Calling it again does nothing. */
	connect(): void {
		if (this.listening) {
			return;
		}
		this.listening = true;
		this.menu.addEventListener('mouseover', this.onMove);
		this.menu.addEventListener('focusin', this.onMove);
		this.menu.addEventListener('mouseleave', this.onLeave);
		this.menu.addEventListener('focusout', this.onFocusOut);
	}

	/** Stops following, and hides the highlight and forgets its position. */
	disconnect(): void {
		this.listening = false;
		this.menu.removeEventListener('mouseover', this.onMove);
		this.menu.removeEventListener('focusin', this.onMove);
		this.menu.removeEventListener('mouseleave', this.onLeave);
		this.menu.removeEventListener('focusout', this.onFocusOut);
		this.reset();
	}

	/** Hides the highlight and forgets its position, so it next grows from the top, as a remounted GlideMenu's does. */
	reset(): void {
		this.highlight.removeAttribute('data-visible');
		this.highlight.style.removeProperty('top');
		this.highlight.style.removeProperty('height');
	}

	private readonly onMove = (event: Event): void => {
		const row = event.composedPath().find((node): node is Element => node instanceof Element && node.matches(this.rowSelector));
		if (!row || !this.menu.contains(row)) {
			return;
		}
		const menuBox = this.menu.getBoundingClientRect();
		const rowBox = row.getBoundingClientRect();
		this.highlight.style.top = `${rowBox.top - menuBox.top}px`;
		this.highlight.style.height = `${rowBox.height}px`;
		this.highlight.toggleAttribute('data-visible', true);
	};

	private readonly onLeave = (): void => {
		this.highlight.toggleAttribute('data-visible', false);
	};

	private readonly onFocusOut = (event: FocusEvent): void => {
		const next = event.relatedTarget;
		if (!(next instanceof Node) || !this.menu.contains(next)) {
			this.onLeave();
		}
	};
}
