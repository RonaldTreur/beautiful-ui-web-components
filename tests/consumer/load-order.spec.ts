// BASE-02 · The element is in the markup before its module loads. An attribute
// and a property are set before registration, the individual entry is
// imported, the items are supplied, then the aggregate entry loads. Checked on
// a plain page that loads the installed package and in a production bundle
// that imports the entry only for registration. Runs in Chromium, Firefox and
// WebKit.
//
// SearchList has no attribute or property of its own, so the inputs set before
// registration are an attribute and a property every element has: data-theme,
// which the token stylesheet reads, and hidden, which the foundation keeps in
// force over the host's display. The README documents the sequence.

import { type JSHandle, type Locator, type Page, expect, test } from '@playwright/test';
import { sevenItems } from '../components/search-list/dataset.ts';
import { resultsListName, sevenItemsExpected } from '../components/search-list/expected.ts';
import { guardPage } from '../support/css.ts';
import { loadedFontFamilies, recordConsoleErrors, recordRequests } from './support.ts';
import type { BuiSearchList } from '../../packages/ui/src/components/search-list/index.ts';

declare global {
	interface Window {
		// Set by the bundled consumer (bundled/main.ts) before it loads the aggregate entry.
		firstDefinition?: CustomElementConstructor;
	}
}

type Definition = JSHandle<CustomElementConstructor | undefined>;

const fallbackText = 'The search appears here once its script loads.';

function parts(page: Page): { region: Locator; field: Locator; fallback: Locator; results: Locator } {
	const region = page.getByRole('region', { name: 'SearchList' });
	return {
		region,
		field: region.getByRole('textbox', { name: sevenItems.labels.ariaLabel, exact: true }),
		fallback: region.getByText(fallbackText, { exact: true }),
		results: region.getByRole('list', { name: resultsListName }).getByRole('button'),
	};
}

/** Whether the registry and the element both still use the class that defined the element first. */
async function definitions(page: Page, first: Definition): Promise<{ registry: boolean; element: boolean }> {
	return page.evaluate((initial) => {
		const element = document.querySelector('bui-search-list');
		return {
			registry: customElements.get('bui-search-list') === initial,
			element: initial !== undefined && element instanceof initial && element.constructor === initial,
		};
	}, first);
}

/**
 * After the aggregate entry: the inputs set before registration are in force,
 * the definition is the first one, and a later property write applies.
 */
async function expectLoadOrderOutcome(page: Page, first: Definition, showSearch: () => Promise<void>): Promise<void> {
	const { region, field, fallback, results } = parts(page);
	// hidden, set before registration, still hides the defined element.
	await expect(field).toBeHidden();
	expect(await definitions(page, first)).toEqual({ registry: true, element: true });

	await showSearch();
	await expect(region.locator('bui-search-list')).toHaveJSProperty('hidden', false);
	await expect(field).toBeVisible();
	await expect(results).toHaveText(sevenItemsExpected.initialResults);
	// The element has no slot, so its fallback content no longer shows.
	await expect(fallback).toBeHidden();
	// data-theme="dark", set before registration, themes the shadow tree.
	await expect(field).toHaveCSS('color-scheme', 'dark');
}

test('BASE-02 in a plain page: inputs set before registration take effect, a later write applies, and the class stays the same', async ({ page, baseURL }) => {
	const check = await guardPage(page, baseURL);
	const consoleErrors = recordConsoleErrors(page);
	await page.goto('/tests/consumer/load-order.html');
	const { field, fallback } = parts(page);
	const status = page.getByRole('status');

	// Before definition the user sees only the fallback content: no field.
	await expect(fallback).toBeVisible();
	await expect(field).toHaveCount(0);
	expect(await page.evaluate(() => customElements.get('bui-search-list') === undefined)).toBe(true);

	await page.getByRole('button', { name: 'Set an attribute and a property' }).click();
	await expect(status).toHaveText('Set data-theme and hidden before definition.');
	// hidden applies to the undefined element too.
	await expect(fallback).toBeHidden();

	await page.getByRole('button', { name: 'Import the individual entry' }).click();
	await expect(status).toHaveText('The individual entry loaded.');
	const first = await page.evaluateHandle(() => customElements.get('bui-search-list'));

	await page.getByRole('textbox', { name: 'Items, one per line' }).fill(sevenItems.items.join('\n'));
	await page.getByRole('button', { name: 'Supply the items' }).click();
	await expect(status).toHaveText(`Supplied ${sevenItems.items.length} items.`);

	await page.getByRole('button', { name: 'Import the aggregate entry' }).click();
	await expect(status).toHaveText('The aggregate entry loaded.');

	await expectLoadOrderOutcome(page, first, async () => {
		await page.getByRole('button', { name: 'Show the search' }).click();
		await expect(status).toHaveText('Set hidden to false.');
	});
	expect(consoleErrors).toEqual([]);
	check();
});

test('BASE-02 in a production bundle that imports the entry only for registration', async ({ page, baseURL }) => {
	const check = await guardPage(page, baseURL);
	const consoleErrors = recordConsoleErrors(page);
	const requests = recordRequests(page);
	const bundle = '/tests/consumer/bundled/dist/';
	await page.goto(bundle);

	// The bundle defines the element, supplies the items, then loads the aggregate entry.
	await expect(page.getByRole('status')).toHaveText('The aggregate entry loaded.');
	const first = await page.evaluateHandle(() => window.firstDefinition);

	await expectLoadOrderOutcome(page, first, async () => {
		await parts(page).region.locator('bui-search-list').evaluate((element: BuiSearchList) => {
			element.hidden = false;
		});
	});

	// The fonts the bundler copied load by relative URLs from a page at a nested URL.
	await expect.poll(() => loadedFontFamilies(page)).toContain('BUI Inter');
	// Everything comes from the bundle: nothing from the installed package's own files.
	expect(requests.filter((path) => !path.startsWith(bundle))).toEqual([]);
	expect(requests.some((path) => path.endsWith('.woff2'))).toBe(true);
	expect(consoleErrors).toEqual([]);
	check();
});
