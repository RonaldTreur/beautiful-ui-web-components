// What only the port has: the host contract (the attributes, methods, slots
// and events), what can be reached while a control does not show, its focus
// rules, stable nodes, the workspace menu in the top layer, cleanup on
// detaching, reduced motion, theming (THEME-01) and an automated accessibility
// check. They run on the catalog page in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiSidebarNav } from '../../../packages/ui/src/components/sidebar-nav/index.ts';
import { SidebarNavDriver, names } from '../../drivers/sidebar-nav.ts';
import { animationsDone } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { demo, navItems, workspace, workspaceMenu } from './dataset.ts';
import {
	collapsedChanged,
	footerAction,
	menuSelected,
	navSelected,
	newChatRequested,
	recentSelected,
	side01,
	side05,
} from './expected.ts';

const themes = ['light', 'dark'] as const;

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

/** What a listener the page adds sees of each event, read back later. */
interface Seen {
	type: string;
	detail: unknown;
	bubbles: boolean;
	composed: boolean;
	cancelable: boolean;
	/** What the element's attributes and its switcher said, inside the listener. */
	state: string;
}

/** Records every event of the element that reaches the document, with what the element showed at that moment. */
async function watchEvents(page: Page): Promise<() => Promise<Seen[]>> {
	await page.evaluate(() => {
		const seen: unknown[] = [];
		(window as unknown as { seen: unknown[] }).seen = seen;
		const types = ['nav-selected', 'recent-selected', 'workspace-menu-selected', 'new-chat-requested', 'footer-action', 'collapsed-changed'];
		for (const type of types) {
			document.addEventListener(type, (event) => {
				const element = event.composedPath().find((target) => target instanceof HTMLElement && target.localName === 'bui-sidebar-nav') as HTMLElement;
				const detail: unknown = event instanceof CustomEvent ? event.detail : undefined;
				const menuOpen = element.shadowRoot?.querySelector('[aria-haspopup]')?.getAttribute('aria-expanded');
				seen.push({
					type: event.type,
					detail: structuredClone(detail),
					bubbles: event.bubbles,
					composed: event.composed,
					cancelable: event.cancelable,
					state: `nav=${element.getAttribute('active-nav')} recent=${element.getAttribute('active-recent')} collapsed=${element.hasAttribute('collapsed')} menu=${menuOpen}`,
				});
				// A listener that writes to the detail changes nothing in the element.
				if (typeof detail === 'object' && detail !== null) {
					Object.assign(detail, { key: 'changed', id: 'changed', label: 'changed', prompt: 'changed', collapsed: 'changed' });
				}
			});
		}
	});
	return () => page.evaluate(() => (window as unknown as { seen: Seen[] }).seen);
}

