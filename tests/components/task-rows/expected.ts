// Expected TaskRows outcomes, written from upstream's behavior as observed and
// from the contract in decision 0027. Both sides show the same, so there is
// one value for each.

export interface ShownRow {
	/** The step, the label, the amount and the text of the pill, as far as each shows. */
	readonly texts: readonly string[];
	readonly badge: 'still ring' | 'running ring' | 'cross' | 'check' | 'none';
	/** Whether the pill holds the retry icon. */
	readonly retrying: boolean;
	readonly open: boolean;
	/** The texts of the open detail. Null while it opens or closes. */
	readonly details: readonly string[] | null;
}

const verifyDetails = ['Matched tax and contact IDs', '12/12', 'Flagged stale records', '0'];
const indexDetails = ['Reading POS export', '3 files', 'Scoring stockout risk', '68%'];
const draftDetails = ['Cone supplier follow-up', 'draft', 'Pistachio reorder note', 'draft'];

export function opened(row: ShownRow, details: readonly string[]): ShownRow {
	return { ...row, open: true, details };
}

const closed = { retrying: false, open: false, details: [] };

export const verify: ShownRow = { ...closed, texts: ['Verified vendor records', '12 suppliers', 'Completed'], badge: 'check' };
export const index: ShownRow = { ...closed, texts: ['2', 'Build reorder task list', '7 SKUs'], badge: 'running ring' };
export const draftPending: ShownRow = { ...closed, texts: ['3', 'Draft supplier emails', '2 messages'], badge: 'still ring' };
export const draftFailed: ShownRow = { ...closed, texts: ['Draft supplier emails', '2 messages', 'Failed'], badge: 'cross', retrying: true };
export const draftDone: ShownRow = { ...closed, texts: ['Draft supplier emails', '2 messages', 'Completed'], badge: 'check' };

export const verifyOpen = opened(verify, verifyDetails);
export const indexOpen = opened(index, indexDetails);
export const draftDoneOpen = opened(draftDone, draftDetails);

/** TASK-01 */
export const task01 = {
	start: [verify, index, draftPending],
	opened: [verify, indexOpen, draftPending],
	failed: [verify, index, draftFailed],
	done: [verify, index, draftDone],
} as const;
