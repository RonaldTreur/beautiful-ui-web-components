// One driver for both SidebarNav fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
// Locators use roles and accessible names only. The few places where the two
// sides differ, such as how a host supplies data, where the workspace menu
// lives and how a selected row is told from the others, are here.

import { type Locator, type Page, expect } from '@playwright/test';
import {
	type SidebarNavDatasetName,
	type SidebarRecent,
	sidebarNavDatasets,
	workspace,
} from '../components/sidebar-nav/dataset.ts';
import { type FocusPlace, type LoggedEvent } from '../components/sidebar-nav/expected.ts';
import { assetsReady, settleReact } from '../support/fixture.ts';
import type { BuiSidebarNav } from '../../packages/ui/src/components/sidebar-nav/index.ts';

interface ReferenceController {
	setRecents: (recents: readonly SidebarRecent[]) => void;
	setFooter: (label: string) => void;
	setActiveNav: (key: string) => void;
	setActiveRecent: (id: string | null) => void;
}

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/sidebar-nav/main.tsx).
		sidebarNavFixture?: ReferenceController;
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';
export type Frame = 'default' | 'constrained';

export interface FixtureOptions {
	theme?: Theme;
	frame?: Frame;
	dataset?: SidebarNavDatasetName;
	fill?: boolean;
	footerIcon?: boolean;
	/** Reference only: `fallback` leaves upstream's `onFooterClick` out. */
	footer?: 'own' | 'fallback';
}

export interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo', fill = false, footerIcon = false, footer = 'own' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset, fill: String(fill), footerIcon: footerIcon ? 'plus' : 'none' });
	if (side === 'reference') {
		params.set('footer', footer);
		return `/reference/sidebar-nav/?${params}`;
	}
	return `/catalog/sidebar-nav.html?${params}`;
}

/** Reads one line of either fixture's event log: the event type, a space and the detail as JSON. */
export function parseLoggedEvent(entry: string): LoggedEvent {
	const space = entry.indexOf(' ');
	const type = entry.slice(0, space);
	const detail: unknown = JSON.parse(entry.slice(space + 1));
	if ((type === 'new-chat-requested' || type === 'footer-action') && detail === null) {
		return { type, detail };
	}
	if (typeof detail === 'object' && detail !== null) {
		if ((type === 'nav-selected' || type === 'workspace-menu-selected') && 'key' in detail && typeof detail.key === 'string') {
			return { type, detail: { key: detail.key } };
		}
		if (type === 'collapsed-changed' && 'collapsed' in detail && typeof detail.collapsed === 'boolean') {
			return { type, detail: { collapsed: detail.collapsed } };
		}
		if (type === 'recent-selected' && 'id' in detail && typeof detail.id === 'string' && 'label' in detail && typeof detail.label === 'string') {
			// JSON leaves out a prompt that is undefined.
			return 'prompt' in detail && typeof detail.prompt === 'string'
				? { type, detail: { id: detail.id, label: detail.label, prompt: detail.prompt } }
				: { type, detail: { id: detail.id, label: detail.label } };
		}
	}
	throw new Error(`Unexpected event log entry: ${entry}`);
}

function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The names both sides give the element's own controls: upstream's texts, the port's defaults. */
export const names = {
	navigation: 'Workspace navigation',
	collapse: 'Collapse sidebar',
	expand: 'Expand sidebar',
	newChat: 'New chat',
	searchOpen: 'Search chats',
	searchField: 'Search chat history',
	searchClose: 'Close chat search',
	noChats: 'No chats found',
} as const;

export class SidebarNavDriver {
	readonly dataset;

	private constructor(readonly page: Page, readonly side: Side, dataset: SidebarNavDatasetName) {
		this.dataset = sidebarNavDatasets[dataset];
	}

	/** Opens the fixture and waits until it shows its rows with its fonts loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<SidebarNavDriver> {
		const driver = new SidebarNavDriver(page, side, options.dataset ?? 'demo');
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		}
		await expect(driver.button(names.newChat)).toBeVisible();
		await assetsReady(page, driver.scope);
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'SidebarNav fixture' })
			: this.page.getByRole('region', { name: 'SidebarNav fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	/** The sidebar's landmark. */
	get sidebar(): Locator {
		return this.scope.getByRole('complementary', { name: names.navigation });
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-sidebar-nav');
	}

