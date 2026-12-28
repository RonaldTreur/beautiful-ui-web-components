// Where the cards and the connectors of a flowchart lie. Pure functions, in
// CSS pixels from the top left corner of the canvas.
// Ported from Beautiful UI at d89776f, components/primitives/Flowchart.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.

/** Space above the first row and below the last one. */
const canvasPadding = 24;

/** Space between two rows. */
const rowGap = 64;

/** The least space a drag leaves between a card and each edge of the canvas. */
const canvasMargin = 8;

/** The most of the canvas a card may take in width. */
const widestCard = 0.92;

/** The middle of a card and its top. */
export interface Place {
	readonly x: number;
	readonly y: number;
}

/** How far a card is from its place in the row. */
export interface Offset {
	readonly dx: number;
	readonly dy: number;
}

export interface Size {
	readonly width: number;
	readonly height: number;
}

export function cardWidth(width: number, canvasWidth: number): number {
	return Math.min(width, canvasWidth * widestCard);
}

/**
 * Puts each card in its row, and says how tall the canvas is. Rows follow each
 * other in the order of their numbers, each as tall as its tallest card. A gap
 * in the numbers takes no space.
 */
export function placeInRows(cards: ReadonlyArray<{ readonly row: number; readonly x: number; readonly height: number }>, canvasWidth: number): { places: Place[]; height: number } {
	const tops = new Map<number, number>();
	let bottom = canvasPadding;
	for (const row of [...new Set(cards.map(({ row }) => row))].sort((a, b) => a - b)) {
		const top = tops.size === 0 ? canvasPadding : bottom + rowGap;
		tops.set(row, top);
		bottom = top + Math.max(...cards.filter((card) => card.row === row).map(({ height }) => height));
	}
	return {
		places: cards.map(({ row, x }) => ({ x: x * canvasWidth, y: tops.get(row) ?? canvasPadding })),
		height: bottom + canvasPadding,
	};
}

/** The offset nearest to `offset` that keeps a card of `size`, whose place is `place`, inside the canvas. */
export function limitOffset({ dx, dy }: Offset, place: Place, size: Size, canvas: Size): Offset {
	const half = size.width / 2;
	return {
		dx: Math.min(Math.max(dx, half + canvasMargin - place.x), canvas.width - half - canvasMargin - place.x),
		dy: Math.min(Math.max(dy, canvasMargin - place.y), canvas.height - size.height - canvasMargin - place.y),
	};
}

/** The path of a connector: a curve that leaves `from` downwards and reaches `to` from above. */
export function connectorPath(from: Place, to: Place): string {
	const bend = Math.min(Math.max(Math.abs(to.y - from.y) * 0.55, 24), 84);
	return `M ${from.x} ${from.y} C ${from.x} ${from.y + bend}, ${to.x} ${to.y - bend}, ${to.x} ${to.y}`;
}
