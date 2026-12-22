// Upstream behavior that only the reference has, observed on its production
// build. Decision 0011 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { ThinkingStateDriver } from '../../drivers/thinking-state.ts';
import { search, unusualData } from './dataset.ts';
import { settled, timelines, times } from './expected.ts';

const [, , searchTimeline, codingTimeline] = timelines;

test.describe('ThinkingState reference: what the port fixes', () => {
	test('the header has no accessible name: its label sits in a status region inside the button', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'reference', { dataset: 'coding' });
		await expect(thinking.status).toHaveText(codingTimeline.active);
		await expect(thinking.header).toHaveAccessibleName('');
	});

	test('the rows of a closed trace still take focus', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'reference', { dataset: 'coding' });
		await thinking.advance(times.closes);
		await thinking.expectOpen(false);
		await thinking.tool('Edit').focus();
		await expect(thinking.tool('Edit')).toBeFocused();
		await page.keyboard.press('Enter');
		expect(await thinking.pressed()).toEqual(['false', 'true', 'false']);
	});

	test('line counts show only for a row with lines added, and then a minus sign without a number', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'reference', { dataset: 'coding' });
		await thinking.advance(times.settles);
		await thinking.setRows(unusualData.counts);
		await thinking.expectTrace(['Edit', 'removed.ts', 'Edit', 'added.ts', '+4', '−']);
	});

	test('the line below the sources is always "+7 more", whatever the sources are', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'reference', { dataset: 'search' });
		await thinking.advance(times.settles);
		await thinking.setRows(search.rows.slice(0, 1));
		await thinking.expectTrace([...searchTimeline.allRows.slice(0, 3), '+7 more']);
	});

	test('every source is a link, whatever its address, and a source without text is a link without a name', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'reference', { dataset: 'search' });
		await thinking.advance(times.settles);
		await thinking.setRows([...unusualData.unsafeSources, ...unusualData.blankSources]);
		const links = thinking.scope.getByRole('link');
		await expect(links).toHaveCount(5);
		await expect(thinking.source('File share')).toHaveAttribute('href', 'ftp://files.example/report.csv');
		await expect(thinking.source('Relative link')).toHaveAttribute('href', '/reports/june');
		await expect(links.nth(4)).toHaveAccessibleName('');
	});

	test('onSettled runs once, and the timeline cannot be run again without a new instance', async ({ page }) => {
		const thinking = await ThinkingStateDriver.openAtStart(page, 'reference');
		await thinking.advance(times.closes + 10_000);
		await thinking.expectEvents([settled]);
		await thinking.expectOpen(false);
	});
});
