// Expected outcomes for the ChatComposer datasets in dataset.ts. They are
// written out by hand, not derived from the dataset, so a fixture that drops,
// repeats or reorders tabs or replies fails. Where the reference behaves
// differently from the approved expectation, the observed reference result
// sits beside it as `reference`, and docs/decisions/0016-chat-composer.md
// records why.
//
// Both fixtures log events in the same shape: the catalog page logs the
// element's events, and the reference route logs upstream's onSend callback as
// `prompt-sent`. Upstream's tabs and header buttons have no callback, so only
// the port logs `tab-selected` and `header-action`.

/** An event as either fixture logs it: its type and its detail. */
export type LoggedEvent =
	| { type: 'prompt-sent'; detail: { text: string } }
	| { type: 'tab-selected'; detail: { text: string; index: number } }
	| { type: 'header-action'; detail: { action: 'new' | 'history' | 'more' } };

export const promptSent = (text: string): LoggedEvent => ({ type: 'prompt-sent', detail: { text } });
export const tabSelected = (text: string, index: number): LoggedEvent => ({ type: 'tab-selected', detail: { text, index } });
export const headerAction = (action: 'new' | 'history' | 'more'): LoggedEvent => ({ type: 'header-action', detail: { action } });

/** Where a fixture's focus is, in terms a scenario can compare across sides. */
export type FocusPlace = 'page' | 'field' | `button ${string}` | 'elsewhere';

/** How a reply is drawn once its entrance has ended. */
export interface ReplyLook {
	opacity: string;
	filter: string;
}

/** A settled reply. */
export const settledLook: ReplyLook = { opacity: '1', filter: 'blur(0px)' };

/**
 * A resolving reply. Upstream sets opacity 0.55 and scale(0.985) on it too, but
 * its entrance fills forwards with opacity 1 and its own transform, so it
 * shows blurred and neither dimmed nor smaller. The port copies that.
 */
export const resolvingLook: ReplyLook = { opacity: '1', filter: 'blur(0.5px)' };

/** The texts of each reply of the `demo` dataset: its label, its source, its time and its body. */
const demoReplies = [
	['Sales History', 'Flavor Data', 'for 4s', 'Pulled 3 summers of mint chip sales for comparison.'],
	['Comparison', 'Trend Detection', 'for 2s', 'Mint chip is up 12% with stronger weekend peaks.'],
] as const;

/** CHAT-01 · Both sides start finished: the tabs, the first one selected, the initial prompt and both replies. */
export const chat01 = {
	tabs: [['Flavors', 'true'], ['Suppliers', 'false']],
	texts: ['Compare mint chip to last summer', ...demoReplies[0], ...demoReplies[1]],
	placeholder: 'Prompt or tag a flavor with @',
	/** The panel's height, whatever it holds, and its greatest width. */
	height: 288,
	width: 380,
} as const;

/**
 * CHAT-02 · A prompt typed with white space around it and sent with Enter.
 * `texts[n]` is what the conversation holds once the nth step of upstream's
 * sequence has run: at the send, 500ms later, 1400ms after that, and 1200ms
 * after that.
 */
export const chat02 = {
	typed: '  Which flavor sold best?  ',
	sent: 'Which flavor sold best?',
	texts: [
		['Which flavor sold best?'],
		['Which flavor sold best?', ...demoReplies[0]],
		['Which flavor sold best?', ...demoReplies[0], ...demoReplies[1]],
		['Which flavor sold best?', ...demoReplies[0], ...demoReplies[1]],
	],
	/** A text only the second reply has, to find it by. */
	second: 'Mint chip is up 12% with stronger weekend peaks.',
	first: 'Pulled 3 summers of mint chip sales for comparison.',
	events: [promptSent('Which flavor sold best?')],
} as const;

/** CHAT-03 · Sent with the button, by pointer and by keyboard. Focus is in the field after each. */
export const chat03 = {
	byPointer: 'How many cones are left?',
	byKeyboard: 'And how many tubs?',
	events: [promptSent('How many cones are left?'), promptSent('And how many tubs?')],
} as const;

/** CHAT-04 · An empty draft and one of white space alone send nothing. */
export const chat04 = {
	drafts: ['', '   ', '\t '],
} as const;

