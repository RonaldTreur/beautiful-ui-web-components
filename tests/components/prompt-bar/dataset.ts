// The PromptBar dataset. The React reference route and the catalog page both
// import this file, so each side shows exactly the same input.
//
// `demo` holds the content upstream's PromptBar has fixed in its source
// (components/primitives/PromptBar.tsx at d89776f): its seven sources, five
// commands and three models, the model it starts with, the model whose pick
// plays its sweep, the three file names its attach row cycles through, and the
// sentence and delay of its dictation. Upstream takes none of it as input, so
// the reference route shows `demo` and nothing else. The other data is made up
// for the port's own cases. All of it is synthetic.

/** A row of the `@` menu and of the menu behind the plus button. */
export interface PromptSource {
	readonly key: string;
	readonly name: string;
	readonly desc: string;
	/** Picking the row asks the host for attachments. */
	readonly attach?: boolean;
	/** The source needs a connection before it can be mentioned. */
	readonly connect?: boolean;
	readonly connected?: boolean;
}

/** A row of the `/` menu. */
export interface PromptCommand {
	readonly key: string;
	readonly name: string;
	readonly desc: string;
}

/** A row of the model menu. */
export interface PromptModel {
	readonly key: string;
	readonly name: string;
	readonly tag: string;
}

/** A chip above the field. */
export interface PromptAttachment {
	readonly id: string;
	readonly name: string;
}

export interface PromptBarDataset {
	readonly sources: readonly PromptSource[];
	readonly commands: readonly PromptCommand[];
	readonly models: readonly PromptModel[];
	/** The key of the model the bar starts with. */
	readonly model: string;
	/** The key of the model whose pick the host marks with a sweep. */
	readonly sweepModel: string;
	/** The file names a host attaches, one for each time the attach row is picked, and then from the first again. */
	readonly files: readonly string[];
	/** The transcript a host inserts once dictation has run for `dictationDelay`. */
	readonly dictation: string;
}

/**
 * How long upstream's dictation listens before its sentence lands, in
 * milliseconds. Upstream runs the timer inside the component. The port has no
 * timer: the catalog's fixture is the host that waits (decision 0017).
 */
export const dictationDelay = 2200;

export const demo: PromptBarDataset = {
	sources: [
		{ key: 'attach', name: 'Add photos & files', desc: 'Upload from your computer', attach: true },
		{ key: 'scoop', name: 'Scoop Data', desc: 'Sales & churn metrics' },
		{ key: 'flavors', name: 'Flavor records', desc: '26 makers, tags, links' },
		{ key: 'web', name: 'Web search', desc: 'Real-time news and info' },
		{ key: 'figma', name: 'Figma', desc: 'Design-to-code workflows' },
		{ key: 'slack', name: 'Slack', desc: 'Read and manage Slack' },
		{ key: 'gmail', name: 'Gmail', desc: 'Read and manage Gmail', connect: true },
	],
	commands: [
		{ key: 'compare', name: '/compare', desc: 'Flavor vs. last summer' },
		{ key: 'churn-plan', name: '/churn-plan', desc: 'Draft a churn schedule' },
		{ key: 'restock', name: '/restock', desc: 'Build a reorder list' },
		{ key: 'draft-email', name: '/draft-email', desc: 'Write a supplier email' },
		{ key: 'summarize', name: '/summarize', desc: 'Digest the thread so far' },
	],
	models: [
		{ key: 'sprinkles-5', name: 'Sprinkles 5', tag: 'Flagship' },
		{ key: 'vanilla-1', name: 'Vanilla 1', tag: 'Basic' },
		{ key: 'freezer-burn', name: 'Freezer Burn 0.4', tag: 'Stale' },
	],
	model: 'vanilla-1',
	sweepModel: 'sprinkles-5',
	files: ['flavor-chart.png', 'summer-menu.pdf', 'pos-export.csv'],
	dictation: 'Compare pistachio weekends to last summer',
};

export const promptBarDatasets = {
	demo,
} as const satisfies Record<string, PromptBarDataset>;

export type PromptBarDatasetName = keyof typeof promptBarDatasets;

/** The datasets a fixture URL can name with ?dataset=. The first is the default. */
export const promptBarDatasetNames: readonly PromptBarDatasetName[] = ['demo'];

/** The two shapes of the bar. The first is the default. */
export const promptBarVariants = ['rounded', 'pill'] as const;
export type PromptBarVariant = typeof promptBarVariants[number];

/** The placeholder a fixture URL asks for with ?placeholder=custom. */
export const customPlaceholder = 'Ask about a flavor';

/** Port only: data for cases the reference has no counterpart for. */
export const portData = {
	/** Sources of a host with other services, one of them connected already. */
	otherSources: [
		{ key: 'files', name: 'Upload a file', desc: 'From this device', attach: true },
		{ key: 'orders', name: 'Order book', desc: 'Open and past orders' },
		{ key: 'ledger', name: 'Ledger', desc: 'Read the books', connect: true, connected: true },
		{ key: 'mail', name: 'Mailbox', desc: 'Read supplier mail', connect: true },
	],
	/** Commands whose names differ in case, and one written without a slash. */
	otherCommands: [
		{ key: 'forecast', name: '/Forecast', desc: 'Next week by flavor' },
		{ key: 'recount', name: 'recount', desc: 'Count the freezer again' },
	],
	otherModels: [
		{ key: 'cone-2', name: 'Cone 2', tag: 'Fast' },
		{ key: 'sundae-9', name: 'Sundae 9 Extended', tag: 'Thorough' },
	],
	/** An attachment whose name shows nothing, beside one that has a name. */
	blankAttachments: [
		{ id: 'a1', name: ' ' },
		{ id: 'a2', name: 'pos-export.csv' },
	],
} as const satisfies {
	otherSources: readonly PromptSource[];
	otherCommands: readonly PromptCommand[];
	otherModels: readonly PromptModel[];
	blankAttachments: readonly PromptAttachment[];
};
