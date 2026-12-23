// The icons the SidebarNav catalog page puts in the element's slots. The
// element ships none of them: a host brings its own. These are Iconoir's
// (MIT, see THIRD_PARTY_NOTICES.md), the same ones the React reference
// substitutes for upstream's paid icons (decision 0015).

const paths = {
	home: [
		'M2 8L11.7317 3.13416C11.9006 3.04971 12.0994 3.0497 12.2683 3.13416L22 8',
		'M20 11V19C20 20.1046 19.1046 21 18 21H6C4.89543 21 4 20.1046 4 19V11',
	],
	userPlus: [
		'M17 10H20M23 10H20M20 10V7M20 10V13',
		'M1 20V19C1 15.134 4.13401 12 8 12V12C11.866 12 15 15.134 15 19V20',
		'M8 12C10.2091 12 12 10.2091 12 8C12 5.79086 10.2091 4 8 4C5.79086 4 4 5.79086 4 8C4 10.2091 5.79086 12 8 12Z',
	],
	iceCream: [
		'M14 18V20C14 21.1046 13.1046 22 12 22V22C10.8954 22 10 21.1046 10 20V18',
		'M5 12H19',
		'M7.00084 17.9994C5.89594 17.9996 5 17.1041 5 15.9992L5 8.99975C5 5.13375 8.13401 1.99975 12 1.99975C15.866 1.99975 19 5.13375 19 8.99975V15.9997C19 17.1043 18.1046 17.9997 17 17.9997C13.6669 17.9994 10.3339 17.9986 7.00084 17.9994Z',
	],
	plus: ['M6 12H12M18 12H12M12 12V6M12 12V18'],
	settings: [
		'M12 15C13.6569 15 15 13.6569 15 12C15 10.3431 13.6569 9 12 9C10.3431 9 9 10.3431 9 12C9 13.6569 10.3431 15 12 15Z',
		'M19.6224 10.3954L18.5247 7.7448L20 6L18 4L16.2647 5.48295L13.5578 4.36974L12.9353 2H10.981L10.3491 4.40113L7.70441 5.51596L6 4L4 6L5.45337 7.78885L4.3725 10.4463L2 11V13L4.40111 13.6555L5.51575 16.2997L4 18L6 20L7.79116 18.5403L10.397 19.6123L11 22H13L13.6045 19.6132L16.2551 18.5155C16.6969 18.8313 18 20 18 20L20 18L18.5159 16.2494L19.6139 13.598L21.9999 12.9772L22 11L19.6224 10.3954Z',
	],
	logOut: [
		'M12 12H19M19 12L16 15M19 12L16 9',
		'M19 6V5C19 3.89543 18.1046 3 17 3H7C5.89543 3 5 3.89543 5 5V19C5 20.1046 5.89543 21 7 21H17C18.1046 21 19 20.1046 19 19V18',
	],
} as const;

export type IconName = keyof typeof paths;

/** Iconoir draws its ice cream without round caps and joins; every other icon here has them. */
const square: readonly IconName[] = ['iceCream'];

const svgNamespace = 'http://www.w3.org/2000/svg';

/** An icon for the slot `slot`, drawn as Iconoir draws it. The element sizes it. */
export function icon(name: IconName, slot: string): SVGSVGElement {
	const svg = document.createElementNS(svgNamespace, 'svg');
	svg.setAttribute('slot', slot);
	svg.setAttribute('viewBox', '0 0 24 24');
	svg.setAttribute('fill', 'none');
	svg.setAttribute('stroke', 'currentColor');
	svg.setAttribute('stroke-width', '1.5');
	if (!square.includes(name)) {
		svg.setAttribute('stroke-linecap', 'round');
		svg.setAttribute('stroke-linejoin', 'round');
	}
	svg.setAttribute('aria-hidden', 'true');
	for (const d of paths[name]) {
		const path = document.createElementNS(svgNamespace, 'path');
		path.setAttribute('d', d);
		svg.append(path);
	}
	return svg;
}