/** CHAT-05 · A prompt sent 700ms into the sequence of the one before, once its first reply shows, starts the sequence again. */
export const chat05 = {
	first: 'Which flavor sold best?',
	second: 'And which sold worst?',
	events: [promptSent('Which flavor sold best?'), promptSent('And which sold worst?')],
} as const;

/**
 * CHAT-07 · A press on the second tab selects it. Only the port tells its
 * host, and a press on the tab that is selected already tells it nothing more.
 */
export const chat07 = {
	tabs: [['Flavors', 'false'], ['Suppliers', 'true']],
	events: {
		port: [tabSelected('Suppliers', 1)],
		reference: [],
	},
} as const;

/** CHAT-08 · The three header buttons. Upstream names each "Action" and reports nothing. */
export const chat08 = {
	names: {
		port: ['New chat', 'History', 'More actions'],
		reference: ['Action', 'Action', 'Action'],
	},
	events: {
		port: [headerAction('new'), headerAction('history'), headerAction('more')],
		reference: [],
	},
} as const;

/** CHAT-09 · A draft with a selection in it survives the host's updates and a change of tab. */
export const chat09 = {
	draft: 'Which flavor sold best?',
	selection: [6, 12],
	suggestions: ['Flavors', 'Suppliers', 'Orders'],
	tabs: [['Flavors', 'false'], ['Suppliers', 'false'], ['Orders', 'true']],
} as const;

/**
 * CHAT-10 · Enter while an input method is composing text. Upstream sends the
 * unfinished text; the port leaves the key to the input method.
 */
export const chat10 = {
	draft: 'にほん',
	events: {
		port: [],
		reference: [promptSent('にほん')],
	},
} as const;

/**
 * CHAT-11 · The host gives one reply, then two, then three. A reply that was
 * there keeps its node. Upstream shows the first two of any list; the port
 * shows the list.
 */
export const chat11 = {
	replies: [
		{ label: 'Stock', sub: 'Freezer Count', time: '1s', body: 'Counted 48 tubs of mint chip.' },
		{ label: 'Orders', sub: 'Supplier Data', time: '3s', body: 'Two deliveries are due this week.' },
		{ label: 'Forecast', sub: 'Demand Model', time: '6s', body: 'Weekend demand needs 60 tubs.' },
	],
	prompt: 'Compare mint chip to last summer',
	one: ['Stock', 'Freezer Count', 'for 1s', 'Counted 48 tubs of mint chip.'],
	two: ['Orders', 'Supplier Data', 'for 3s', 'Two deliveries are due this week.'],
	three: ['Forecast', 'Demand Model', 'for 6s', 'Weekend demand needs 60 tubs.'],
} as const;

/**
 * CHAT-13 · The host replaces the tabs. While the person has selected none,
 * the port selects the first of the new list, as it does from the start;
 * upstream remembers the text it started with and selects nothing. Once the
 * person has selected a tab, both remember its text: a list without it shows
 * none selected, and a list that has it again shows it selected.
 */
export const chat13 = {
	untouched: {
		suggestions: ['Orders', 'Suppliers'],
		tabs: {
			port: [['Orders', 'true'], ['Suppliers', 'false']],
			reference: [['Orders', 'false'], ['Suppliers', 'false']],
		},
	},
	selected: 'Suppliers',
	without: { suggestions: ['Orders', 'Flavors'], tabs: [['Orders', 'false'], ['Flavors', 'false']] },
	again: { suggestions: ['Orders', 'Flavors', 'Suppliers'], tabs: [['Orders', 'false'], ['Flavors', 'false'], ['Suppliers', 'true']] },
} as const;

/** CHAT-14 · The host changes the placeholder. */
export const chat14 = {
	placeholder: 'Ask about a supplier',
} as const;

/**
 * CHAT-15 · A second prompt sent 350ms after the first, before its first
 * reply. Upstream's timer survives a send in that phase, so the first reply
 * comes 500ms from the first send, under the second prompt.
 */
export const chat15 = {
	first: 'Which flavor sold best?',
	second: 'And which sold worst?',
	secondAt: 350,
	events: [promptSent('Which flavor sold best?'), promptSent('And which sold worst?')],
} as const;
