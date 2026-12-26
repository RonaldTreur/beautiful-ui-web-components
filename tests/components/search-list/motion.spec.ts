// Motion and the row highlight, on both the React reference and the catalog,
// checked against the reference's observed values in expected.ts. Keyframe
// animations are read after they finish, by when they started; transitions are
// read in the same task as the focus that starts them, so slow machines do not
// matter. Runs in Chromium, Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { SearchListDriver, sides } from '../../drivers/search-list.ts';
import { animationsDone } from '../../support/animations.ts';
import { focusResultAndReadHighlight, motionSince, timelineNow } from '../../support/motion.ts';
import { replacementItems, sevenItems } from './dataset.ts';
import { motionExpected, sevenItemsExpected } from './expected.ts';

const names = { clearName: sevenItemsExpected.clearButtonName, emptyTitle: sevenItems.labels.emptyTitle };

for (const side of sides) {
	test.describe(`SearchList motion on the ${side}`, () => {
		test('results, the clear button and the empty message fade in with upstream\'s timing, and only new rows fade', async ({ page }) => {
			const search = await SearchListDriver.open(page, side);
			await expect.poll(() => motionSince(search.scope, 0, names)).toEqual(motionExpected.load);

			let since = await timelineNow(search.scope);
			await search.field.pressSequentially(motionExpected.type);
			await expect.poll(() => motionSince(search.scope, since, names)).toEqual(motionExpected.typeMotion);

			since = await timelineNow(search.scope);
			await search.field.fill(motionExpected.unmatched);
			await expect.poll(() => motionSince(search.scope, since, names)).toEqual(motionExpected.unmatchedMotion);

			since = await timelineNow(search.scope);
			await search.field.fill('');
			await expect.poll(() => motionSince(search.scope, since, names)).toEqual(motionExpected.clearedMotion);
		});

		test('the highlight grows from the top, glides between rows, and starts over after the empty message', async ({ page }) => {
			const search = await SearchListDriver.open(page, side);
			await search.expectResults(sevenItemsExpected.initialResults);
			expect(await focusResultAndReadHighlight(search.scope, motionExpected.firstFocus, names)).toEqual(motionExpected.firstFocusMotion);
			// Let the glide finish, so the next one starts where this one ends.
			await animationsDone(page);
			expect(await focusResultAndReadHighlight(search.scope, motionExpected.nextFocus, names)).toEqual(motionExpected.nextFocusMotion);

			await search.field.fill(motionExpected.unmatched);
			await expect(search.emptyTitle).toBeVisible();
			await search.field.fill('');
			await search.expectResults(sevenItemsExpected.initialResults);
			expect(await focusResultAndReadHighlight(search.scope, motionExpected.nextFocus, names)).toEqual(motionExpected.afterMessageFocusMotion);
		});

		test('the highlight stays put when the results change under a still pointer', async ({ page }) => {
			const search = await SearchListDriver.open(page, side);
			const before = sevenItemsExpected.initialResults.map((name) => search.result(name));
			await before[motionExpected.staleHover].hover();
			await expect.poll(() => search.highlightedResults(before)).toEqual([motionExpected.staleHover]);

			const items = replacementItems[motionExpected.staleReplacement];
			await search.replaceItems(items);
			await search.expectResults(items);
			const after = items.map((name) => search.result(name));
			await expect.poll(() => search.highlightedResults(after)).toEqual(motionExpected.staleHighlighted);
		});

		test('the highlight stays put when the keyboard-focused result moves in a replacement', async ({ page }) => {
			const search = await SearchListDriver.open(page, side);
			await page.mouse.move(0, 0);
			const before = sevenItemsExpected.initialResults.map((name) => search.result(name));
			await search.field.focus();
			for (let tab = 0; tab < motionExpected.keyboardTabs; tab++) {
				await page.keyboard.press('Tab');
			}
			expect(await search.focusPlace()).toBe(`result ${motionExpected.keyboardFocus}`);
			await expect.poll(() => search.highlightedResults(before)).toEqual(motionExpected.keyboardHighlightedBefore);

			await search.replaceItems(replacementItems[motionExpected.keyboardReplacement]);
			await search.expectResults(motionExpected.keyboardResultsAfter);
			expect(await search.focusPlace()).toBe(`result ${motionExpected.keyboardFocus}`);
			const after = motionExpected.keyboardResultsAfter.map((name) => search.result(name));
			await expect.poll(() => search.highlightedResults(after)).toEqual(motionExpected.keyboardHighlightedAfter);
		});
	});
}
