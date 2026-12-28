// The SelectionActions datasets. The React reference route and the catalog page
// both import this file, so each side renders exactly the same input.
//
// `demo` holds the content upstream's SelectionActions ships as its defaults
// (components/primitives/SelectionActions.tsx at d89776f): its passage, its
// rewrite and its five actions. The other data is made up for the scenarios.
// All of it is synthetic.

/** The names of the glyphs both fixtures draw for the actions. */
export type DemoIcon = 'question' | 'spark' | 'scissor' | 'smile' | 'text';

export interface DemoAction {
	/** The port's id. Upstream's own id is its visible label. */
	readonly id: string;
	readonly label: string;
	readonly busyLabel?: string;
	readonly icon: DemoIcon;
	/** The string upstream reports for the action. Upstream does nothing for one without it, and neither do the fixtures' hosts. */
	readonly action?: string;
}

export interface SelectionActionsDataset {
	readonly before: string;
	readonly selected: string;
	readonly after: string;
	/** What the fixture's host writes in place of the selected text, whatever is asked. */
	readonly rewrite: string;
	readonly primary: readonly DemoAction[];
	readonly more: readonly DemoAction[];
}

/**
 * How long upstream thinks before the rewrite streams, in milliseconds. It
 * runs that timer inside the component. The port has none: the catalog's
 * fixture is the host that follows it.
 */
export const thinkingTime = 700;

/** The bar appears this long after the component mounts, in milliseconds. */
export const appearDelay = 280;

/** The reveal shows this many characters each tick, and a tick takes this many milliseconds. */
export const reveal = { characters: 2, tick: 9 } as const;

/** How long the reveal of `text` takes. */
export function revealTime(text: string): number {
	return Math.ceil(text.length / reveal.characters) * reveal.tick;
}

export const demo: SelectionActionsDataset = {
	before: 'Pistachio holds the top slot all weekend. ',
	selected: 'Churn it first thing Saturday so the batch has time to firm up before the afternoon rush.',
	after: '',
	rewrite: 'Churn pistachio first thing Saturday so the batch has time to fully firm before the afternoon rush.',
	primary: [
		{ id: 'explain', label: 'Explain', icon: 'question' },
		{ id: 'improve', label: 'Improve', busyLabel: 'Improving', icon: 'spark', action: 'Improve' },
	],
	more: [
		{ id: 'shorten', label: 'Shorten', busyLabel: 'Shortening', icon: 'scissor', action: 'Shorten' },
		{ id: 'tone', label: 'Tone', busyLabel: 'Changing tone', icon: 'smile', action: 'Change tone' },
		{ id: 'grammar', label: 'Grammar', icon: 'text', action: 'Fix grammar' },
	],
};

/** Labels longer than upstream's limits leave room for, on a short passage. */
export const long: SelectionActionsDataset = {
	before: 'The freezer list is short this week. ',
	selected: 'Order more mint.',
	after: '',
	rewrite: 'Order twelve more tubs of mint chip before Thursday, so the weekend stand does not run out.',
	primary: [
		{ id: 'explain', label: 'Explain this sentence', icon: 'question' },
		{ id: 'improve', label: 'Improve the wording', busyLabel: 'Improving the wording', icon: 'spark', action: 'Improve' },
	],
	more: [
		{ id: 'shorten', label: 'Shorten', busyLabel: 'Shortening', icon: 'scissor', action: 'Shorten' },
		{ id: 'tone', label: 'Change the tone of voice', icon: 'smile', action: 'Change tone' },
	],
};

export const selectionActionsDatasets = {
	demo,
	long,
} as const satisfies Record<string, SelectionActionsDataset>;

export type SelectionActionsDatasetName = keyof typeof selectionActionsDatasets;

/** The datasets a fixture URL can name with ?dataset=. The first is the default. */
export const selectionActionsDatasetNames: readonly SelectionActionsDatasetName[] = ['demo', 'long'];
