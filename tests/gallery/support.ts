// What the gallery tests share: the lists the start page is checked against,
// read from the files the gallery itself reads, and the start page's parts.

import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type Locator, type Page } from '@playwright/test';
import { loadSupportedComponents } from '../../packages/ui/scripts/supported-components.ts';

/** The supported list, in its order. */
export const supported = loadSupportedComponents(fileURLToPath(new URL('../../packages/ui/', import.meta.url)));

/** The folders under the catalog's prototypes/. */
export const prototypeNames = readdirSync(fileURLToPath(new URL('../../apps/catalog/prototypes/', import.meta.url)), { withFileTypes: true })
	.filter((entry) => entry.isDirectory())
	.map((entry) => entry.name)
	.sort();

export type Theme = 'light' | 'dark';

export const themes: readonly Theme[] = ['light', 'dark'];

/** Opens the start page and waits until it has built its cards. */
export async function openStart(page: Page, theme?: Theme): Promise<void> {
	await page.goto(theme ? `/catalog/?theme=${theme}` : '/catalog/');
	await page.locator('body[data-ready]').waitFor({ state: 'attached' });
}

/** Opens a component's page and waits until it has supplied every instance's data. */
export async function openComponent(page: Page, name: string, query = ''): Promise<void> {
	await page.goto(`/catalog/${name}.html${query}`);
	await page.locator('body[data-ready]').waitFor({ state: 'attached' });
}

/**
 * The cards of the group headed `group`: `Components` or `Prototypes`. A card
 * is a list item with a heading, which tells it from a list item inside a
 * preview: Playwright's role locators also find what `inert` hides.
 */
export function cards(page: Page, group: string): Locator {
	return page.getByRole('region', { name: group, exact: true }).getByRole('listitem')
		.filter({ has: page.getByRole('heading', { level: 3 }) });
}

/** The link in a card's heading, which opens the card's page. */
export function cardLink(card: Locator): Locator {
	return card.getByRole('heading', { level: 3 }).getByRole('link');
}

/** The file or folder a link opens, without the catalog's own folder: `search-list.html`, or `prototypes/records-table/`. */
export async function target(link: Locator): Promise<string> {
	return link.evaluate((anchor: HTMLAnchorElement) => new URL(anchor.href).pathname.replace(/^\/catalog\//, ''));
}

export function themeSwitch(page: Page): Locator {
	return page.getByRole('switch', { name: 'Dark theme', exact: true });
}

/** The theme the page shows. */
export async function shownTheme(page: Page): Promise<string | null> {
	return page.locator('html').getAttribute('data-theme');
}
