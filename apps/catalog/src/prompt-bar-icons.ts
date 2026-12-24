// The icons the PromptBar catalog page and its card on the start page put in
// the element's slots: one for each source's row. The element ships none of
// them: a host brings its own.

import type { BuiPromptBar } from 'beautiful-ui-web-components/components/prompt-bar';
import type { PromptSource } from '../../../tests/components/prompt-bar/dataset.ts';

const svgNamespace = 'http://www.w3.org/2000/svg';

/**
 * The path of each source's icon, drawn at 15px with a 1.8 stroke. The first
 * four are upstream's own glyphs. Upstream draws the marks of three products
 * for the others. The catalog draws a neutral glyph for each (decision 0017):
 * Iconoir's nib, hashtag and mail (MIT, see THIRD_PARTY_NOTICES.md).
 */
const iconPaths: Record<string, readonly string[]> = {
	attach: ['m21.4 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48'],
	scoop: ['M4 20V10M10 20V4M16 20v-7M22 20H2'],
	flavors: ['M12 2 2 7l10 5 10-5-10-5z', 'M2 17l10 5 10-5M2 12l10 5 10-5'],
	web: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z'],
	figma: [
		'M17.6744 11.4075L15.7691 17.1233C15.7072 17.309 15.5586 17.4529 15.3709 17.5087L3.69348 20.9803C3.22819 21.1186 2.79978 20.676 2.95328 20.2155L6.74467 8.84131C6.79981 8.67588 6.92419 8.54263 7.08543 8.47624L12.472 6.25822C12.696 6.166 12.9535 6.21749 13.1248 6.38876L17.5294 10.7935C17.6901 10.9542 17.7463 11.1919 17.6744 11.4075Z',
		'M3.2959 20.6016L9.65986 14.2376',
		'M17.7917 11.0557L20.6202 8.22724C21.4012 7.44619 21.4012 6.17986 20.6202 5.39881L18.4989 3.27749C17.7178 2.49645 16.4515 2.49645 15.6704 3.27749L12.842 6.10592',
		'M11.7814 12.1163C11.1956 11.5305 10.2458 11.5305 9.66004 12.1163C9.07426 12.7021 9.07426 13.6519 9.66004 14.2376C10.2458 14.8234 11.1956 14.8234 11.7814 14.2376C12.3671 13.6519 12.3671 12.7021 11.7814 12.1163Z',
	],
	slack: ['M10 3L6 21', 'M20.5 16H2.5', 'M22 7H4', 'M18 3L14 21'],
	gmail: ['M7 9L12 12.5L17 9', 'M2 17V7C2 5.89543 2.89543 5 4 5H20C21.1046 5 22 5.89543 22 7V17C22 18.1046 21.1046 19 20 19H4C2.89543 19 2 18.1046 2 17Z'],
};

/** The icon every other source gets. */
const fallbackIcon: readonly string[] = ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z'];

/** Slots an icon for each source that has none yet: the host's part of a source row. */
export function slotIcons(element: BuiPromptBar, sources: readonly PromptSource[]): void {
	for (const { key } of sources) {
		const slot = `source-icon-${key}`;
		if ([...element.children].some((child) => child.slot === slot)) {
			continue;
		}
		const icon = document.createElementNS(svgNamespace, 'svg');
		icon.setAttribute('slot', slot);
		icon.setAttribute('viewBox', '0 0 24 24');
		icon.setAttribute('aria-hidden', 'true');
		icon.classList.add('source-icon');
		for (const d of iconPaths[key] ?? fallbackIcon) {
			const path = document.createElementNS(svgNamespace, 'path');
			path.setAttribute('d', d);
			icon.append(path);
		}
		element.append(icon);
	}
}
