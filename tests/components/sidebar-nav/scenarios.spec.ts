// Paired SidebarNav scenarios. Each test runs the same actions against the
// React reference route and the catalog page, in Chromium, Firefox and WebKit,
// and checks the same visible outcome on both. Where the port's approved
// behavior differs from the reference, the test checks each side against its
// own value in expected.ts, so a change on either side is noticed.

import { expect, test } from '@playwright/test';
import { SidebarNavDriver, fixtureUrl, names, sides } from '../../drivers/sidebar-nav.ts';
import { animationsDone } from '../../support/animations.ts';
import {
	side01,
	side02,
	side03,
	side04,
	side05,
	side06,
	side07,
	side08,
	side09,
	side10,
} from './expected.ts';

for (const side of sides) {
	const own = side === 'catalog' ? 'port' : 'reference';

	test.describe(`SidebarNav scenarios on the ${side}`, () => {
		test('refuses an unknown dataset or frame instead of falling back', async ({ page }) => {
			for (const [option, value] of [['dataset', 'nine'], ['frame', 'tiny']]) {
				const url = fixtureUrl(side).replace(new RegExp(`${option}=[a-z]+`), `${option}=${value}`);
				await page.goto(url);
				await expect(page.getByRole('alert')).toContainText(`Unknown ${option} "${value}"`);
				await expect(page.getByRole('button', { name: names.newChat })).toHaveCount(0);
			}
		});

		test('SIDE-01 · the workspace, the items, the recents and the footer action, with nothing selected', async ({ page }) => {
			const nav = await SidebarNavDriver.open(page, side);
			await expect(nav.sidebar).toBeVisible();
			await expect(nav.switcher).toBeVisible();
			await expect(nav.switcher).toHaveAttribute('aria-expanded', 'false');
			for (const label of side01.nav) {
				await expect(nav.navItem(label)).toBeVisible();
			}
			await expect(nav.navItem('Invite users')).toContainText(side01.count);
			await expect(nav.sidebar.getByText(side01.heading, { exact: true })).toBeVisible();
			await nav.expectRecents(side01.recents);
			await expect(nav.footer()).toHaveText(side01.footer);
			await expect(nav.button(names.collapse)).toBeVisible();
			await expect(nav.button(names.searchOpen)).toHaveAttribute('aria-expanded', 'false');
			await nav.expectSelected([]);
			expect(await nav.box()).toMatchObject(side01.size);
			await nav.expectEvents([]);
		});

		test('SIDE-02 · a press selects, and reports once: an item beside the recent, a recent in place of the item, "New chat" neither', async ({ page }) => {
			const nav = await SidebarNavDriver.open(page, side);
			for (const { press, selected } of side02.steps) {
				await nav.navItem(press).click();
				await page.mouse.move(0, 0);
				await nav.expectSelected(selected);
			}
			await nav.expectEvents(side02.events);
		});

		test('SIDE-03 · the search takes focus and filters by label, trimmed and without regard to case; Escape and its close control clear it', async ({ page }) => {
			const nav = await SidebarNavDriver.open(page, side);
			await nav.recent(side03.selected).click();
			await nav.clearEvents();

			await nav.button(names.searchOpen).click();
			await nav.expectSearchOpen(true);
			expect(await nav.focusPlace()).toBe(`textbox ${names.searchField}`);
			await expect(nav.searchField).toHaveAttribute('placeholder', 'Search chats');
			for (const { query, recents, empty } of side03.steps) {
				await nav.searchField.fill(query);
				await nav.expectRecents(recents);
				// The port keeps the message in its tree and hides it; upstream renders it only then.
				await expect(nav.sidebar.getByText(names.noChats, { exact: true }).filter({ visible: true })).toHaveCount(empty ? 1 : 0);
			}

			// The selected recent is hidden by a search, and is still selected when the search ends.
			await nav.searchField.fill(side03.hiding);
			await expect.poll(() => nav.recentLabels()).not.toContain(side03.selected);
			await page.keyboard.press('Escape');
			await nav.expectSearchOpen(false);
			await nav.expectRecents(side03.all);
			await nav.expectSelected([side03.selected]);

			// The close control does what Escape does, and the field is empty when it opens again.
			await nav.button(names.searchOpen).click();
			await nav.searchField.fill('zzz');
			await nav.expectRecents([]);
			await nav.button(names.searchClose).click();
			await nav.expectSearchOpen(false);
			await nav.expectRecents(side03.all);
			await nav.button(names.searchOpen).click();
			await expect(nav.searchField).toHaveValue('');
			await nav.expectSelected([side03.selected]);
			await nav.expectEvents([]);
		});

		test('SIDE-04 · collapsing leaves a rail 52px wide, closes and clears the search, and keeps what is selected', async ({ page }) => {
			const nav = await SidebarNavDriver.open(page, side);
			await nav.recent('Flavor page ticket').click();
			await nav.navItem('Home').click();
			await nav.button(names.searchOpen).click();
			await nav.searchField.fill(side04.query);
			await nav.expectRecents(['Flavor page ticket', 'Propose flavor edits']);

			await nav.button(names.collapse).click();
			await nav.expectCollapsed(true);
			await page.mouse.move(0, 0);
			// The rail keeps "New chat" and the items, each at the same place as before.
			for (const label of side01.nav) {
				await expect(nav.navItem(label)).toBeVisible();
			}
			await nav.expectSelected(side04.selected);
			await expect(nav.sidebar).toBeVisible();
			expect((await nav.box()).height).toBe(side01.size.height);

			await nav.button(names.expand).click();
			await nav.expectCollapsed(false);
			await page.mouse.move(0, 0);
			await nav.expectSearchOpen(false);
			await expect(nav.searchField).toHaveValue('');
			await nav.expectRecents(side01.recents);
			await nav.expectSelected(side04.selected);
			await nav.expectEvents(side04.events[own]);
		});

		test('SIDE-05 · the workspace menu opens 6px below the switcher, and a press outside, the switcher and a row each close it', async ({ page }) => {
			const nav = await SidebarNavDriver.open(page, side);
			// Held until the switcher has shrunk under the press. Upstream places its menu once, from the
			// switcher's box at the moment of the click. The port's follows the switcher back to its full size.
			await nav.switcher.hover();
			await page.mouse.down();
			await animationsDone(page);
			const pressed = await nav.boxOf(nav.switcher);
			await page.mouse.up();
			await nav.expectMenuOpen(true);
			await animationsDone(page);
			expect(await nav.menuLabels()).toEqual(side05.rows);
			const [menu, switcher] = [await nav.menuBox(), await nav.boxOf(nav.switcher)];
			expect(pressed.width).toBeCloseTo(switcher.width * side05.geometry.pressedScale, 1);
			const anchor = side === 'catalog' ? switcher : pressed;
			expect(menu.x).toBeCloseTo(anchor.x, 1);
			expect(menu.y).toBeCloseTo(anchor.y + anchor.height + side05.geometry.gap, 1);
			expect(menu.width).toBeCloseTo(side05.geometry.width, 1);

			// A press outside the menu and the switcher.
			await page.mouse.click(3, 3);
			await nav.expectMenuOpen(false);

			// The switcher itself.
			await nav.switcher.click();
			await nav.expectMenuOpen(true);
			await nav.switcher.click();
			await nav.expectMenuOpen(false);

			// A row.
			await nav.switcher.click();
			await nav.expectMenuOpen(true);
			await nav.menuRow(side05.press).click();
			await nav.expectMenuOpen(false);
			await nav.expectEvents(side05.events[own]);
		});

		test('SIDE-06 · "New chat" and the footer action each report one event per press', async ({ page }) => {
			const nav = await SidebarNavDriver.open(page, side);
			await nav.navItem('New chat').click();
			await nav.footer().click();
			await nav.footer().click();
			await nav.expectEvents(side06.events);
		});

		test('SIDE-07 · the host changes the recents, the footer label and what is selected, and nothing is reported', async ({ page }) => {
			const nav = await SidebarNavDriver.open(page, side);
			await nav.setRecents(side07.recents);
			await nav.setFooter(side07.footer);
			await expect(nav.footer(side07.footer)).toHaveText(side07.footer);
			await expect.poll(() => nav.recentLabels(side07.footer)).toEqual(side07.labels);

			await nav.setActiveNav(side07.activeNav);
			await nav.setActiveRecent(side07.activeRecent);
			// The footer's label changed, and the selection is read against the footer's ink.
			await nav.setFooter(nav.dataset.footer);
			await nav.expectSelected(side07.selected);
			await nav.setActiveRecent(null);
			await nav.expectSelected(side07.selected.slice(0, 1));
			await nav.expectEvents([]);
		});

		test('SIDE-08 · two recents with one label: the event names the one pressed by its id, with its prompt', async ({ page }) => {
			const nav = await SidebarNavDriver.open(page, side, { dataset: 'repeated' });
			await nav.expectRecents(side08.recents);
			await expect(nav.button(side08.label)).toHaveCount(2);

			await nav.setActiveRecent(side08.hostSelects);
			await expect.poll(async () => (await nav.selectedRows()).length).toBe(side08.selected[own]);
			await nav.expectEvents([]);

			await nav.recent(side08.label, 0).click();
			await page.mouse.move(0, 0);
			await nav.expectEvents(side08.events);
			if (side === 'catalog') {
				// The port selects what was pressed. Upstream follows its host from the first time the host selects.
				await expect(nav.recent(side08.label, 0)).toHaveAttribute('aria-current', 'true');
				await expect(nav.recent(side08.label, 1)).not.toHaveAttribute('aria-current');
			}
		});

		test('SIDE-09 · by keyboard: Enter and Space press, typing filters, Tab leaves the field for its close control and the recents', async ({ page }) => {
			const nav = await SidebarNavDriver.open(page, side);
			await nav.navItem('Home').focus();
			await page.keyboard.press('Enter');
			await nav.expectSelected(['Home']);

			await nav.button(names.searchOpen).focus();
			await page.keyboard.press('Space');
			await nav.expectSearchOpen(true);
			expect(await nav.focusPlace()).toBe(`textbox ${names.searchField}`);
			await page.keyboard.type(side09.query);
			await nav.expectRecents(side09.recents);
			await animationsDone(page);

			await page.keyboard.press('Tab');
			expect(await nav.focusPlace()).toBe(`button ${names.searchClose}`);
			await page.keyboard.press('Tab');
			expect(await nav.focusPlace()).toBe(`button ${side09.recents[0]}`);
			await page.keyboard.press('Enter');
			await nav.expectSelected(side09.selected);
			await nav.expectEvents(side09.events);

			await nav.searchField.focus();
			await page.keyboard.press('Escape');
			await nav.expectSearchOpen(false);
			await nav.expectRecents(side01.recents);
		});

		test('SIDE-10 · thirty recents scroll inside the sidebar, and with fill the sidebar takes its box\'s height', async ({ page }) => {
			const nav = await SidebarNavDriver.open(page, side, { dataset: 'many' });
			expect(await nav.recentLabels()).toHaveLength(side10.count);
			const box = await nav.box();
			expect(box.height).toBe(side01.size.height);
			// The footer action stays in view below the list, and the last recent scrolls into it.
			const footer = await nav.boxOf(nav.footer());
			expect(footer.y + footer.height).toBeLessThanOrEqual(box.y + box.height);
			await nav.recent(side10.last).scrollIntoViewIfNeeded();
			const last = await nav.boxOf(nav.recent(side10.last));
			expect(last.y + last.height).toBeLessThanOrEqual(footer.y);
			expect(last.y).toBeGreaterThan(box.y);
			await nav.recent(side10.last).click();
			await nav.expectEvents([{ type: 'recent-selected', detail: { id: 'chat-30', label: side10.last } }]);

			const filled = await SidebarNavDriver.open(page, side, { fill: true });
			expect((await filled.box()).height).toBe(side10.fillHeight);
			await expect(filled.footer()).toBeVisible();
		});
	});
}
