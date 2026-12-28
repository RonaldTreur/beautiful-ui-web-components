// Expected outcomes for the AgentScreen datasets in dataset.ts, written out by
// hand and not derived from the component. Where the reference behaves
// differently from the approved expectation, the observed reference result
// sits beside it as `reference`, and docs/decisions/0030-agent-screen.md
// records why.

/** A value that differs between the approved port and the observed reference. */
export interface PerSide<Value> {
	port: Value;
	reference: Value;
}

/** The texts and names both sides show. */
export const texts = {
	open: 'Open',
	teach: 'Teach a task',
	end: 'End',
	collapse: 'Collapse',
	connecting: 'Connecting to agent\'s screen',
} as const;

export const captionOf = (agentName: string): string => `${agentName}'s screen`;

/** Event log entries, as the catalog page writes them. Upstream reports nothing. */
export const opened = 'open-changed {"open":true}';
export const closed = 'open-changed {"open":false}';
export const recordingStarted = 'recording-changed {"recording":true}';
export const recordingEnded = 'recording-changed {"recording":false}';

/**
 * SCREEN-02 · The time of a recording. Each step lets the clock run on by
 * `advance` milliseconds and names the time shown then.
 */
export const recordingSteps: ReadonlyArray<{ advance: number; shows: string }> = [
	{ advance: 0, shows: '00:00' },
	{ advance: 999, shows: '00:00' },
	{ advance: 1, shows: '00:01' },
	{ advance: 58_000, shows: '00:59' },
	{ advance: 999, shows: '00:59' },
	{ advance: 1, shows: '01:00' },
	{ advance: 65_000, shows: '02:05' },
];

/**
 * SCREEN-03 · A minute passes and the timer runs once, as in a background tab.
 * Upstream counts its ticks. The port reads the clock.
 */
export const afterSlowMinute: PerSide<string> = { port: '01:00', reference: '00:01' };

/** What a screen shows: an image or a video at its natural size, or neither. */
export interface ShownMedia {
	tag: 'img' | 'video';
	/** The size of the file, in pixels. A file that did not load has none. */
	natural: [number, number];
}

const image: ShownMedia = { tag: 'img', natural: [1600, 900] };
const clip: ShownMedia = { tag: 'video', natural: [640, 400] };
const broken: ShownMedia = { tag: 'img', natural: [0, 0] };

/** SCREEN-05 · The media on the card and in the viewer. Null is no media: the port then shows its placeholder. */
export const shownMedia: Record<'image' | 'clip' | 'missing' | 'none', Record<'card' | 'viewer', PerSide<ShownMedia | null>>> = {
	image: { card: { port: image, reference: image }, viewer: { port: image, reference: image } },
	clip: { card: { port: clip, reference: clip }, viewer: { port: clip, reference: clip } },
	// Upstream has no fallback for an address that fails, and none in the viewer.
	missing: { card: { port: null, reference: broken }, viewer: { port: null, reference: broken } },
	none: { card: { port: null, reference: null }, viewer: { port: null, reference: broken } },
};

/** SCREEN-08 · The inline `overflow` of `<body>` after the viewer closed, for a page that had set `scroll`. */
export const overflowAfter: PerSide<string> = { port: 'scroll', reference: '' };
