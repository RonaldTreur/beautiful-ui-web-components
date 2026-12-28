// The plans both TaskRowsPlan fixtures show. `demo` is upstream's own plan,
// which is fixed in its source (lines 53-68 of TaskRowsPlan.tsx). Upstream
// takes no data, so the others are for the catalog page only.

/** One step, in the shape `<bui-task-rows-plan>` takes. */
export interface Step {
	id: string;
	title: string;
	doing?: string;
	result?: string;
	ask?: string;
	state?: 'todo' | 'running' | 'done' | 'waiting' | 'stopped' | 'skipped';
}

export const demoHeading = 'Restock pistachio for the weekend';

const demo: Step[] = [
	{ id: 'sales', title: 'Pull last summer\'s pistachio sales', doing: 'Pulling last summer\'s pistachio sales', result: '1,284 tubs' },
	{ id: 'weekends', title: 'Compare scoop-shop weekends', doing: 'Comparing scoop-shop weekends', result: '6 shops' },
	{ id: 'draft', title: 'Draft the restock order', doing: 'Drafting the restock order', result: '38 tubs' },
	{
		id: 'send',
		title: 'Send order to Frostline Supply',
		doing: 'Sending order to Frostline Supply',
		result: 'Sent',
		ask: 'Send 38 tubs of pistachio to Frostline Supply? They bill on delivery.',
	},
	{ id: 'post', title: 'Post summary to #ops', doing: 'Posting summary to #ops', result: 'Slack' },
];

/** How long each step of upstream's plan runs, in milliseconds, and a step that was added there. */
export const stepMs: Readonly<Record<string, number>> = { sales: 1800, weekends: 2000, draft: 1700, send: 1200, post: 1400 };
export const addedStepMs = 1500;

const datasets = {
	demo,
	/** A long title, a blank one, and a step with nothing but a title. */
	edge: [
		{ id: 'long', title: 'Compare the sales of every scoop shop in the region with those of last summer, weekend by weekend', result: '6 shops' },
		{ id: 'blank', title: ' ' },
		{ id: 'plain', title: 'Post a summary' },
	],
	one: [demo[0]],
	empty: [],
} satisfies Record<string, Step[]>;

export type TaskRowsPlanDatasetName = keyof typeof datasets;

export const taskRowsPlanDatasetNames = ['demo', 'edge', 'one', 'empty'] as const satisfies readonly TaskRowsPlanDatasetName[];

export const taskRowsPlanDatasets: Record<TaskRowsPlanDatasetName, Step[]> = datasets;
