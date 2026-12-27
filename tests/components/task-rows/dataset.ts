// The TaskRows datasets. The React reference route and the catalog page both
// import this file, so each side renders the same input.
//
// `demo` holds the rows that upstream's TaskRows ships as its defaults
// (components/primitives/TaskRows.tsx at d89776f), and `timeline` what its own
// timers do to them. The other data is made up for the tests. All of it is
// synthetic.

export interface Detail {
	readonly label: string;
	readonly meta?: string;
}

export interface Row {
	readonly key: string;
	readonly label: string;
	readonly amount?: string;
	readonly status: 'pending' | 'running' | 'failed' | 'done';
	readonly retrying?: boolean;
	readonly step?: number;
	readonly open?: boolean;
	readonly details?: readonly Detail[];
}

const verify: Row = {
	key: 'verify',
	label: 'Verified vendor records',
	amount: '12 suppliers',
	status: 'done',
	details: [
		{ label: 'Matched tax and contact IDs', meta: '12/12' },
		{ label: 'Flagged stale records', meta: '0' },
	],
};

const index: Row = {
	key: 'index',
	label: 'Build reorder task list',
	amount: '7 SKUs',
	status: 'running',
	step: 2,
	details: [
		{ label: 'Reading POS export', meta: '3 files' },
		{ label: 'Scoring stockout risk', meta: '68%' },
	],
};

const draft: Row = {
	key: 'draft',
	label: 'Draft supplier emails',
	amount: '2 messages',
	status: 'pending',
	step: 3,
	details: [
		{ label: 'Cone supplier follow-up', meta: 'draft' },
		{ label: 'Pistachio reorder note', meta: 'draft' },
	],
};

export const demo: readonly Row[] = [verify, index, draft];

/** What upstream shows from each time on, in milliseconds from its start. */
export const timeline: ReadonlyArray<{ readonly at: number; readonly rows: readonly Row[] }> = [
	{ at: 1500, rows: [verify, { ...index, open: true }, draft] },
	{ at: 3900, rows: [verify, index, { ...draft, status: 'failed', retrying: true }] },
	{ at: 5300, rows: [verify, index, { ...draft, status: 'done' }] },
];

/** A label too long for its row, texts that look like HTML, and a row without details. Nothing here follows upstream's timeline. */
const long: readonly Row[] = [
	{
		key: 'long',
		label: 'Reconcile every delivery note with the invoices of the last four quarters',
		amount: '48 notes',
		status: 'done',
		details: [{ label: 'Compared the totals line by line and marked each one that differs', meta: '1,204 lines' }],
	},
	{ key: 'markup', label: '<b>Update</b> &amp; publish', amount: '<i>3</i>', status: 'running', step: 12, details: [{ label: '<u>Menu</u>', meta: '&lt;1' }] },
	{ key: 'plain', label: 'Close the books', amount: '1 ledger', status: 'done', details: [] },
];

/** A row in each status. Only the port can show a failed row that is not tried again. */
export const statuses: readonly Row[] = [
	{ key: 'pending', label: 'Send the summary', amount: '4 people', status: 'pending', step: 5 },
	{ key: 'running', label: 'Compare the quotes', amount: '3 quotes', status: 'running', step: 4 },
	{ key: 'retrying', label: 'Fetch the price list', amount: '1 file', status: 'failed', retrying: true, details: [{ label: 'Second attempt', meta: '2/3' }] },
	{ key: 'failed', label: 'Upload the receipts', amount: '9 files', status: 'failed', details: [{ label: 'The server refused the files', meta: '403' }] },
	{ key: 'done', label: 'Check the stock', amount: '7 SKUs', status: 'done' },
];

export const taskRowsDatasets = { demo, long, empty: [] } as const satisfies Record<string, readonly Row[]>;

export type TaskRowsDatasetName = keyof typeof taskRowsDatasets;

export const taskRowsDatasetNames = ['demo', 'long', 'empty'] as const satisfies readonly TaskRowsDatasetName[];

export const variants = ['capsules', 'list'] as const;

export type Variant = typeof variants[number];
