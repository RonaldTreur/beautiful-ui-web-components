// Expected outcomes for the SidebarNav datasets in dataset.ts. They are
// written out by hand, not derived from the dataset, so a fixture that drops,
// repeats or reorders rows fails. Where the reference behaves differently from
// the approved expectation, the observed reference result sits beside it as
// `reference`, and docs/decisions/0015-sidebar-nav.md records why.
//
// Both fixtures log events in the same shape: the catalog page logs the
// element's events, and the reference route logs upstream's onNavigate, onPick,
// onNewChat and onFooterClick callbacks as `nav-selected`, `recent-selected`,
// `new-chat-requested` and `footer-action`. Upstream has no callback for its
// menu's rows or for collapsing, so only the port logs
// `workspace-menu-selected` and `collapsed-changed`.

/** An event as either fixture logs it: its type and its detail. */
export type LoggedEvent =
	| { type: 'nav-selected' | 'workspace-menu-selected'; detail: { key: string } }
	| { type: 'recent-selected'; detail: { id: string; label: string; prompt?: string } }
	| { type: 'new-chat-requested' | 'footer-action'; detail: null }
	| { type: 'collapsed-changed'; detail: { collapsed: boolean } };

export const navSelected = (key: string): LoggedEvent => ({ type: 'nav-selected', detail: { key } });
export const recentSelected = (id: string, label: string, prompt?: string): LoggedEvent =>
	({ type: 'recent-selected', detail: prompt === undefined ? { id, label } : { id, label, prompt } });
export const menuSelected = (key: string): LoggedEvent => ({ type: 'workspace-menu-selected', detail: { key } });
export const collapsedChanged = (collapsed: boolean): LoggedEvent => ({ type: 'collapsed-changed', detail: { collapsed } });
export const newChatRequested: LoggedEvent = { type: 'new-chat-requested', detail: null };
export const footerAction: LoggedEvent = { type: 'footer-action', detail: null };

/** Where a fixture's focus is, in terms a scenario can compare across sides. */
export type FocusPlace = 'page' | `button ${string}` | `textbox ${string}` | 'elsewhere';

/** The labels of the `demo` dataset's recents, in order. */
const demoRecents = [
	'Supplier records',
	'Urgent to-dos this morning',
	'Flavor page ticket',
	'Workload summary',
	'Off-board a supplier',
	'Batch restock function',
	'Propose flavor edits',
	'Subway surfing',
] as const;

/** SIDE-01 · What the sidebar shows at first: upstream's workspace, items, recents and footer action, with nothing selected. */
export const side01 = {
	workspace: 'Creamery Ops',
	nav: ['New chat', 'Home', 'Invite users'],
	count: '3/10',
	heading: 'Chats',
	recents: demoRecents,
	footer: 'Upgrade',
	/** Upstream's sizes: 224px by 600px. */
	size: { width: 224, height: 600 },
} as const;

/**
 * SIDE-02 · Presses select. A navigation item stays selected beside the
 * recent that was, a recent takes the selection from the navigation item, and
 * "New chat" clears both. Each step names what is pressed and the rows drawn
 * as selected after it.
 */
export const side02 = {
	steps: [
		{ press: 'Flavor page ticket', selected: ['Flavor page ticket'] },
		{ press: 'Home', selected: ['Home', 'Flavor page ticket'] },
		{ press: 'Workload summary', selected: ['Workload summary'] },
		{ press: 'Invite users', selected: ['Invite users3/10', 'Workload summary'] },
		{ press: 'New chat', selected: [] },
	],
	events: [
		recentSelected('flavor', 'Flavor page ticket'),
		navSelected('home'),
		recentSelected('workload', 'Workload summary'),
		navSelected('invite'),
		newChatRequested,
	],
} as const;

/**
 * SIDE-03 · The search filters recents by label, trimmed and without regard
 * to case. Each step is what the field holds and the recents that show.
 */
