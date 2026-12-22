// The shared ApprovalExpired dataset. The React reference route and the catalog
// page both import this file. Synthetic data only.
//
// Upstream's ApprovalExpired takes no content: its question, amounts, supplier
// and every label are fixed in its source
// (components/primitives/ApprovalExpired.tsx at d89776f). This file writes that
// content out once, so the catalog page gives the port the same, and the
// reference route checks that the dataset it is asked for is the one upstream
// shows.

/** The port's names for the seven states. */
export type ApprovalExpiredStatus = 'waiting' | 'sending' | 'expired' | 'timed-out' | 'failed' | 'approved' | 'declined';

export const approvalExpiredStatuses: readonly ApprovalExpiredStatus[] = ['waiting', 'sending', 'expired', 'timed-out', 'failed', 'approved', 'declined'];

/** The three states in which the approval has lapsed, each with one action. */
export type LapsedStatus = 'expired' | 'timed-out' | 'failed';

/** Every label the port's `setLabels()` takes. */
export interface ApprovalExpiredLabels {
	readonly whyLabel: string;
	readonly whyText: string;
	readonly expiredLabel: string;
	readonly expiredText: string;
	readonly timedOutLabel: string;
	readonly timedOutText: string;
	readonly failedLabel: string;
	readonly failedText: string;
	readonly expiredAction: string;
	readonly timedOutAction: string;
	readonly failedAction: string;
	readonly approve: string;
	readonly decline: string;
	readonly undo: string;
	readonly expiresIn: string;
	readonly sending: string;
	readonly askedAt: string;
	readonly approvedMessage: string;
	readonly declinedMessage: string;
	readonly groupLabel: string;
}

export interface ApprovalExpiredDataset {
	/** The question. */
	readonly heading: string;
	/** The line below it: text, a space, then an amount, which upstream sets in its mono face. */
	readonly detail: { readonly text: string; readonly amount: string };
	readonly labels: ApprovalExpiredLabels;
}

/** Upstream's demo: a restock order that waits for approval. */
export const restock: ApprovalExpiredDataset = {
	heading: 'Send the restock order to Polar Freezer Co.?',
	detail: { text: '12 tubs pistachio, 8 salted caramel ·', amount: '$486.00' },
	labels: {
		whyLabel: 'Why',
		whyText: 'Pistachio is down to 2 tubs at Mission St.',
		expiredLabel: 'Expired',
		expiredText: 'Nobody answered in time',
		timedOutLabel: 'Timed out',
		timedOutText: 'Scoop moved on and held the order',
		failedLabel: 'Failed',
		failedText: 'Supplier didn\'t respond',
		expiredAction: 'Ask again',
		timedOutAction: 'Resume',
		failedAction: 'Retry',
		approve: 'Approve',
		decline: 'Decline',
		undo: 'Undo',
		expiresIn: 'Expires in',
		sending: 'Sending order…',
		askedAt: 'Asked at 2:41 PM',
		approvedMessage: 'Approved restock order to Polar Freezer Co.',
		declinedMessage: 'Declined restock order to Polar Freezer Co.',
		groupLabel: 'Restock approval',
	},
};

/** The datasets a fixture URL can name with ?dataset=. The first is the default. */
export const approvalExpiredDatasets = { restock } as const satisfies Record<string, ApprovalExpiredDataset>;

export type ApprovalExpiredDatasetName = keyof typeof approvalExpiredDatasets;

export const approvalExpiredDatasetNames: readonly ApprovalExpiredDatasetName[] = ['restock'];

/**
 * Upstream's demo timing, which the catalog page plays as a host would.
 * Upstream counts down from 12 seconds each time the card starts to wait, and
 * turns a pressed Approve into "approved" after 900ms.
 */
export const demoTiming = {
	countdownSeconds: 12,
	sendingMs: 900,
} as const;

/**
 * The states a host can put upstream's component in, through its `variant`
 * prop. It has no way to `sending` or `declined` from outside: its tabs name
 * five states, and each of those two shares a tab with another.
 */
export const referenceSettableStatuses = ['waiting', 'expired', 'timed-out', 'failed', 'approved'] as const satisfies readonly ApprovalExpiredStatus[];

export type ReferenceSettableStatus = typeof referenceSettableStatuses[number];
