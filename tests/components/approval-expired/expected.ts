// Expected outcomes for the ApprovalExpired dataset in dataset.ts. They are
// written out by hand, not derived from the dataset, so a fixture that drops or
// changes a text fails. Where the reference behaves differently from the
// approved expectation, the observed reference result sits beside it as
// `reference`, and docs/decisions/0013-approval-expired.md records why.
//
// The two fixtures log different events. The catalog page logs the element's
// five events. The reference route logs upstream's one callback,
// onVariantChange, as `variant-change` with upstream's name for the tab shown.

import type { ApprovalExpiredStatus, LapsedStatus } from './dataset.ts';

/** An event as either fixture logs it: its type and its detail. */
export interface LoggedEvent {
	type: string;
	detail: unknown;
}

/** Where a fixture's focus is, in terms a scenario can compare across sides. */
export type FocusPlace = 'page' | 'card' | 'folded line' | `button ${string}` | 'elsewhere';

/** What the restock card shows, as a person reads it. */
export const restockExpected = {
	group: 'Restock approval',
	heading: 'Send the restock order to Polar Freezer Co.?',
	detail: '12 tubs pistachio, 8 salted caramel · $486.00',
	/** The strip above the card: its label and its text. Waiting and sending share one. */
	strips: {
		'why': ['Why', 'Pistachio is down to 2 tubs at Mission St.'],
		'expired': ['Expired', 'Nobody answered in time'],
		'timed-out': ['Timed out', 'Scoop moved on and held the order'],
		'failed': ['Failed', 'Supplier didn\'t respond'],
	},
	/** The one button of each lapsed state. */
	actions: { 'expired': 'Ask again', 'timed-out': 'Resume', 'failed': 'Retry' } satisfies Record<LapsedStatus, string>,
	approve: 'Approve',
	decline: 'Decline',
	undo: 'Undo',
	expiresIn: 'Expires in',
	sending: 'Sending order…',
	askedAt: 'Asked at 2:41 PM',
	messages: {
		approved: 'Approved restock order to Polar Freezer Co.',
		declined: 'Declined restock order to Polar Freezer Co.',
	},
} as const;

/** The port's default labels, for a card whose host calls no setLabels(). */
export const defaultsExpected = {
	group: 'Approval request',
	strips: {
		'why': ['Why', 'This needs your approval'],
		'expired': ['Expired', 'Nobody answered in time'],
		'timed-out': ['Timed out', 'The request was put on hold'],
		'failed': ['Failed', 'The approval could not be sent'],
	},
	actions: { 'expired': 'Ask again', 'timed-out': 'Resume', 'failed': 'Retry' } satisfies Record<LapsedStatus, string>,
	approve: 'Approve',
	decline: 'Decline',
	undo: 'Undo',
	expiresIn: 'Expires in',
	sending: 'Sending…',
	askedAt: 'Asked earlier',
	messages: { approved: 'Approved', declined: 'Declined' },
} as const;

export type ExpectedTexts = typeof restockExpected | typeof defaultsExpected;

/** The demo counts down from 12 seconds, turns urgent at 5 and answers an approval after 900ms. */
export const timing = {
	countdown: ['0:12', '0:11', '0:10', '0:09', '0:08', '0:07', '0:06', '0:05', '0:04', '0:03', '0:02', '0:01'],
	/** The first time shown in the urgent ink. */
	firstUrgent: '0:05',
	lastCalm: '0:06',
	sendingMs: 900,
} as const;

/** The ink of the countdown, as a theme token. Upstream's urgent orange fails the contrast check in the light theme (decision 0013). */
export const countdownInk = {
	calm: '--theme-bui-text-muted',
	urgent: { port: '--theme-bui-status-warning-text', reference: '--theme-bui-status-warning' },
} as const;

const variantChange = (variant: string): LoggedEvent => ({ type: 'variant-change', detail: { variant } });
const event = (type: string, detail: unknown = null): LoggedEvent => ({ type, detail });

