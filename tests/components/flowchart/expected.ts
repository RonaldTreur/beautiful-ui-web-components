// What the Flowchart scenarios expect, on both sides unless a value says
// otherwise. The numbers come from upstream's source at d89776f and were
// confirmed on the reference route's production build (decision 0033).

/** The least space between a card and each edge of the canvas after a drag. */
export const canvasMargin = 8;

/** Space above the first row and below the last. */
export const canvasPadding = 24;

/** Space between two rows. */
export const rowGap = 64;

/** Every chip of the demo's condition card, in order: the option picked, and where the menu lines up. */
export const chips = [
	{ row: 'first', field: 'property', value: 'flavor', pick: 'size', width: 144, align: 'left' },
	{ row: 'first', field: 'value', value: 'Rocky Road', pick: 'Pistachio', width: 176, align: 'right' },
	{ row: 'second', field: 'property', value: 'topping', pick: 'scoops', width: 144, align: 'left' },
	{ row: 'second', field: 'value', value: 'Brown butter bourbon brittle crunch', pick: 'Hot fudge', width: 256, align: 'left' },
] as const;
