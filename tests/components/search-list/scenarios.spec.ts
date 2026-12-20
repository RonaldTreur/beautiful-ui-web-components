// Paired SearchList scenarios. Each test runs the same actions against the
// React reference route and the catalog page, in Chromium, Firefox and WebKit,
// and checks the same visible outcome on both. Where the port's approved
// behavior differs from the reference, the test checks each side against its
// own value in expected.ts, so a change on either side is noticed.
// The catalog fixture also logs its events, which are checked against the
// expected log. The reference has no callbacks, so it has nothing to log.

import { expect, test } from '@playwright/test';
import { SearchListDriver, fixtureUrl, sides } from '../../drivers/search-list.ts';
import { replacementItems } from './dataset.ts';
import {
	emptyDatasetExpected,
	repeatedExpected,
	search01,
	search02,
	search03,
	search04,
	search05,
	sevenItemsExpected,
} from './expected.ts';

for (const side of sides) {
	test.describe(`SearchList scenarios on the ${side}`, () => {
		test('refuses an unknown dataset or frame instead of falling back', async ({ page }) => {
			for (const [option, value] of [['dataset', 'nine'], ['frame', 'tiny']]) {
				const url = fixtureUrl(side).replace(new RegExp(`${option}=[a-z]+`), `${option}=${value}`);
				await page.goto(url);
				await expect(page.getByRole('alert')).toContainText(`Unknown ${option} "${value}"`);
				await expect(page.getByRole('textbox')).toHaveCount(0);
			}
		});

		test('SEARCH-01 · shows the first five, filters, and shows the first five again after clearing', async ({ page }) => {
			const search = await SearchListDriver.open(page, side);
			await search.expectResults(search01.initialResults);

			await search.field.fill(search01.query);
			await search.expectResults(search01.filteredResults);
			await expect(search.clearButton).toBeVisible();

			await search.clearButton.click();
			await search.expectResults(search01.resultsAfterClearing);
			await expect(search.field).toHaveValue('');
			await expect(search.clearButton).toBeHidden();
			expect(await search.focusPlace()).toBe(search01.focusAfterClearing[side === 'catalog' ? 'port' : 'reference']);
			if (side === 'catalog') {
				expect(await search.events()).toEqual(search01.events);
			}
		});

		test('SEARCH-02 · ignores case, and shows the empty message only at the third unmatched character', async ({ page }) => {
			const search = await SearchListDriver.open(page, side);

			await search.field.fill(search02.mixedCaseQuery);
			await search.expectResults(search02.mixedCaseResults);

			await search.field.fill('');
			await search.field.pressSequentially(search02.unmatched.slice(0, 2));
			await search.expectResults([]);
			await expect(search.emptyTitle).toBeHidden();

			await search.field.press(search02.unmatched.slice(2));
			await expect(search.emptyTitle).toBeVisible();
			await expect(search.emptyHint).toBeVisible();
			await search.expectResults([]);
		});

		test('SEARCH-03 · choosing fills the field, edits keep focus, and a replacement filters the new items', async ({ page }) => {
			const search = await SearchListDriver.open(page, side);

			await search.result(search03.choose).click();
			await expect(search.field).toHaveValue(search03.choose);
			await search.expectResults(search03.resultsAfterChoosing);

			await search.field.click();
			// End does not move the caret in a macOS text field. Command+Right does.
			await search.field.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End');
			for (let key = 0; key < search03.backspaces; key++) {
				await search.field.press('Backspace');
				expect(await search.focusPlace()).toBe('field');
			}
			await expect(search.field).toHaveValue(search03.queryAfterEditing);
			await search.expectResults(search03.resultsAfterEditing);

			await search.replaceItems(replacementItems[search03.replacement]);
			await search.expectResults(search03.resultsAfterReplacement);
			await expect(search.field).toHaveValue(search03.queryAfterEditing);
			expect(await search.focusPlace()).toBe('field');

			if (side === 'catalog') {
				expect(await search.events()).toEqual(search03.events);
				await search.result(search03.choose).click();
				expect((await search.events()).slice(search03.events.length)).toEqual(search03.eventsForChoosingAgain);
			}
		});

		test('SEARCH-04 · a focused result keeps focus when it survives a replacement', async ({ page }) => {
			const search = await SearchListDriver.open(page, side);
			await search.result(search04.focus).focus();

			await search.replaceItems(replacementItems[search04.keeps]);
			await search.expectResults(search04.resultsAfterKeeping);
			expect(await search.focusPlace()).toBe(`result ${search04.focus}`);

			await search.replaceItems(replacementItems[search04.drops]);
			await search.expectResults(search04.resultsAfterDropping);
			expect(await search.focusPlace()).toBe(search04.focusAfterDropping[side === 'catalog' ? 'port' : 'reference']);
			if (side === 'catalog') {
				expect(await search.events()).toEqual([]);
			}
		});

		test('SEARCH-05 · the field keeps focus and its selection when the host replaces the items', async ({ page }) => {
			const search = await SearchListDriver.open(page, side);
			await search.field.fill(search05.query);
			await search.expectResults(search05.resultsBefore);
			const { start, end } = search05.selection;
			await search.field.evaluate((field: HTMLInputElement, range) => field.setSelectionRange(range.start, range.end), { start, end });

			await search.replaceItems(replacementItems[search05.replacement]);
			await search.expectResults(search05.resultsAfterReplacement);
			expect(await search.focusPlace()).toBe('field');
			await expect(search.field).toHaveValue(search05.query);
			expect(await search.field.evaluate((field: HTMLInputElement) => [field.selectionStart, field.selectionEnd])).toEqual([start, end]);
		});

		test('an empty dataset shows the field and no results until three characters match nothing', async ({ page }) => {
			const search = await SearchListDriver.open(page, side, { dataset: 'empty' });
			await search.expectResults(emptyDatasetExpected.results);
			await expect(search.emptyTitle).toBeHidden();

			await search.field.fill(emptyDatasetExpected.query);
			await expect(search.scope.getByText(emptyDatasetExpected.emptyTitle, { exact: true })).toBeVisible();
		});

		test('repeated items show once each, and a surviving copy keeps focus', async ({ page }) => {
			const search = await SearchListDriver.open(page, side, { dataset: 'repeated' });
			await search.expectResults(repeatedExpected.initialResults);
			await search.result(repeatedExpected.repeated, 1).focus();

			await search.replaceItems(replacementItems.repeatedKept);
			await search.expectResults(repeatedExpected.resultsAfterKeeping);
			expect(await search.isFocused(search.result(repeatedExpected.repeated, 1))).toBe(true);
		});

		test('the keyboard reaches the clear button and each result in order, and Enter and Space choose', async ({ page }) => {
			const search = await SearchListDriver.open(page, side);
			await search.field.fill(search05.query);
			await search.expectResults(search05.resultsBefore);

			await search.field.press('Tab');
			expect(await search.focusPlace()).toBe('clear button');
			await page.keyboard.press('Tab');
			expect(await search.focusPlace()).toBe(`result ${search05.resultsBefore[0]}`);
			await page.keyboard.press('Tab');
			expect(await search.focusPlace()).toBe(`result ${search05.resultsBefore[1]}`);

			await page.keyboard.press(' ');
			await expect(search.field).toHaveValue(search05.resultsBefore[1]);
			await search.expectResults([search05.resultsBefore[1]]);
			expect(await search.focusPlace()).toBe(`result ${search05.resultsBefore[1]}`);

			await page.keyboard.press('Shift+Tab');
			expect(await search.focusPlace()).toBe('clear button');
			await page.keyboard.press('Enter');
			await search.expectResults(sevenItemsExpected.initialResults);

			await search.field.press('Tab');
			await page.keyboard.press('Enter');
			await expect(search.field).toHaveValue(sevenItemsExpected.initialResults[0]);
			expect(await search.focusPlace()).toBe(`result ${sevenItemsExpected.initialResults[0]}`);
		});

		test('the row highlight follows the pointer and keyboard focus, and leaves with them', async ({ page }) => {
			const search = await SearchListDriver.open(page, side);
			await search.expectResults(sevenItemsExpected.initialResults);
			const rows = sevenItemsExpected.initialResults.map((name) => search.result(name));
			const highlighted = () => search.highlightedResults(rows);
			await expect.poll(highlighted).toEqual([]);

			await rows[1].hover();
			await expect.poll(highlighted).toEqual([1]);
			await rows[3].hover();
			await expect.poll(highlighted).toEqual([3]);

			await page.mouse.move(0, 0);
			await expect.poll(highlighted).toEqual([]);

			await search.field.focus();
			await page.keyboard.press('Tab');
			await expect.poll(highlighted).toEqual([0]);
			await page.keyboard.press('Tab');
			await page.keyboard.press('Tab');
			await expect.poll(highlighted).toEqual([2]);

			await page.keyboard.press('Shift+Tab');
			await page.keyboard.press('Shift+Tab');
			await page.keyboard.press('Shift+Tab');
			expect(await search.focusPlace()).toBe('field');
			await expect.poll(highlighted).toEqual([]);
		});
	});
}
