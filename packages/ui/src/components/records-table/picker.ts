// The picker of a column's panel in <bui-records-table>: a menu in the top
// layer beside the panel, for its type, its tool or its inputs.

import { GlideHighlight } from '../../internal/glide-highlight.js';
import { orderChildren } from '../../internal/keyed-list.js';
import { type Box, placeBeside } from '../../internal/placement.js';
import { setText } from '../../internal/text.js';
import { type Templates, part, setAttribute } from './views.js';

export interface PickerOption {
	/** Identifies the option within its picker. */
	readonly key: string;
	readonly label: string;
	/** The name of a glyph. An option of a picker of several shows a box to check instead. */
	readonly icon: string | null;
	readonly checked: boolean;
}

export interface PickerContent {
	readonly heading: string;
	/** Whether several can be checked. */
	readonly multiple: boolean;
	readonly options: readonly PickerOption[];
}

/** Where the panel lies from left to right, without the scale of its entrance. */
export type Span = Pick<Box, 'left' | 'width'>;

interface OptionView {
	readonly node: HTMLElement;
	readonly icon: HTMLElement;
	readonly label: HTMLElement;
}

/**
 * Upstream's 8px beside the panel (`ml-5` from a row that ends 12px before the
 * panel does), and the panel's own margin.
 */
const placement = { gap: 8, margin: 16 };

export class Picker {
	private readonly heading: HTMLElement;
	private readonly menu: HTMLElement;
	private readonly highlight: HTMLElement;
	private readonly glide: GlideHighlight;
	private readonly views = new Map<string, OptionView>();

	private openedFrom: HTMLElement | null = null;

	/** `node` is a manual popover inside the panel, so that opening it leaves the panel open and a press in it is one inside the panel. */
	constructor(readonly node: HTMLElement, private readonly templates: Templates, private readonly onPick: (key: string) => void) {
		this.heading = part(node, '.picker-heading');
		this.menu = part(node, '.options');
		this.highlight = part(node, '.highlight');
		this.glide = new GlideHighlight(this.menu, this.highlight, '.option');
	}

	connect(): void {
		this.glide.connect();
		this.node.addEventListener('click', this.onClick);
		this.node.addEventListener('keydown', this.onKeyDown);
		this.node.addEventListener('mousedown', this.onMouseDown);
	}

	disconnect(): void {
		this.glide.disconnect();
		this.node.removeEventListener('click', this.onClick);
		this.node.removeEventListener('keydown', this.onKeyDown);
		this.node.removeEventListener('mousedown', this.onMouseDown);
	}

	/** The row of the panel that opened the picker, while it is open. */
	get opener(): HTMLElement | null {
		return this.openedFrom;
	}

	/** Opens for `opener`, beside the panel, and moves focus to the first checked row, or to the first. Without options it stays closed. */
	open(opener: HTMLElement, panel: Span, content: PickerContent): void {
		this.close();
		if (content.options.length === 0) {
			return;
		}
		this.openedFrom = opener;
		opener.setAttribute('aria-expanded', 'true');
		this.node.showPopover();
		this.update(content);
		this.place(panel);
		// The highlight measures the row that takes focus, so that happens at full size, before the entrance scales the picker.
		const entrances = this.node.getAnimations();
		entrances.forEach((entrance) => entrance.cancel());
		this.focusOption(content);
		// It starts on that row, and glides from there.
		this.highlight.getAnimations().forEach((glide) => glide.finish());
		entrances.forEach((entrance) => entrance.play());
	}

	/** Closes the picker. Focus moves from it to its row in the panel first, so it never falls to the page. */
	close(): void {
		const { opener } = this;
		if (!opener) {
			return;
		}
		this.openedFrom = null;
		if (this.hasFocus()) {
			opener.focus({ preventScroll: true });
		}
		opener.setAttribute('aria-expanded', 'false');
		if (this.node.matches(':popover-open')) {
			this.node.hidePopover();
		}
		this.glide.reset();
		// The next picker can have options with the same keys.
		this.views.clear();
		this.menu.replaceChildren(this.highlight);
	}

	/** Shows `content`. An option that stays keeps its node, and focus. */
	update(content: PickerContent): void {
		if (!this.opener) {
			return;
		}
		const { heading, multiple, options } = content;
		const hadFocus = this.hasFocus();
		setText(this.heading, heading);
		setAttribute(this.menu, 'aria-label', heading);
		const keys = new Set(options.map(({ key }) => key));
		for (const [key, { node }] of this.views) {
			if (!keys.has(key)) {
				node.remove();
				this.views.delete(key);
			}
		}
		const nodes = options.map(({ key, label, icon, checked }) => {
			const view = this.views.get(key) ?? this.createOption(key);
			setAttribute(view.node, 'role', multiple ? 'menuitemcheckbox' : 'menuitemradio');
			setAttribute(view.node, 'aria-checked', String(checked));
			setText(view.label, label);
			this.templates.showIcon(view.icon, multiple ? 'check' : icon);
			return view.node;
		});
		orderChildren(this.menu, nodes, this.highlight, this.focused());
		if (hadFocus && !this.hasFocus()) {
			if (options.length > 0) {
				this.focusOption(content);
			} else {
				this.opener.focus({ preventScroll: true });
			}
		}
		if (options.length === 0) {
			this.close();
		}
	}

	/** Places the picker beside the panel, with its top on that of its row there. */
	place(panel: Span): void {
		const { node, opener } = this;
		if (!opener) {
			return;
		}
		const { clientWidth: width, clientHeight: height } = document.documentElement;
		node.style.maxWidth = `${Math.max(0, width - 2 * placement.margin)}px`;
		node.style.maxHeight = `${Math.max(0, height - 2 * placement.margin)}px`;
		const row = (opener.closest('.config-row') ?? opener).getBoundingClientRect();
		const { top, left } = placeBeside({ top: row.top, height: row.height, ...panel }, { width: node.offsetWidth, height: node.offsetHeight }, { width, height }, placement);
		node.style.top = `${top}px`;
		node.style.left = `${left}px`;
	}

	private createOption(key: string): OptionView {
		const node = this.templates.copy('option');
		const view = { node, icon: part(node, '.option-icon'), label: part(node, '.option-label') };
		this.views.set(key, view);
		return view;
	}

	private focusOption({ options }: PickerContent): void {
		const key = (options.find(({ checked }) => checked) ?? options.at(0))?.key;
		this.views.get(key ?? '')?.node.focus();
	}

	/** What has focus in the element's shadow root. */
	private focused(): Element | null {
		const root = this.node.getRootNode();
		return root instanceof ShadowRoot ? root.activeElement : null;
	}

	private hasFocus(): boolean {
		return this.node.contains(this.focused());
	}

	/** Focus stays on its row, also after a press between the rows. */
	private readonly onMouseDown = (event: MouseEvent): void => event.preventDefault();

	private readonly onClick = ({ target }: MouseEvent): void => {
		for (const [key, { node }] of this.views) {
			if (target instanceof Node && node.contains(target)) {
				this.onPick(key);
				return;
			}
		}
	};

	private readonly onKeyDown = (event: KeyboardEvent): void => {
		if (event.key === 'Tab') {
			event.preventDefault();
			this.close();
		} else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			const rows = [...this.menu.querySelectorAll<HTMLElement>('.option')];
			const from = rows.findIndex((row) => row === this.focused());
			rows[(from + (event.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length]?.focus();
		}
	};
}
