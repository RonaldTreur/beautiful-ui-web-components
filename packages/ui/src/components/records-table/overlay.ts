// What the panel and the two menus of <bui-records-table> share: a popover in
// the top layer that follows its anchor, closes with Escape from anywhere on
// the page and gives focus back to its button (decision 0008).

import { type Box, type PlacementOptions, placeOverlay } from '../../internal/placement.js';

/** Where an overlay lies from left to right, without the scale of its entrance. */
export type Span = Pick<Box, 'left' | 'width'>;

export interface OverlayHooks {
	/** The overlay is about to close. What is open inside it closes first, while focus is still there: Chromium drops focus otherwise. */
	closing?(): void;
	/** The overlay closed, and focus that was in it is back on its button. */
	closed?(): void;
	/** Runs before every frame while the overlay is open, after it is placed. */
	placed?(span: Span): void;
	/** Escape was pressed. Returns whether something inside the overlay used it. */
	escape?(): boolean;
}

export class Overlay {
	/** The button that opened the overlay, while it is open, and what it is placed at. */
	private open: { readonly button: HTMLElement; readonly anchor: HTMLElement } | null = null;

	private frame = 0;

	/** `node` is an `auto` popover, so the browser closes it for a press outside and when another one opens. */
	constructor(private readonly node: HTMLElement, private readonly placement: PlacementOptions, private readonly hooks: OverlayHooks = {}) {}

	connect(): void {
		this.node.addEventListener('beforetoggle', this.onBeforeToggle);
	}

	/** Closes the overlay and leaves nothing running or listening. */
	disconnect(): void {
		this.close();
		this.node.removeEventListener('beforetoggle', this.onBeforeToggle);
	}

	get isOpen(): boolean {
		return this.open !== null;
	}

	/** Opens at `anchor` for `button`, its invoker. The caller moves focus into it. */
	show(button: HTMLElement, anchor: HTMLElement): void {
		this.close();
		this.open = { button, anchor };
		this.node.showPopover();
		button.setAttribute('aria-expanded', 'true');
		this.follow();
		// Focus can leave the open overlay, so Escape is heard wherever it is.
		document.addEventListener('keydown', this.onDocumentKeyDown, true);
	}

	/** Closes the overlay. Focus moves from it to its button. */
	close(): void {
		if (this.open) {
			this.node.hidePopover();
		}
		// Removing the element closes the popover without an event.
		this.closed();
	}

	/** Closes the overlay and moves focus to its button, wherever it was. */
	dismiss(): void {
		const button = this.open?.button;
		this.close();
		button?.focus({ preventScroll: true });
	}

	/** Hears the browser close the overlay, for a press outside or another popover. */
	private readonly onBeforeToggle = ({ target, newState }: ToggleEvent): void => {
		if (target === this.node && newState === 'closed') {
			this.closed();
		}
	};

	/** Clears the open state, once. */
	private closed(): void {
		const { open, node } = this;
		if (!open) {
			return;
		}
		this.open = null;
		cancelAnimationFrame(this.frame);
		document.removeEventListener('keydown', this.onDocumentKeyDown, true);
		this.hooks.closing?.();
		if (node.matches(':focus-within')) {
			open.button.focus({ preventScroll: true });
		}
		open.button.setAttribute('aria-expanded', 'false');
		this.hooks.closed?.();
	}

	/**
	 * Escape closes the overlay, unless something inside it used the key. Used
	 * up, so that a dialog around the element stays open. While text is composed
	 * the key is the editor's.
	 */
	private readonly onDocumentKeyDown = (event: KeyboardEvent): void => {
		if (event.key !== 'Escape' || event.isComposing) {
			return;
		}
		event.preventDefault();
		if (!this.hooks.escape?.()) {
			this.dismiss();
		}
	};

	/** Places the overlay now and before every frame while it is open, so that it follows its anchor through any scrolling or layout change. */
	private follow(): void {
		this.place();
		this.frame = requestAnimationFrame(() => this.follow());
	}

	private place(): void {
		const { node, open, placement } = this;
		if (!open) {
			return;
		}
		const { clientWidth: width, clientHeight: height } = document.documentElement;
		// The overlay never grows past the viewport less both margins, and scrolls inside when it is taller.
		node.style.maxWidth = `${Math.max(0, width - 2 * placement.margin)}px`;
		node.style.maxHeight = `${Math.max(0, height - 2 * placement.margin)}px`;
		// offsetWidth and offsetHeight ignore the entrance's scale.
		const size = { width: node.offsetWidth, height: node.offsetHeight };
		const { top, left, side } = placeOverlay(open.anchor.getBoundingClientRect(), size, { width, height }, placement);
		node.style.top = `${top}px`;
		node.style.left = `${left}px`;
		node.dataset.side = side;
		this.hooks.placed?.({ left, width: size.width });
	}
}

/**
 * Runs `focus`, which moves focus to a row of the overlay `node` as it opens.
 * The highlight measures that row, so this happens at full size, before the
 * entrance scales it, and the highlight starts there.
 */
export function focusAtFullSize(node: HTMLElement, highlight: HTMLElement, focus: () => void): void {
	const entrances = node.getAnimations();
	entrances.forEach((entrance) => entrance.cancel());
	focus();
	highlight.getAnimations().forEach((glide) => glide.finish());
	entrances.forEach((entrance) => entrance.play());
}
