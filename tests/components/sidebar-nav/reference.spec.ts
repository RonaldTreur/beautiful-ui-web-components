// Upstream behavior that only the reference has, observed on its production
// build. Decision 0015 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { SidebarNavDriver, names } from '../../drivers/sidebar-nav.ts';
import { unusualRecents } from './dataset.ts';
import { navSelected, newChatRequested, recentSelected } from './expected.ts';

test.describe('SidebarNav reference: what the port fixes or drops', () => {
	test('collapsed, the search, the recents and the footer action still take focus, and a recent still takes a press', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'reference');
		await nav.button(names.collapse).click();
		await nav.expectCollapsed(true);
		await page.mouse.move(0, 0);

		const order = await nav.tabOrder();
		expect(order).toEqual([
			`button ${names.expand}`,
			'button New chat',
			'button Home',
			'button Invite users3/10',
			`button ${names.searchOpen}`,
			`textbox ${names.searchField}`,
			`button ${names.searchClose}`,
			...nav.dataset.recents.map(({ label }) => `button ${label}`),
			`button ${nav.dataset.footer}`,
		]);
		// A recent of the rail has no text to see, and is pressed all the same.
		expect(await nav.reach(nav.recent('Flavor page ticket'))).toEqual({ focus: true, pointer: true });
		await nav.clearEvents();
		await nav.recent('Flavor page ticket').click();
		await nav.expectEvents([recentSelected('flavor', 'Flavor page ticket')]);
	});

	test('while the search is closed, its field and its close control take focus', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'reference');
		await nav.expectSearchOpen(false);
		expect((await nav.reach(nav.searchField)).focus).toBe(true);
		expect((await nav.reach(nav.button(names.searchClose))).focus).toBe(true);
	});

	test('focus stays on the control that goes: the collapse control, the expand control and the closed search field', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'reference');
		await nav.button(names.searchOpen).click();
		expect(await nav.focusPlace()).toBe(`textbox ${names.searchField}`);
		await page.keyboard.press('Escape');
		await nav.expectSearchOpen(false);
		expect(await nav.focusPlace()).toBe(`textbox ${names.searchField}`);

		await nav.button(names.collapse).focus();
		await page.keyboard.press('Enter');
		await nav.expectCollapsed(true);
		expect(await nav.focusPlace()).toBe(`button ${names.collapse}`);
		await expect(nav.button(names.collapse)).toHaveAttribute('aria-hidden', 'true');

		await nav.button(names.expand).focus();
		await page.keyboard.press('Enter');
		await nav.expectCollapsed(false);
		expect(await nav.focusPlace()).toBe(`button ${names.expand}`);
		await expect(nav.button(names.expand)).toHaveAttribute('aria-hidden', 'true');
	});

	test.describe('in a viewport the page scrolls in', () => {
		test.use({ viewport: { width: 1280, height: 420 } });

		test('the workspace menu ignores Escape, never takes focus, and stays where it opened when the page scrolls', async ({ page }) => {
			const nav = await SidebarNavDriver.open(page, 'reference');
			await nav.switcher.focus();
			await page.keyboard.press('Enter');
			await nav.expectMenuOpen(true);
			expect(await nav.focusPlace()).toBe('button Creamery Ops');
			await expect(nav.switcher).toBeFocused();

			await page.keyboard.press('Escape');
			await nav.expectMenuOpen(true);

			const before = { menu: await nav.menuBox(), switcher: await nav.boxOf(nav.switcher) };
			await page.evaluate(() => window.scrollBy(0, 80));
			const after = { menu: await nav.menuBox(), switcher: await nav.boxOf(nav.switcher) };
			expect(after.switcher.y).toBeCloseTo(before.switcher.y - 80, 1);
			expect(after.menu.y).toBeCloseTo(before.menu.y, 1);
		});
	});

	test('a press on a recent or on "New chat" also reports a navigation to "chats", which is no item', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'reference');
		await nav.recent('Flavor page ticket').click();
		await nav.navItem('New chat').click();
		expect(await nav.referenceCalls()).toEqual([
			navSelected('chats'),
			recentSelected('flavor', 'Flavor page ticket'),
			navSelected('chats'),
			newChatRequested,
		]);
	});

	test('without a handler of its own, the footer action runs the "New chat" handler', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'reference', { footer: 'fallback' });
		await nav.footer().click();
		await nav.expectEvents([newChatRequested]);
	});

	test('the rows of the workspace menu report nothing', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'reference');
		for (const label of ['New workspace', 'Sign out', 'Creamery Ops']) {
			await nav.switcher.click();
			await nav.expectMenuOpen(true);
			await nav.menuRow(label).click();
			await nav.expectMenuOpen(false);
		}
		expect(await nav.referenceCalls()).toEqual([]);
	});

	test('a recent whose label shows nothing is a button without a name', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'reference');
		await nav.setRecents(unusualRecents);
		const accessibleNames = await nav.sidebar.getByRole('button').evaluateAll((buttons) =>
			buttons.map((button) => (button.getAttribute('aria-label') ?? button.textContent ?? '').replace(/[\s\u200b]+/g, ' ').trim()));
		expect(accessibleNames.filter((name) => name === '')).toHaveLength(1);
	});

	test('the selected row is told by color alone', async ({ page }) => {
		const nav = await SidebarNavDriver.open(page, 'reference');
		await nav.navItem('Home').click();
		await page.mouse.move(0, 0);
		await nav.expectSelected(['Home']);
		await expect(nav.navItem('Home')).not.toHaveAttribute('aria-current');
		await expect(nav.navItem('Home')).not.toHaveAttribute('aria-pressed');
	});
});
