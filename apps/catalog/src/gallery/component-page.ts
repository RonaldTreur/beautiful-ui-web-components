// What every component page adds around its own content: the gallery's
// navigation, the theme and the controls for its URL options.

import { type PageOption, mountControls } from './controls.ts';
import { galleryNav } from './nav.ts';
import { type Theme, showTheme } from './theme.ts';

export interface ComponentPage {
	/** The page's entry on the supported list. */
	component: string;
	theme: Theme;
	/** The page's URL options other than the theme, with the choice each has now. */
	options: readonly PageOption[];
}

export function setUpComponentPage({ component, theme, options }: ComponentPage): void {
	showTheme(theme);
	// In the page's header, where nav.css lays it in the page's top margin.
	document.querySelector('.page-header')?.prepend(galleryNav({ root: './', component }));
	mountControls(options);
}
