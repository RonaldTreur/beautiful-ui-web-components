// The SidebarNav datasets. The React reference route and the catalog page both
// import this file, so each side renders the same input.
//
// Upstream's SidebarNav (components/primitives/SidebarNav.tsx at d89776f) has
// its workspace, its navigation items and its workspace menu written into its
// source. `workspace`, `navItems` and `workspaceMenu` write them out for the
// catalog page; the reference shows upstream's own. `demo` holds the recents
// upstream ships as its default, and "Upgrade", its default footer label. The
// other data is made up for the scenarios. All of it is synthetic.

export interface SidebarWorkspace {
	readonly name: string;
	readonly monogram: string;
}

export interface SidebarNavItem {
	readonly key: string;
	readonly label: string;
	readonly count?: string;
}

export interface SidebarMenuItem {
	readonly key: string;
	readonly label: string;
	readonly separatorBefore?: boolean;
}

/** A recent chat, in upstream's shape. */
export interface SidebarRecent {
	readonly id: string;
	readonly label: string;
	readonly prompt?: string;
}

export interface SidebarNavDataset {
	readonly recents: readonly SidebarRecent[];
	/** The footer action's text. */
	readonly footer: string;
}

/** Upstream's `WORKSPACE`. */
export const workspace: SidebarWorkspace = { name: 'Creamery Ops', monogram: 'C' };

/** Upstream's `NAV_ITEMS`, without their icons, which the catalog page puts in slots. */
export const navItems: readonly SidebarNavItem[] = [
	{ key: 'home', label: 'Home' },
	{ key: 'invite', label: 'Invite users', count: '3/10' },
];

/**
 * The rows of upstream's workspace menu below the workspace itself, and the
 * two lines upstream draws between them. Upstream's rows have no keys; these
 * are the port's.
 */
export const workspaceMenu: readonly SidebarMenuItem[] = [
	{ key: 'new-workspace', label: 'New workspace', separatorBefore: true },
	{ key: 'workspace-settings', label: 'Workspace settings' },
	{ key: 'invite-team', label: 'Invite team members' },
	{ key: 'sign-out', label: 'Sign out', separatorBefore: true },
];

export const demo: SidebarNavDataset = {
	recents: [
		{ id: 'suppliers', label: 'Supplier records' },
		{ id: 'todos', label: 'Urgent to-dos this morning' },
		{ id: 'flavor', label: 'Flavor page ticket' },
		{ id: 'workload', label: 'Workload summary' },
		{ id: 'offboarding', label: 'Off-board a supplier' },
		{ id: 'restock', label: 'Batch restock function' },
		{ id: 'edits', label: 'Propose flavor edits' },
		{ id: 'subway', label: 'Subway surfing' },
	],
	footer: 'Upgrade',
};

/**
 * Two chats share the label "Weekly report", and one chat carries the prompt
 * that started it. Upstream marks the active chat by its label.
 */
export const repeated: SidebarNavDataset = {
	recents: [
		{ id: 'report-march', label: 'Weekly report', prompt: 'Summarize the week of 2 March.' },
		{ id: 'pricing', label: 'Cone pricing' },
		{ id: 'report-april', label: 'Weekly report' },
		{ id: 'freezer', label: 'Freezer maintenance log' },
	],
	footer: 'Upgrade',
};

/** More chats than the sidebar is tall, so the list scrolls. */
export const many: SidebarNavDataset = {
	recents: Array.from({ length: 30 }, (_, index) => ({ id: `chat-${index + 1}`, label: `Batch review ${index + 1}` })),
	footer: 'Upgrade',
};

export const sidebarNavDatasets = {
	demo,
	repeated,
	many,
} as const satisfies Record<string, SidebarNavDataset>;

export type SidebarNavDatasetName = keyof typeof sidebarNavDatasets;

/** The datasets a fixture URL can name with ?dataset=. The first is the default. */
export const sidebarNavDatasetNames: readonly SidebarNavDatasetName[] = ['demo', 'repeated', 'many'];

/** Port only: recents for cases the reference has no counterpart for. */
export const unusualRecents: readonly SidebarRecent[] = [
	{ id: 'blank', label: ' \u200b' },
	{ id: 'long', label: 'Reconcile the supplier invoices for the third quarter with the freezer inventory' },
	{ id: 'markup', label: '<b>Not markup</b>' },
];
