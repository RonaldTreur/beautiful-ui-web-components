// DOM order for a list whose entries are matched by a key. SidebarNav's three
// lists, PromptBar's four, RecommendationCard's drawer, DiffTable's rows,
// TaskRows' rows, CredentialSetup's fields, FineTuneCard's fields and options,
// AutomationSentence's parts, suggestions and menu rows, Flowchart's steps,
// connectors, condition rows and options, RecordsTable's columns, rows,
// cells, settings, options and types, and TaskRowsPlan's steps share it: each keeps
// the node of every entry whose key stays, and only moves what is out of
// place.

/**
 * Puts `nodes` in their order among the children of `list`, right after
 * `start`, or first in `list` when `start` is null. A node already in place
 * is not touched. Nodes that are no longer listed must be gone before the
 * call.
 *
 * Moving a node detaches it for a moment, which drops its focus. So the node
 * of `nodes` that holds `pinned`, such as the focused control, is never moved:
 * the others are placed around it.
 */
export function orderChildren(list: Element, nodes: readonly Element[], start: Element | null, pinned: Element | null): void {
	const anchor = pinned === null ? -1 : nodes.findIndex((node) => node.contains(pinned));
	if (anchor < 0) {
		let previous = start;
		for (const node of nodes) {
			const expected = previous ? previous.nextElementSibling : list.firstElementChild;
			if (expected !== node) {
				list.insertBefore(node, expected);
			}
			previous = node;
		}
		return;
	}
	for (let index = anchor + 1; index < nodes.length; index++) {
		if (nodes[index - 1].nextElementSibling !== nodes[index]) {
			nodes[index - 1].after(nodes[index]);
		}
	}
	for (let index = anchor - 1; index >= 0; index--) {
		if (nodes[index + 1].previousElementSibling !== nodes[index]) {
			nodes[index + 1].before(nodes[index]);
		}
	}
}

/**
 * Runs `move`, which may move nodes inside `list`. Moving a node detaches it
 * for a moment, which starts every CSS animation inside it again. Each one
 * goes on from where it stood, so an entrance that ended does not show twice.
 * No element inside may have more than one CSS animation. An ended one is told
 * to end again: Firefox rounds the time it reports, so that may lie before the
 * end.
 */
export function keepAnimationTimes(list: HTMLElement, move: () => void): void {
	const read = (): Array<[target: Element | null, animation: Animation]> => list.getAnimations({ subtree: true })
		.filter((animation) => animation instanceof CSSAnimation)
		.map((animation) => [animation.effect instanceof KeyframeEffect ? animation.effect.target : null, animation]);
	const before = new Map(read().map(([target, animation]) => [target, { animation, time: animation.currentTime, ended: animation.playState === 'finished' }]));
	move();
	for (const [target, animation] of read()) {
		const earlier = before.get(target);
		if (!earlier || earlier.animation === animation) {
			continue;
		}
		if (earlier.ended) {
			animation.finish();
		} else {
			animation.currentTime = earlier.time;
		}
	}
}
