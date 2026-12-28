// The icons the SelectionActions catalog page puts in the element's slots. The
// element ships none of them: a host brings its own. These are Iconoir's (MIT,
// see THIRD_PARTY_NOTICES.md), the same ones upstream's demo passes, drawn with
// upstream's stroke.

import type { DemoAction, DemoIcon } from '../../../tests/components/selection-actions/dataset.ts';

const paths: Record<DemoIcon, readonly string[]> = {
	question: [
		'M9 9C9 5.49997 14.5 5.5 14.5 9C14.5 11.5 12 10.9999 12 13.9999',
		'M12 18.01L12.01 17.9989',
		'M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 13.8214 2.48697 15.5291 3.33782 17L2.5 21.5L7 20.6622C8.47087 21.513 10.1786 22 12 22Z',
	],
	spark: ['M3 12C9.26752 12 12 9.36306 12 3C12 9.36306 14.7134 12 21 12C14.7134 12 12 14.7134 12 21C12 14.7134 9.26752 12 3 12Z'],
	scissor: [
		'M7.23611 7C7.71115 6.46924 8 5.76835 8 5C8 3.34315 6.65685 2 5 2C3.34315 2 2 3.34315 2 5C2 6.65685 3.34315 8 5 8C5.8885 8 6.68679 7.61375 7.23611 7ZM7.23611 7L20 18',
		'M7.23611 17C7.71115 17.5308 8 18.2316 8 19C8 20.6569 6.65685 22 5 22C3.34315 22 2 20.6569 2 19C2 17.3431 3.34315 16 5 16C5.8885 16 6.68679 16.3863 7.23611 17ZM7.23611 17L20 6',
	],
	smile: [
		'M10 9H8M16 9H14M2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12Z',
		'M16.5 14.5C16.5 14.5 15 16.5 12 16.5C9 16.5 7.5 14.5 7.5 14.5',
	],
	text: [
		'M12 8L12 16M12 8H8M12 8H16',
		'M21 13.5V19C21 20.1046 20.1046 21 19 21H5C3.89543 21 3 20.1046 3 19V13.5M21 10.5V5C21 3.89543 20.1046 3 19 3H5C3.89543 3 3 3.89543 3 5V10.5',
		'M19.5 13.5V10.5H22.5V13.5H19.5Z',
		'M1.5 13.5V10.5H4.5V13.5H1.5Z',
	],
};

const svgNamespace = 'http://www.w3.org/2000/svg';

/** The icon of `action`, for its slot. The element sizes it. */
export function actionIcon({ id, icon }: DemoAction): SVGSVGElement {
	const svg = document.createElementNS(svgNamespace, 'svg');
	svg.setAttribute('slot', `action-icon-${id}`);
	svg.setAttribute('viewBox', '0 0 24 24');
	svg.setAttribute('fill', 'none');
	svg.setAttribute('stroke', 'currentColor');
	svg.setAttribute('stroke-width', '1.8');
	svg.setAttribute('stroke-linejoin', 'round');
	svg.setAttribute('aria-hidden', 'true');
	paths[icon].forEach((d, index) => {
		const path = document.createElementNS(svgNamespace, 'path');
		path.setAttribute('d', d);
		// Iconoir gives the spark, and the boxes around its text, no round caps.
		if (icon !== 'spark' && (icon !== 'text' || index === 0)) {
			path.setAttribute('stroke-linecap', 'round');
		}
		svg.append(path);
	});
	return svg;
}
