// The gallery's theme: one switch, and links that carry the theme to the
// next page. The theme lives in the URL as ?theme=light or dark, the option
// every page already reads. Light is the default and is left out of links.

import type { themes } from '../page.ts';

export type Theme = typeof themes[number];

let current: Theme = 'light';

function hrefOf(page: string): string {
	return current === 'dark' ? `${page}?theme=dark` : page;
}

/** A link to another gallery page, by its relative address without a query. It follows the theme. */
export function galleryLink(page: string, text: string): HTMLAnchorElement {
	const link = document.createElement('a');
	link.dataset.galleryPage = page;
	link.href = hrefOf(page);
	link.textContent = text;
	return link;
}

/** Shows the page in `theme`, and points every gallery link and switch at it. */
export function showTheme(theme: Theme): void {
	current = theme;
	document.documentElement.dataset.theme = theme;
	for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-gallery-page]')) {
		link.href = hrefOf(link.dataset.galleryPage ?? '');
	}
	for (const control of document.querySelectorAll('.theme-switch')) {
		control.setAttribute('aria-checked', String(theme === 'dark'));
	}
}

/** The light and dark switch. It changes the page in place and writes the theme to the URL. */
export function themeSwitch(): HTMLButtonElement {
	const control = document.createElement('button');
	control.type = 'button';
	control.className = 'theme-switch';
	control.setAttribute('role', 'switch');
	control.setAttribute('aria-checked', String(current === 'dark'));
	control.textContent = 'Dark theme';
	control.addEventListener('click', () => {
		showTheme(current === 'dark' ? 'light' : 'dark');
		const url = new URL(window.location.href);
		url.searchParams.set('theme', current);
		window.history.replaceState(window.history.state, '', url);
	});
	return control;
}
