// <bui-sidebar-nav>: a collapsible sidebar with a workspace switcher, primary
// navigation, a searchable list of recent chats and a footer action.
// Ported from Beautiful UI at d89776f, components/primitives/SidebarNav.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0015-sidebar-nav.md.

import { AttributeType, BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { GlideHighlight } from '../../internal/glide-highlight.js';
import { type PlacementOptions, placeOverlay } from '../../internal/placement.js';
import { isBlank, setText } from '../../internal/text.js';
import template from './bui-sidebar-nav.html?raw';
import style from './bui-sidebar-nav.css?inline';

/** The workspace the switcher shows. `monogram` stands for it in the menu. */
export interface SidebarNavWorkspace {
	name: string;
	monogram: string;
}

/** One row of the workspace menu, below the workspace itself. */
export interface SidebarNavMenuItem {
	key: string;
	label: string;
	/** Draws a line above the row. */
	separatorBefore?: boolean;
}

/** One navigation item. `count` shows after its label. */
export interface SidebarNavItem {
	key: string;
	label: string;
	count?: string;
}

/** One recent chat, in upstream's shape. */
export interface SidebarNavRecent {
	id: string;
	label: string;
	/** Not shown. `recent-selected` reports it. */
	prompt?: string;
}

/** Every visible string and accessible name the element owns. */
export interface SidebarNavLabels {
	/** The name of the sidebar's landmark. */
	navigation: string;
	/** The name of the workspace menu. */
	workspaceMenu: string;
	/** The name of the control that collapses the sidebar. */
	collapse: string;
	/** The name of the control that expands the sidebar. */
	expand: string;
	/** The text of the "New chat" row. */
	newChat: string;
	/** The heading of the recents, and the name of their list. */
	chats: string;
	/** The name of the control that opens the search field. */
	searchOpen: string;
	/** The search field's placeholder. */
	searchPlaceholder: string;
	/** The search field's name. */
	searchField: string;
	/** The name of the control that closes the search field. */
	searchClose: string;
	/** Shown when a search finds no recent. */
	noChats: string;
	/** Shown for a recent whose label shows nothing. */
	blankRecent: string;
	/** The footer action's text. Left out, the footer is not shown. */
	footer: string;
}

/** The defaults, upstream's texts. `footer` has none: left out, the footer is not shown. */
export const defaultSidebarNavLabels: Readonly<Omit<SidebarNavLabels, 'footer'>> = Object.freeze({
	navigation: 'Workspace navigation',
	workspaceMenu: 'Workspace menu',
	collapse: 'Collapse sidebar',
	expand: 'Expand sidebar',
	newChat: 'New chat',
	chats: 'Chats',
	searchOpen: 'Search chats',
	searchPlaceholder: 'Search chats',
	searchField: 'Search chat history',
	searchClose: 'Close chat search',
	noChats: 'No chats found',
	blankRecent: 'Untitled chat',
});

/** Detail of `nav-selected` and of `workspace-menu-selected`: the key of the item pressed. */
export interface SidebarNavKeyDetail {
	key: string;
}

/** Detail of `recent-selected`: the recent pressed, as the host supplied it. */
export interface SidebarNavRecentSelectedDetail {
	id: string;
	label: string;
	prompt: string | undefined;
}

/** Detail of `collapsed-changed`: whether the sidebar is collapsed now. */
export interface SidebarNavCollapsedChangedDetail {
	collapsed: boolean;
}

/** The events the element dispatches. Each bubbles, crosses shadow roots and cannot be canceled. */
export interface SidebarNavEventMap {
	'nav-selected': CustomEvent<SidebarNavKeyDetail>;
	'recent-selected': CustomEvent<SidebarNavRecentSelectedDetail>;
	'workspace-menu-selected': CustomEvent<SidebarNavKeyDetail>;
	'new-chat-requested': CustomEvent<null>;
	'footer-action': CustomEvent<null>;
	'collapsed-changed': CustomEvent<SidebarNavCollapsedChangedDetail>;
}

/**
 * Upstream's 6px below the trigger. Upstream keeps no distance from the
 * viewport's edges; 8px is the trigger's own distance from the sidebar's edge,
 * so the menu of a sidebar at the viewport's edge sits where upstream's does.
 */
const menuPlacement: PlacementOptions = { gap: 6, margin: 8 };

const labelKeys = ['footer', ...Object.keys(defaultSidebarNavLabels)];

function isLabelKey(key: string): key is keyof SidebarNavLabels {
	return labelKeys.includes(key);
}

/** The entries of a list a setter was given, each as a record. Throws a TypeError for anything else. */
function parseEntries(method: string, entries: unknown): Record<string, unknown>[] {
	if (!Array.isArray(entries)) {
		throw new TypeError(`${method}() expects an array.`);
	}
	const parsed: Record<string, unknown>[] = [];
	for (let index = 0; index < entries.length; index++) {
		const entry: unknown = entries[index];
		if (typeof entry !== 'object' || entry === null) {
			throw new TypeError(`${method}() expects entry ${index} to be an object.`);
		}
		parsed.push(entry as Record<string, unknown>);
	}
	return parsed;
}

/** Throws a TypeError unless `value` is a string that is not empty and is not in `seen`, then adds it. */
function parseIdentity(method: string, name: string, index: number, value: unknown, seen: Set<string>): string {
	if (typeof value !== 'string' || value === '') {
		throw new TypeError(`${method}() expects the ${name} of entry ${index} to be a string that is not empty.`);
	}
	if (seen.has(value)) {
		throw new TypeError(`${method}() got the ${name} "${value}" more than once.`);
	}
	seen.add(value);
	return value;
}

/** Throws a TypeError unless `value` is a string that shows some text: the host writes these labels itself. */
function parseOwnLabel(method: string, index: number, value: unknown): string {
	if (typeof value !== 'string' || isBlank(value)) {
		throw new TypeError(`${method}() expects the label of entry ${index} to be a string with visible text.`);
	}
	return value;
}

function parseWorkspace(workspace: unknown): SidebarNavWorkspace {
	if (typeof workspace !== 'object' || workspace === null) {
		throw new TypeError('setWorkspace() expects an object.');
	}
	const { name, monogram } = workspace as Record<string, unknown>;
	if (typeof name !== 'string' || isBlank(name)) {
		throw new TypeError('setWorkspace() expects a name with visible text.');
	}
	if (typeof monogram !== 'string') {
		throw new TypeError('setWorkspace() expects a string monogram.');
	}
	return { name, monogram };
}

function parseMenuItems(items: unknown): SidebarNavMenuItem[] {
	const method = 'setWorkspaceMenu';
	const keys = new Set<string>();
	return parseEntries(method, items).map(({ key, label, separatorBefore }, index) => {
		if (separatorBefore !== undefined && typeof separatorBefore !== 'boolean') {
			throw new TypeError(`${method}() expects the separatorBefore of entry ${index} to be a boolean.`);
		}
		return { key: parseIdentity(method, 'key', index, key, keys), label: parseOwnLabel(method, index, label), separatorBefore };
	});
}

function parseNavItems(items: unknown): SidebarNavItem[] {
	const method = 'setNavItems';
	const keys = new Set<string>();
	return parseEntries(method, items).map(({ key, label, count }, index) => {
		if (count !== undefined && typeof count !== 'string') {
			throw new TypeError(`${method}() expects the count of entry ${index} to be a string.`);
		}
		return { key: parseIdentity(method, 'key', index, key, keys), label: parseOwnLabel(method, index, label), count };
	});
}

/** A recent is data, so a label that shows nothing is kept, and shown under the fallback label. */
function parseRecents(recents: unknown): SidebarNavRecent[] {
	const method = 'setRecents';
	const ids = new Set<string>();
	return parseEntries(method, recents).map(({ id, label, prompt }, index) => {
		if (typeof label !== 'string') {
			throw new TypeError(`${method}() expects the label of entry ${index} to be a string.`);
		}
		if (prompt !== undefined && typeof prompt !== 'string') {
			throw new TypeError(`${method}() expects the prompt of entry ${index} to be a string.`);
		}
		return { id: parseIdentity(method, 'id', index, id, ids), label, prompt };
	});
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): Partial<SidebarNavLabels> {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: Partial<SidebarNavLabels> = {};
	for (const [key, value] of Object.entries(labels)) {
		if (!isLabelKey(key)) {
			throw new TypeError(`setLabels() does not know the label "${key}". Known labels: ${labelKeys.join(', ')}.`);
		}
		if (typeof value !== 'string') {
			throw new TypeError(`setLabels() expects a string for "${key}".`);
		}
		if (isBlank(value)) {
			// Each label names a control or is the text one shows, so a blank one would leave it unnamed.
			throw new TypeError(`setLabels() expects "${key}" to have visible text.`);
		}
		parsed[key] = value;
	}
	return parsed;
}

/**
 * The control matching `selector` that a press landed in. It is read from the
 * event's path: an icon the host slots into a row is no descendant of the row.
 */
function pressed(event: Event, selector: string): Element | null {
	return event.composedPath().find((node): node is Element => node instanceof Element && node.matches(selector)) ?? null;
}

/**
 * Puts `nodes` in their order among the children of `list`, right after
 * `start`, or first in `list` when `start` is null. A node already in place
 * is not touched. Nodes that are no longer listed must be gone before the
 * call.
 *
 * Moving a node detaches it for a moment, which drops its focus. So the node
 * of `nodes` that holds `pinned`, such as the focused control, is never moved:
 * the others are placed around it.
 */
function orderChildren(list: Element, nodes: readonly Element[], start: Element | null, pinned: Element | null): void {
	const anchor = pinned === null ? -1 : nodes.findIndex((node) => node.contains(pinned));
	if (anchor < 0) {
		let previous = start;
		for (const node of nodes) {
			const expected = previous ? previous.nextElementSibling : list.firstElementChild;
			if (expected !== node) {
				list.insertBefore(node, expected);
			}
			previous = node;
		}
		return;
	}
	for (let index = anchor + 1; index < nodes.length; index++) {
		if (nodes[index - 1].nextElementSibling !== nodes[index]) {
			nodes[index - 1].after(nodes[index]);
		}
	}
	for (let index = anchor - 1; index >= 0; index--) {
		if (nodes[index + 1].previousElementSibling !== nodes[index]) {
			nodes[index + 1].before(nodes[index]);
		}
	}
}

/** A copy of the one element a template of the element's own holds. */
function instantiate(source: HTMLTemplateElement | null): HTMLElement {
	const node = source?.content.firstElementChild?.cloneNode(true);
	if (!(node instanceof HTMLElement)) {
		throw new Error('<bui-sidebar-nav> is missing one of its templates.');
	}
	return node;
}

/** The part of a template's copy that matches `selector`. */
function part<Part extends Element>(node: HTMLElement, selector: string): Part {
	const found = node.querySelector<Part>(selector);
	if (!found) {
		throw new Error(`<bui-sidebar-nav> is missing "${selector}" in one of its templates.`);
	}
	return found;
}

/** Marks a row as the selected one, or not, and writes only what changes. */
function setCurrent(button: HTMLElement, current: boolean): void {
	if (current) {
		setAttribute(button, 'aria-current', 'true');
	} else if (button.hasAttribute('aria-current')) {
		button.removeAttribute('aria-current');
	}
}

function setAttribute(element: Element, name: string, value: string): void {
	if (element.getAttribute(name) !== value) {
		element.setAttribute(name, value);
	}
}

/** The nodes of one navigation item or one row of the workspace menu. `node` is what the list holds. */
interface ItemView {
	readonly node: HTMLElement;
	readonly button: HTMLButtonElement;
	readonly label: HTMLElement;
}

interface NavView extends ItemView {
	readonly count: HTMLElement;
	/** What the item's icon slot shows while the host has put nothing in it. */
	readonly initial: HTMLElement;
}

interface MenuItemView extends ItemView {
	readonly separator: HTMLElement;
}

/**
 * A sidebar: a workspace switcher with a menu, primary navigation, a list of
 * recent chats with a search field, and a footer action. It collapses to a
 * rail of icons.
 *
 * Host contract:
 * - `setWorkspace({ name, monogram })` supplies the workspace. The switcher
 *   shows once it is called.
 * - `setWorkspaceMenu(items)` supplies the menu's rows below the workspace,
 *   `{ key, label, separatorBefore? }` each. `workspace-menu-selected` fires
 *   with `{ key }` when the user presses one, after the menu has closed.
 * - `setNavItems(items)` supplies the navigation items below "New chat",
 *   `{ key, label, count? }` each. The `active-nav` attribute (`activeNav`)
 *   holds the key of the selected one. `nav-selected` fires with `{ key }`.
 * - `setRecents(recents)` supplies the recent chats, `{ id, label, prompt? }`
 *   each. The `active-recent` attribute (`activeRecent`) holds the id of the
 *   selected one. `recent-selected` fires with `{ id, label, prompt }`.
 * - `new-chat-requested` and `footer-action` fire, with no detail, for a
 *   press on "New chat" and on the footer action.
 * - The boolean `collapsed` attribute collapses the sidebar and reflects what
 *   the user does. `collapsed-changed` fires with `{ collapsed }` when the user
 *   collapses or expands it.
 * - The boolean `fill` attribute gives the sidebar the height of its container
 *   in place of upstream's 600px.
 * - `setLabels(labels)` overrides labels, starting from the defaults, so a
 *   label left out reverts. `footer` is the footer action's text, which is not
 *   shown without it.
 * - Icons are the host's, in slots: `icon-<key>` for the navigation item or
 *   menu row with that key, `workspace-icon` and `footer-icon`. A navigation
 *   item and a menu row with the same key share one slot name, and only the
 *   navigation item shows what is in it. A navigation item without an icon
 *   shows the first character of its label in the icon's place.
 * - A press selects the item in the element and then fires its event: a
 *   navigation item sets `active-nav`, a recent sets `active-recent` and
 *   removes `active-nav`, and "New chat" removes both. The host may set either
 *   attribute, which fires nothing.
 * - The setters throw a TypeError for input of the wrong shape and keep the
 *   state they had: for a key or id that is empty or repeats within its list,
 *   and for a workspace name, item label or label that shows no text. A recent
 *   whose label shows nothing is kept and shown as the `blankRecent` label.
 *   They work before or after the element connects, once it is defined. The
 *   element keeps copies. None fires an event.
 * - Each event fires once per press, after the element shows the change. Each
 *   detail is a new object, so a listener cannot change the element's state
 *   through it.
 *
 * Identity: navigation items and menu rows are matched by `key`, recents by
 * `id`. An entry keeps its nodes for as long as its list has its key or id,
 * whatever changes around it, and the node that holds focus is never moved.
 * Searching hides the nodes of recents that do not match. It never removes
 * one, so the selected recent stays selected through any search.
 *
 * Search: the field filters recents by label, trimmed and without regard to
 * case. Escape in the field and its close control close it and clear it. So
 * does collapsing.
 *
 * The workspace menu is a popover in the top layer, 6px below the switcher,
 * or above it when it does not fit below, inside the viewport, and it follows
 * the switcher while open. Escape, a press outside, the switcher, a press on
 * one of its rows and collapsing close it.
 *
 * Focus: a control that does not show cannot be reached. Opening the menu
 * moves focus to its first row, and closing it from inside returns focus to
 * the switcher. Opening the search moves focus to the field, and closing it
 * returns focus to the control that opens it. Collapsing moves focus from a
 * control that goes to the control that expands, and expanding moves it to the
 * control that collapses. When an update removes the row that has focus, focus
 * moves to "New chat".
 *
 * Reduced motion: every transition and the menu's entrance end at once.
 *
 * `addEventListener()` knows the detail type of every event.
 */
@customElement('bui-sidebar-nav')
export class BuiSidebarNav extends BaseComponentElement {
	/** The key of the selected navigation item. Reflects the `active-nav` attribute. */
	@bindAttribute('active-nav')
	accessor activeNav = '';

	/** The id of the selected recent. Reflects the `active-recent` attribute. */
	@bindAttribute('active-recent')
	accessor activeRecent = '';

	/** Whether the sidebar is a rail of icons. Reflects the `collapsed` attribute. */
	@bindAttribute('collapsed', { type: AttributeType.Boolean })
	accessor collapsed = false;

	/** Whether the sidebar takes its container's height. Reflects the `fill` attribute. */
	@bindAttribute('fill', { type: AttributeType.Boolean })
	accessor fill = false;

	@bindTemplateElement('.sidebar')
	private root: HTMLElement | null = null;

	@bindTemplateElement('.workspace')
	private workspaceButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.workspace-name')
	private workspaceName: HTMLElement | null = null;

	@bindTemplateElement('.collapse')
	private collapseButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.expand')
	private expandButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.nav-group')
	private navGroup: HTMLElement | null = null;

	@bindTemplateElement('.nav-list')
	private navList: HTMLElement | null = null;

	@bindTemplateElement('.new-chat')
	private newChatButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.new-chat-label')
	private newChatLabel: HTMLElement | null = null;

	@bindTemplateElement('.chats')
	private chats: HTMLElement | null = null;

	@bindTemplateElement('.chats-head')
	private chatsHead: HTMLElement | null = null;

	@bindTemplateElement('.chats-title')
	private chatsTitle: HTMLElement | null = null;

	@bindTemplateElement('.chats-label')
	private chatsLabel: HTMLElement | null = null;

	@bindTemplateElement('.search-open')
	private searchOpenButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.search-field')
	private searchField: HTMLElement | null = null;

	@bindTemplateElement('.search-input')
	private searchInput: HTMLInputElement | null = null;

	@bindTemplateElement('.search-close')
	private searchCloseButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.recents-group')
	private recentsGroup: HTMLElement | null = null;

	@bindTemplateElement('.recent-list')
	private recentList: HTMLElement | null = null;

	@bindTemplateElement('.empty')
	private empty: HTMLElement | null = null;

	@bindTemplateElement('.footer')
	private footer: HTMLElement | null = null;

	@bindTemplateElement('.footer-action')
	private footerButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.footer-label')
	private footerLabel: HTMLElement | null = null;

	@bindTemplateElement('.menu')
	private menu: HTMLElement | null = null;

	@bindTemplateElement('.menu-group')
	private menuGroup: HTMLElement | null = null;

	@bindTemplateElement('.menu-current')
	private menuCurrent: HTMLButtonElement | null = null;

	@bindTemplateElement('.monogram')
	private monogram: HTMLElement | null = null;

	@bindTemplateElement('.menu-name')
	private menuName: HTMLElement | null = null;

	@bindTemplateElement('.menu-items')
	private menuList: HTMLElement | null = null;

	@bindTemplateElement('.nav-template')
	private navTemplate: HTMLTemplateElement | null = null;

	@bindTemplateElement('.recent-template')
	private recentTemplate: HTMLTemplateElement | null = null;

	@bindTemplateElement('.menu-item-template')
	private menuItemTemplate: HTMLTemplateElement | null = null;

	private workspace: Readonly<SidebarNavWorkspace> | null = null;

	private menuItems: readonly SidebarNavMenuItem[] = [];

	private navItems: readonly SidebarNavItem[] = [];

	private recents: readonly SidebarNavRecent[] = [];

	private labels: Readonly<Partial<SidebarNavLabels>> = {};

	/** The nodes of each navigation item, by key. */
	private readonly navViews = new Map<string, NavView>();

	/** The nodes of each recent, by id. */
	private readonly recentViews = new Map<string, ItemView>();

	/** The nodes of each menu row, by key. */
	private readonly menuViews = new Map<string, MenuItemView>();

	/** Whether the search field shows. */
	private searchOpen = false;

	/** What the DOM shows of `collapsed`. Null before the first render. */
	private shownCollapsed: boolean | null = null;

	/** The gliding highlights of the navigation, the recents and the menu. Made on the first connection. */
	private glides: { nav: GlideHighlight; recents: GlideHighlight; menu: GlideHighlight } | null = null;

	/** The frame that next places the open menu. 0 while it is closed. */
	private placementFrame = 0;

	/** Where the open menu was last placed, so a frame that changes nothing writes nothing. */
	private placement = '';

	/** True from the menu's opening until its first frame, which moves focus into it. */
	private menuAwaitsFocus = false;

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	addEventListener<K extends keyof SidebarNavEventMap>(type: K, listener: (this: BuiSidebarNav, event: SidebarNavEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BuiSidebarNav, event: HTMLElementEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
	addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void {
		super.addEventListener(type, listener, options);
	}

	removeEventListener<K extends keyof SidebarNavEventMap>(type: K, listener: (this: BuiSidebarNav, event: SidebarNavEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BuiSidebarNav, event: HTMLElementEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void;
	removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void {
		super.removeEventListener(type, listener, options);
	}

	/** Supplies the workspace. The element keeps a copy. */
	setWorkspace(workspace: SidebarNavWorkspace): void {
		this.workspace = parseWorkspace(workspace);
		if (this.live) {
			this.updateWorkspace();
		}
	}

	/** Supplies the menu's rows below the workspace. A row keeps its nodes while the list has its key. The element keeps a copy. */
	setWorkspaceMenu(items: readonly SidebarNavMenuItem[]): void {
		this.menuItems = parseMenuItems(items);
		if (this.live) {
			this.reconcileMenu();
		}
	}

	/** Supplies the navigation items. An item keeps its nodes while the list has its key. The element keeps a copy. */
	setNavItems(items: readonly SidebarNavItem[]): void {
		this.navItems = parseNavItems(items);
		if (this.live) {
			this.reconcileNav();
		}
	}

	/** Supplies the recent chats. A recent keeps its nodes while the list has its id. The element keeps a copy. */
	setRecents(recents: readonly SidebarNavRecent[]): void {
		this.recents = parseRecents(recents);
		if (this.live) {
			this.reconcileRecents();
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<SidebarNavLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateLabels();
		}
	}

	/** Runs on connection and for each change to a bound attribute. Every step writes only what differs. */
	protected render(): void {
		if (!this.live) {
			this.live = true;
			this.updateWorkspace();
			this.reconcileMenu();
			this.reconcileNav();
			this.reconcileRecents();
			this.updateLabels();
			this.updateSearch();
		}
		this.updateSelection();
		this.updateCollapsed();
	}

	protected onConnected(): void {
		const { navGroup, recentsGroup, menuGroup } = this;
		if (!this.glides && navGroup && recentsGroup && menuGroup) {
			this.glides = {
				nav: new GlideHighlight(navGroup, part(navGroup, '.highlight'), '.row'),
				recents: new GlideHighlight(recentsGroup, part(recentsGroup, '.highlight'), '.row'),
				menu: new GlideHighlight(menuGroup, part(menuGroup, '.highlight'), '.menu-row'),
			};
		}
		this.glides?.nav.connect();
		this.glides?.recents.connect();
		this.glides?.menu.connect();
		this.collapseButton?.addEventListener('click', this.onCollapseClick);
		this.expandButton?.addEventListener('click', this.onExpandClick);
		this.navList?.addEventListener('click', this.onNavClick);
		this.recentList?.addEventListener('click', this.onRecentClick);
		this.searchOpenButton?.addEventListener('click', this.onSearchOpenClick);
		this.searchCloseButton?.addEventListener('click', this.onSearchCloseClick);
		this.searchInput?.addEventListener('input', this.onSearchInput);
		this.searchInput?.addEventListener('keydown', this.onSearchKeyDown);
		this.footerButton?.addEventListener('click', this.onFooterClick);
		this.menu?.addEventListener('beforetoggle', this.onMenuBeforeToggle);
		this.menu?.addEventListener('click', this.onMenuClick);
	}

	protected onDisconnected(): void {
		this.live = false;
		this.glides?.nav.disconnect();
		this.glides?.recents.disconnect();
		this.glides?.menu.disconnect();
		this.collapseButton?.removeEventListener('click', this.onCollapseClick);
		this.expandButton?.removeEventListener('click', this.onExpandClick);
		this.navList?.removeEventListener('click', this.onNavClick);
		this.recentList?.removeEventListener('click', this.onRecentClick);
		this.searchOpenButton?.removeEventListener('click', this.onSearchOpenClick);
		this.searchCloseButton?.removeEventListener('click', this.onSearchCloseClick);
		this.searchInput?.removeEventListener('input', this.onSearchInput);
		this.searchInput?.removeEventListener('keydown', this.onSearchKeyDown);
		this.footerButton?.removeEventListener('click', this.onFooterClick);
		this.menu?.removeEventListener('beforetoggle', this.onMenuBeforeToggle);
		this.menu?.removeEventListener('click', this.onMenuClick);
		// Removal hides an open popover without a toggle event. Clear the state it leaves.
		this.menuClosed();
	}

	// User actions

	@bind
	private onCollapseClick(): void {
		this.collapsed = true;
		this.emitEvent('collapsed-changed', { collapsed: true } satisfies SidebarNavCollapsedChangedDetail);
	}

	@bind
	private onExpandClick(): void {
		this.collapsed = false;
		this.emitEvent('collapsed-changed', { collapsed: false } satisfies SidebarNavCollapsedChangedDetail);
	}

	@bind
	private onNavClick(event: MouseEvent): void {
		const button = pressed(event, '.row');
		if (button === null) {
			return;
		}
		if (button === this.newChatButton) {
			this.removeAttribute('active-recent');
			this.removeAttribute('active-nav');
			this.emitEvent('new-chat-requested', null);
			return;
		}
		const item = this.navItems.find(({ key }) => this.navViews.get(key)?.button === button);
		if (item) {
			// Upstream keeps the selected recent when a navigation item is pressed.
			this.activeNav = item.key;
			this.emitEvent('nav-selected', { key: item.key } satisfies SidebarNavKeyDetail);
		}
	}

	@bind
	private onRecentClick(event: MouseEvent): void {
		const button = pressed(event, '.row');
		const recent = this.recents.find(({ id }) => this.recentViews.get(id)?.button === button);
		if (recent) {
			this.removeAttribute('active-nav');
			this.activeRecent = recent.id;
			this.emitEvent('recent-selected', { id: recent.id, label: recent.label, prompt: recent.prompt } satisfies SidebarNavRecentSelectedDetail);
		}
	}

	@bind
	private onSearchOpenClick(): void {
		this.searchOpen = true;
		this.updateSearch();
	}

	@bind
	private onSearchCloseClick(): void {
		this.closeSearch();
	}

	@bind
	private onSearchInput(): void {
		this.updateFilter();
	}

	@bind
	private onSearchKeyDown(event: KeyboardEvent): void {
		if (event.key === 'Escape') {
			this.closeSearch();
		}
	}

	@bind
	private onFooterClick(): void {
		this.emitEvent('footer-action', null);
	}

	/** A press on a row of the menu closes it. A row below the workspace also reports its key. */
	@bind
	private onMenuClick(event: MouseEvent): void {
		const button = pressed(event, '.menu-row');
		if (button === null) {
			return;
		}
		const item = this.menuItems.find(({ key }) => this.menuViews.get(key)?.button === button);
		this.closeMenu();
		if (item) {
			this.emitEvent('workspace-menu-selected', { key: item.key } satisfies SidebarNavKeyDetail);
		}
	}

	// Focus

	/**
	 * Moves focus to `target` if the control that has it is about to go: one
	 * for which `losing` is true. It moves first, so focus never falls to the page.
	 */
	private keepFocus(losing: (focused: Element) => boolean, target: HTMLElement | null = this.newChatButton): void {
		const focused = this.live ? this.contentRoot.activeElement : null;
		if (focused && focused !== target && losing(focused)) {
			target?.focus({ preventScroll: true });
		}
	}

	// DOM updates

	private label(key: Exclude<keyof SidebarNavLabels, 'footer'>): string {
		return this.labels[key] ?? defaultSidebarNavLabels[key];
	}

	private updateLabels(): void {
		const { root, collapseButton, expandButton, newChatLabel, chatsLabel, recentList, searchOpenButton, searchInput, searchCloseButton, empty, menu, footer, footerButton, footerLabel } = this;
		if (!root || !collapseButton || !expandButton || !newChatLabel || !chatsLabel || !recentList || !searchOpenButton || !searchInput || !searchCloseButton || !empty || !menu || !footer || !footerButton || !footerLabel) {
			return;
		}
		setAttribute(root, 'aria-label', this.label('navigation'));
		setAttribute(collapseButton, 'aria-label', this.label('collapse'));
		setAttribute(expandButton, 'aria-label', this.label('expand'));
		setText(newChatLabel, this.label('newChat'));
		setText(chatsLabel, this.label('chats'));
		setAttribute(recentList, 'aria-label', this.label('chats'));
		setAttribute(searchOpenButton, 'aria-label', this.label('searchOpen'));
		setAttribute(searchInput, 'placeholder', this.label('searchPlaceholder'));
		setAttribute(searchInput, 'aria-label', this.label('searchField'));
		setAttribute(searchCloseButton, 'aria-label', this.label('searchClose'));
		setText(empty, this.label('noChats'));
		setAttribute(menu, 'aria-label', this.label('workspaceMenu'));
		const text = this.labels.footer;
		if (text === undefined) {
			this.keepFocus((focused) => focused === footerButton);
		}
		footer.hidden = text === undefined;
		setText(footerLabel, text ?? '');
		for (const recent of this.recents) {
			this.writeRecent(recent);
		}
	}

	private updateWorkspace(): void {
		const { workspace, workspaceButton, workspaceName, monogram, menuName } = this;
		if (!workspaceButton || !workspaceName || !monogram || !menuName) {
			return;
		}
		workspaceButton.hidden = workspace === null;
		setText(workspaceName, workspace?.name ?? '');
		setText(monogram, workspace?.monogram ?? '');
		setText(menuName, workspace?.name ?? '');
	}

	/** Marks the navigation item and the recent the attributes name. */
	private updateSelection(): void {
		const { activeNav, activeRecent } = this;
		for (const [key, view] of this.navViews) {
			setCurrent(view.button, key === activeNav);
		}
		for (const [id, view] of this.recentViews) {
			setCurrent(view.button, id === activeRecent);
		}
	}

	/**
	 * Shows the sidebar collapsed or expanded. The controls that do not show
	 * become inert, so neither focus nor the pointer reaches them, and focus
	 * moves off a control before it goes. Collapsing closes the menu and the
	 * search, as upstream's does.
	 */
	private updateCollapsed(): void {
		const { collapsed, workspaceButton, collapseButton, expandButton, chats, footer, menu } = this;
		if (!workspaceButton || !collapseButton || !expandButton || !chats || !footer || !menu || collapsed === this.shownCollapsed) {
			return;
		}
		this.shownCollapsed = collapsed;
		if (collapsed) {
			expandButton.inert = false;
			this.keepFocus((focused) => [workspaceButton, collapseButton, chats, footer, menu].some((going) => going.contains(focused)), expandButton);
			this.closeMenu();
			this.closeSearch();
		} else {
			collapseButton.inert = false;
			this.keepFocus((focused) => focused === expandButton, collapseButton);
		}
		workspaceButton.inert = collapsed;
		collapseButton.inert = collapsed;
		chats.inert = collapsed;
		footer.inert = collapsed;
		expandButton.inert = !collapsed;
	}

	// Search

	/** Closes the search field and clears it, so every recent shows again. */
	private closeSearch(): void {
		const { searchInput } = this;
		if (!searchInput || (!this.searchOpen && searchInput.value === '')) {
			return;
		}
		this.searchOpen = false;
		searchInput.value = '';
		this.updateFilter();
		this.updateSearch();
	}

	/**
	 * Shows the search field or the control that opens it. The one that does
	 * not show is inert. Opening moves focus to the field, as upstream does.
	 * Closing returns it from the field to the control that opens it.
	 */
	private updateSearch(): void {
		const { searchOpen: open, chatsHead, chatsTitle, searchOpenButton, searchField, searchInput } = this;
		if (!chatsHead || !chatsTitle || !searchOpenButton || !searchField || !searchInput) {
			return;
		}
		const wasOpen = chatsHead.hasAttribute('data-search-open');
		chatsHead.toggleAttribute('data-search-open', open);
		setAttribute(searchOpenButton, 'aria-expanded', String(open));
		// Upstream hides the heading from assistive technology while the search covers it.
		if (open) {
			setAttribute(chatsTitle, 'aria-hidden', 'true');
			searchField.inert = false;
			if (!wasOpen) {
				searchInput.focus({ preventScroll: true });
			}
		} else {
			chatsTitle.removeAttribute('aria-hidden');
			searchOpenButton.inert = false;
			this.keepFocus((focused) => searchField.contains(focused), searchOpenButton);
		}
		searchField.inert = !open;
		searchOpenButton.inert = open;
	}

	/**
	 * Hides the recents whose label does not hold what the field holds, trimmed
	 * and without regard to case, and shows the rest. The message shows when the
	 * field holds anything and no recent shows, as upstream's does.
	 */
	private updateFilter(): void {
		const { searchInput, empty } = this;
		if (!searchInput || !empty) {
			return;
		}
		const query = searchInput.value.trim().toLowerCase();
		let shown = 0;
		for (const recent of this.recents) {
			const view = this.recentViews.get(recent.id);
			if (!view) {
				continue;
			}
			const matches = recent.label.toLowerCase().includes(query);
			if (!matches) {
				this.keepFocus((focused) => focused === view.button, searchInput);
			}
			view.node.hidden = !matches;
			shown += matches ? 1 : 0;
		}
		empty.hidden = searchInput.value === '' || shown > 0;
	}

	// Lists. Each is matched by key or id: nodes that are gone are removed, new
	// ones are made, and the rest stay. No list is ever cleared and filled again.

	/**
	 * Gives `list` the nodes of `entries`, in order: removes those of `views`
	 * whose key is gone, makes those that are new and moves only what is out of
	 * place, never the node that holds focus.
	 */
	private reconcile<View extends ItemView>(list: HTMLElement, start: Element | null, views: Map<string, View>, keys: readonly string[], create: (key: string) => View, fallback: HTMLElement | null): View[] {
		const kept = new Set(keys);
		this.keepFocus((focused) => [...views].some(([key, view]) => !kept.has(key) && view.button === focused), fallback);
		for (const [key, view] of views) {
			if (!kept.has(key)) {
				view.node.remove();
				views.delete(key);
			}
		}
		const ordered = keys.map((key) => {
			let view = views.get(key);
			if (!view) {
				view = create(key);
				views.set(key, view);
			}
			return view;
		});
		orderChildren(list, ordered.map((view) => view.node), start, this.live ? this.contentRoot.activeElement : null);
		return ordered;
	}

	private reconcileNav(): void {
		const { navList, newChatButton } = this;
		if (!navList || !newChatButton) {
			return;
		}
		const views = this.reconcile(navList, newChatButton.parentElement, this.navViews, this.navItems.map(({ key }) => key), (key) => {
			const node = instantiate(this.navTemplate);
			part<HTMLSlotElement>(node, 'slot').name = `icon-${key}`;
			return { node, button: part<HTMLButtonElement>(node, '.row'), label: part<HTMLElement>(node, '.row-label'), count: part<HTMLElement>(node, '.row-count'), initial: part<HTMLElement>(node, '.row-initial') };
		}, newChatButton);
		views.forEach((view, index) => {
			const { label, count } = this.navItems[index];
			setText(view.label, label);
			// The first character of the label stands in for an icon the host has not slotted, so the row shows in the rail.
			setAttribute(view.initial, 'data-initial', Array.from(label.trim())[0] ?? '');
			setText(view.count, count ?? '');
			// Upstream shows no count for an empty one.
			view.count.hidden = !count;
		});
		this.updateSelection();
	}

	private reconcileRecents(): void {
		const { recentList } = this;
		if (!recentList) {
			return;
		}
		this.reconcile(recentList, null, this.recentViews, this.recents.map(({ id }) => id), () => {
			const node = instantiate(this.recentTemplate);
			return { node, button: part<HTMLButtonElement>(node, '.row'), label: part<HTMLElement>(node, '.row-label') };
		}, this.newChatButton);
		for (const recent of this.recents) {
			this.writeRecent(recent);
		}
		this.updateSelection();
		this.updateFilter();
	}

	/** Writes a recent's label, or the fallback for one that shows nothing. Upstream gives the row its label as a title too. */
	private writeRecent({ id, label }: SidebarNavRecent): void {
		const view = this.recentViews.get(id);
		if (view) {
			const shown = isBlank(label) ? this.label('blankRecent') : label;
			setText(view.label, shown);
			setAttribute(view.button, 'title', shown);
		}
	}

	private reconcileMenu(): void {
		const { menuList } = this;
		if (!menuList) {
			return;
		}
		const views = this.reconcile(menuList, null, this.menuViews, this.menuItems.map(({ key }) => key), (key) => {
			const node = instantiate(this.menuItemTemplate);
			part<HTMLSlotElement>(node, 'slot').name = `icon-${key}`;
			return { node, button: part<HTMLButtonElement>(node, '.menu-row'), label: part<HTMLElement>(node, '.menu-label'), separator: part<HTMLElement>(node, '.menu-separator') };
		}, this.menuCurrent);
		views.forEach((view, index) => {
			const { label, separatorBefore } = this.menuItems[index];
			setText(view.label, label);
			view.separator.hidden = separatorBefore !== true;
		});
	}

	// Workspace menu. The switcher is its invoker, so the browser opens and
	// closes it, also on a press outside. The overlay rules are decision 0008's.

	private closeMenu(): void {
		if (this.menu?.matches(':popover-open')) {
			this.menu.hidePopover();
		}
	}

	@bind
	private onMenuBeforeToggle(event: ToggleEvent): void {
		if (event.newState === 'open') {
			this.menuOpening();
			return;
		}
		// Focus goes back to the switcher only when it is inside the menu, so a
		// control the user pressed outside keeps the focus it took. Escape is
		// handled in onDocumentKeyDown(), wherever focus is.
		this.keepFocus((focused) => this.menu?.contains(focused) === true, this.workspaceButton);
		this.menuClosed();
	}

	private menuOpening(): void {
		const { menu, workspaceButton } = this;
		if (!menu || !workspaceButton) {
			return;
		}
		workspaceButton.setAttribute('aria-expanded', 'true');
		// The first frame places the menu before the browser paints it, and then moves focus into it.
		this.menuAwaitsFocus = true;
		this.placement = '';
		cancelAnimationFrame(this.placementFrame);
		this.trackPlacement();
		// Focus can leave the open menu, so Escape is heard on the document while it is open.
		document.addEventListener('keydown', this.onDocumentKeyDown, true);
	}

	/** Clears the open state. Safe to call when the menu is already closed. */
	private menuClosed(): void {
		document.removeEventListener('keydown', this.onDocumentKeyDown, true);
		cancelAnimationFrame(this.placementFrame);
		this.placementFrame = 0;
		this.menuAwaitsFocus = false;
		this.workspaceButton?.setAttribute('aria-expanded', 'false');
		// Upstream's menu is new each time it opens, and so is its highlight.
		this.glides?.menu.reset();
	}

	/**
	 * Escape closes the open menu and returns focus to the switcher, wherever
	 * focus is on the page. The key is cancelled, so the browser's own close
	 * request does not also close the next layer, such as a host's dialog.
	 */
	@bind
	private onDocumentKeyDown(event: KeyboardEvent): void {
		const { menu, workspaceButton } = this;
		if (event.key !== 'Escape' || !menu?.matches(':popover-open') || !workspaceButton) {
			return;
		}
		event.preventDefault();
		menu.hidePopover();
		workspaceButton.focus({ preventScroll: true });
	}

	/** Places the menu before every frame while it is open, so it follows the switcher through any scrolling or layout change. */
	private trackPlacement(): void {
		this.placementFrame = requestAnimationFrame(() => {
			this.trackPlacement();
			this.placeMenu();
		});
	}

	private placeMenu(): void {
		const { menu, workspaceButton, menuCurrent } = this;
		if (!menu || !workspaceButton) {
			return;
		}
		if (!menu.matches(':popover-open')) {
			// Closed without a toggle event. Stop following and clear the state.
			this.menuClosed();
			return;
		}
		const page = document.documentElement;
		const viewport = { width: page.clientWidth, height: page.clientHeight };
		// The menu never grows past the viewport less both margins, and scrolls
		// inside when it is taller. The limits are written before it is measured.
		const { margin } = menuPlacement;
		const maxWidth = `${Math.max(0, viewport.width - 2 * margin)}px`;
		const maxHeight = `${Math.max(0, viewport.height - 2 * margin)}px`;
		if (menu.style.maxWidth !== maxWidth) {
			menu.style.maxWidth = maxWidth;
		}
		if (menu.style.maxHeight !== maxHeight) {
			menu.style.maxHeight = maxHeight;
		}
		// offsetWidth and offsetHeight ignore the entrance's scale.
		const { top, left, side } = placeOverlay(
			workspaceButton.getBoundingClientRect(),
			{ width: menu.offsetWidth, height: menu.offsetHeight },
			viewport,
			menuPlacement,
		);
		const placement = `${top} ${left} ${side}`;
		if (placement !== this.placement) {
			this.placement = placement;
			menu.style.top = `${top}px`;
			menu.style.left = `${left}px`;
			menu.dataset.side = side;
		}
		if (this.menuAwaitsFocus) {
			this.menuAwaitsFocus = false;
			menuCurrent?.focus({ preventScroll: true });
		}
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-sidebar-nav': BuiSidebarNav;
	}
}
