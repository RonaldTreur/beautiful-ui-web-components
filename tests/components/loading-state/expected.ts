// Expected outcomes for the LoadingState datasets in dataset.ts. They are
// written out by hand, not derived from the component, so a fixture that
// formats or counts the time differently fails. Where the reference behaves
// differently from the approved expectation, the observed reference result
// sits beside it as `reference`, and docs/decisions/0012-loading-state.md
// records why.
//
// LoadingState has no events, so there is no event log on either side.

/** A value that differs between the approved port and the observed reference. */
export interface PerSide<Value> {
	port: Value;
	reference: Value;
}

/**
 * LOAD-01 · The elapsed time, from the moment the loader appears. Each step
 * lets the clock run on by `advance` milliseconds and names the time shown
 * then: tenths of a second, and minutes from 60 seconds on.
 */
export const elapsedSteps: ReadonlyArray<{ advance: number; shows: string }> = [
	{ advance: 0, shows: '0.0s' },
	{ advance: 99, shows: '0.0s' },
	{ advance: 1, shows: '0.1s' },
	{ advance: 12_200, shows: '12.3s' },
	{ advance: 47_600, shows: '59.9s' },
	{ advance: 100, shows: '1m 0.0s' },
	{ advance: 2_300, shows: '1m 2.3s' },
	{ advance: 537_700, shows: '10m 0.0s' },
];

/**
 * LOAD-02 · The browser slows the page's timers down, as in a background tab:
 * a minute passes and the 100ms timer runs once. Upstream counts its ticks, so
 * it shows one tenth. The port reads the clock.
 */
export const afterSlowMinute: PerSide<string> = { port: '1m 0.0s', reference: '0.1s' };

/** The text of the `surfer` variant's fallback, on both sides. */
export const videoUnavailable = 'Video unavailable';

/**
 * What the status region exposes to assistive technology, as an accessibility
 * snapshot: the label and the time, and the fallback's text when it shows.
 * The grid and the video are not exposed.
 */
export const statusSnapshot = (label: string, time: string, fallback?: string): string =>
	`- status: ${[label, time, ...(fallback === undefined ? [] : [fallback])].join(' ')}`;

/** One running animation, as tests/support/animations.ts reads it. */
export interface ExpectedMotion {
	target: 'other';
	kind: 'animation';
	duration: number;
	delay: number;
	easing: string;
}

const cell = (duration: number, delay: number): ExpectedMotion => ({ target: 'other', kind: 'animation', duration, delay, easing: 'ease-in-out' });

/** The label's shimmer: 1400ms, linear, for ever. */
export const shimmer: ExpectedMotion = { target: 'other', kind: 'animation', duration: 1400, delay: 0, easing: 'linear' };

/** The video card's entrance, when the `surfer` variant appears. */
export const cardEntrance: ExpectedMotion = { target: 'other', kind: 'animation', duration: 200, delay: 0, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' };

/**
 * The delay of each cell, in reading order. Drive and dots: a wave that moves
 * right, 90ms a column, the middle row first. Orbit: round the edge from the
 * top left, 110ms a cell; the middle cell does not move.
 */
export const driveDelays = [90, 180, 270, 0, 90, 180, 90, 180, 270];
export const orbitDelays = [0, 110, 220, 770, 330, 660, 550, 440];

/** Everything that runs in a grid variant, in the order tests/support/animations.ts sorts it. */
export function gridMotion(variant: 'drive' | 'dots' | 'orbit'): ExpectedMotion[] {
	const cells = variant === 'orbit' ? orbitDelays.map((delay) => cell(950, delay)) : driveDelays.map((delay) => cell(650, delay));
	return [...cells, shimmer].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

/**
 * The opacity of each cell, in reading order, with every animation held 300ms
 * after it began. The keyframes go from 0.15 up to 1 between
 * 0% and 18% of a cycle, stay there until 42% and are back at 0.15 by 62%,
 * each stretch eased in and out.
 */
export const opacitiesAt300: Record<'drive' | 'orbit', readonly number[]> = {
	// 650ms cycle. Delay 0 is at 46%, just past full; 90 at 32% and 180 at 18%, full; 270 at 5%, a quarter of the way up.
	drive: [1, 1, 0.27, 0.92, 1, 1, 1, 1, 0.27],
	// 950ms cycle. Delay 0 at 32% and 110 at 20%, full; 220 at 8%, nearly halfway up; the rest still wait, dim. The middle cell is 0.07.
	orbit: [1, 1, 0.53, 0.15, 0.07, 0.15, 0.15, 0.15, 0.15],
};

/** The time every animation is held at for the paired samples and screenshots. */
export const sampleTime = 300;
