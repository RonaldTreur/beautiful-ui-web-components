// The individual SearchList entry in a plain HTML page, loaded from the
// package as installed from its archive. Runs in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import { sevenItems } from '../components/search-list/dataset.ts';
import { motionExpected, resultsListName, search01, sevenItemsExpected } from '../components/search-list/expected.ts';
import { computeIn, guardPage, themeValue } from '../support/css.ts';
import { motionSince } from '../support/motion.ts';
import { installedDist, loadedFontFamilies, recordRequests } from './support.ts';
import type { BuiSearchList } from '../../packages/ui/src/components/search-list/index.ts';

const pagePath = '/tests/consumer/search-list.html';

/** Opens the page and supplies the seven items once the element is defined, as a host would. */
async function open(page: Page): Promise<Locator> {
	await page.goto(pagePath);
	const scope = page.getByRole('region', { name: 'SearchList' });
	await scope.locator('bui-search-list').evaluate(async (element: BuiSearchList, items) => {
		await customElements.whenDefined(element.localName);
		element.setItems(items);
	}, sevenItems.items);
	return scope;
}

function results(scope: Locator): Locator {
	return scope.getByRole('list', { name: resultsListName }).getByRole('button');
}

test('the individual entry works in a plain page, which loads nothing but the page and the installed package', async ({ page, baseURL }) => {
	const check = await guardPage(page, baseURL);
	const requests = recordRequests(page);
	const scope = await open(page);
	const field = scope.getByRole('textbox', { name: sevenItems.labels.ariaLabel, exact: true });

	await expect(results(scope)).toHaveText(sevenItemsExpected.initialResults);
	await field.fill(search01.query);
	await expect(results(scope)).toHaveText(search01.filteredResults);

	const [item] = search01.filteredResults;
	const selected = scope.locator('bui-search-list').evaluate((element) => new Promise((resolve) => {
		element.addEventListener('result-selected', (event) => resolve(event instanceof CustomEvent ? event.detail : null), { once: true });
	}));
	await scope.getByRole('button', { name: item, exact: true }).click();
	expect(await selected).toEqual({ item, index: sevenItems.items.indexOf(item), query: item });
	await expect(field).toHaveValue(item);

	// No React, Tailwind, Vite client or other file: the page and the package's own modules, styles and fonts.
	expect(requests.filter((path) => path !== pagePath && !path.startsWith(installedDist))).toEqual([]);
	expect(requests).toEqual(expect.arrayContaining([`${installedDist}components/search-list/index.js`]));
	check();
});

test('the shared focus ring and the keyframe animation work from the individual entry', async ({ page, baseURL }) => {
	const check = await guardPage(page, baseURL);
	const scope = await open(page);

	// Each first row fades in with the component's keyframes.
	const names = { clearName: sevenItemsExpected.clearButtonName, emptyTitle: sevenItems.labels.emptyTitle };
	await expect.poll(() => motionSince(scope, 0, names)).toEqual(motionExpected.load);

	// The focus ring comes from the shared foundation that the build inlines into the entry.
	await scope.getByRole('textbox', { name: sevenItems.labels.ariaLabel, exact: true }).focus();
	await page.keyboard.press('Tab');
	const first = scope.getByRole('button', { name: sevenItemsExpected.initialResults[0], exact: true });
	await expect(first).toBeFocused();
	const [focus] = await computeIn(page, [{ property: 'color', value: themeValue('--theme-bui-border-focus', 'light') }], scope);
	await expect(first).toHaveCSS('outline-color', focus);
	await expect(first).toHaveCSS('outline-style', 'solid');
	await expect(first).toHaveCSS('outline-width', '2px');
	check();
});

test('fonts.css loads its font files by their relative URLs from a page at a nested URL', async ({ page, baseURL }) => {
	const check = await guardPage(page, baseURL);
	const fontRequests: string[] = [];
	page.on('request', (request) => {
		const { pathname } = new URL(request.url());
		if (pathname.endsWith('.woff2')) {
			fontRequests.push(pathname);
		}
	});
	const scope = await open(page);
	await expect(results(scope)).toHaveText(sevenItemsExpected.initialResults);

	await expect.poll(() => loadedFontFamilies(page)).toContain('BUI Inter');
	expect(fontRequests.length).toBeGreaterThan(0);
	expect(fontRequests.filter((path) => !path.startsWith(`${installedDist}fonts/files/`))).toEqual([]);
	check();
});
