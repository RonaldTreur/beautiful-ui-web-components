// Where an overlay goes next to its anchor. A pure function of viewport
// geometry, so it holds for any overlay in the top layer, whatever transforms,
// scrolling or clipping the anchor's ancestors have.
//
// Upstream places RecordsTable's column menu 6px below the header, at the
// header's left edge, and at least 16px from the viewport's right edge
// (RecordsTable.tsx at d89776f, `openProp`). This keeps those numbers and adds
// the rules upstream lacks: flip above when there is no room below, and keep
// every edge inside the viewport. Ported from Beautiful UI, MIT, see
// THIRD_PARTY_NOTICES.md.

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
}

/** Upstream's numbers: 6px below the header, 16px from the viewport's edge. */
export const columnMenuPlacement: PlacementOptions = { gap: 6, margin: 16 };

/**
 * Places an overlay of `size` next to `anchor`, both in viewport coordinates.
 *
 * - Below the anchor when it fits there, otherwise above when it fits there,
 *   otherwise on the side with more room, moved inside the viewport even if
 *   it then covers part of the anchor.
 * - Its left edge on the anchor's left edge, moved left as far as needed to
 *   keep the margin from the right edge, and never past the left margin.
 * - When it is taller or wider than the viewport allows, it starts at the top
 *   or left margin, and the rest overflows.
 */
export function placeOverlay(anchor: Box, size: { width: number; height: number }, viewport: { width: number; height: number }, { gap, margin }: PlacementOptions): Placement {
	const below = anchor.top + anchor.height + gap;
	const above = anchor.top - gap - size.height;
	const fitsBelow = below + size.height <= viewport.height - margin;
	const fitsAbove = above >= margin;
	const roomBelow = viewport.height - margin - below;
	const roomAbove = anchor.top - gap - margin;
	const side = fitsBelow || (!fitsAbove && roomBelow >= roomAbove) ? 'below' : 'above';

	const top = clamp(side === 'below' ? below : above, margin, viewport.height - margin - size.height);
	const left = clamp(anchor.left, margin, viewport.width - margin - size.width);
	return { top, left, side };
}

/** Limits `value` to `[min, max]`. When `max < min`, `min` wins. */
function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(value, max));
}
