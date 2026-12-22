// The ThinkingState datasets. The React reference route and the catalog page
// both import this file, so each side renders exactly the same input.
//
// `steps`, `reasoning`, `search` and `coding` hold the content upstream's
// ThinkingState ships as its four built-in variants
// (components/primitives/ThinkingState.tsx at d89776f): their rows and their
// labels, and for `search` its query and its fixed "+7 more" line. Upstream has
// no prop for those two, so they must stay as upstream has them. The other
// data is made up for the scenarios. All of it is synthetic.

export type ThinkingVariant = 'steps' | 'reasoning' | 'search' | 'coding';

/** A row, in upstream's shape. */
export interface ThinkingRow {
	readonly primary: string;
	readonly secondary?: string;
	readonly mono?: boolean;
	readonly add?: number;
	readonly del?: number;
	readonly href?: string;
}

export interface ThinkingLabels {
	readonly active: string;
	readonly done: string;
	/** The line below the rows of the `search` variant. */
	readonly more?: string;
}

export interface ThinkingStateDataset {
	readonly variant: ThinkingVariant;
	readonly rows: readonly ThinkingRow[];
	readonly labels: ThinkingLabels;
	/** The query line of the `search` variant. */
	readonly query?: string;
}

/**
 * Upstream's timeline, `STAGES`, as the time each stage lasts. Upstream runs
 * it inside the component. The port has none: the catalog's fixture is the
 * host that follows it (decision 0011).
 * - 0ms: the trace is closed.
 * - 800ms: the trace opens, with no rows.
 * - 1400ms: the first two rows.
 * - 3200ms: every row, and the trace settles.
 * - 5800ms: the trace closes. The element does this itself, 2600ms after it settles.
 */
export const timeline = {
	opens: 800,
	firstRows: 600,
	settles: 1800,
	closes: 2600,
	/** How many rows the first batch shows. */
	firstBatch: 2,
} as const;

export const steps: ThinkingStateDataset = {
	variant: 'steps',
	rows: [
		{ primary: 'Reading flavor briefs' },
		{ primary: 'Scanning supplier lists' },
		{ primary: 'Comparing tasting notes', secondary: '6 flavors' },
		{ primary: 'Writing the scoop report' },
	],
	labels: { active: 'Thinking', done: 'Thought for 4 seconds' },
};

export const reasoning: ThinkingStateDataset = {
	variant: 'reasoning',
	rows: [
		{ primary: 'Summer demand spikes for stone-fruit flavors — peach and apricot lead.' },
		{ primary: 'I should check cone inventory before promoting a waffle-bowl special.' },
	],
	labels: { active: 'Thinking', done: 'Thought for 4 seconds' },
};

export const search: ThinkingStateDataset = {
	variant: 'search',
	rows: [
		{ primary: 'Joy Cone', secondary: 'joycone.com', href: 'https://joycone.com/fs_products/waffle-cones/' },
		{ primary: 'WebstaurantStore', secondary: 'webstaurantstore.com', href: 'https://www.webstaurantstore.com/ice-cream-shop-supplies.html' },
		{ primary: 'The Konery', secondary: 'thekonery.com', href: 'https://www.thekonery.com/' },
	],
	labels: { active: 'Searching the web', done: 'Searched the web', more: '+7 more' },
	query: 'best waffle cone supplier',
};

export const coding: ThinkingStateDataset = {
	variant: 'coding',
	rows: [
		{ primary: 'Read', secondary: 'flavors.ts', mono: true },
		{ primary: 'Edit', secondary: 'ChurnSchedule.tsx', mono: true, add: 74, del: 41 },
		{ primary: 'Run', secondary: 'npm run freeze', mono: true },
	],
	labels: { active: 'Running tools', done: 'Ran 3 tools' },
};

/**
 * A tool trace that reads two files: two rows share the text "Read". Upstream
 * keys its rows, and remembers the pressed one, by that text.
 */
export const repeated: ThinkingStateDataset = {
	variant: 'coding',
	rows: [
		{ primary: 'Read', secondary: 'flavors.ts', mono: true },
		{ primary: 'Read', secondary: 'suppliers.ts', mono: true },
		{ primary: 'Edit', secondary: 'ChurnSchedule.tsx', mono: true, add: 12, del: 3 },
	],
	labels: { active: 'Running tools', done: 'Ran 3 tools' },
};

export const thinkingStateDatasets = {
	steps,
	reasoning,
	search,
	coding,
	repeated,
} as const satisfies Record<string, ThinkingStateDataset>;

export type ThinkingStateDatasetName = keyof typeof thinkingStateDatasets;

/** The datasets a fixture URL can name with ?dataset=. The first is the default. */
export const thinkingStateDatasetNames: readonly ThinkingStateDatasetName[] = ['steps', 'reasoning', 'search', 'coding', 'repeated'];

/** The icons a fixture URL can name with ?icon=. `custom` replaces the sparkle in the header. */
export const iconNames = ['default', 'custom'] as const;
export type IconName = typeof iconNames[number];

/** The custom icon's one path, drawn in a 24 by 24 box, 16px wide, in the header's ink. */
export const customIconPath = 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zm0 4v5l3.5 2';

/** Port only: data for cases the reference has no counterpart for. */
export const unusualData = {
	/** Sources of which only the last may become a link: a script URL, another scheme and a relative path come first. */
	unsafeSources: [
		{ primary: 'Script link', secondary: 'script.example', href: 'javascript:alert(1)' },
		{ primary: 'File share', secondary: 'files.example', href: 'ftp://files.example/report.csv' },
		{ primary: 'Relative link', secondary: 'relative.example', href: '/reports/june' },
		{ primary: 'Plain link', secondary: 'plain.example', href: 'http://plain.example/' },
	],
	/** Rows whose text shows nothing: one that is a link, and one that is not. */
	blankSources: [
		{ primary: ' ', href: 'https://blank.example/' },
		{ primary: '\u200b' },
	],
	/** A row with only lines removed, and one with only lines added. */
	counts: [
		{ primary: 'Edit', secondary: 'removed.ts', mono: true, del: 9 },
		{ primary: 'Edit', secondary: 'added.ts', mono: true, add: 4 },
	],
} as const satisfies Record<string, readonly ThinkingRow[]>;