	/**
	 * The box that clips the sidebar: 224px wide, or 52px collapsed. Upstream's
	 * landmark is that box. The port's landmark is the tree inside it, which
	 * stays 224px wide, and its element is the box.
	 */
	async box(): Promise<Box> {
		const box = await (this.side === 'reference' ? this.sidebar : this.element).boundingBox();
		if (!box) {
			throw new Error('The sidebar has no box.');
		}
		return box;
	}

	/** A control of the sidebar by its exact name, whether or not it can be reached right now. */
	button(name: string): Locator {
		return this.sidebar.getByRole('button', { name, exact: true, includeHidden: true });
	}

	/** The workspace switcher: the first control with the workspace's name. The port's open menu has a row with that name too. */
	get switcher(): Locator {
		return this.button(workspace.name).first();
	}

	/** A navigation item, by the start of its name: its label. A count follows it in the name. */
	navItem(label: string): Locator {
		return this.sidebar.getByRole('button', { name: new RegExp(`^${escapeRegExp(label)}`), includeHidden: true });
	}

	/** A recent by its label. `nth` picks among recents that share one. */
	recent(label: string, nth = 0): Locator {
		return this.button(label).nth(nth);
	}

	get searchField(): Locator {
		return this.sidebar.getByRole('textbox', { name: names.searchField, includeHidden: true });
	}

	/** The footer action, by the dataset's label unless another is given. */
	footer(label: string = this.dataset.footer): Locator {
		return this.button(label);
	}

	/**
	 * The labels of the recents that show, in order: the names of the buttons
	 * between the control that closes the search and the footer action, on both
	 * sides. A row that a search hides is left out.
	 */
	async recentLabels(footer: string = this.dataset.footer): Promise<string[]> {
		return this.sidebar.getByRole('button', { includeHidden: true }).evaluateAll((buttons, { close, footer }) => {
			const nameOf = (button: Element): string => (button.getAttribute('aria-label') ?? button.textContent ?? '').replace(/\s+/g, ' ').trim();
			const all = buttons.map((button) => ({ name: nameOf(button), shows: button.checkVisibility() }));
			const first = all.findIndex(({ name }) => name === close) + 1;
			const end = all.findIndex(({ name }, index) => index >= first && name === footer);
			return all.slice(first, end < 0 ? all.length : end).filter(({ shows }) => shows).map(({ name }) => name);
		}, { close: names.searchClose, footer });
	}

	async expectRecents(labels: readonly string[]): Promise<void> {
		await expect.poll(() => this.recentLabels()).toEqual(labels);
	}

	/**
	 * The names of the rows drawn as selected, in order. Upstream shows a
	 * selection by color alone: the row's label takes the ink the footer action
	 * is written in. The port's does too, so both sides are read that way. The
	 * rows of the port's menu, which is inside its landmark, are no such rows.
	 */
	async selectedRows(): Promise<string[]> {
		return this.sidebar.getByRole('button', { includeHidden: true }).evaluateAll((buttons, footer) => {
			const nameOf = (button: Element): string => (button.getAttribute('aria-label') ?? button.textContent ?? '').replace(/\s+/g, ' ').trim();
			const action = buttons.find((button) => nameOf(button) === footer);
			if (!action) {
				throw new Error('The sidebar has no footer action to read the ink from.');
			}
			const ink = getComputedStyle(action).color;
			const selected: string[] = [];
			for (const button of buttons) {
				if (button === action || button.hasAttribute('aria-label') || button.hasAttribute('aria-haspopup') || button.hasAttribute('aria-expanded')) {
					continue;
				}
				// The label: the first box in the row that holds text of its own.
				const label = [...button.querySelectorAll('span')].find((span) =>
					[...span.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && (child.textContent ?? '').trim() !== ''));
				if (label && getComputedStyle(label).color === ink && button.closest('[popover]') === null) {
					selected.push(nameOf(button));
				}
			}
			return selected;
		}, this.dataset.footer);
	}

	async expectSelected(rows: readonly string[]): Promise<void> {
		await expect.poll(() => this.selectedRows()).toEqual(rows);
	}

	async expectCollapsed(collapsed: boolean): Promise<void> {
		await expect.poll(async () => (await this.box()).width).toBe(collapsed ? 52 : 224);
	}