export interface Step {
	/** What the person or the host does. */
	readonly name: string;
	/** The state shown afterwards. */
	readonly status: ApprovalExpiredStatus;
	/** The events this step logs, on each side. */
	readonly events: { readonly port: readonly LoggedEvent[]; readonly reference: readonly LoggedEvent[] };
	/** Where focus is afterwards. Upstream lets it fall to the page (decision 0013). */
	readonly focus: { readonly port: FocusPlace; readonly reference: FocusPlace };
}

/**
 * EXPIRED-01 · Upstream's demo in its order: the approval expires, times out,
 * is approved and fails, is retried and approved, and is taken back.
 *
 * The reference logs the tab it shows after each change, the host's own
 * included. Its "Waiting" tab stands for sending as well, so Retry logs it,
 * and Approve, which stays in that tab, logs nothing.
 */
export const demoScenario: readonly Step[] = [
	{
		name: 'the countdown ends',
		status: 'expired',
		events: { port: [event('countdown-ended')], reference: [variantChange('Expired')] },
		focus: { port: 'page', reference: 'page' },
	},
	{
		name: 'press Ask again',
		status: 'waiting',
		events: { port: [event('recovery-requested', { from: 'expired' })], reference: [variantChange('Waiting')] },
		focus: { port: 'card', reference: 'page' },
	},
	{
		name: 'the host sets timed-out',
		status: 'timed-out',
		events: { port: [], reference: [variantChange('Timed out')] },
		focus: { port: 'card', reference: 'page' },
	},
	{
		name: 'press Resume',
		status: 'waiting',
		events: { port: [event('recovery-requested', { from: 'timed-out' })], reference: [variantChange('Waiting')] },
		focus: { port: 'card', reference: 'page' },
	},
	{
		// The "Waiting" tab stays, so upstream reports nothing.
		name: 'press Approve',
		status: 'sending',
		events: { port: [event('approve-requested')], reference: [] },
		focus: { port: 'card', reference: 'page' },
	},
	{
		name: 'the host sets failed before the approval goes through',
		status: 'failed',
		events: { port: [], reference: [variantChange('Failed')] },
		focus: { port: 'card', reference: 'page' },
	},
	{
		name: 'press Retry',
		status: 'sending',
		events: { port: [event('recovery-requested', { from: 'failed' })], reference: [variantChange('Waiting')] },
		focus: { port: 'card', reference: 'page' },
	},
	{
		name: 'the approval goes through after 900ms',
		status: 'approved',
		events: { port: [], reference: [variantChange('Approved')] },
		focus: { port: 'folded line', reference: 'page' },
	},
	{
		name: 'press Undo',
		status: 'waiting',
		events: { port: [event('undo-requested', { from: 'approved' })], reference: [variantChange('Waiting')] },
		focus: { port: 'card', reference: 'page' },
	},
];

/**
 * EXPIRED-02 · Answering from the keyboard. Upstream reports a declined
 * approval as its "Approved" tab, the one tab for both answers.
 */
export const keyboardScenario = {
	enterOnCard: {
		status: 'sending',
		events: { port: [event('approve-requested')], reference: [] },
		// Focus was on the card, which stays.
		focus: { port: 'card', reference: 'card' },
	},
	approved: {
		status: 'approved',
		events: { port: [], reference: [variantChange('Approved')] },
		focus: { port: 'folded line', reference: 'page' },
	},
	undo: {
		status: 'waiting',
		events: { port: [event('undo-requested', { from: 'approved' })], reference: [variantChange('Waiting')] },
		focus: { port: 'card', reference: 'page' },
	},
	escapeOnDecline: {
		status: 'declined',
		events: { port: [event('decline-requested')], reference: [variantChange('Approved')] },
		focus: { port: 'folded line', reference: 'page' },
	},
	undoDeclined: {
		status: 'waiting',
		events: { port: [event('undo-requested', { from: 'declined' })], reference: [variantChange('Waiting')] },
		focus: { port: 'card', reference: 'page' },
	},
} as const satisfies Record<string, Omit<Step, 'name'>>;

/** The message of the alert a fixture shows for a dataset it does not have. */
export const unknownDataset = 'Unknown dataset "nope". Use ?dataset=restock.';
