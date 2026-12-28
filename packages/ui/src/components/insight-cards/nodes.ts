// Access to the nodes of the element's own markup.

import { isBlank, setText } from '../../internal/text.js';

/** The first node in `scope` that matches `selector`, which the markup always has. */
export function find<Found extends Element = HTMLElement>(scope: ParentNode, selector: string): Found {
	const found = scope.querySelector<Found>(selector);
	if (!found) {
		throw new Error(`<bui-insight-cards> is missing "${selector}" in its template.`);
	}
	return found;
}

/** Makes copies of the templates in the element's markup. */
export type Stamp = <Node extends Element = HTMLElement>(name: string) => Node;

/** A stamp for the templates in `root`. A copy is the first element of its template, or what an SVG there is wrapped around. */
export function createStamp(root: ParentNode): Stamp {
	return <Node extends Element>(name: string) => {
		const { content } = find<HTMLTemplateElement>(root, `template.${name}`);
		const first = find<Element>(content, '*');
		return document.importNode(first.localName === 'svg' ? find<Element>(first, '*') : first, true) as Node;
	};
}

/** Writes an optional text, and hides its node when it shows nothing. */
export function setOptionalText(node: HTMLElement, text = ''): void {
	setText(node, text);
	node.hidden = isBlank(text);
}

/** Sets an attribute only when it differs, so an update that changes nothing touches nothing. */
export function setAttribute(node: Element, name: string, value: string): void {
	if (node.getAttribute(name) !== value) {
		node.setAttribute(name, value);
	}
}