	async expectSearchOpen(open: boolean): Promise<void> {
		await expect(this.button(names.searchOpen)).toHaveAttribute('aria-expanded', String(open));
		// The field is as wide as its row once open, and has no width while closed.
		const width = async (): Promise<number> => (await this.searchField.boundingBox())?.width ?? 0;
		if (open) {
			await expect.poll(width).toBeGreaterThan(100);
		} else {
			await expect.poll(width).toBe(0);
		}
	}

	// The workspace menu. Upstream renders it on <body> and the port in its own
	// shadow tree, in the top layer.

	/**
	 * A row of the open menu by its label. Upstream's row for the workspace
	 * reads its monogram before its name; the port hides the monogram from the
	 * name, so its row is found inside the menu, which only the port names.
	 */
	menuRow(label: string): Locator {
		if (this.side === 'catalog') {
			return this.scope.getByRole('dialog').getByRole('button', { name: label, exact: true });
		}
		const name = label === workspace.name ? `${workspace.monogram} ${workspace.name}` : label;
		return this.page.getByRole('button', { name, exact: true });
	}

	/** The labels of the open menu's rows, in order. */
	async menuLabels(): Promise<string[]> {
		const rows = await this.menuBox(true);
		return rows.labels;
	}

	async expectMenuOpen(open: boolean): Promise<void> {
		await expect(this.switcher).toHaveAttribute('aria-expanded', String(open));
		await expect(this.menuRow(workspace.name)).toHaveCount(open ? 1 : 0);
	}

