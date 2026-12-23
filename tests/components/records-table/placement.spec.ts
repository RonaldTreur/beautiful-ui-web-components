// The placement rule the prototype's column menu uses, as a pure function of
// viewport geometry. Decision 0008 states it for later overlays. ToolChips'
// diff preview uses the same function with its own gap and margin.

import { expect, test } from '@playwright/test';
import { placeOverlay } from '../../../packages/ui/src/internal/placement.ts';

/** The column menu's numbers, as the prototype passes them: 6px below the header, 16px from the viewport's edge. */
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
