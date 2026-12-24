// The navigation every page below the start page carries: back to the start
// page, to the previous and the next supported component, and the theme
// switch.

import { componentCard } from './cards.ts';
import { supportedComponents } from './supported.ts';
import { galleryLink, themeSwitch } from './theme.ts';
import './nav.css';

export interface NavOptions {
	/** The relative address of the catalog's root from this page: `./`, or `../../` for a prototype. */
	root: string;
	/** The supported component this page shows. Left out, as on a prototype's page, previous is the last component and next the first. */
	component?: string;
}

export function galleryNav({ root, component }: NavOptions): HTMLElement {
	const nav = document.createElement('nav');
	nav.className = 'gallery-nav';
	nav.setAttribute('aria-label', 'Gallery');
	nav.append(galleryLink(root, 'All components'));

	// The list goes round: the last component is before the first. A page that is not on the list sits between the two.
	const index = component === undefined ? -1 : supportedComponents.indexOf(component);
	const count = supportedComponents.length;
	const neighbours = count === 0 ? [] : [
		{ name: supportedComponents[index < 0 ? count - 1 : (index - 1 + count) % count], prefix: 'Previous' },
		{ name: supportedComponents[index < 0 ? 0 : (index + 1) % count], prefix: 'Next' },
	];
	for (const { name, prefix } of neighbours) {
		nav.append(galleryLink(`${root}${name}.html`, `${prefix}: ${componentCard(name).title}`));
	}
	nav.append(themeSwitch());
	return nav;
}
