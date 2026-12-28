// What the PromptBar scenarios expect. The paired scenarios, the port's own
// tests and the reference's own tests all read these values, so each outcome
// is written once.
//
// A value under `reference` and `port` is a behavior the port fixes or drops:
// each side is checked against its own, so a change on either is noticed.
// Decision 0017 records every one.

import { demo } from './dataset.ts';

/** Where focus is: on the page, in the field, on a button by its name or text, or anywhere else. */
export type FocusPlace = 'page' | 'field' | `button ${string}` | 'elsewhere';

export interface LoggedEvent {
	type: string;
	detail: unknown;
}

export type Own<Value> = Record<'reference' | 'port', Value>;

const sourceNames = demo.sources.map(({ name }) => name);
const commandNames = demo.commands.map(({ name }) => name);
const modelNames = demo.models.map(({ name }) => name);

// The port's events.

export function promptSent(text: string, attachments: readonly string[] = [], model: string | null = demo.model): LoggedEvent {
	return { type: 'prompt-sent', detail: { text, attachments: [...attachments], model } };
}

export function modelSelected(key: string): LoggedEvent {
	return { type: 'model-selected', detail: { key } };
}

export const attachRequested: LoggedEvent = { type: 'attach-requested', detail: null };

export function attachmentRemoved(id: string): LoggedEvent {
	return { type: 'attachment-removed', detail: { id } };
}

export function sourceConnectRequested(key: string): LoggedEvent {
	return { type: 'source-connect-requested', detail: { key } };
}

export function dictationToggled(listening: boolean): LoggedEvent {
	return { type: 'dictation-toggled', detail: { listening } };
}

/** Upstream's one callback, as the reference route logs it: the text alone. */
export function referenceSent(text: string): LoggedEvent {
	return { type: 'prompt-sent', detail: { text } };
}

/** PROMPT-01: how the bar starts. */
export const prompt01 = {
	placeholder: 'Write a message…',
	model: 'Vanilla 1',
	/** The composer at rest is one row: 42px, in a stage 420px wide. */
	fieldHeight: 28,
};

/** PROMPT-02: a prompt typed and sent. */
export const prompt02 = {
	typed: '  Which flavor sold best?  ',
	text: 'Which flavor sold best?',
	second: 'And the worst?',
	/**
	 * Where focus is after a send with a press on the send button. Upstream
	 * leaves it to the browser, which has it on the disabled button or on the
	 * page, by engine and platform. The port moves it to the field.
	 */
	focusAfterButton: 'field' as FocusPlace,
};

/** PROMPT-03: the `@` menu. */
export const prompt03 = {
	all: sourceNames,
	hint: 'Type to search sources & files',
	/** What is typed after the `@`, in capitals, and the sources whose name holds it. */
	query: 'S',
	filtered: ['Add photos & files', 'Scoop Data', 'Flavor records', 'Web search', 'Slack'],
	/** Two presses of the down arrow from the first row, then Enter. */
	picked: '@Flavor records ',
	/** The draft a pick is made in, and what the pick leaves. */
	before: 'Compare with @fla',
	after: 'Compare with @Flavor records ',
	noMatchQuery: 'zzz',
	noMatches: 'No matches for “zzz”',
	/** Drafts whose `@` opens no menu: inside a word, and before the last word. */
	closed: ['a@b', 'hello @fl world'],
};

/**
 * PROMPT-04: the source that needs a connection, the last row. Upstream
 * writes its name like any other, and switches the connection on and off from
 * a button inside the row. The port asks the host for the connection and
 * writes nothing until it has one.
 */
export const prompt04 = {
	key: 'gmail',
	draft: { reference: '@Gmail ', port: '@' } as Own<string>,
	menuStaysOpen: { reference: false, port: true } as Own<boolean>,
	connect: 'Connect',
	connected: 'Connected',
	afterConnected: '@Gmail ',
};

/** PROMPT-05: the `/` menu. */
export const prompt05 = {
	all: commandNames,
	hint: 'Type to search commands',
	query: 'c',
	filtered: ['/compare', '/churn-plan'],
	/** One press of the down arrow, then Enter. */
	picked: '/churn-plan ',
	/** The up arrow from the first row goes to the last one, and Tab picks it. */
	pickedByTab: '/summarize ',
};

/** PROMPT-06: a model chosen. Upstream's first model plays its sweep, so the scenarios pick the third. */
export const prompt06 = {
	all: modelNames,
	key: 'freezer-burn',
	name: 'Freezer Burn 0.4',
	/**
	 * Where focus is once a key on the model button has opened the menu.
	 * Upstream leaves it on the button. The port moves it to the selected
	 * model's row.
	 */
	focusOpen: { reference: 'button Choose model', port: 'button Vanilla 1 Basic' } as Own<FocusPlace>,
};

/** PROMPT-07: attachments. */
export const prompt07 = {
	files: demo.files,
	/** The ids the catalog's host gives the files it attaches, in order. */
	ids: ['file-1', 'file-2'],
	/**
	 * Where focus is after a key on a chip's remove button. Upstream removes
	 * the button that has it, so focus falls to the page. The port moves it to
	 * the field.
	 */
	focusAfterRemove: { reference: 'page', port: 'field' } as Own<FocusPlace>,
};

/** PROMPT-08: text that wraps and grows the field. Heights in pixels. */
export const prompt08 = {
	/**
	 * The letter the draft is made of. How many fit beside the controls in the
	 * 420px stage depends on how the platform shapes text: 21 in Chromium on
	 * macOS, fewer on Linux. So the scenario finds the number on each side, and
	 * a paired test checks that both sides find the same one.
	 */
	letter: 'w',
	/** A number of letters that is past the room beside the controls on every platform, and fits one line above them. */
	wraps: 24,
	/** The field's height by its number of lines: 18px a line and 10px of padding, up to 100px. */
	heights: [28, 46, 64, 82, 100, 100],
	/** From this many lines on the field scrolls. */
	scrollsFrom: 6,
};

/** PROMPT-09: dictation. */
export const prompt09 = {
	listening: 'Listening…',
	start: 'Start dictation',
	stop: 'Stop dictation',
	draft: 'Hello  ',
	after: `Hello ${demo.dictation}`,
};

/** PROMPT-10: the options. */
export const prompt10 = {
	tallFieldHeight: 68,
};

/** PROMPT-11: the sweep. Upstream sweeps for 570ms and fades for 80ms, and each part ends on a frame. */
export const prompt11 = {
	otherModel: 'freezer-burn',
	/** Milliseconds into the sweep at which its frames are compared. */
	moments: [96, 208, 400],
	/** Milliseconds by which it has ended. */
	over: 700,
};