/** The element's open menu: its box once its entrance ends, and whether it holds focus. Null while it is closed. */
async function shownMenu(element: Locator): Promise<{ box: { x: number; y: number; width: number; height: number }; focused: boolean; scrolls: boolean } | null> {
	return element.evaluate(async (host) => {
		const menu = [...host.shadowRoot?.querySelectorAll<HTMLElement>('[popover]') ?? []].find((node) => node.matches(':popover-open'));
		if (!menu) {
			return null;
		}
		await Promise.all(menu.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
		// Two frames, so the element has placed the menu against where its switcher is now.
		await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
		const { x, y, width, height } = menu.getBoundingClientRect();
		const focused = host.shadowRoot?.activeElement;
		return { box: { x, y, width, height }, focused: !!focused && menu.contains(focused), scrolls: menu.scrollHeight > menu.clientHeight };
	});
}

test.describe('bui-sidebar-nav on the catalog page', () => {
	for (const theme of themes) {
		test(`an automated accessibility check passes in the ${theme} theme: at rest, with the menu open, with a search that finds nothing, and collapsed`, async ({ page }) => {
			const nav = await SidebarNavDriver.open(page, 'catalog', { theme });
			await nav.navItem('Home').click();
			await nav.recent('Flavor page ticket').click();
			await page.mouse.move(0, 0);
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);

			await nav.switcher.click();
			await nav.expectMenuOpen(true);
			expect(await shownMenu(nav.element)).not.toBeNull();
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
			await page.keyboard.press('Escape');
			await nav.expectMenuOpen(false);

			await nav.button(names.searchOpen).click();
			await nav.searchField.fill('zzz');
			await expect(nav.sidebar.getByText(names.noChats, { exact: true })).toBeVisible();
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);

			await nav.element.evaluate((element: BuiSidebarNav) => {
				element.collapsed = true;
			});
			await nav.expectCollapsed(true);
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
		});
	}

	test('every control has an accessible name, and the selected rows say so', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog');
		await expect(nav.sidebar).toHaveAccessibleName(names.navigation);
		for (const name of [workspace.name, names.collapse, names.expand, 'New chat', 'Home', 'Invite users 3/10', names.searchOpen, names.searchClose, ...side01.recents, side01.footer]) {
			await expect(nav.sidebar.getByRole('button', { name, exact: true, includeHidden: true }).first()).toHaveCount(1);
		}
		await expect(nav.searchField).toHaveAccessibleName(names.searchField);
		await expect(nav.sidebar.getByRole('list', { name: 'Chats' }).getByRole('listitem')).toHaveCount(side01.recents.length);

		await nav.switcher.click();
		await nav.expectMenuOpen(true);
		const menu = nav.scope.getByRole('dialog', { name: 'Workspace menu' });
		for (const name of side05.rows) {
			await expect(menu.getByRole('button', { name, exact: true })).toBeVisible();
		}
		await expect(nav.switcher).toHaveAttribute('aria-haspopup', 'dialog');
		await page.keyboard.press('Escape');

		// Blank texts take their fallback names, and custom labels name every control.
		const unusual = region(page, 'Recents only, blank and long labels');
		for (const name of ['Untitled chat', '<b>Not markup</b>']) {
			await expect(unusual.getByRole('button', { name, exact: true })).toBeVisible();
		}
		const custom = region(page, 'Custom labels');
		await expect(custom.getByRole('complementary', { name: 'Shop navigation' })).toBeVisible();
		for (const name of ['Hide the sidebar', 'New conversation', 'Search conversations', 'Send feedback']) {
			await expect(custom.getByRole('button', { name, exact: true })).toBeVisible();
		}
		await expect(custom.getByRole('list', { name: 'Conversations' })).toBeVisible();
		await custom.getByRole('button', { name: 'Search conversations' }).click();
		const field = custom.getByRole('textbox', { name: 'Search the conversation history' });
		await expect(field).toHaveAttribute('placeholder', 'Find a conversation');
		await field.fill('zzz');
		await expect(custom.getByText('Nothing matches')).toBeVisible();
		await expect(custom.getByRole('button', { name: 'Close the search' })).toBeVisible();

		// Every control that is drawn, in the rail or not, has a name. One left out for want of data is not drawn.
		// The page has some two hundred controls, and asking each for its name takes a slow runner past the
		// time limit. So the drawn controls are listed twice, all of them and those with a name, and compared.
		const drawn = (controls: Locator): Promise<string[]> => controls.evaluateAll((elements) => elements
			.filter((element) => element.checkVisibility())
			.map((element) => element.outerHTML.slice(0, 160)));
		const main = page.getByRole('main');
		const all = await drawn(main.getByRole('button', { includeHidden: true }));
		expect(all.length).toBeGreaterThan(0);
		expect(await drawn(main.getByRole('button', { name: /\S/, includeHidden: true }))).toEqual(all);

		// The selection is in the tree, not in the color alone.
		await nav.navItem('Home').click();
		await nav.recent('Workload summary').click();
		await nav.navItem('Home').click();
		await expect(nav.navItem('Home')).toHaveAttribute('aria-current', 'true');
		await expect(nav.recent('Workload summary')).toHaveAttribute('aria-current', 'true');
		expect(await nav.currentRows()).toEqual(['Home', 'Workload summary']);
	});

	test('collapsed, nothing that does not show can be reached by keyboard or pointer; expanded, Tab goes through every control that shows', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog');
		expect(await nav.tabOrder()).toEqual([
			'button Creamery Ops',
			`button ${names.collapse}`,
			'button New chat',
			'button Home',
			'button Invite users3/10',
			`button ${names.searchOpen}`,
			...side01.recents.map((label) => `button ${label}`),
			`button ${side01.footer}`,
		]);
		await nav.expectUnreachable(nav.button(names.expand));
		await nav.expectUnreachable(nav.searchField);
		await nav.expectUnreachable(nav.button(names.searchClose));

		// With the search open, its field and close control take the place of the control that opens it.
		await nav.button(names.searchOpen).click();
		await nav.expectSearchOpen(true);
		await animationsDone(page);
		await nav.expectUnreachable(nav.button(names.searchOpen));
		expect((await nav.tabOrder()).slice(5, 7)).toEqual([`textbox ${names.searchField}`, `button ${names.searchClose}`]);

		await nav.button(names.collapse).click();
		await nav.expectCollapsed(true);
		await animationsDone(page);
		expect(await nav.tabOrder()).toEqual([`button ${names.expand}`, 'button New chat', 'button Home', 'button Invite users3/10']);
		for (const control of [nav.switcher, nav.button(names.collapse), nav.button(names.searchOpen), nav.searchField, nav.button(names.searchClose), nav.recent('Flavor page ticket'), nav.footer()]) {
			await nav.expectUnreachable(control);
		}
		// The rail's icons stay where they were: each row's icon box is centred on x = 26.
		const box = await nav.box();
		for (const label of side01.nav) {
			const row = await nav.boxOf(nav.navItem(label));
			expect(row.x - box.x + row.width / 2).toBe(26);
		}
		const expand = await nav.boxOf(nav.button(names.expand));
		expect(expand.x - box.x + expand.width / 2).toBe(26);
	});

	test('focus follows a control that goes: collapse and expand, the search, and a host that collapses', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog');
		await nav.button(names.collapse).focus();
		await page.keyboard.press('Enter');
		await nav.expectCollapsed(true);
		expect(await nav.focusPlace()).toBe(`button ${names.expand}`);
		await page.keyboard.press('Enter');
		await nav.expectCollapsed(false);
		expect(await nav.focusPlace()).toBe(`button ${names.collapse}`);

		await nav.button(names.searchOpen).focus();
		await page.keyboard.press('Enter');
		expect(await nav.focusPlace()).toBe(`textbox ${names.searchField}`);
		await page.keyboard.press('Escape');
		expect(await nav.focusPlace()).toBe(`button ${names.searchOpen}`);
		await page.keyboard.press('Enter');
		await page.keyboard.press('Tab');
		expect(await nav.focusPlace()).toBe(`button ${names.searchClose}`);
		await page.keyboard.press('Enter');
		await nav.expectSearchOpen(false);
		expect(await nav.focusPlace()).toBe(`button ${names.searchOpen}`);

		// The host collapses while a recent has focus: focus moves to the control that expands.
		await nav.recent('Flavor page ticket').focus();
		await nav.element.evaluate((element) => element.setAttribute('collapsed', ''));
		expect(await nav.focusPlace()).toBe(`button ${names.expand}`);
		// A row that stays keeps it, and so does a control outside the element.
		await nav.navItem('Home').focus();
		await nav.element.evaluate((element) => element.removeAttribute('collapsed'));
		expect(await nav.focusPlace()).toBe('button Home');
		await page.getByRole('button', { name: 'Clear the log' }).focus();
		await nav.element.evaluate((element) => element.setAttribute('collapsed', ''));
		await expect(page.getByRole('button', { name: 'Clear the log' })).toBeFocused();
		await nav.expectEvents([collapsedChanged(true), collapsedChanged(false)]);
	});

	test('each event fires once per press, after the element shows the change, and its detail is a snapshot', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog', { dataset: 'repeated' });
		const seen = await watchEvents(page);

		await nav.navItem('Home').click();
		await nav.recent('Weekly report', 0).click();
		await nav.navItem('Invite users').click();
		await nav.navItem('New chat').click();
		await nav.footer().click();
		await nav.button(names.collapse).click();
		await nav.button(names.expand).click();
		await nav.switcher.click();
		await nav.menuRow('Sign out').click();
		// The workspace's own row only closes the menu.
		await nav.switcher.click();
		await nav.menuRow(workspace.name).click();
		await nav.expectMenuOpen(false);

		const events = await seen();
		const expected = [
			navSelected('home'),
			recentSelected('report-march', 'Weekly report', 'Summarize the week of 2 March.'),
			navSelected('invite'),
			newChatRequested,
			footerAction,
			collapsedChanged(true),
			collapsedChanged(false),
			menuSelected('sign-out'),
		];
		expect(events.map(({ type, detail }) => ({ type, detail }))).toEqual(expected);
		for (const event of events) {
			expect(event).toMatchObject({ bubbles: true, composed: true, cancelable: false });
		}
		// Inside each listener the element already showed what the detail says.
		expect(events.map(({ state }) => state)).toEqual([
			'nav=home recent=null collapsed=false menu=false',
			'nav=null recent=report-march collapsed=false menu=false',
			'nav=invite recent=report-march collapsed=false menu=false',
			'nav=null recent=null collapsed=false menu=false',
			'nav=null recent=null collapsed=false menu=false',
			'nav=null recent=null collapsed=true menu=false',
			'nav=null recent=null collapsed=false menu=false',
			'nav=null recent=null collapsed=false menu=false',
		]);
		// The listener wrote to every detail. The fixture's own log read each afresh, and the state is untouched.
		await nav.expectEvents(expected);
		await nav.expectRecents(['Weekly report', 'Cone pricing', 'Weekly report', 'Freezer maintenance log']);
		await nav.recent('Weekly report', 1).click();
		await nav.expectEvents([...expected, recentSelected('report-april', 'Weekly report')]);
	});

	test('a recent without a prompt reports `prompt: undefined`, and a blank label is reported as it was given', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog');
		await nav.element.evaluate((element: BuiSidebarNav) => {
			const details: unknown[] = [];
			(window as unknown as { details: unknown[] }).details = details;
			element.addEventListener('recent-selected', (event) => details.push({ ...event.detail, hasPrompt: 'prompt' in event.detail }));
			element.setRecents([{ id: 'blank', label: ' \u200b' }, { id: 'plain', label: 'Plain' }]);
		});
		// The blank one shows, and is named, under the fallback label.
		await nav.recent('Untitled chat').click();
		await nav.recent('Plain').click();
		expect(await page.evaluate(() => (window as unknown as { details: unknown[] }).details)).toEqual([
			{ id: 'blank', label: ' \u200b', prompt: undefined, hasPrompt: true },
			{ id: 'plain', label: 'Plain', prompt: undefined, hasPrompt: true },
		]);
	});

	test('the host sets what is selected, collapses and supplies data, and nothing is reported', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog');
		await nav.element.evaluate((element: BuiSidebarNav, { recents, items, menu, place }) => {
			element.setAttribute('active-nav', 'home');
			element.activeRecent = 'flavor';
			element.collapsed = true;
			element.collapsed = false;
			element.fill = true;
			element.fill = false;
			element.setRecents(recents);
			element.setNavItems(items);
			element.setWorkspace(place);
			element.setWorkspaceMenu(menu);
			element.setLabels({ footer: 'Upgrade', chats: 'History' });
		}, { recents: demo.recents, items: navItems, menu: workspaceMenu, place: workspace });
		await expect(nav.navItem('Home')).toHaveAttribute('aria-current', 'true');
		await expect(nav.recent('Flavor page ticket')).toHaveAttribute('aria-current', 'true');
		expect(await nav.element.evaluate((element: BuiSidebarNav) => [element.activeNav, element.activeRecent, element.collapsed, element.fill])).toEqual(['home', 'flavor', false, false]);
		await expect(nav.sidebar.getByText('History', { exact: true })).toBeVisible();
		// A key or id the lists do not hold selects nothing.
		await nav.element.evaluate((element: BuiSidebarNav) => {
			element.activeNav = 'nowhere';
			element.activeRecent = 'nothing';
		});
		expect(await nav.currentRows()).toEqual([]);
		await nav.expectEvents([]);

		// The buttons below the fixture are such a host.
		await page.getByRole('button', { name: 'Select Home' }).click();
		await page.getByRole('button', { name: 'Select the first recent' }).click();
		expect(await nav.currentRows()).toEqual(['Home', 'Supplier records']);
		await page.getByRole('button', { name: 'Clear the selection' }).click();
		expect(await nav.currentRows()).toEqual([]);
		await page.getByRole('button', { name: 'Collapse or expand' }).click();
		await nav.expectCollapsed(true);
		await nav.expectEvents([]);
	});

	test('the methods refuse input of the wrong shape and keep their state', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog');
		const errors = await nav.element.evaluate((element: BuiSidebarNav) => {
			const calls: Array<[string, unknown]> = [
				['setWorkspace', null],
				['setWorkspace', 'Creamery'],
				['setWorkspace', { name: ' ', monogram: 'C' }],
				['setWorkspace', { name: 'Creamery' }],
				['setWorkspace', { name: 4, monogram: 'C' }],
				['setWorkspaceMenu', null],
				['setWorkspaceMenu', [null]],
				['setWorkspaceMenu', [{ key: '', label: 'Settings' }]],
				['setWorkspaceMenu', [{ key: 'a', label: '\u200b' }]],
				['setWorkspaceMenu', [{ key: 'a', label: 'One' }, { key: 'a', label: 'Two' }]],
				['setWorkspaceMenu', [{ key: 'a', label: 'One', separatorBefore: 'yes' }]],
				['setNavItems', 'home'],
				['setNavItems', [{ label: 'Home' }]],
				['setNavItems', [{ key: 'home', label: '' }]],
				['setNavItems', [{ key: 'home', label: 'Home', count: 3 }]],
				['setNavItems', [{ key: 'home', label: 'Home' }, { key: 'home', label: 'Again' }]],
				['setRecents', {}],
				['setRecents', [undefined]],
				['setRecents', [{ id: '', label: 'Empty id' }]],
				['setRecents', [{ id: 7, label: 'Number id' }]],
				['setRecents', [{ id: 'a' }]],
				['setRecents', [{ id: 'a', label: 'One' }, { id: 'a', label: 'Two' }]],
				['setRecents', [{ id: 'a', label: 'One', prompt: 5 }]],
				['setLabels', null],
				['setLabels', []],
				['setLabels', { heading: 'Chats' }],
				['setLabels', { chats: 5 }],
				['setLabels', { footer: ' ' }],
			];
			return calls.map(([method, argument]) => {
				try {
					(element as unknown as Record<string, (value: unknown) => void>)[method](argument);
					return `${method} accepted ${JSON.stringify(argument)}`;
				} catch (error) {
					return error instanceof TypeError ? 'TypeError' : String(error);
				}
			});
		});
		expect(errors).toEqual(errors.map(() => 'TypeError'));
		// Nothing changed.
		await nav.expectRecents(side01.recents);
		await expect(nav.switcher).toHaveText(workspace.name);
		await expect(nav.navItem('Invite users')).toContainText('3/10');
		await expect(nav.footer()).toBeVisible();
		await nav.switcher.click();
		expect(await nav.menuLabels()).toEqual(side05.rows);
	});

	test('the element keeps copies, and shows every text as text', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog');
		await nav.element.evaluate((element: BuiSidebarNav) => {
			const recents = [{ id: 'one', label: '<i>One</i>' }];
			const items = [{ key: 'home', label: '<b>Home</b>', count: '<u>2</u>' }];
			const menu = [{ key: 'out', label: '<s>Sign out</s>' }];
			const place = { name: '<em>Creamery</em>', monogram: '<b>' };
			const labels = { footer: '<b>Upgrade</b>', chats: '<i>Chats</i>' };
			element.setRecents(recents);
			element.setNavItems(items);
			element.setWorkspaceMenu(menu);
			element.setWorkspace(place);
			element.setLabels(labels);
			recents[0].label = 'changed';
			recents.push({ id: 'two', label: 'added' });
			items[0].label = 'changed';
			menu[0].label = 'changed';
			place.name = 'changed';
			labels.footer = 'changed';
		});
		await expect(nav.button('<i>One</i>')).toBeVisible();
		await expect(nav.navItem('<b>Home</b>')).toContainText('<u>2</u>');
		await expect(nav.button('<em>Creamery</em>').first()).toBeVisible();
		await expect(nav.button('<b>Upgrade</b>')).toBeVisible();
		await expect(nav.sidebar.getByText('<i>Chats</i>', { exact: true })).toBeVisible();
		await expect(nav.sidebar.getByText('changed')).toHaveCount(0);
		await expect(nav.sidebar.getByText('added')).toHaveCount(0);
		await nav.button('<em>Creamery</em>').first().click();
		await expect(nav.scope.getByRole('dialog').getByRole('button', { name: '<s>Sign out</s>', exact: true })).toBeVisible();
	});

	test('without a workspace, items or a footer label only the element\'s own controls show', async ({ page }) => {
		await SidebarNavDriver.open(page, 'catalog');
		const bare = region(page, 'Recents only, blank and long labels');
		const shown = await bare.getByRole('button').evaluateAll((buttons) => buttons.filter((button) => button.checkVisibility())
			.map((button) => button.getAttribute('aria-label') ?? button.textContent?.trim()));
		expect(shown).toEqual([
			names.collapse,
			names.expand,
			'New chat',
			names.searchOpen,
			names.searchClose,
			'Untitled chat',
			'Reconcile the supplier invoices for the third quarter with the freezer inventory',
			'<b>Not markup</b>',
		]);
		// A long label is cut short inside its row.
		const long = bare.getByRole('button', { name: /^Reconcile/ });
		const row = await long.boundingBox();
		expect(row?.width).toBe(208);
		await expect(long).toHaveAttribute('title', /^Reconcile the supplier invoices/);
	});

	test('nodes are stable: no update, search or collapse makes a row again', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog');
		await nav.recent('Flavor page ticket').click();
		await mark(nav.recent('Flavor page ticket'), 'flavor');
		await mark(nav.recent('Supplier records'), 'suppliers');
		await mark(nav.navItem('Home'), 'home');
		await mark(nav.navItem('New chat'), 'new-chat');

		// A search hides the selected recent, and clearing it shows the same node, still selected.
		await nav.button(names.searchOpen).click();
		await nav.searchField.fill('supplier');
		await nav.expectRecents(['Supplier records', 'Off-board a supplier']);
		await expect(nav.recent('Flavor page ticket')).toBeHidden();
		await expect(nav.recent('Flavor page ticket')).toHaveAttribute('aria-current', 'true');
		await page.keyboard.press('Escape');
		await expect(nav.recent('Flavor page ticket')).toBeVisible();
		await expect(nav.recent('Flavor page ticket')).toHaveAttribute('data-test-mark', 'flavor');
		await expect(nav.recent('Flavor page ticket')).toHaveAttribute('aria-current', 'true');

		// Collapsing and expanding.
		await nav.button(names.collapse).click();
		await nav.expectCollapsed(true);
		await expect(nav.recent('Flavor page ticket')).toHaveAttribute('aria-current', 'true');
		await nav.button(names.expand).click();
		await nav.expectCollapsed(false);
		await expect(nav.recent('Flavor page ticket')).toHaveAttribute('data-test-mark', 'flavor');

		// Another order, with a recent gone, one new and one renamed.
		await nav.setRecents([
			{ id: 'cones', label: 'Cone order for July' },
			{ id: 'flavor', label: 'Flavor page ticket, reopened' },
			{ id: 'subway', label: 'Subway surfing' },
			{ id: 'suppliers', label: 'Supplier records' },
		]);
		await nav.expectRecents(['Cone order for July', 'Flavor page ticket, reopened', 'Subway surfing', 'Supplier records']);
		await expect(nav.recent('Flavor page ticket, reopened')).toHaveAttribute('data-test-mark', 'flavor');
		await expect(nav.recent('Flavor page ticket, reopened')).toHaveAttribute('aria-current', 'true');
		await expect(nav.recent('Supplier records')).toHaveAttribute('data-test-mark', 'suppliers');
		await expect(nav.recent('Cone order for July')).not.toHaveAttribute('data-test-mark');

		// Navigation items in another order, with one new.
		await nav.element.evaluate((element: BuiSidebarNav) => element.setNavItems([
			{ key: 'reports', label: 'Reports' },
			{ key: 'invite', label: 'Invite users' },
			{ key: 'home', label: 'Start' },
		]));
		expect((await nav.tabOrder()).slice(2, 6)).toEqual(['button New chat', 'button Reports', 'button Invite users', 'button Start']);
		await expect(nav.navItem('Start')).toHaveAttribute('data-test-mark', 'home');
		await expect(nav.navItem('New chat')).toHaveAttribute('data-test-mark', 'new-chat');

		// The same lists again change nothing, and none of it was reported after the first press.
		await nav.expectEvents([recentSelected('flavor', 'Flavor page ticket'), collapsedChanged(true), collapsedChanged(false)]);
	});

	test('focus, typed text and the open menu survive every update, and focus moves to "New chat" when its row goes', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog');
		const reordered = [
			{ id: 'subway', label: 'Subway surfing' },
			{ id: 'flavor', label: 'Flavor page ticket' },
			{ id: 'cones', label: 'Cone order for July' },
			{ id: 'suppliers', label: 'Supplier records' },
		];

		// The focused recent moves in the list without losing focus.
		await nav.recent('Flavor page ticket').focus();
		await mark(nav.recent('Flavor page ticket'), 'flavor');
		await nav.setRecents(reordered);
		await nav.expectRecents(reordered.map(({ label }) => label));
		expect(await nav.focusPlace()).toBe('button Flavor page ticket');
		await expect(nav.recent('Flavor page ticket')).toHaveAttribute('data-test-mark', 'flavor');
		await nav.setRecents([...reordered].reverse());
		expect(await nav.focusPlace()).toBe('button Flavor page ticket');
		await nav.expectRecents([...reordered].reverse().map(({ label }) => label));

		// The focused navigation item too.
		await nav.navItem('Invite users').focus();
		await nav.element.evaluate((element: BuiSidebarNav) => element.setNavItems([
			{ key: 'invite', label: 'Invite users', count: '4/10' },
			{ key: 'reports', label: 'Reports' },
			{ key: 'home', label: 'Home' },
		]));
		expect(await nav.focusPlace()).toBe('button Invite users4/10');

		// Typed text stays in the field, with focus and the caret, and filters the new list.
		await nav.button(names.searchOpen).click();
		await page.keyboard.type('su');
		await nav.element.evaluate((element: BuiSidebarNav, { recents, place }) => {
			element.setRecents(recents);
			element.setNavItems([{ key: 'home', label: 'Home' }]);
			element.setWorkspace(place);
			element.setWorkspaceMenu([{ key: 'sign-out', label: 'Sign out' }]);
			element.setLabels({ footer: 'Upgrade', searchPlaceholder: 'Find' });
			element.activeRecent = 'subway';
		}, { recents: demo.recents, place: { name: 'Second shop', monogram: 'S' } });
		await page.keyboard.type('b');
		await expect(nav.searchField).toHaveValue('sub');
		expect(await nav.focusPlace()).toBe(`textbox ${names.searchField}`);
		await nav.expectRecents(['Subway surfing']);
		await nav.expectSearchOpen(true);

		// A host that renames the focused recent out of the search: focus goes to the field.
		await nav.recent('Subway surfing').focus();
		await nav.setRecents([{ id: 'subway', label: 'Metro' }, { id: 'flavor', label: 'Flavor page ticket' }]);
		expect(await nav.focusPlace()).toBe(`textbox ${names.searchField}`);
		await page.keyboard.press('Escape');

		// The open menu stays open, with focus in it, through updates to every list.
		await nav.element.evaluate((element: BuiSidebarNav, { place, menu }) => {
			element.setWorkspace(place);
			element.setWorkspaceMenu(menu);
		}, { place: workspace, menu: workspaceMenu });
		await nav.switcher.click();
		await nav.expectMenuOpen(true);
		await nav.menuRow('Workspace settings').focus();
		await mark(nav.menuRow('Workspace settings'), 'settings');
		await nav.element.evaluate((element: BuiSidebarNav, recents) => {
			element.setRecents(recents);
			element.setLabels({ footer: 'Upgrade' });
			element.setWorkspaceMenu([
				{ key: 'sign-out', label: 'Sign out' },
				{ key: 'workspace-settings', label: 'Settings', separatorBefore: true },
				{ key: 'billing', label: 'Billing' },
			]);
		}, demo.recents);
		await nav.expectMenuOpen(true);
		expect(await nav.menuLabels()).toEqual(['Creamery Ops', 'Sign out', 'Settings', 'Billing']);
		await expect(nav.menuRow('Settings')).toBeFocused();
		await expect(nav.menuRow('Settings')).toHaveAttribute('data-test-mark', 'settings');
		// Its focused row goes: focus stays in the menu, on the workspace's row.
		await nav.element.evaluate((element: BuiSidebarNav) => element.setWorkspaceMenu([{ key: 'billing', label: 'Billing' }]));
		await expect(nav.menuRow(workspace.name)).toBeFocused();
		await nav.expectMenuOpen(true);
		await page.keyboard.press('Escape');
		await nav.expectMenuOpen(false);

		// A focused row that an update removes hands focus to "New chat".
		await nav.recent('Flavor page ticket').focus();
		await nav.setRecents([{ id: 'suppliers', label: 'Supplier records' }]);
		expect(await nav.focusPlace()).toBe('button New chat');
		await nav.navItem('Home').focus();
		await nav.element.evaluate((element: BuiSidebarNav) => element.setNavItems([]));
		expect(await nav.focusPlace()).toBe('button New chat');
		await nav.footer().focus();
		await nav.element.evaluate((element: BuiSidebarNav) => element.setLabels({}));
		expect(await nav.focusPlace()).toBe('button New chat');
		await expect(nav.footer()).toBeHidden();
		await nav.expectEvents([]);
	});

	test('the menu takes focus as it opens, and gives it back: Escape from anywhere, a row, the switcher, but not a press outside', async ({ page, browserName }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog');
		await nav.switcher.focus();
		await page.keyboard.press('Enter');
		await nav.expectMenuOpen(true);
		await expect(nav.menuRow(workspace.name)).toBeFocused();
		expect((await shownMenu(nav.element))?.focused).toBe(true);
		// Tab goes through the rows, in order.
		await page.keyboard.press('Tab');
		await expect(nav.menuRow('New workspace')).toBeFocused();

		await page.keyboard.press('Escape');
		await nav.expectMenuOpen(false);
		await expect(nav.switcher).toBeFocused();

		// Escape with focus elsewhere on the page.
		await page.keyboard.press('Space');
		await nav.expectMenuOpen(true);
		await expect(nav.menuRow(workspace.name)).toBeFocused();
		await page.getByRole('button', { name: 'Clear the log' }).focus();
		await nav.expectMenuOpen(true);
		await page.keyboard.press('Escape');
		await nav.expectMenuOpen(false);
		await expect(nav.switcher).toBeFocused();

		// A row, by keyboard.
		await page.keyboard.press('Enter');
		await expect(nav.menuRow(workspace.name)).toBeFocused();
		await nav.menuRow('Invite team members').focus();
		await page.keyboard.press('Enter');
		await nav.expectMenuOpen(false);
		await expect(nav.switcher).toBeFocused();
		await nav.expectEvents([menuSelected('invite-team')]);

		// A press on a control outside closes the menu and leaves focus on that control.
		await nav.switcher.click();
		await expect(nav.menuRow(workspace.name)).toBeFocused();
		const outside = page.getByRole('button', { name: 'Clear the log' });
		await outside.click();
		await nav.expectMenuOpen(false);
		// WebKit on macOS gives a pressed button no focus, as Safari does: the press takes focus from the
		// menu's row to the page before the menu closes, and the element does not take it back.
		if (browserName === 'webkit' && !(await outside.evaluate((button) => button === document.activeElement))) {
			expect(await nav.focusPlace()).toBe('page');
		} else {
			await expect(outside).toBeFocused();
		}

		// Collapsing closes it, and focus goes to the control that expands.
		await nav.switcher.click();
		await expect(nav.menuRow(workspace.name)).toBeFocused();
		await nav.element.evaluate((element) => element.setAttribute('collapsed', ''));
		await nav.expectMenuOpen(false);
		expect(await nav.focusPlace()).toBe(`button ${names.expand}`);
		expect(await shownMenu(nav.element)).toBeNull();
	});

	test('in a scrolling box inside a transformed one, the menu is in the top layer: by its switcher, unclipped, and it follows the switcher', async ({ page }) => {
		await SidebarNavDriver.open(page, 'catalog');
		const stage = region(page, 'Overlay stage');
		const scroller = stage.getByRole('group', { name: 'Scrolling box' });
		const element = stage.locator('bui-sidebar-nav');
		const switcher = stage.getByRole('button', { name: workspace.name, exact: true }).first();
		await scroller.scrollIntoViewIfNeeded();
		await switcher.click();

		const placed = async (): Promise<void> => {
			const menu = await shownMenu(element);
			const anchor = await switcher.boundingBox();
			if (!menu || !anchor) {
				throw new Error('The menu or its switcher does not show.');
			}
			expect(menu.box.x).toBeCloseTo(anchor.x, 1);
			expect(menu.box.y).toBeCloseTo(anchor.y + anchor.height + side05.geometry.gap, 1);
			expect(menu.box.width).toBe(side05.geometry.width);
		};
		await placed();
		// The box is 224px tall and the menu hangs out of it, drawn in full.
		const [menu, clip] = [await shownMenu(element), await scroller.boundingBox()];
		expect((menu?.box.y ?? 0) + (menu?.box.height ?? 0)).toBeGreaterThan((clip?.y ?? 0) + (clip?.height ?? 0));
		await expect(stage.getByRole('dialog').getByRole('button', { name: 'Sign out' })).toBeVisible();
		const hit = await element.evaluate((host) => {
			const row = [...host.shadowRoot?.querySelectorAll('[popover] button') ?? []].at(-1);
			const box = row?.getBoundingClientRect();
			return !!row && !!box && host.shadowRoot?.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('button') === row;
		});
		expect(hit).toBe(true);

		// Scrolling the box, then the page: the menu stays open and stays by its switcher.
		await scroller.evaluate((box) => box.scrollBy(0, 20));
		await placed();
		await page.evaluate(() => window.scrollBy(0, -60));
		await placed();
		expect((await shownMenu(element))?.focused).toBe(true);
	});

	test.describe('at 375px', () => {
		test.use({ viewport: { width: 375, height: 420 } });

		test('the menu stays inside the viewport, goes above its switcher when there is no room below, and scrolls when it is taller than the viewport', async ({ page }) => {
			const nav = await SidebarNavDriver.open(page, 'catalog');
			const inside = async (): Promise<NonNullable<Awaited<ReturnType<typeof shownMenu>>>> => {
				const menu = await shownMenu(nav.element);
				if (!menu) {
					throw new Error('The menu does not show.');
				}
				expect(menu.box.x).toBeGreaterThanOrEqual(8);
				expect(menu.box.y).toBeGreaterThanOrEqual(8);
				expect(menu.box.x + menu.box.width).toBeLessThanOrEqual(375 - 8);
				expect(menu.box.y + menu.box.height).toBeLessThanOrEqual(420 - 8);
				return menu;
			};
			// The switcher at the top of the viewport: there is room below it.
			await nav.switcher.evaluate((element) => window.scrollBy(0, element.getBoundingClientRect().top - 20));
			await nav.switcher.click();
			const below = await inside();
			const anchor = await nav.boxOf(nav.switcher);
			expect(below.box.y).toBeCloseTo(anchor.y + anchor.height + 6, 1);
			await page.keyboard.press('Escape');

			// The switcher near the bottom edge: the menu goes above it.
			await nav.switcher.evaluate((element) => {
				const { bottom } = element.getBoundingClientRect();
				window.scrollBy(0, bottom - (window.innerHeight - 60));
			});
			await nav.switcher.click();
			const above = await inside();
			const low = await nav.boxOf(nav.switcher);
			expect(above.box.y + above.box.height).toBeCloseTo(low.y - 6, 1);
			await page.keyboard.press('Escape');

			// A viewport shorter than the menu: it keeps the margins and scrolls inside.
			await page.setViewportSize({ width: 375, height: 180 });
			await nav.switcher.scrollIntoViewIfNeeded();
			await nav.switcher.click();
			const menu = await shownMenu(nav.element);
			expect(menu?.box.height).toBe(180 - 16);
			expect(menu?.box.y).toBe(8);
			expect(menu?.scrolls).toBe(true);
		});
	});

	test('host icons go in slots by key, and the element sizes them: 18px in a row, 16px in the menu, 14px in the footer', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog', { footerIcon: true });
		const sizes = await nav.element.evaluate((element) => Object.fromEntries([...element.children].map((icon) => {
			const { width, height } = icon.getBoundingClientRect();
			return [icon.slot, `${width}x${height} in ${icon.assignedSlot?.name}`];
		})));
		expect(sizes).toMatchObject({
			'workspace-icon': '18x18 in workspace-icon',
			'icon-home': '18x18 in icon-home',
			'icon-invite': '18x18 in icon-invite',
			'footer-icon': '14x14 in footer-icon',
		});
		await nav.switcher.click();
		await nav.expectMenuOpen(true);
		// Once the menu's entrance ends, which scales it.
		expect(await shownMenu(nav.element)).not.toBeNull();
		const inMenu = await nav.element.evaluate((element) => [...element.children].filter((icon) => /^icon-(new|workspace|invite-team|sign)/.test(icon.slot))
			.map((icon) => `${icon.slot} ${icon.getBoundingClientRect().width}`));
		expect(inMenu).toEqual(['icon-new-workspace 16', 'icon-workspace-settings 16', 'icon-invite-team 16', 'icon-sign-out 16']);
	});

	test('an item without an icon shows the first character of its label, so its row shows in the rail; the icon can go and come back under focus', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog');
		await nav.button(names.collapse).click();
		await nav.expectCollapsed(true);
		await animationsDone(page);
		// By its name in the accessibility tree, which the character that stands in for an icon is no part of.
		const home = nav.sidebar.getByRole('button', { name: 'Home', exact: true });
		await home.focus();
		await mark(home, 'home');

		// What the item's slot shows: the host's icon, or the character that stands in for it, and its box.
		const shown = (): Promise<{ icon: boolean; text: string; width: number; height: number }> => nav.element.evaluate((element) => {
			const slot = element.shadowRoot?.querySelector<HTMLSlotElement>('slot[name="icon-home"]');
			const assigned = slot?.assignedElements() ?? [];
			const [content] = slot?.assignedElements({ flatten: true }) ?? [];
			const { width, height } = content?.getBoundingClientRect() ?? new DOMRect();
			const text = content ? getComputedStyle(content, '::before').content : '';
			return { icon: assigned.length > 0, text, width, height };
		});
		expect(await shown()).toEqual({ icon: true, text: 'none', width: 18, height: 18 });

		// The host takes the icon away: the row still shows something, keeps its node, its name and focus.
		await nav.element.evaluate((element) => {
			const icon = [...element.children].find((child) => child.slot === 'icon-home');
			(window as unknown as { icon?: Element }).icon = icon;
			icon?.remove();
		});
		const fallback = await shown();
		expect(fallback).toMatchObject({ icon: false, text: '"H"' });
		expect(fallback.width).toBeGreaterThan(0);
		expect(fallback.height).toBeGreaterThan(0);
		await expect(home).toBeVisible();
		await expect(home).toHaveAttribute('data-test-mark', 'home');
		expect(await nav.focusPlace()).toBe('button Home');
		// A renamed item shows its new first character.
		await nav.element.evaluate((element: BuiSidebarNav, items) => element.setNavItems(items.map((item) => item.key === 'home' ? { ...item, label: 'start' } : item)), navItems);
		expect((await shown()).text).toBe('"s"');
		await nav.element.evaluate((element: BuiSidebarNav, items) => element.setNavItems(items), navItems);

		// The host puts an icon back: it replaces the character, and the row is the same one, still focused.
		await nav.element.evaluate((element) => {
			const { icon } = window as unknown as { icon?: Element };
			if (icon) {
				element.append(icon);
			}
		});
		expect(await shown()).toEqual({ icon: true, text: 'none', width: 18, height: 18 });
		await expect(home).toHaveAttribute('data-test-mark', 'home');
		expect(await nav.focusPlace()).toBe('button Home');
		await page.keyboard.press('Enter');
		await nav.expectEvents([collapsedChanged(true), navSelected('home')]);
	});

	test('a press on a slotted icon is a press on its row, expanded and in the rail', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog');
		const pressIcon = async (slot: string): Promise<void> => {
			const box = await nav.element.evaluate((element, slot) => {
				const icon = [...element.children].find((child) => child.slot === slot);
				const { x, y, width, height } = icon?.getBoundingClientRect() ?? new DOMRect();
				return { x: x + width / 2, y: y + height / 2 };
			}, slot);
			await page.mouse.click(box.x, box.y);
		};
		await pressIcon('icon-home');
		await nav.button(names.collapse).click();
		await nav.expectCollapsed(true);
		await pressIcon('icon-invite');
		await nav.button(names.expand).click();
		await nav.switcher.click();
		await nav.expectMenuOpen(true);
		expect(await shownMenu(nav.element)).not.toBeNull();
		await pressIcon('icon-sign-out');
		await nav.expectMenuOpen(false);
		await nav.expectEvents([navSelected('home'), collapsedChanged(true), navSelected('invite'), collapsedChanged(false), menuSelected('sign-out')]);
	});

	test('the sidebar is 224px by 600px, takes its container\'s height with fill, and a page rule can size it', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog');
		expect(await nav.box()).toMatchObject({ width: 224, height: 600 });
		const selected = await region(page, 'Selected item and recent').locator('bui-sidebar-nav').boundingBox();
		expect(selected).toMatchObject({ width: 224, height: 352 });
		const collapsed = await region(page, 'Collapsed').locator('bui-sidebar-nav').boundingBox();
		expect(collapsed).toMatchObject({ width: 52, height: 352 });
	});

	test('the methods work before the element connects', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog');
		await nav.element.evaluate((element, { recents, items, menu, place }) => {
			const next = document.createElement('bui-sidebar-nav');
			next.setWorkspace(place);
			next.setWorkspaceMenu(menu);
			next.setNavItems(items);
			next.setRecents(recents);
			next.setLabels({ footer: 'Send feedback' });
			next.activeNav = 'invite';
			next.activeRecent = 'todos';
			next.collapsed = true;
			element.replaceWith(next);
		}, { recents: demo.recents, items: navItems, menu: workspaceMenu, place: workspace });
		await nav.expectCollapsed(true);
		await nav.button(names.expand).click();
		await expect(nav.footer('Send feedback')).toBeVisible();
		await expect.poll(() => nav.recentLabels('Send feedback')).toEqual(side01.recents);
		// This instance has no icons, so each item shows the first character of its label, which is no part of its name.
		await expect(nav.sidebar.getByRole('button', { name: 'Invite users 3/10', exact: true })).toHaveAttribute('aria-current', 'true');
		await expect(nav.recent('Urgent to-dos this morning')).toHaveAttribute('aria-current', 'true');
		await nav.switcher.click();
		expect(await nav.menuLabels()).toEqual(side05.rows);
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme, in the menu too`, async ({ page }) => {
			await SidebarNavDriver.open(page, 'catalog', { theme });
			await page.mouse.move(0, 0);
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), surface: themeValue('--theme-bui-surface-card', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', surface: 'var(--global-bui-color-gray-209)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', surface: 'var(--global-bui-color-green-958)' },
			};
			const controls: string[] = [];
			for (const [name, { text, surface }] of Object.entries(instances)) {
				const container = region(page, name);
				const footer = container.getByRole('button', { name: 'Upgrade', exact: true });
				const [color, background] = await computeIn(page, [{ property: 'color', value: text }, { property: 'background-color', value: surface }]);
				await expect(footer, `${name}: text`).toHaveCSS('color', color);
				// The styled host's own font family and size do not reach inside.
				await expect(footer).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(footer).toHaveCSS('font-size', '12.5px');

				// The menu is in the top layer, and still takes the tokens of its own instance.
				await container.getByRole('button', { name: workspace.name, exact: true }).first().click();
				const painted = await container.locator('bui-sidebar-nav').evaluate((host) => {
					const menu = [...host.shadowRoot?.querySelectorAll('[popover]') ?? []].find((node) => node.matches(':popover-open'));
					return menu ? getComputedStyle(menu).backgroundColor : '';
				});
				expect(painted, `${name}: menu`).toBe(background);
				await expect(container.getByRole('dialog').getByRole('button', { name: 'Sign out' })).toHaveCSS('color', color);
				await page.keyboard.press('Escape');

				const control = container.getByRole('button', { name: 'Surrounding control' });
				controls.push(await control.evaluate((element) => {
					const style = getComputedStyle(element);
					return [style.backgroundColor, style.color, style.fontFamily, style.fontStyle].join(' | ');
				}));
			}
			expect(new Set(controls).size).toBe(1);
		});
	}
});

test.describe('bui-sidebar-nav on detaching', () => {
	test.beforeEach(async ({ page }) => {
		await trackPending(page);
	});

	test('detaching leaves no timer, frame, observer or listener, also with the menu open; reconnecting keeps its state, with one event per press', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog');
		// Only the fixture: the page's other instances go, so what is left is this one's.
		await page.evaluate(() => {
			for (const other of document.querySelectorAll('bui-sidebar-nav:not([data-example="fixture"])')) {
				other.remove();
			}
		});
		await nav.recent('Flavor page ticket').click();
		await nav.button(names.searchOpen).click();
		await nav.searchField.fill('flav');
		await nav.clearEvents();
		// Once out and in again, so every listener was added inside the shadow root, where they are counted.
		await nav.element.evaluate((element) => {
			const parent = element.parentElement;
			element.remove();
			parent?.append(element);
		});
		// At rest the element sets no timer, frame or observer: it only listens.
		const connected = await pending(page);
		expect(connected).toMatchObject({ timeouts: 0, intervals: 0, frames: 0, observed: 0 });
		expect(connected.listeners).toBeGreaterThan(0);

		// The open menu follows its switcher frame by frame.
		await nav.switcher.click();
		await nav.expectMenuOpen(true);
		expect((await pending(page)).frames).toBe(1);

		const detached = await nav.element.evaluate((element) => {
			const parent = element.parentElement;
			element.remove();
			(window as unknown as { detached: { parent: HTMLElement | null; element: Element } }).detached = { parent, element };
			return window.pendingWork?.();
		});
		expect(detached).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });
		// Escape reaches no listener of the detached element: a host's own handler still sees the key uncancelled.
		const cancelled = await page.evaluate(() => new Promise<boolean>((resolve) => {
			document.addEventListener('keydown', (event) => resolve(event.defaultPrevented), { once: true });
			document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
		}));
		expect(cancelled).toBe(false);

		// Reconnected twice: the same listeners, once each.
		await page.evaluate(() => {
			const { parent, element } = (window as unknown as { detached: { parent: HTMLElement; element: Element } }).detached;
			parent.append(element);
			element.remove();
			parent.append(element);
		});
		expect(await pending(page)).toMatchObject({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: connected.listeners });
		// The search is as it was, the recent is selected, and the menu is closed.
		await nav.expectMenuOpen(false);
		await nav.expectSearchOpen(true);
		await expect(nav.searchField).toHaveValue('flav');
		await nav.expectRecents(['Flavor page ticket', 'Propose flavor edits']);
		await expect(nav.recent('Flavor page ticket')).toHaveAttribute('aria-current', 'true');

		await nav.recent('Propose flavor edits').click();
		await nav.navItem('Home').click();
		await nav.footer().click();
		await nav.switcher.click();
		await nav.expectMenuOpen(true);
		await nav.menuRow('Sign out').click();
		await nav.button(names.collapse).click();
		await nav.expectEvents([
			recentSelected('edits', 'Propose flavor edits'),
			navSelected('home'),
			footerAction,
			menuSelected('sign-out'),
			collapsedChanged(true),
		]);
		expect(await pending(page)).toMatchObject({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: connected.listeners });
	});
});

test.describe('bui-sidebar-nav with reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });

	test('each state is reached without waiting: collapsed, the search and the menu, with nothing left running', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'catalog');
		// What a change leaves behind: motion that takes longer than the reduced 0.01ms, and motion that has
		// not ended. It reads lengths and not the clock, so a slow machine gets the same answer: with motion
		// the changes take 180ms and 280ms. It gives up after two seconds and names what still runs.
		const settled = async (): Promise<{ long: string[]; running: string[] }> => nav.element.evaluate(async (element) => {
			const name = (animation: Animation): string => {
				const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
				const what = animation instanceof CSSTransition ? animation.transitionProperty : animation instanceof CSSAnimation ? animation.animationName : animation.id;
				return `${what} on ${target?.getAttribute('aria-label') ?? target?.localName ?? 'nothing'}`;
			};
			const all = (): Animation[] => [...element.getAnimations(), ...(element.shadowRoot?.getAnimations() ?? [])];
			const running = (): Animation[] => all().filter((animation) => animation.playState === 'running');
			const long = new Set<string>();
			const deadline = performance.now() + 2000;
			do {
				for (const animation of all()) {
					if (Number(animation.effect?.getComputedTiming().endTime ?? 0) > 1) {
						long.add(name(animation));
					}
				}
				await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
			} while (running().length > 0 && performance.now() < deadline);
			return { long: [...long], running: running().map(name) };
		});
		const still = { long: [], running: [] };

		await nav.button(names.searchOpen).click();
		expect(await settled()).toEqual(still);
		expect((await nav.searchField.boundingBox())?.width).toBeGreaterThan(100);
		await expect(nav.button(names.searchOpen)).toHaveCSS('opacity', '0');

		await nav.button(names.collapse).click();
		expect(await settled()).toEqual(still);
		expect((await nav.box()).width).toBe(52);
		await expect(nav.button(names.expand)).toHaveCSS('opacity', '1');
		await nav.expectUnreachable(nav.footer());
		expect((await nav.boxOf(nav.navItem('Home'))).width).toBe(36);

		await nav.button(names.expand).click();
		expect(await settled()).toEqual(still);
		expect((await nav.box()).width).toBe(224);
		expect((await nav.boxOf(nav.navItem('Home'))).width).toBe(208);

		await nav.switcher.click();
		await nav.expectMenuOpen(true);
		expect(await settled()).toEqual(still);
		const menu = await shownMenu(nav.element);
		expect(menu?.box.width).toBe(256);
		expect(menu?.focused).toBe(true);
	});
});
