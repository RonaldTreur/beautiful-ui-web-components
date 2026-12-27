// Nodes for a list whose entries are matched by index. ToolChips, CodeBlock
// and TaskRows share it.

/**
 * Gives `parent` exactly `count` children, keeping those it has in their
 * place: it adds new ones at the end and removes only those past the end.
 */
export function resizeChildren(parent: HTMLElement, count: number, create: () => HTMLElement): HTMLElement[] {
	while (parent.children.length > count) {
		parent.lastElementChild?.remove();
	}
	while (parent.children.length < count) {
		parent.append(create());
	}
	return [...parent.children] as HTMLElement[];
}
