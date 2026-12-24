// What the gallery adds to every page below the start page: the navigation,
// the theme switch and, on a component's page, visible controls for its URL
// options.

import { type Locator, type Page, expect, test } from '@playwright/test';
import { axeViolations } from '../support/axe.ts';
import { openComponent, prototypeNames, shownTheme, supported, themeSwitch, themes } from './support.ts';

function controls(page: Page): Locator {
	return page.getByRole('group', { name: 'Fixture options', exact: true });
}

test.describe('the navigation', () => {
	test('walks every supported component in the order of the list, forwards and back, and goes round at its ends', async ({ page }) => {
		const nav = page.getByRole('navigation', { name: 'Gallery', exact: true });
		await openComponent(page, supported[0]);
		// Forwards through the list, and from the last component on to the first.
		for (const name of [...supported.slice(1), supported[0]]) {
			await expect(nav.getByRole('link', { name: 'All components', exact: true })).toBeVisible();
			const next = nav.getByRole('link', { name: /^Next: / });
			const title = ((await next.textContent()) ?? '').replace('Next: ', '');
			await next.click();
			await expect(page).toHaveURL(new RegExp(`/catalog/${name}\\.html$`));
			await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
		}
		// Back from the first component to the last, and through the list to the first.
		for (const name of [...supported].reverse()) {
			await nav.getByRole('link', { name: /^Previous: / }).click();
			await expect(page).toHaveURL(new RegExp(`/catalog/${name}\\.html$`));
		}
		await nav.getByRole('link', { name: 'All components', exact: true }).click();
		await expect(page).toHaveURL(/\/catalog\/$/);
		await expect(page.getByRole('heading', { level: 1, name: 'Catalog', exact: true })).toBeVisible();
	});

	test('a prototype page links back to the start page, to the last and the first component, and keeps the theme', async ({ page }) => {
		for (const name of prototypeNames) {
			const url = `/catalog/prototypes/${name}/?theme=dark`;
			const nav = page.getByRole('navigation', { name: 'Gallery', exact: true });
			await page.goto(url);
			expect(await shownTheme(page)).toBe('dark');
			await expect(themeSwitch(page)).toBeChecked();
			await nav.getByRole('link', { name: /^Previous: / }).click();
			await expect(page).toHaveURL(new RegExp(`/catalog/${supported.at(-1)}\\.html\\?theme=dark$`));
			await page.goto(url);
			await nav.getByRole('link', { name: /^Next: / }).click();
			await expect(page).toHaveURL(new RegExp(`/catalog/${supported[0]}\\.html\\?theme=dark$`));
			await page.goto(url);
			await nav.getByRole('link', { name: 'All components', exact: true }).click();
			await expect(page).toHaveURL(/\/catalog\/\?theme=dark$/);
			expect(await shownTheme(page)).toBe('dark');
		}
	});

	test('the theme switch changes a component\'s page and its URL, and keeps the page\'s other options', async ({ page }) => {
		await openComponent(page, 'search-list', '?dataset=repeated&frame=constrained');
		await themeSwitch(page).click();
		expect(await shownTheme(page)).toBe('dark');
		await expect(page).toHaveURL(/\/catalog\/search-list\.html\?dataset=repeated&frame=constrained&theme=dark$/);
		await expect(controls(page).getByRole('combobox', { name: 'Dataset', exact: true })).toHaveValue('repeated');
	});
});

test.describe('the controls', () => {
	test('every component\'s page has a control for its dataset and its frame, showing the URL\'s choice', async ({ page }) => {
		for (const name of supported) {
			await openComponent(page, name, '?frame=constrained');
			await expect(controls(page).getByRole('combobox', { name: 'Dataset', exact: true })).toBeVisible();
			await expect(controls(page).getByRole('combobox', { name: 'Frame', exact: true })).toHaveValue('constrained');
		}
	});

	test('a control changes the page and the URL, and keeps the focus', async ({ page }) => {
		await openComponent(page, 'search-list', '?theme=dark');
		const fixture = page.getByRole('region', { name: 'SearchList fixture', exact: true });
		const dataset = controls(page).getByRole('combobox', { name: 'Dataset', exact: true });
		await expect(dataset).toHaveValue('seven');
		await expect(fixture.getByRole('listitem')).toHaveCount(5);

		await dataset.selectOption('empty');
		await expect(page).toHaveURL(/\/catalog\/search-list\.html\?theme=dark&dataset=empty$/);
		await expect(page.locator('body[data-ready]')).toBeAttached();
		await expect(dataset).toHaveValue('empty');
		await expect(fixture.getByRole('listitem')).toHaveCount(0);
		// The person who chose with the keyboard is still on the control.
		await expect(dataset).toBeFocused();
		expect(await shownTheme(page)).toBe('dark');

		// A second option, with the first one kept.
		const frame = controls(page).getByRole('combobox', { name: 'Frame', exact: true });
		const width = async (): Promise<number> => (await page.getByRole('region', { name: 'SearchList fixture', exact: true }).getByRole('textbox').boundingBox())?.width ?? 0;
		const wide = await width();
		await frame.selectOption('constrained');
		await expect(page).toHaveURL(/\/catalog\/search-list\.html\?theme=dark&dataset=empty&frame=constrained$/);
		await expect(page.locator('body[data-ready]')).toBeAttached();
		await expect(frame).toBeFocused();
		expect(await width()).toBeLessThan(wide);
	});

	test('a component\'s own option has a control too', async ({ page }) => {
		await openComponent(page, 'prompt-bar');
		const fixture = page.getByRole('region', { name: 'PromptBar fixture', exact: true });
		const before = await fixture.getByRole('textbox').getAttribute('placeholder');
		await controls(page).getByRole('combobox', { name: 'Placeholder', exact: true }).selectOption('custom');
		await expect(page).toHaveURL(/\/catalog\/prompt-bar\.html\?placeholder=custom$/);
		await expect(page.locator('body[data-ready]')).toBeAttached();
		await expect(fixture.getByRole('textbox')).not.toHaveAttribute('placeholder', before ?? '');
	});

	for (const theme of themes) {
		test(`the navigation and the controls pass the automated accessibility check in the ${theme} theme`, async ({ page }) => {
			await openComponent(page, 'prompt-bar', `?theme=${theme}`);
			await expect(controls(page)).toBeVisible();
			expect(await axeViolations(page)).toEqual([]);
		});
	}
});