export const side03 = {
	steps: [
		{ query: '  FLAV ', recents: ['Flavor page ticket', 'Propose flavor edits'], empty: false },
		{ query: 'supplier', recents: ['Supplier records', 'Off-board a supplier'], empty: false },
		{ query: 'zzz', recents: [], empty: true },
		// Only white space: every label holds the empty text, so every recent shows.
		{ query: '   ', recents: demoRecents, empty: false },
	],
	all: demoRecents,
	/** Selected before the search, hidden by it, and still selected after. */
	selected: 'Workload summary',
	hiding: 'flavor',
} as const;

/** SIDE-04 · Collapsing: 52px wide, with the search closed and cleared when the sidebar opens again. */
export const side04 = {
	query: 'flav',
	selected: ['Home', 'Flavor page ticket'],
	events: {
		port: [recentSelected('flavor', 'Flavor page ticket'), navSelected('home'), collapsedChanged(true), collapsedChanged(false)],
		reference: [recentSelected('flavor', 'Flavor page ticket'), navSelected('home')],
	},
} as const;

/**
 * SIDE-05 · The workspace menu: its rows, and where it sits against the
 * switcher. Upstream's rows only close the menu; the port's also report.
 */
export const side05 = {
	rows: ['Creamery Ops', 'New workspace', 'Workspace settings', 'Invite team members', 'Sign out'],
	/** Upstream's placement: 6px below the switcher, at its left edge, 256px wide. `pressedScale` is the switcher's size while a pointer holds it down. */
	geometry: { gap: 6, width: 256, pressedScale: 0.99 },
	press: 'Workspace settings',
	events: {
		port: [menuSelected('workspace-settings')],
		reference: [],
	},
} as const;

/** SIDE-06 · "New chat" and the footer action each report one event per press. */
export const side06 = {
	events: [newChatRequested, footerAction, footerAction],
} as const;

/**
 * SIDE-07 · The host gives another list of recents, with one gone, one new,
 * one renamed and the order changed, and another footer label. It then
 * selects an item and a recent itself. Nothing is reported.
 */
export const side07 = {
	recents: [
		{ id: 'restock', label: 'Batch restock function' },
		{ id: 'suppliers', label: 'Supplier records (archived)' },
		{ id: 'cones', label: 'Cone order for July' },
		{ id: 'flavor', label: 'Flavor page ticket' },
	],
	labels: ['Batch restock function', 'Supplier records (archived)', 'Cone order for July', 'Flavor page ticket'],
	footer: 'Send feedback',
	activeNav: 'invite',
	activeRecent: 'cones',
	selected: ['Invite users3/10', 'Cone order for July'],
} as const;

/**
 * SIDE-08 · Two recents share the label "Weekly report". Upstream marks the
 * selected recent by its label, so both are drawn as selected. The port marks
 * the one with the id. Both report the id, and the prompt of the one pressed.
 */
export const side08 = {
	recents: ['Weekly report', 'Cone pricing', 'Weekly report', 'Freezer maintenance log'],
	label: 'Weekly report',
	/** The host selects the second one. */
	hostSelects: 'report-april',
	/** How many rows are drawn as selected. */
	selected: { port: 1, reference: 2 },
	events: [recentSelected('report-march', 'Weekly report', 'Summarize the week of 2 March.')],
} as const;

/** SIDE-09 · The keyboard: Enter and Space press, typing filters, and Escape closes the search. */
export const side09 = {
	query: 'batch',
	recents: ['Batch restock function'],
	events: [navSelected('home'), recentSelected('restock', 'Batch restock function')],
	selected: ['Batch restock function'],
} as const;

/** SIDE-10 · Thirty recents scroll inside the sidebar, which keeps its height, and with `fill` it takes its box's 400px. */
export const side10 = {
	count: 30,
	last: 'Batch review 30',
	fillHeight: 400,
} as const;
