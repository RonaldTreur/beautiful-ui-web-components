// The nodes of one column's header and one row, and how they are created,
// updated and kept in order. The element reconciles columns by `key` and rows
// by `id` with these, so a node that survives an update is never recreated:
// a focused trigger keeps focus and a handle keeps its pointer capture.

import type { PrototypeColumn } from './data.js';

export interface HeaderParts {
	readonly col: HTMLTableColElement;
	readonly th: HTMLTableCellElement;
	readonly label: HTMLSpanElement;
	/** The menu trigger when the column has a menu, otherwise a plain box. */
	content: HTMLElement;
	handle: HTMLElement | null;
}

export interface RowParts {
	readonly tr: HTMLTableRowElement;
	readonly cells: Map<string, HTMLTableCellElement>;
}

export function createHeader(key: string): HeaderParts {
	const col = document.createElement('col');
	col.dataset.key = key;
	const th = document.createElement('th');
	th.scope = 'col';
	th.dataset.key = key;
	const label = document.createElement('span');
	label.className = 'header-label';
	const content = document.createElement('div');
	content.className = 'header-content';
	content.append(label);
	th.append(content);
	return { col, th, label, content, handle: null };
}

/**
 * Brings a header in line with `column`. Changes only what differs: the label
 * text, the trigger when the column gains or loses its menu, and the handle
 * when it gains or loses its draggable edge.
 */
export function updateHeader(parts: HeaderParts, column: PrototypeColumn, menu: HTMLElement): void {
	setText(parts.label, column.label);

	const hasTrigger = parts.content instanceof HTMLButtonElement;
	if (column.menu !== hasTrigger) {
		const content = column.menu ? createTrigger(column.key, menu) : document.createElement('div');
		content.className = 'header-content';
		content.append(parts.label);
		parts.content.replaceWith(content);
		parts.content = content;
	}

	if (column.resizable && !parts.handle) {
		const handle = document.createElement('span');
		handle.className = 'resize-handle';
		handle.dataset.key = column.key;
		handle.setAttribute('role', 'separator');
		handle.setAttribute('aria-orientation', 'vertical');
		parts.th.append(handle);
		parts.handle = handle;
	} else if (!column.resizable && parts.handle) {
		parts.handle.remove();
		parts.handle = null;
	}
	if (parts.handle && parts.handle.getAttribute('aria-label') !== `Resize ${column.label} column`) {
		parts.handle.setAttribute('aria-label', `Resize ${column.label} column`);
	}
}

function createTrigger(key: string, menu: HTMLElement): HTMLButtonElement {
	const trigger = document.createElement('button');
	trigger.type = 'button';
	trigger.dataset.key = key;
	trigger.setAttribute('aria-haspopup', 'dialog');
	trigger.setAttribute('aria-expanded', 'false');
	trigger.popoverTargetElement = menu;
	return trigger;
}

/** Writes text only when it differs, so an unchanged node is left alone. */
export function setText(node: Node, text: string): void {
	if (node.textContent !== text) {
		node.textContent = text;
	}
}

/**
 * Puts `nodes` into `parent` in this order with the fewest moves, and never
 * moves a node in `keep`. Moving a node detaches it for a moment, which drops
 * the focus inside it and any pointer capture it holds, so the other nodes
 * move around the kept ones instead. Kept nodes must already be in their
 * target order relative to each other: check with `canKeep()`.
 * Nodes not yet in `parent` are inserted. Other children of `parent` must have
 * been removed first.
 */
export function placeInOrder(parent: Node, nodes: readonly Node[], keep: ReadonlySet<Node> = new Set()): void {
	const position = new Map<Node, number>();
	parent.childNodes.forEach((child, index) => position.set(child, index));

	// The nodes that stay where they are: every kept node, and between each
	// pair of kept nodes the longest run of the others already in order there.
	const stationary = new Set<Node>();
	let segment: Node[] = [];
	let floor = -1;
	const settle = (ceiling: number) => {
		const between = segment.filter((node) => {
			const at = position.get(node) ?? -1;
			return at > floor && at < ceiling;
		});
		for (const node of longestInOrder(between, position)) {
			stationary.add(node);
		}
		segment = [];
	};
	for (const node of nodes) {
		const at = position.get(node);
		if (at === undefined) {
			continue;
		}
		if (keep.has(node)) {
			settle(at);
			stationary.add(node);
			floor = at;
		} else {
			segment.push(node);
		}
	}
	settle(Number.POSITIVE_INFINITY);

	// From the end, put each moving node right before its successor.
	let successor: Node | null = null;
	for (let index = nodes.length - 1; index >= 0; index -= 1) {
		const node = nodes[index];
		if (!stationary.has(node) && (node.parentNode !== parent || node.nextSibling !== successor)) {
			parent.insertBefore(node, successor);
		}
		successor = node;
	}
}

/**
 * Whether placing `nodes` in order can keep every node of `keep` in place:
 * true when the kept nodes in `parent` already stand in their target order.
 */
export function canKeep(parent: Node, nodes: readonly Node[], keep: ReadonlySet<Node>): boolean {
	const position = new Map<Node, number>();
	parent.childNodes.forEach((child, index) => position.set(child, index));
	let last = -1;
	for (const node of nodes) {
		const at = position.get(node);
		if (keep.has(node) && at !== undefined) {
			if (at < last) {
				return false;
			}
			last = at;
		}
	}
	return true;
}

/** The longest subsequence of `nodes` whose positions increase. */
function longestInOrder(nodes: readonly Node[], position: ReadonlyMap<Node, number>): Node[] {
	// Patience sorting: tails[k] is the index of the smallest tail of a run of length k + 1.
	const tails: number[] = [];
	const previous: number[] = [];
	nodes.forEach((node, index) => {
		const at = position.get(node) ?? 0;
		let low = 0;
		let high = tails.length;
		while (low < high) {
			const middle = (low + high) >> 1;
			if ((position.get(nodes[tails[middle]]) ?? 0) < at) {
				low = middle + 1;
			} else {
				high = middle;
			}
		}
		previous[index] = low > 0 ? tails[low - 1] : -1;
		tails[low] = index;
	});
	const run: Node[] = [];
	for (let index = tails.at(-1) ?? -1; index >= 0; index = previous[index]) {
		run.unshift(nodes[index]);
	}
	return run;
}
