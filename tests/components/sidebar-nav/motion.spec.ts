// Paired SidebarNav motion. Each test reads the animations and transitions
// that one step starts on the React reference and on the catalog page, and
// checks that the port's are the reference's: the same properties, durations,
// delays and timing functions, on controls of the same names. It then holds
// both sides at the same moment of a step and compares where things are, so
// motion with the same timing between other sizes does not pass. Runs in
// Chromium, Firefox and WebKit.

import { type Browser, expect, test } from '@playwright/test';
import { SidebarNavDriver, names, sides } from '../../drivers/sidebar-nav.ts';
import { type RunningMotion, animationsDone, holdAnimationsAt, holdNewMotion, runningMotion } from '../../support/animations.ts';
import { workspace } from './dataset.ts';

const link = 'cubic-bezier(0.16, 1, 0.3, 1)';
const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';

/**
 * What a press on the button named `click` starts on each side, once `prepare`
 * has run and its motion has ended. The whole page is read: upstream's menu is
 * on <body>, and the catalog page's other instances are at rest.
 */
async function readPress(browser: Browser, click: string, prepare?: (nav: SidebarNavDriver) => Promise<void>): Promise<RunningMotion[][]> {
	const read: RunningMotion[][] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const nav = await SidebarNavDriver.open(page, side);
		await prepare?.(nav);
		// The pointer leaves first, so the hover it ends has faded before the press.
		await page.mouse.move(0, 0);
		await animationsDone(page);
		read.push(await runningMotion(page.locator('body'), click));
		await page.close();
	}
	return read;
}

/** What moving the pointer from one row to another starts on each side. It is held as it starts, so a slow machine still finds it. */
async function readHover(browser: Browser, from: string, to: string): Promise<RunningMotion[][]> {
	const read: RunningMotion[][] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const nav = await SidebarNavDriver.open(page, side);
		await nav.button(from).hover();
		await animationsDone(page);
		await holdNewMotion(nav.scope);
		await nav.button(to).hover();
		// The highlight is a box without a role. The rows' own colours change with the pointer too.
		read.push((await runningMotion(nav.scope)).filter(({ target }) => target === 'other'));
		await page.close();
	}
	return read;
}

type Sizes = Record<string, number>;

/**
 * Where things are on each side `at` milliseconds into what `act` starts. The
 * motion is held as it starts and then put at that moment, so the reading does
 * not depend on how fast the machine answers. Positions are from the sidebar's
 * corner, rounded to a hundredth of a pixel.
 */
async function readAt(browser: Browser, at: number, act: (nav: SidebarNavDriver) => Promise<void>, measure: (nav: SidebarNavDriver) => Promise<Sizes>, prepare?: (nav: SidebarNavDriver) => Promise<void>): Promise<Sizes[]> {
	const read: Sizes[] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const nav = await SidebarNavDriver.open(page, side);
		await prepare?.(nav);
		await page.mouse.move(0, 0);
		await animationsDone(page);
		const body = page.locator('body');
		await holdNewMotion(body);
		await act(nav);
		expect(await holdAnimationsAt(body, at), `the ${side} has motion to hold`).toBeGreaterThan(0);
		const sizes = await measure(nav);
		read.push(Object.fromEntries(Object.entries(sizes).map(([name, value]) => [name, Math.round(value * 100) / 100])));
		await page.close();
	}
	return read;
}

/** The sidebar's width and where its rows are, for a sample of collapsing or expanding. */
async function railSizes(nav: SidebarNavDriver): Promise<Sizes> {
	const [box, home, recent] = [await nav.box(), await nav.boxOf(nav.navItem('Home')), await nav.boxOf(nav.recent('Supplier records'))];
	return { sidebar: box.width, height: box.height, homeX: home.x - box.x, homeWidth: home.width, recentWidth: recent.width };
}

function of(motion: RunningMotion[], target: string): Array<Omit<RunningMotion, 'target'>> {
	return motion.filter((entry) => entry.target === target).map(({ target: _, ...rest }) => rest);
}

