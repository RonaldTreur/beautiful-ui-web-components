// Expected outcomes for the SelectionActions datasets in dataset.ts. They are
// written out by hand, not derived from the dataset, so a fixture that drops
// or reorders a text or an action fails. Where the reference behaves
// differently from the approved expectation, the observed reference result
// sits beside it as `reference`, and docs/decisions/0034-selection-actions.md
// records why.
//
// Both fixtures log events in the same shape: the catalog page logs the
// element's events, and the reference route logs upstream's onAction callback
// as `action-requested`. Upstream does not report Keep and Discard, and does
// not say that a request is a retry.

/** An event as either fixture logs it: its type and its detail. */
export type LoggedEvent =
	| { type: 'action-requested'; detail: { id: string | null; prompt: string | null; retry: boolean } }
	| { type: 'rewrite-kept'; detail: { text: string } }
	| { type: 'rewrite-discarded'; detail: null };

export const actionRequested = (id: string, retry = false): LoggedEvent => ({ type: 'action-requested', detail: { id, prompt: null, retry } });
export const promptRequested = (prompt: string, retry = false): LoggedEvent => ({ type: 'action-requested', detail: { id: null, prompt, retry } });
export const rewriteKept = (text: string): LoggedEvent => ({ type: 'rewrite-kept', detail: { text } });
export const rewriteDiscarded: LoggedEvent = { type: 'rewrite-discarded', detail: null };

/** Where a fixture's focus is, in terms a scenario can compare across sides. */
export type FocusPlace = 'page' | 'field' | 'busy text' | `button ${string}` | 'elsewhere';

/** What a person sees: the whole paragraph, its highlighted part, and the bar's controls or its busy text. */
export interface Shown {
	passage: string;
	highlighted: string;
	bar: readonly string[];
}

const before = 'Pistachio holds the top slot all weekend. ';
export const original = 'Churn it first thing Saturday so the batch has time to firm up before the afternoon rush.';
export const rewritten = 'Churn pistachio first thing Saturday so the batch has time to fully firm before the afternoon rush.';

const shown = (highlighted: string, ...bar: string[]): Shown => ({ passage: before + highlighted, highlighted, bar });

/** The names of the bar's controls, in order, in each of its states. */
const collapsedBar = ['Describe edits', 'Explain', 'Improve', 'Show more actions'];
const expandedBar = ['Explain', 'Improve', 'Shorten', 'Tone', 'Grammar', 'Show fewer actions'];
const draftedBar = ['Describe edits', 'Send edit instruction'];
const resultBar = ['Keep', 'Discard', 'Try again'];

/** SELECT-01 · The passage shows at once, and the bar 280ms later. */
export const select01 = {
	start: shown(original, ...collapsedBar),
	delay: 280,
} as const;

/** SELECT-02 · Expand and collapse. */
export const select02 = {
	expanded: shown(original, ...expandedBar),
	collapsed: shown(original, ...collapsedBar),
} as const;

/**
 * SELECT-03 · An action from the press to the result. `partial` is what shows
 * after 25 ticks of the reveal: 50 characters.
 */
export const select03 = {
	thinking: shown(original, 'Improving…'),
	partialTicks: 25,
	partial: shown('Churn pistachio first thing Saturday so the batch ', 'Improving…'),
	/** The rewrite has 99 characters, so the 50th tick shows the last one. */
	ticks: 50,
	lastPartial: shown('Churn pistachio first thing Saturday so the batch has time to fully firm before the afternoon rush', 'Improving…'),
	result: shown(rewritten, ...resultBar),
	events: [actionRequested('improve')],
} as const;

/** SELECT-04 · Try again repeats the action. Only the port says so. */
export const select04 = {
	events: {
		port: [actionRequested('improve'), actionRequested('improve', true)],
		reference: [actionRequested('improve'), actionRequested('improve')],
	},
} as const;

/** SELECT-05 · Keep. The port's host applies the rewrite. Upstream shows the original again and tells nobody. */
export const select05 = {
	shown: {
		port: shown(rewritten, ...collapsedBar),
		reference: shown(original, ...collapsedBar),
	},
	events: {
		port: [actionRequested('improve'), rewriteKept(rewritten)],
		reference: [actionRequested('improve')],
	},
} as const;

/** SELECT-06 · Discard shows the original on both sides. Only the port reports it. */
export const select06 = {
	shown: shown(original, ...collapsedBar),
	events: {
		port: [actionRequested('improve'), rewriteDiscarded],
		reference: [actionRequested('improve')],
	},
} as const;

/** SELECT-07 · A typed instruction with white space around it, sent with Enter and with the button. */
export const select07 = {
	typed: '  Make it warmer ',
	drafted: shown(original, ...draftedBar),
	thinking: shown(original, 'Editing…'),
	result: shown(rewritten, ...resultBar),
	events: [promptRequested('Make it warmer')],
	/** Focus once the bar is busy. Upstream unmounts the control that has it. */
	focus: { port: 'busy text', reference: 'page' },
} as const;

/** SELECT-08 · Extra actions, with and without a busy label of their own. The bar has collapsed when it comes back. */
export const select08 = {
	tone: shown(original, 'Changing tone…'),
	grammar: shown(original, 'Editing…'),
	after: shown(original, ...collapsedBar),
	events: {
		port: [actionRequested('tone'), rewriteDiscarded, actionRequested('grammar')],
		reference: [actionRequested('tone'), actionRequested('grammar')],
	},
} as const;

/** SELECT-09 · Enter in an empty field and in a blank one. Upstream runs "Improve". */
export const select09 = {
	drafts: ['', '   '],
	events: { port: [], reference: [actionRequested('improve')] },
	shown: { port: shown(original, ...collapsedBar), reference: shown(original, 'Improving…') },
} as const;

/** SELECT-10 · Explain, which upstream gives no action. It does nothing there, and reports and collapses the bar in the port. */
export const select10 = {
	events: { port: [actionRequested('explain')], reference: [] },
	shown: { port: shown(original, ...collapsedBar), reference: shown(original, ...expandedBar) },
} as const;

/** SELECT-11 · Emptying the draft brings the actions back. The bar keeps its width meanwhile. */
export const select11 = {
	drafted: shown(original, ...draftedBar),
	emptied: shown(original, ...collapsedBar),
} as const;

/** SELECT-12 · Tab from the field, through everything it reaches. Upstream's hidden controls take focus. */
export const select12 = {
	port: ['button Explain', 'button Improve', 'button Show more actions'],
	reference: ['button Explain', 'button Improve', 'button Shorten', 'button Tone', 'button Grammar', 'button Show more actions', 'button Send edit instruction'],
} as const;

/**
 * SELECT-13 · The host supplies another passage and other actions while there
 * is a draft. The bar follows the highlighted part.
 */
export const select13 = {
	draft: 'Make it warmer',
	selection: [5, 7],
	passage: { before: 'The freezer list is short. ', selected: 'Order more mint.' },
	shown: { passage: 'The freezer list is short. Order more mint.', highlighted: 'Order more mint.', bar: draftedBar },
} as const;

/**
 * SELECT-16 · A new text of the same height. Upstream places the bar again
 * only when its state or its height changes, so it stays where it was.
 */
export const select16 = {
	passage: { before: 'Mint is low. ', selected: 'Order more mint.' },
	follows: { port: true, reference: false },
} as const;
