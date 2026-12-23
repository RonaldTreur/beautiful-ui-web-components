// Paired SidebarNav screenshots. In one run of the pinned Chromium, each case
// opens the React reference and the catalog page with the same viewport, theme
// and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs, so a case never
// compares against another platform's rendering (decision 0002).
//
// The port draws the "Chats" heading, an item's count and the "No chats found"
// message in another ink than upstream, for contrast (decision 0015). Each
// side is first checked for its own ink. Then, for the screenshot only, those
// texts alone are drawn on the port in the reference's ink, so every other
// pixel must still match. The override is removed straight after. Any other
// accepted difference is listed in `acceptedDifferences()` with its reason,
// and in decision 0015.
//
// screenshots/ holds the reviewed reference and port images at 1280px, a
// record for review. They are never compared. After a reviewed change,
// refresh them with BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images
// only when it passes.

import { mkdirSync, writeFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { type Box, type FixtureOptions, type Side, type Theme, SidebarNavDriver, names } from '../../drivers/sidebar-nav.ts';
import { animationsDone, dropEndedAnimations } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { type Allowance, comparePngs } from '../../support/pixels.ts';

const layouts: ReadonlyArray<{ name: string; width: number }> = [
	{ name: '375px', width: 375 },
	{ name: '1280px', width: 1280 },
];

const themes: readonly Theme[] = ['light', 'dark'];

interface State {
	options?: FixtureOptions;
	/** Reaches the state with the same actions on both sides. */
	reach: (nav: SidebarNavDriver) => Promise<void>;
	/** The workspace menu shows. The accepted differences of the top layer then apply. */
	menu?: boolean;
}

/** Opens the workspace menu and waits for its entrance, with the pointer on one of its rows. */
async function openMenu(nav: SidebarNavDriver, hover: string): Promise<void> {
	await nav.switcher.click();
	await nav.expectMenuOpen(true);
	// The port moves focus to the menu's first row, which then shows the highlight. A pointer on a row
	// puts the highlight there on both sides.
	await nav.menuRow(hover).hover();
}

const states: Record<string, State> = {
	'at rest': { reach: async () => undefined },
	'selected item and recent': {
		reach: async (nav) => {
			await nav.recent('Flavor page ticket').click();
			await nav.navItem('Home').click();
			await nav.page.mouse.move(0, 0);
		},
	},
	'hovered item': {
		reach: async (nav) => {
			await nav.navItem('Invite users').hover();
		},
	},
	'hovered recent beside the selected one': {
		reach: async (nav) => {
			await nav.recent('Flavor page ticket').click();
			await nav.recent('Workload summary').hover();
		},
	},
	'focused recent': {
		reach: async (nav) => {
			// By keyboard, from the recent before it, so the focus ring shows.
			await nav.recent('Supplier records').focus();
			await nav.page.keyboard.press('Tab');
			expect(await nav.focusPlace()).toBe('button Urgent to-dos this morning');
		},
	},
	'search open': {
		reach: async (nav) => {
			await nav.button(names.searchOpen).click();
			await nav.expectSearchOpen(true);
			await nav.page.mouse.move(0, 0);
		},
	},
	'search with a query': {
		reach: async (nav) => {
			await nav.recent('Propose flavor edits').click();
			await nav.button(names.searchOpen).click();
			await nav.searchField.fill('flav');
			await nav.expectRecents(['Flavor page ticket', 'Propose flavor edits']);
			await nav.page.mouse.move(0, 0);
		},
	},
	'search that finds nothing': {
		reach: async (nav) => {
			await nav.button(names.searchOpen).click();
			await nav.searchField.fill('zzz');
			await nav.expectRecents([]);
			await nav.page.mouse.move(0, 0);
		},
	},
	'collapsed': {
		reach: async (nav) => {
			await nav.button(names.collapse).click();
			await nav.expectCollapsed(true);
			await nav.page.mouse.move(0, 0);
		},
	},
	'collapsed with a selected item': {
		reach: async (nav) => {
			await nav.navItem('Home').click();
			await nav.button(names.collapse).click();
			await nav.expectCollapsed(true);
			await nav.navItem('Invite users').hover();
		},
	},
	'collapsed with a selected recent': {
		reach: async (nav) => {
			await nav.recent('Flavor page ticket').click();
			await nav.button(names.collapse).click();
			await nav.expectCollapsed(true);
			await nav.page.mouse.move(0, 0);
		},
	},
	'workspace menu': {
		menu: true,
		reach: (nav) => openMenu(nav, 'Workspace settings'),
	},
	'workspace menu on its last row': {
		menu: true,
		reach: (nav) => openMenu(nav, 'Sign out'),
	},
	'footer icon': { options: { footerIcon: true }, reach: async () => undefined },
	'repeated labels': { options: { dataset: 'repeated' }, reach: async () => undefined },
	'thirty recents, scrolled': {
		options: { dataset: 'many' },
		reach: async (nav) => {
			await nav.recent('Batch review 30').scrollIntoViewIfNeeded();
			await nav.page.mouse.move(0, 0);
		},
	},
	'fill': { options: { fill: true }, reach: async () => undefined },
	'constrained frame': { options: { frame: 'constrained' }, reach: async () => undefined },
};

interface AcceptedDifference extends Allowance {
	reason: string;
}

/**
 * Differences accepted after review, for one case. Each allows a number of
 * pixels in one rectangle of the frame to differ by up to a channel limit.
 * Every other pixel must match exactly. Decision 0015 lists the same ones.
 */
function acceptedDifferences(theme: Theme, menu: Box | undefined, state: string): AcceptedDifference[] {
	if (state === 'fill') {
		return [{
			x: 205,
			y: 185,
			width: 1,
			height: 5,
			channel: 2,
			pixels: 5,
			reason: 'With `fill` the recents scroll, and Chromium draws the left edge of the search glyph above them a shade apart on some runs and not on others, once the page has drawn again for this screenshot: up to 5 pixels in one column, each by up to 2 per channel. The reference page does not draw again. The boxes and the computed colours are the same on both sides.',
		}];
	}
	if (!menu) {
		return [];
	}
	const box = { x: Math.floor(menu.x), y: Math.floor(menu.y), width: Math.ceil(menu.width) + 1, height: Math.ceil(menu.height) + 1 };
	if (theme === 'dark') {
		return [{
			...box,
			channel: 2,
			pixels: box.width * box.height,
			reason: 'The port shows the menu in the top layer, where Chromium rounds a translucent tint over the dark surface, and the edge of a glyph on it, a shade apart from the same colours in the page. The computed colours are the same on both sides.',
		}];
	}
	return [{
		...box,
		channel: 3,
		pixels: 250,
		reason: 'In the top layer Chromium anti-aliases the strokes of the rows\' icons and the rounded corners of the highlight a shade apart from the same shapes in the page: up to 161 pixels, each by up to 3 per channel. The boxes and the computed colours are the same on both sides.',
	}];
}

interface Ink {
	/** The text drawn in another ink, and each side's ink as a theme token. */
	text: string;
	port: string;
	reference: string;
}

/** The texts the port draws in another ink than upstream. Upstream's text-ink-3 is the port's subtle token. */
const inks: readonly Ink[] = ['Chats', '3/10', names.noChats].map((text) => ({ text, port: '--theme-bui-text-muted', reference: '--theme-bui-text-subtle' }));

async function screenshotWithReferenceInk(nav: SidebarNavDriver, theme: Theme, take: () => Promise<Buffer>): Promise<Buffer> {
	const overridden: Locator[] = [];
	try {
		for (const ink of inks) {
			const [own, reference] = await computeIn(nav.page, [
				{ property: 'color', value: themeValue(nav.side === 'catalog' ? ink.port : ink.reference, theme) },
				{ property: 'color', value: themeValue(ink.reference, theme) },
			]);
			// Every place the text shows in this state. None for a message that does not show.
			for (const text of await nav.sidebar.getByText(ink.text, { exact: true }).filter({ visible: true }).all()) {
				await expect(text, `the ${nav.side} draws "${ink.text}" in its own ink`).toHaveCSS('color', own);
				if (nav.side === 'catalog') {
					await text.evaluate((element: HTMLElement, color) => element.style.setProperty('color', color, 'important'), reference);
					overridden.push(text);
				}
			}
		}
		return await take();
	} finally {
		for (const text of overridden) {
			await text.evaluate((element: HTMLElement) => element.style.removeProperty('color'));
		}
	}
}

/**
 * The page shows through the frame's rounded corners. The reference page has
 * upstream's striped page background, which belongs to the page and not to
 * the component, so both pages paint one flat colour there during a screenshot.
 */
const pageBehindFrame = 'html, body { background: rgb(128 128 128) !important; }';

/**
 * Leaves the frame alone on both pages, 32px from the top. The reference page
 * centres its frame in the viewport, and the catalog page has its heading above
 * the frame and its documentation below. Chromium draws a page in tiles, laid
 * out by the size of the page and where the frame lies on it: a rounded corner
 * or a glyph that crosses the edge of a tile is anti-aliased a shade apart
 * from one that does not.
 */
const frameAlone = [
	'.fixture-page { align-items: flex-start !important; }',
	'.page-header, main:not(.fixture-page) > :not(.fixture-section), .fixture-log { display: none !important; }',
].join('\n');

/** The part of the page a screenshot holds: the frame, as far as the viewport shows it. */
async function clipOf(nav: SidebarNavDriver): Promise<Box> {
	const box = await nav.frame.boundingBox();
	const viewport = nav.page.viewportSize();
	if (!box || !viewport) {
		throw new Error('The fixture frame has no box.');
	}
	const y = Math.round(box.y);
	return { x: Math.round(box.x), y, width: Math.round(box.width), height: Math.min(Math.round(box.height), viewport.height - y) };
}

/**
 * A screenshot of the page and not of the frame's element, which Playwright
 * would first scroll into view: that moves the page under the pointer.
 */
async function take(nav: SidebarNavDriver): Promise<Buffer> {
	return nav.page.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', style: pageBehindFrame, clip: await clipOf(nav) });
}

/** The menu in the coordinates of its side's screenshot, when the state shows one. */
async function menuInShot(nav: SidebarNavDriver, state: State): Promise<Box | undefined> {
	if (!state.menu) {
		return undefined;
	}
	const [menu, clip] = [await nav.menuBox(), await clipOf(nav)];
	return { ...menu, x: menu.x - clip.x, y: menu.y - clip.y };
}

/**
 * Where a side's frame, controls and menu lie, and the computed styles that
 * draw each control. It goes with the images of a failed comparison, to tell a
 * change of layout from a change of paint.
 */
async function located(nav: SidebarNavDriver, state: State): Promise<unknown> {
	const controls = await nav.page.getByRole('button').evaluateAll((buttons) => buttons.map((button) => {
		const { x, y, width, height } = button.getBoundingClientRect();
		const style = getComputedStyle(button);
		return {
			name: button.getAttribute('aria-label') ?? button.textContent,
			box: { x, y, width, height },
			color: style.color,
			backgroundColor: style.backgroundColor,
			boxShadow: style.boxShadow,
			outline: style.outline,
			font: `${style.fontWeight} ${style.fontSize}/${style.lineHeight} ${style.fontFamily}`,
			opacity: style.opacity,
		};
	}));
	return { frame: await nav.frame.boundingBox(), sidebar: await nav.box(), controls, menu: state.menu ? await nav.menuBox() : undefined };
}

async function capture(page: Page, side: Side, theme: Theme, state: State): Promise<{ shot: Buffer; nav: SidebarNavDriver }> {
	const nav = await SidebarNavDriver.open(page, side, { ...state.options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await state.reach(nav);
	await animationsDone(page);
	await dropEndedAnimations(page);
	const shot = await screenshotWithReferenceInk(nav, theme, () => take(nav));
	return { shot, nav };
}

for (const { name: layout, width } of layouts) {
	test.describe(`SidebarNav screenshots at ${layout}`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of themes) {
			for (const [name, state] of Object.entries(states)) {
				test(`${theme} · ${layout} · ${name}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await capture(await context.newPage(), 'reference', theme, state);
					const port = await capture(await context.newPage(), 'catalog', theme, state);

					const comparison = await comparePngs(port.nav.page, reference.shot, port.shot, acceptedDifferences(theme, await menuInShot(port.nav, state), name));
					if (comparison.differing > 0) {
						const info = test.info();
						await info.attach('reference.png', { body: reference.shot, contentType: 'image/png' });
						await info.attach('port.png', { body: port.shot, contentType: 'image/png' });
						if (comparison.diff) {
							await info.attach('difference.png', { body: comparison.diff, contentType: 'image/png' });
						}
						await info.attach('comparison.json', {
							body: JSON.stringify({
								sizes: comparison.sizes,
								region: comparison.region,
								largest: comparison.largest,
								located: { reference: await located(reference.nav, state), port: await located(port.nav, state) },
							}, null, '\t'),
							contentType: 'application/json',
						});
					}
					expect(comparison.sizes.second, 'the port frame has the reference frame\'s size').toEqual(comparison.sizes.first);
					expect(comparison.differing, `pixels that differ outside the accepted differences, by up to ${comparison.largest} per channel, within ${JSON.stringify(comparison.region)}`).toBe(0);
					if (process.env.BUI_SAVE_ACCEPTED_SCREENSHOTS && layout === '1280px') {
						const folder = new URL('./screenshots/', import.meta.url);
						mkdirSync(folder, { recursive: true });
						const file = `${theme}-${name.replaceAll(',', '').replaceAll(' ', '-')}`;
						writeFileSync(new URL(`${file}.reference.png`, folder), reference.shot);
						// The record shows the port's real inks, without the screenshot's override.
						writeFileSync(new URL(`${file}.port.png`, folder), await take(port.nav));
					}
				});
			}
		}
	});
}
