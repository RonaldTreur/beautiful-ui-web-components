// Where an overlay goes next to its anchor. A pure function of viewport
// geometry, so it holds for any overlay in the top layer, whatever transforms,
// scrolling or clipping the anchor's ancestors have (decision 0008).
//
// RecordsTable's column panel and its two menus, ToolChips' diff preview,
// SidebarNav's workspace menu, AutomationSentence's tag menu and Flowchart's
// chip menus share it. Upstream places the first four below their anchor, at
// its left edge, but RecordsTable's menu of the table at its right edge, and
// keeps the first two from the viewport's edges (RecordsTable.tsx `openProp`
// and ToolChips.tsx `openPreview` at d89776f). It places Flowchart's above
// their chip, at its left or right edge. This keeps that and adds the rules some of them lack: flip to the other side when there
// is no room, and keep every edge inside the viewport. Each caller passes
// upstream's own gap and margin.
//
// An overlay beside another one, such as a picker of RecordsTable's panel, has
// a rule of its own: `placeBeside`.
// Ported from Beautiful UI, MIT, see THIRD_PARTY_NOTICES.md.

export interface Box {
	readonly top: number;
	readonly left: number;
	readonly width: number;
	readonly height: number;
}

export interface Placement {
	readonly top: number;
	readonly left: number;
	readonly side: 'below' | 'above';
}

export interface PlacementOptions {
	/** Space between the anchor and the overlay, in CSS pixels. */
	readonly gap: number;
	/** The least space between the overlay and each viewport edge, in CSS pixels. */
	readonly margin: number;
	/** The side to take when the overlay fits there. `below` when left out. */
	readonly side?: 'below' | 'above';
	/** The edge of the anchor to line up with: its left one, `start`, or its right one, `end`. `start` when left out. */
	readonly align?: 'start' | 'end';
}

/**
 * Places an overlay of `size` next to `anchor`, both in viewport coordinates.
 *
 * - On the preferred side of the anchor when it fits there, otherwise on the
 *   other when it fits there, otherwise on the side with more room, moved
 *   inside the viewport even if it then covers part of the anchor.
 * - Its left edge on the anchor's left edge, or its right edge on the anchor's
 *   right edge, moved left as far as needed to keep the margin from the right
 *   edge of the viewport, and never past the left margin.
 * - When it is taller or wider than the viewport allows, it starts at the top
 *   or left margin, and the rest overflows.
 */
export function placeOverlay(
	anchor: Box,
	size: { width: number; height: number },
	viewport: { width: number; height: number },
	{ gap, margin, side: preferred = 'below', align = 'start' }: PlacementOptions,
): Placement {
	const tops = { below: anchor.top + anchor.height + gap, above: anchor.top - gap - size.height };
	// The space each side has left beside the overlay. Below 0 it does not fit there.
	const spare = { below: viewport.height - margin - size.height - tops.below, above: tops.above - margin };
	const other = preferred === 'below' ? 'above' : 'below';
	const side = spare[preferred] >= 0 || (spare[other] < 0 && spare[preferred] >= spare[other]) ? preferred : other;

	const top = clamp(tops[side], margin, viewport.height - margin - size.height);
	const start = align === 'start' ? anchor.left : anchor.left + anchor.width - size.width;
	const left = clamp(start, margin, viewport.width - margin - size.width);
	return { top, left, side };
}

/**
 * Places an overlay of `size` beside `anchor`, both in viewport coordinates:
 * right of it, with its top on the anchor's top. Where it does not fit it moves
 * left, over the anchor, and up, as far as the margins ask for. When it is
 * taller or wider than the viewport allows, it starts at the top or left
 * margin, and the rest overflows.
 */
export function placeBeside(
	anchor: Box,
	size: { width: number; height: number },
	viewport: { width: number; height: number },
	{ gap, margin }: { readonly gap: number; readonly margin: number },
): { top: number; left: number } {
	return {
		top: clamp(anchor.top, margin, viewport.height - margin - size.height),
		left: clamp(anchor.left + anchor.width + gap, margin, viewport.width - margin - size.width),
	};
}

/** Limits `value` to `[min, max]`. When `max < min`, `min` wins. */
function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(value, max));
}
