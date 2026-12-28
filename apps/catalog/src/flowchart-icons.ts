// The icon the Flowchart catalog page and its card on the start page put in
// the element's slots: upstream's own cone glyph, for each step card and each
// first chip of a condition row. The element ships none: a host brings its own.

import type { BuiFlowchart } from 'beautiful-ui-web-components/components/flowchart';
import type { Flow } from '../../../tests/components/flowchart/dataset.ts';

const svgNamespace = 'http://www.w3.org/2000/svg';

const conePaths = ['m7 11 4.08 10.35a1 1 0 0 0 1.84 0L17 11', 'M17 7A5 5 0 0 0 7 7', 'M17 7a2 2 0 0 1 0 4H7a2 2 0 0 1 0-4'];

/** Slots an icon for each step card and each condition row that has none yet. */
export function slotIcons(element: BuiFlowchart, { steps }: Flow): void {
	const slots = steps.flatMap(({ id, conditions }) => conditions?.map((row) => `source-icon-${row.id}`) ?? [`icon-${id}`]);
	for (const slot of slots) {
		if ([...element.children].some((child) => child.slot === slot)) {
			continue;
		}
		const icon = document.createElementNS(svgNamespace, 'svg');
		icon.setAttribute('slot', slot);
		icon.setAttribute('viewBox', '0 0 24 24');
		icon.setAttribute('aria-hidden', 'true');
		icon.classList.add('flowchart-icon');
		for (const d of conePaths) {
			const path = document.createElementNS(svgNamespace, 'path');
			path.setAttribute('d', d);
			icon.append(path);
		}
		element.append(icon);
	}
}
