// The placement rule RecordsTable's column panel uses, as a pure function of
// viewport geometry. Decision 0008 states it for later overlays. ToolChips'
// diff preview uses the same function with its own gap and margin, and
// Flowchart's chip menus with the other side and edge first.

import { expect, test } from '@playwright/test';
import { placeBeside, placeOverlay } from '../../../packages/ui/src/internal/placement.ts';

/** The column panel's numbers: 6px below the header, 16px from the viewport's edge. */
const columnMenuPlacement = { gap: 6, margin: 16 };

const viewport = { width: 1280, height: 720 };
const menu = { width: 320, height: 100 };
const anchorAt = (left: number, top: number) => ({ left, top, width: 175, height: 35 });

test.describe('column menu placement', () => {
	test('sits 6px below the anchor, at its left edge, when it fits', () => {
		expect(placeOverlay(anchorAt(200, 100), menu, viewport, columnMenuPlacement)).toEqual({ top: 141, left: 200, side: 'below' });
	});

	test('flips above when there is no room below', () => {
		expect(placeOverlay(anchorAt(200, 650), menu, viewport, columnMenuPlacement)).toEqual({ top: 544, left: 200, side: 'above' });
	});

	test('keeps 16px from the right edge, as upstream does', () => {
		expect(placeOverlay(anchorAt(1100, 100), menu, viewport, columnMenuPlacement).left).toBe(944);
	});

	test('keeps 16px from the left edge, which upstream does not', () => {
		expect(placeOverlay(anchorAt(-50, 100), menu, viewport, columnMenuPlacement).left).toBe(16);
	});

	test('takes the side with more room when neither fits, and stays inside the viewport', () => {
		const tall = { width: 320, height: 500 };
		expect(placeOverlay(anchorAt(200, 300), tall, viewport, columnMenuPlacement)).toEqual({ top: 204, left: 200, side: 'below' });
		expect(placeOverlay(anchorAt(200, 420), tall, viewport, columnMenuPlacement)).toEqual({ top: 16, left: 200, side: 'above' });
	});

	test('starts at the top margin when taller than the viewport allows', () => {
		expect(placeOverlay(anchorAt(200, 300), { width: 320, height: 900 }, viewport, columnMenuPlacement).top).toBe(16);
	});
});

// Decision 0041: the menu of the table, 6px below its button at the button's right edge.
test.describe('table menu placement', () => {
	const below = { gap: 6, margin: 8, align: 'end' } as const;
	const tableMenu = { width: 220, height: 220 };
	const buttonAt = (left: number, top: number) => ({ left, top, width: 28, height: 28 });

	test('puts its right edge on that of the button, below it or without room above', () => {
		expect(placeOverlay(buttonAt(600, 100), tableMenu, viewport, below)).toEqual({ top: 134, left: 408, side: 'below' });
		expect(placeOverlay(buttonAt(600, 600), tableMenu, viewport, below)).toEqual({ top: 374, left: 408, side: 'above' });
	});

	test('keeps 8px from both sides of the viewport', () => {
		expect(placeOverlay(buttonAt(100, 100), tableMenu, viewport, below).left).toBe(8);
		expect(placeOverlay(buttonAt(1260, 100), tableMenu, viewport, below).left).toBe(1052);
	});
});

// Decision 0040: a picker beside the panel, 8px from it, with its top on that of its row.
test.describe('picker placement', () => {
	const beside = { gap: 8, margin: 16 };
	const picker = { width: 210, height: 330 };
	const rowAt = (left: number, top: number) => ({ left, top, width: 320, height: 32 });

	test('sits 8px right of the panel, at the top of its row, when it fits', () => {
		expect(placeBeside(rowAt(200, 100), picker, viewport, beside)).toEqual({ top: 100, left: 528 });
		// 726 + 320 + 8 + 210 + 16 is the whole width.
		expect(placeBeside(rowAt(726, 100), picker, viewport, beside).left).toBe(1054);
	});

	test('covers the panel, against the right margin, when there is no room beside it', () => {
		expect(placeBeside(rowAt(727, 100), picker, viewport, beside).left).toBe(1054);
		expect(placeBeside(rowAt(16, 100), picker, { width: 375, height: 720 }, beside).left).toBe(149);
	});

	test('moves up to stay inside the viewport', () => {
		expect(placeBeside(rowAt(200, 600), picker, viewport, beside).top).toBe(374);
	});

	test('starts at the margins when larger than the viewport allows', () => {
		expect(placeBeside(rowAt(200, 100), { width: 400, height: 900 }, { width: 375, height: 720 }, beside)).toEqual({ top: 16, left: 16 });
	});
});

test.describe('chip menu placement', () => {
	const above = { gap: 6, margin: 8, side: 'above' } as const;

	test('sits 6px above the anchor, at its left or its right edge', () => {
		expect(placeOverlay(anchorAt(600, 300), menu, viewport, above)).toEqual({ top: 194, left: 600, side: 'above' });
		expect(placeOverlay(anchorAt(600, 300), menu, viewport, { ...above, align: 'end' })).toEqual({ top: 194, left: 455, side: 'above' });
	});

	test('flips below when there is no room above', () => {
		expect(placeOverlay(anchorAt(600, 113), menu, viewport, above)).toEqual({ top: 154, left: 600, side: 'below' });
		expect(placeOverlay(anchorAt(600, 114), menu, viewport, above)).toEqual({ top: 8, left: 600, side: 'above' });
	});

	test('takes the side with more room when neither fits', () => {
		const tall = { width: 320, height: 500 };
		expect(placeOverlay(anchorAt(200, 420), tall, viewport, above).side).toBe('above');
		expect(placeOverlay(anchorAt(200, 300), tall, viewport, above)).toEqual({ top: 212, left: 200, side: 'below' });
	});

	test('keeps the margin from both sides of the viewport at the right edge too', () => {
		expect(placeOverlay(anchorAt(20, 300), menu, viewport, { ...above, align: 'end' }).left).toBe(8);
		expect(placeOverlay(anchorAt(1200, 300), menu, viewport, { ...above, align: 'end' }).left).toBe(952);
	});
});
