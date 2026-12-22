// Expected outcomes for the ThinkingState datasets in dataset.ts. They are
// written out by hand, not derived from the dataset, so a fixture that drops,
// repeats or reorders rows fails. Where the reference behaves differently from
// the approved expectation, the observed reference result sits beside it as
// `reference`, and docs/decisions/0011-thinking-state.md records why.
//
// Both fixtures log events in the same shape: the catalog page logs the
// element's events, and the reference route logs upstream's onSettled callback
// as `settled`. Upstream has no callback for a pressed row, so only the port
// logs `row-toggled`.

/** An event as either fixture logs it: its type and its detail. */
export type LoggedEvent =
	| { type: 'settled'; detail: null }
	| { type: 'row-toggled'; detail: { index: number; pressed: boolean } };

export const settled: LoggedEvent = { type: 'settled', detail: null };
export const rowToggled = (index: number, pressed: boolean): LoggedEvent => ({ type: 'row-toggled', detail: { index, pressed } });

/** Where a fixture's focus is, in terms a scenario can compare across sides. */
export type FocusPlace = 'page' | `button ${string}` | `link ${string}` | 'elsewhere';

/** Upstream's timeline, in milliseconds from the start. */
export const times = {
	opens: 800,
	firstRows: 1400,
	settles: 3200,
	closes: 5800,
} as const;

/** What one variant shows through the timeline. Each `trace` lists the texts below the header, in order. */
export interface TimelineExpectation {
	/** The dataset the fixture opens with, and the scenario's ID. */
	dataset: 'steps' | 'reasoning' | 'search' | 'coding';
	id: string;
	active: string;
	done: string;
	/** From 0, closed, and from 800ms, open: before any row. */
	empty: readonly string[];
	/** From 1400ms: the first two rows. */
	firstRows: readonly string[];
	/** From 3200ms: every row, settled. */
	allRows: readonly string[];
}

/** THINK-01 to THINK-04 · Each variant through upstream's timeline. */
export const timelines: readonly TimelineExpectation[] = [
	{
		dataset: 'steps',
		id: 'THINK-01',
		active: 'Thinking',
		done: 'Thought for 4 seconds',
		empty: [],
		firstRows: ['Reading flavor briefs', 'Scanning supplier lists'],
		allRows: ['Reading flavor briefs', 'Scanning supplier lists', 'Comparing tasting notes', '6 flavors', 'Writing the scoop report'],
	},
	{
		dataset: 'reasoning',
		id: 'THINK-02',
		active: 'Thinking',
		done: 'Thought for 4 seconds',
		empty: [],
		// Reasoning has two rows, so the first batch is all of them.
		firstRows: [
			'Summer demand spikes for stone-fruit flavors — peach and apricot lead.',
			'I should check cone inventory before promoting a waffle-bowl special.',
		],
		allRows: [
			'Summer demand spikes for stone-fruit flavors — peach and apricot lead.',
			'I should check cone inventory before promoting a waffle-bowl special.',
		],
	},
	{
		dataset: 'search',
		id: 'THINK-03',
		active: 'Searching the web',
		done: 'Searched the web',
		// The query is there from the start.
		empty: ['best waffle cone supplier'],
		firstRows: ['best waffle cone supplier', 'Joy Cone', 'joycone.com', 'WebstaurantStore', 'webstaurantstore.com'],
		// The line below the sources arrives with the last of them.
		allRows: ['best waffle cone supplier', 'Joy Cone', 'joycone.com', 'WebstaurantStore', 'webstaurantstore.com', 'The Konery', 'thekonery.com', '+7 more'],
	},
	{
		dataset: 'coding',
		id: 'THINK-04',
		active: 'Running tools',
		done: 'Ran 3 tools',
		empty: [],
		firstRows: ['Read', 'flavors.ts', 'Edit', 'ChurnSchedule.tsx', '+74', '−41'],
		allRows: ['Read', 'flavors.ts', 'Edit', 'ChurnSchedule.tsx', '+74', '−41', 'Run', 'npm run freeze'],
	},
];

/**
 * The header before the trace opens. Upstream's demo is working from the
 * start and stays closed for 800ms. The port's trace is open whenever it
 * works, so its host sets `working` at 800ms, and until then the element is a
 * trace that is not working: it shows the done label (decision 0011).
 */
export const headerBeforeOpening = (timeline: TimelineExpectation, side: 'port' | 'reference'): string =>
	side === 'port' ? timeline.done : timeline.active;

/** THINK-03 · The sources of the search variant are links that open in a new tab. */
export const sourceLinks = [
	{ name: 'Joy Cone', href: 'https://joycone.com/fs_products/waffle-cones/' },
	{ name: 'WebstaurantStore', href: 'https://www.webstaurantstore.com/ice-cream-shop-supplies.html' },
	{ name: 'The Konery', href: 'https://www.thekonery.com/' },
] as const;

/**
 * THINK-06 · Pressing rows of the coding variant: one row is pressed at a
 * time, and pressing the pressed row releases it. Each step names the row to
 * press and what is pressed after it, as "false" or "true" for Read, Edit and
 * Run. Only the port reports the press.
 */
export const think06 = {
	steps: [
		{ press: 'Edit', pressed: ['false', 'true', 'false'] },
		{ press: 'Run', pressed: ['false', 'false', 'true'] },
		{ press: 'Run', pressed: ['false', 'false', 'false'] },
	],
	events: {
		port: [rowToggled(1, true), rowToggled(2, true), rowToggled(2, false)],
		reference: [],
	},
} as const;

/**
 * THINK-07 · Two rows share the text "Read". Upstream remembers the pressed
 * row by its text, so pressing the second presses both. The port presses the
 * one row, and reports its index.
 */
export const think07 = {
	rows: ['Read', 'flavors.ts', 'Read', 'suppliers.ts', 'Edit', 'ChurnSchedule.tsx', '+12', '−3'],
	// After pressing the second "Read": what is pressed, for Read, Read and Edit.
	pressed: {
		port: ['false', 'true', 'false'],
		reference: ['true', 'true', 'false'],
	},
	events: {
		port: [rowToggled(1, true)],
		reference: [],
	},
} as const;

/** THINK-08 · The host gives a longer list after the trace settled: the rows that were there stay, with what was pressed. */
export const think08 = {
	added: { primary: 'Test', secondary: 'npm test', mono: true },
	rows: ['Read', 'flavors.ts', 'Edit', 'ChurnSchedule.tsx', '+74', '−41', 'Run', 'npm run freeze', 'Test', 'npm test'],
	pressed: ['false', 'true', 'false', 'false'],
} as const;

/** THINK-09 · The host changes the labels: the header shows the new one for its state. */
export const think09 = {
	labels: { active: 'Working on it', done: 'Done in 2 seconds' },
} as const;
