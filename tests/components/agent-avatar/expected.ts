// Expected outcomes for the AgentAvatar datasets in dataset.ts, written out by
// hand and not derived from the component. docs/decisions/0035-agent-avatar.md
// records where the sides differ.

import type { AvatarState } from './dataset.ts';

/** A value that differs between the approved port and the observed reference. */
export interface PerSide<Value> {
	port: Value;
	reference: Value;
}

/** AVATAR-01 · The accessible names of `demo` with the state `waiting`, in order. */
export const demoNames: PerSide<readonly string[]> = {
	port: [
		'Scoop Ops\'s avatar, waiting for you',
		'Scoop Ops\'s avatar, waiting for you',
		'Scoop Ops\'s avatar, waiting for you',
		'Scoop Ops\'s avatar',
		'Flavor Lab\'s avatar',
		'Books\'s avatar, waiting for you',
		'Freezer Watch\'s avatar, working',
		'Weekend Planner\'s avatar',
	],
	// The state reaches no assistive technology.
	reference: [
		'Scoop Ops\'s avatar',
		'Scoop Ops\'s avatar',
		'Scoop Ops\'s avatar',
		'Scoop Ops\'s avatar',
		'Flavor Lab\'s avatar',
		'Books\'s avatar',
		'Freezer Watch\'s avatar',
		'Weekend Planner\'s avatar',
	],
};

/** AVATAR-01 · The names of `blank`: an empty name, white space and "agent". */
export const blankNames: PerSide<readonly string[]> = {
	port: ['Agent\'s avatar', 'Agent\'s avatar', 'agent\'s avatar'],
	reference: ['\'s avatar', '\'s avatar', 'agent\'s avatar'],
};

/** AVATAR-02 · The badge of each size: its box in the avatar and its ring, in pixels. */
export const badges: Readonly<Record<number, { x: number; y: number; size: number; ring: string }>> = {
	28: { x: 20.24, y: 1.76, size: 6, ring: '2px' },
	44: { x: 33.02, y: 3.98, size: 7, ring: '2px' },
	48: { x: 35.84, y: 4.16, size: 8, ring: '2px' },
	104: { x: 80.32, y: 11.68, size: 12, ring: '2px' },
};

/** AVATAR-02 · Which states show the badge and hop. */
export const waits: Readonly<Record<AvatarState, boolean>> = { idle: false, working: false, waiting: true };

/** One running animation, as tests/support/animations.ts reads it. */
export const hop = { target: 'other', kind: 'animation', duration: 1800, delay: 0, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' };

export const badgeFade = { target: 'other', kind: 'transition opacity', duration: 200, delay: 0, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' };

/** The hop: how far up the marble is, in shares of its size, at some times into its 1800ms. */
export const hopHeights: ReadonlyArray<{ at: number; height: number }> = [
	{ at: 0, height: 0 },
	{ at: 450, height: 0.04 },
	{ at: 1080, height: 0 },
	{ at: 1500, height: 0 },
];