	/**
	 * Waits for the open menu to end its entrance, and returns its box in the
	 * viewport with the labels of its rows. The menu is the fixed box around
	 * the workspace's row, on both sides. With `held`, a motion test has
	 * paused the entrance, and the box is read as it is.
	 */
	async menuBox(withLabels = false, held = false): Promise<Box & { labels: string[] }> {
		const row = this.menuRow(workspace.name);
		await expect(row).toBeVisible();
		return row.evaluate(async (element, { withLabels, held }) => {
			let box: Element | null = element;
			while (box && getComputedStyle(box).position !== 'fixed') {
				box = box.parentElement;
			}
			if (!box) {
				throw new Error('The row is not inside a menu.');
			}
			if (!held) {
				await Promise.all(box.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
			}
			const labels = withLabels
				? [...box.querySelectorAll('button')].map((button) => [...button.querySelectorAll('span')]
					.filter((span) => span.getAttribute('aria-hidden') !== 'true' && span.children.length === 0 && (span.textContent ?? '').trim().length > 1)
					.map((span) => (span.textContent ?? '').trim()).join(' '))
				: [];
			const { x, y, width, height } = box.getBoundingClientRect();
			return { x, y, width, height, labels };
		}, { withLabels, held });
	}

	async boxOf(control: Locator): Promise<Box> {
		return control.evaluate((element) => {
			const { x, y, width, height } = element.getBoundingClientRect();
			return { x, y, width, height };
		});
	}

	// Host side

	private async host(method: keyof ReferenceController, argument: unknown, port: (element: BuiSidebarNav, argument: unknown) => void): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate(({ method, argument }) => {
				const fixture = window.sidebarNavFixture;
				if (!fixture) {
					throw new Error('The reference fixture has no host controller.');
				}
				(fixture[method] as (value: unknown) => void)(argument);
			}, { method, argument });
			await settleReact(this.page);
		} else {
			await this.element.evaluate(port, argument);
		}
	}

	async setRecents(recents: readonly SidebarRecent[]): Promise<void> {
		await this.host('setRecents', recents, (element, recents) => element.setRecents(recents as SidebarRecent[]));
	}

	/** The footer action's text: upstream's `footerLabel` prop, the port's `footer` label. */
	async setFooter(label: string): Promise<void> {
		await this.host('setFooter', label, (element, label) => element.setLabels({ footer: label as string }));
	}

	/** Upstream's `activeNav` prop, the port's `active-nav` attribute. */
	async setActiveNav(key: string): Promise<void> {
		await this.host('setActiveNav', key, (element, key) => element.setAttribute('active-nav', key as string));
	}

	/** The id of the selected recent, or null for none: upstream's `activeTitle` prop, the port's `active-recent` attribute. */
	async setActiveRecent(id: string | null): Promise<void> {
		await this.host('setActiveRecent', id, (element, id) => {
			if (id === null) {
				element.removeAttribute('active-recent');
			} else {
				element.setAttribute('active-recent', id as string);
			}
		});
	}

	/**
	 * Where focus is, read in one step, following focus into shadow roots: the
	 * page, a button or the text field by its name, or anything else.
	 */
	async focusPlace(): Promise<FocusPlace> {
		return this.page.evaluate((): FocusPlace => {
			let active: Element | null = document.activeElement;
			while (active?.shadowRoot?.activeElement) {
				active = active.shadowRoot.activeElement;
			}
			if (active === null || active === document.body) {
				return 'page';
			}
			const name = (active.getAttribute('aria-label') ?? active.textContent ?? '').replace(/\s+/g, ' ').trim();
			if (active instanceof HTMLInputElement) {
				return `textbox ${name}`;
			}
			return active instanceof HTMLButtonElement ? `button ${name}` : 'elsewhere';
		});
	}

	/**
	 * The events the fixture logged, oldest first. Upstream also calls
	 * onNavigate("chats"), a key that is no item, for a press on "New chat" or
	 * on a recent. The port drops that call (decision 0015), so it is left out
	 * here; `referenceCalls()` returns everything.
	 */
	async events(): Promise<LoggedEvent[]> {
		const all = await this.referenceCalls();
		return this.side === 'reference' ? all.filter((event) => !(event.type === 'nav-selected' && event.detail.key === 'chats')) : all;
	}

	/** Every entry of the log, oldest first. */
	async referenceCalls(): Promise<LoggedEvent[]> {
		const entries = await this.page.getByRole('log', { name: 'Events' }).getByRole('listitem').allTextContents();
		return entries.map(parseLoggedEvent);
	}

	async expectEvents(events: readonly LoggedEvent[]): Promise<void> {
		await expect.poll(() => this.events()).toEqual(events);
	}

	/** Empties the event log, so a scenario counts only its own events. */
	async clearEvents(): Promise<void> {
		await this.page.getByRole('log', { name: 'Events' }).evaluate((log) => log.querySelector('ol')?.replaceChildren());
	}

	/** Whether a control takes focus when asked, and whether the pointer finds it at its middle. */
	async reach(control: Locator): Promise<{ focus: boolean; pointer: boolean }> {
		return control.evaluate((element: HTMLElement) => {
			element.focus();
			const root = element.getRootNode() as Document | ShadowRoot;
			const focus = root.activeElement === element;
			if (focus) {
				element.blur();
			}
			const box = element.getBoundingClientRect();
			const hit = root.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
			return { focus, pointer: box.width > 0 && box.height > 0 && hit !== null && element.contains(hit) };
		});
	}

	/** The names of the rows the accessibility tree marks as the current ones. Only the port marks them. */
	async currentRows(): Promise<string[]> {
		return this.sidebar.getByRole('button').and(this.page.locator('[aria-current="true"]')).evaluateAll((rows) =>
			rows.map((row) => row.textContent?.replace(/\s+/g, ' ').trim() ?? ''));
	}

	/** Checks that a control that does not show can be reached neither by focus nor by pointer. */
	async expectUnreachable(control: Locator): Promise<void> {
		expect(await this.reach(control)).toEqual({ focus: false, pointer: false });
	}

	/** The names of what Tab reaches in the sidebar, in order, starting from the page's top, until focus leaves the sidebar. */
	async tabOrder(): Promise<string[]> {
		// Tab starts from an empty, focused mark at the top of the page, which is taken away afterwards.
		await this.page.evaluate(() => {
			const start = document.createElement('span');
			start.tabIndex = -1;
			start.dataset.tabStart = '';
			document.body.prepend(start);
			start.focus();
		});
		const order: string[] = [];
		let inside = false;
		for (let presses = 0; presses < 80; presses++) {
			await this.page.keyboard.press('Tab');
			const within = await this.sidebar.evaluate((sidebar) => {
				let active: Element | null = document.activeElement;
				while (active?.shadowRoot?.activeElement) {
					active = active.shadowRoot.activeElement;
				}
				return active !== null && sidebar.contains(active);
			});
			if (within) {
				inside = true;
				order.push(await this.focusPlace());
			} else if (inside) {
				break;
			}
		}
		await this.page.evaluate(() => document.querySelector('[data-tab-start]')?.remove());
		return order;
	}
}
