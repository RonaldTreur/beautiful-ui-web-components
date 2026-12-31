// The navigation every page below the start page carries: back to the start
// page, to the previous and the next supported component, and the theme
// switch.

import { componentCard } from './cards.ts';
import { supportedComponents } from './supported.ts';
import { galleryLink, themeSwitch } from './theme.ts';
import './nav.css';

export interface NavOptions {
	/** The supported component this page shows. */
	component: string;
}

export function galleryNav({ component }: NavOptions): HTMLElement {
	const nav = document.createElement('nav');
	nav.className = 'gallery-nav';
	nav.setAttribute('aria-label', 'Gallery');
	nav.append(galleryLink('./', 'All components'));

	// The list goes round: the last component is before the first.
	const index = supportedComponents.indexOf(component);
	const count = supportedComponents.length;
	const neighbours = [
		{ name: supportedComponents[(index - 1 + count) % count], prefix: 'Previous' },
		{ name: supportedComponents[(index + 1) % count], prefix: 'Next' },
	];
	for (const { name, prefix } of neighbours) {
		nav.append(galleryLink(`./${name}.html`, `${prefix}: ${componentCard(name).title}`));
	}
	nav.append(themeSwitch());
	return nav;
}