test.describe('SidebarNav motion', () => {
	test('collapsing eases the width over 280ms and the rows over 180ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readPress(browser, names.collapse);
		expect(port).toEqual(reference);
		expect(port).toContainEqual({ target: 'other', kind: 'transition width', duration: 280, delay: 0, easing: link });
		expect(of(port, 'button Home')).toEqual([{ kind: 'transition width', duration: 180, delay: 0, easing: link }]);
		for (const control of [names.collapse, names.expand]) {
			expect(of(port, `button ${control}`)).toEqual([{ kind: 'transition opacity', duration: 180, delay: 0, easing: 'ease-out' }]);
		}
	});

	test('expanding runs the same motion back, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readPress(browser, names.expand, async (nav) => {
			await nav.button(names.collapse).click();
			await nav.expectCollapsed(true);
		});
		expect(port).toEqual(reference);
		expect(port).toContainEqual({ target: 'other', kind: 'transition width', duration: 280, delay: 0, easing: link });
	});

	test('the search opens and closes over 180ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readPress(browser, names.searchOpen);
		expect(port).toEqual(reference);
		expect(port).toContainEqual({ target: 'other', kind: 'transition width', duration: 180, delay: 0, easing: link });
		expect(of(port, `button ${names.searchOpen}`)).toEqual([{ kind: 'transition opacity', duration: 180, delay: 0, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }]);

		const [referenceClose, portClose] = await readPress(browser, names.searchClose, async (nav) => {
			await nav.button(names.searchOpen).click();
			await nav.expectSearchOpen(true);
		});
		expect(portClose).toEqual(referenceClose);
		expect(portClose).toContainEqual({ target: 'other', kind: 'transition width', duration: 180, delay: 0, easing: link });
	});

	test('the workspace menu pops in over 180ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readPress(browser, workspace.name);
		expect(port).toEqual(reference);
		expect(port).toEqual([{ target: 'other', kind: 'animation', duration: 180, delay: 0, easing: strong }]);
	});

	test('the highlight glides between rows over 220ms, among the items and among the recents, the same on both sides', async ({ browser }) => {
		for (const [from, to] of [['New chat', 'Home'], ['Supplier records', 'Flavor page ticket']]) {
			const [reference, port] = await readHover(browser, from, to);
			expect(port).toEqual(reference);
			expect(port).toEqual([{ target: 'other', kind: 'transition top', duration: 220, delay: 0, easing: strong }]);
		}
	});

	test('140ms into collapsing and into expanding, the sidebar and its rows are the same sizes on both sides', async ({ browser }) => {
		const [reference, port] = await readAt(browser, 140, (nav) => nav.button(names.collapse).click(), railSizes);
		expect(port).toEqual(reference);
		// On its way: neither the 224px it left nor the 52px it goes to.
		expect(port.sidebar).toBeGreaterThan(52);
		expect(port.sidebar).toBeLessThan(224);
		expect(port.homeWidth).toBeGreaterThan(36);
		expect(port.homeWidth).toBeLessThan(208);

		const [referenceBack, portBack] = await readAt(browser, 140, (nav) => nav.button(names.expand).click(), railSizes, async (nav) => {
			await nav.button(names.collapse).click();
			await nav.expectCollapsed(true);
		});
		expect(portBack).toEqual(referenceBack);
		expect(portBack.sidebar).toBeGreaterThan(52);
		expect(portBack.sidebar).toBeLessThan(224);
	});

	test('90ms into opening the search, its field is the same size and in the same place on both sides', async ({ browser }) => {
		const [reference, port] = await readAt(browser, 90, (nav) => nav.button(names.searchOpen).click(), async (nav) => {
			const [box, field] = [await nav.box(), await nav.boxOf(nav.searchField)];
			return { x: field.x - box.x, y: field.y - box.y, width: field.width, height: field.height };
		});
		expect(port).toEqual(reference);
		expect(port.width).toBeGreaterThan(0);
	});

	test('90ms into its entrance, the workspace menu is the same size and in the same place on both sides', async ({ browser }) => {
		const [reference, port] = await readAt(browser, 90, async (nav) => {
			// By keyboard. Upstream places its menu from the switcher's box at the moment of the click, and
			// a pointer press scales the switcher down over 100ms first, so the menu would land up to 0.82px
			// off, by as much as the machine let pass between the press and its release.
			await nav.switcher.focus();
			await nav.page.keyboard.press('Enter');
			await nav.expectMenuOpen(true);
		}, async (nav) => {
			const [box, menu] = [await nav.box(), await nav.menuBox(false, true)];
			return { x: menu.x - box.x, y: menu.y - box.y, width: menu.width, height: menu.height };
		});
		expect(port).toEqual(reference);
		// Still scaled down: narrower than the 256px it ends at.
		expect(port.width).toBeLessThan(256);
		expect(port.width).toBeGreaterThan(0);
	});
});
