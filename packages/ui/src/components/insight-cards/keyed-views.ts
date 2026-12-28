// Lists whose entries are matched by key: pages, series, metrics, segments and
// what a chart draws for each of its lines.

import { orderChildren } from '../../internal/keyed-list.js';

/** Called with a node before it is removed or hidden, so that focus inside it can move first. */
export type Release = (node: Element) => void;

/**
 * Gives `list` one node per item, in order, right after `start`. An item whose
 * key is in `views` keeps its view, and its node stays in the document. Each
 * view is updated with its item.
 */
export function updateKeyedViews<View extends { readonly node: Element }, Item extends { readonly key: string }>(
	{ list, views, items, create, update, release, start = null }: {
		list: Element;
		views: Map<string, View>;
		items: readonly Item[];
		create: () => View;
		update: (view: View, item: Item, index: number) => void;
		release?: Release;
		start?: Element | null;
	}
): void {
	const keys = new Set(items.map(({ key }) => key));
	for (const [key, { node }] of views) {
		if (!keys.has(key)) {
			release?.(node);
			node.remove();
			views.delete(key);
		}
	}
	const nodes = items.map((item, index) => {
		const view = views.get(item.key) ?? create();
		views.set(item.key, view);
		update(view, item, index);
		return view.node;
	});
	const root = list.getRootNode();
	orderChildren(list, nodes, start, root instanceof ShadowRoot ? root.activeElement : null);
}
