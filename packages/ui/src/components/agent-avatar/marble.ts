// What a name turns into: a flavor and a seed that lays out the balls.
// Ported from Beautiful UI at d89776f, components/primitives/AgentAvatar.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.

import { isBlank } from '../../internal/text.js';

/** `hue` and `chroma` tint the glass, `balls` holds the hues of the balls inside, the first of them the marble's own. */
export interface Flavor {
	readonly hue: number;
	readonly chroma: number;
	readonly balls: readonly [number, number, number, number];
	readonly ballLightness: number;
	readonly ballChroma: number;
	readonly glassLightness: number;
}

/** Upstream's eight, in its order, which the seed picks from: Blueberry, Pistachio, Sherbet, Bubblegum, Ube, Lemon, Mint and Licorice. */
const flavors: readonly Flavor[] = [
	{ hue: 258, chroma: 0.2, balls: [268, 255, 285, 330], ballLightness: 0.72, ballChroma: 0.17, glassLightness: 0.94 },
	{ hue: 145, chroma: 0.15, balls: [145, 130, 35, 170], ballLightness: 0.82, ballChroma: 0.15, glassLightness: 0.96 },
	{ hue: 45, chroma: 0.17, balls: [45, 30, 75, 20], ballLightness: 0.78, ballChroma: 0.16, glassLightness: 0.95 },
	{ hue: 355, chroma: 0.17, balls: [355, 330, 15, 250], ballLightness: 0.74, ballChroma: 0.17, glassLightness: 0.95 },
	{ hue: 296, chroma: 0.17, balls: [295, 270, 330, 250], ballLightness: 0.7, ballChroma: 0.17, glassLightness: 0.93 },
	{ hue: 98, chroma: 0.16, balls: [98, 90, 75, 105], ballLightness: 0.86, ballChroma: 0.16, glassLightness: 0.95 },
	{ hue: 172, chroma: 0.12, balls: [172, 160, 200, 145], ballLightness: 0.8, ballChroma: 0.13, glassLightness: 0.95 },
	{ hue: 262, chroma: 0.012, balls: [262, 262, 262, 262], ballLightness: 0.22, ballChroma: 0.01, glassLightness: 0.92 },
];

export type Rgb = [number, number, number];

export interface Marble {
	readonly flavor: Flavor;
	/** Lays out the balls, and sets where the swirl starts. */
	readonly seed: number;
	readonly glassColor: Rgb;
	readonly ballColors: readonly Rgb[];
}

/** FNV-1a over the UTF-16 units. */
function hash(text: string): number {
	let value = 0x811c9dc5;
	for (let index = 0; index < text.length; index++) {
		value ^= text.charCodeAt(index);
		value = Math.imul(value, 0x01000193);
	}
	return value >>> 0;
}

/** Mulberry32: numbers from 0 up to 1. */
function randomFrom(seed: number): () => number {
	let state = seed;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
		mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
		return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
	};
}

/** oklch to sRGB, each channel from 0 to 1, as the shader takes it. */
function oklchToRgb(lightness: number, chroma: number, hue: number): Rgb {
	const a = chroma * Math.cos((hue * Math.PI) / 180);
	const b = chroma * Math.sin((hue * Math.PI) / 180);
	const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
	const gamma = (value: number): number => {
		const clamped = Math.min(1, Math.max(0, value));
		return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
	};
	return [
		gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
		gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
		gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
	];
}

/** The text a marble grows from. Two avatars with the same text have the same marble. */
export function seedText(name: string, salt: number): string {
	return `${isBlank(name) ? 'agent' : name.trim().toLowerCase()}·${salt}`;
}

export function growMarble(text: string): Marble {
	const random = randomFrom(hash(text));
	const flavor = flavors[Math.floor(random() * flavors.length)];
	// Upstream skips four: later numbers are better mixed.
	for (let skipped = 0; skipped < 4; skipped++) {
		random();
	}
	return {
		flavor,
		seed: random() * 100,
		glassColor: oklchToRgb(flavor.glassLightness, flavor.chroma * 0.35, flavor.hue),
		ballColors: flavor.balls.map((hue) => oklchToRgb(flavor.ballLightness, flavor.ballChroma, hue)),
	};
}
