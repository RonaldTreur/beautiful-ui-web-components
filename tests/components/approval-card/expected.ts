// Expected outcomes for the ApprovalCard datasets in dataset.ts. They are written
// out by hand, not derived from the dataset, so a fixture that drops or
// reorders questions or options fails. Where the reference behaves differently
// from the approved expectation, the observed reference result sits beside it
// as `reference`, and docs/decisions/0007-approval-card.md records why.
//
// Both fixtures log events in the same shape: the catalog page logs the
// element's events, and the reference route logs upstream's onAnswerChange and
// onSubmitted callbacks as those events. Upstream passes no typed text, so the
// reference's `submitted` entries have no `customAnswers`.

/** An event as either fixture logs it: its type and its detail. */
export type LoggedEvent =
	| { type: 'answer-change'; detail: { questionIndex: number; answer: number[] } }
	| { type: 'submitted'; detail: { answers: Record<string, number[]>; customAnswers?: Record<string, string> } }
	| { type: 'dismissed'; detail: null };

export const answerChange = (questionIndex: number, answer: number[]): LoggedEvent => ({ type: 'answer-change', detail: { questionIndex, answer } });
/** As logged: JSON turns the index keys into strings. */
export const submitted = (answers: Record<string, number[]>, customAnswers?: Record<string, string>): LoggedEvent => ({
	type: 'submitted',
	detail: customAnswers === undefined ? { answers } : { answers, customAnswers },
});
export const dismissed: LoggedEvent = { type: 'dismissed', detail: null };

/** Where a fixture's focus is, in terms a scenario can compare across sides. */
export type FocusPlace =
	| 'page'
	| 'field'
	| 'sent message'
	| `question ${string}`
	| `button ${string}`
	/** Focus on a control that is hidden from assistive technology: upstream leaves it on an inactive question. */
	| `hidden ${string}`
	| 'elsewhere';

/** The accessible names upstream hard-codes, which are also the port's defaults. */
export const fixedNames = {
	dismiss: 'Dismiss',
	previous: 'Previous question',
	next: 'Next question',
	customField: 'Custom answer',
} as const;

const q1 = 'How many flavors should we launch?';
const q2 = 'Which mix-ins should we stock?';
const q3 = 'Which market do we enter first?';

export const threeQuestionsExpected = {
	questions: [q1, q2, q3],
	options: [
		['Three (core line)', 'Five (full case)', 'Just one hero'],
		['Chocolate chips', 'Waffle bits', 'Sprinkles'],
		['Food trucks', 'Grocery freezers', 'Scoop shops'],
	],
	// The counter shows "1/3"; its accessible text reads each character apart.
	steps: ['1 / 3', '2 / 3', '3 / 3'],
} as const;

/** APPROVE-01 · A radio answer moves on by itself, then two checkbox answers wait. */
export const approve01 = {
	radio: 'Five (full case)',
	checkboxes: ['Chocolate chips', 'Sprinkles'],
	questionAfterRadio: q2,
	stepAfterRadio: '2 / 3',
	// The checkbox answers do not move on, and Continue is enabled.
	pressedAfterCheckboxes: ['Chocolate chips', 'Sprinkles'],
	events: [answerChange(0, [1]), answerChange(1, [0]), answerChange(1, [0, 2])],
	// Where focus is once the radio answer has moved on. The port moves it to the
	// new question; upstream leaves it on the clicked option, now hidden.
	focusAfterAdvance: { port: `question ${q2}`, reference: 'hidden Five (full case)' },
} as const;

/**
 * APPROVE-02 · Answer all three, go back from the last before its radio answer
 * moves on, revise the first two, and send with the button.
 */
export const approve02 = {
	// Q1 Five, waits; Q2 Chocolate chips, Continue; Q3 Food trucks, then Previous
	// before 480ms; Q2 Chocolate chips off, Waffle bits on, Previous; Q1 Just one
	// hero, waits; Continue; Send.
	first: 'Five (full case)',
	second: 'Chocolate chips',
	last: 'Food trucks',
	secondRevised: 'Waffle bits',
	firstRevised: 'Just one hero',
	// The question shown after Previous on the last question.
	questionAfterGoingBack: q2,
	pressedOnReturn: ['Chocolate chips'],
	// The last question keeps its answer while the user revises the others.
	pressedOnLastBeforeSending: ['Food trucks'],
	events: {
		port: [
			answerChange(0, [1]), answerChange(1, [0]), answerChange(2, [0]),
			answerChange(1, []), answerChange(1, [1]), answerChange(0, [2]),
			submitted({ 0: [2], 1: [1], 2: [0] }, {}),
		],
		reference: [
			answerChange(0, [1]), answerChange(1, [0]), answerChange(2, [0]),
			answerChange(1, []), answerChange(1, [1]), answerChange(0, [2]),
			submitted({ 0: [2], 1: [1], 2: [0] }),
		],
	},
	focusAfterSending: { port: 'sent message', reference: 'page' },
} as const;

/** APPROVE-03 · A typed answer on the last question, sent with Enter. */
export const approve03 = {
	radio: 'Five (full case)',
	checkbox: 'Sprinkles',
	typed: 'Farmers markets',
	// Typing into a radio question with nothing selected changes no selection,
	// so both sides fire two answer-change events. Upstream leaves the typed text
	// out of its payload; the port carries it in customAnswers.
	events: {
		port: [answerChange(0, [1]), answerChange(1, [2]), submitted({ 0: [1], 1: [2], 2: [] }, { 2: 'Farmers markets' })],
		reference: [answerChange(0, [1]), answerChange(1, [2]), submitted({ 0: [1], 1: [2], 2: [] })],
	},
	answerChangeCount: { port: 2, reference: 2 },
} as const;

/** APPROVE-04 · A radio answer on the last question, sent by the 480ms timer. */
export const approve04 = {
	radio: 'Five (full case)',
	checkbox: 'Sprinkles',
	last: 'Scoop shops',
	// Upstream's timer sends the answers from before the last click, so the last
	// answer is missing. The port sends it.
	events: {
		port: [answerChange(0, [1]), answerChange(1, [2]), answerChange(2, [2]), submitted({ 0: [1], 1: [2], 2: [2] }, {})],
		reference: [answerChange(0, [1]), answerChange(1, [2]), answerChange(2, [2]), submitted({ 0: [1], 1: [2] })],
	},
	answerChangeCount: { port: 3, reference: 3 },
} as const;

const r1 = 'Which toppings come free?';
const r2 = 'Which size should the first run be?';

/** APPROVE-05 · The host replaces the questions while a radio answer waits to move on. */
export const approve05 = {
	radio: 'Five (full case)',
	replacement: 'twoQuestions',
	port: {
		// Answers reset, the old timer does nothing, and focus, which was on the
		// clicked option, moves to the first new question.
		questionAfterReplacing: r1,
		pressedAfterReplacing: [],
		stepAfterReplacing: '1 / 2',
		continueEnabled: false,
		questionAfterTimer: r1,
		focus: `question ${r1}`,
	},
	reference: {
		// Upstream keeps the answers by index, so the old choice of option 1
		// selects the new first question's option 1, and the old timer moves the
		// new questions on.
		questionAfterReplacing: r1,
		pressedAfterReplacing: ['Whipped cream'],
		stepAfterReplacing: '1 / 2',
		continueEnabled: true,
		questionAfterTimer: r2,
		focus: 'page',
	},
	events: [answerChange(0, [1])],
} as const;

/** Reference only: upstream's demo controls, which the port drops (decision 0007). */
export const demoControls = {
	openApproval: 'Open approval',
	startOver: 'Start over',
} as const;
