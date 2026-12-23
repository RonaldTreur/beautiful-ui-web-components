// Paired ChatComposer screenshots. In one run of the pinned Chromium, each
// case opens the React reference and the catalog page with the same viewport,
// theme and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs, so a case never
// compares against another platform's rendering (decision 0002).
//
// The port draws an unselected tab in another ink than upstream, for contrast
// (decision 0016). Each side is first checked for its own ink. Then, for the
// screenshot only, those tabs alone are drawn on the port as the reference
// draws them, so every other pixel must still match. The override is removed
// straight after. No other difference is accepted.
//
// screenshots/ holds the reviewed reference and port images at 1280px, a
// record for review. They are never compared. After a reviewed change,
// refresh them with BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images
// only when it passes.

import { mkdirSync, writeFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { ChatComposerDriver, type FixtureOptions, type Side, type Theme } from '../../drivers/chat-composer.ts';
import { animationsDone } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { comparePngs } from '../../support/pixels.ts';
import { replySchedule } from './dataset.ts';
import { chat02 } from './expected.ts';

const layouts: ReadonlyArray<{ name: string; width: number }> = [
	{ name: '375px', width: 375 },
	{ name: '1280px', width: 1280 },
];

const themes: readonly Theme[] = ['light', 'dark'];

interface State {
	options?: FixtureOptions;
	/** Reaches the state from the finished start, with the same actions on both sides. */
	reach: (chat: ChatComposerDriver) => Promise<void>;
	/** The pointer rests on an unselected tab, which both sides then draw in the default ink at three quarters. */
	tabUnderPointer?: string;
}

async function send(chat: ChatComposerDriver): Promise<void> {
	await chat.type(chat02.typed);
	await chat.sendWithEnter();
	// The field keeps focus after a send. The pointer stays out of the way.
	await chat.page.mouse.move(0, 0);
}

const states: Record<string, State> = {
	'finished': { reach: async () => undefined },
	'focused field': {
		reach: async (chat) => {
			await chat.field.focus();
		},
	},
	'typed draft': {
		reach: async (chat) => {
			await chat.type('Which flavor sold best?');
		},
	},
	'sent': { reach: send },
	'first reply': {
		reach: async (chat) => {
			await send(chat);
			await chat.advance(replySchedule.first);
		},
	},
	'second reply resolving': {
		reach: async (chat) => {
			await send(chat);
			await chat.advance(replySchedule.first + replySchedule.second);
		},
	},
	'second tab selected': {
		reach: async (chat) => {
			await chat.tab('Suppliers').click();
			await chat.page.mouse.move(0, 0);
			// The press left focus on the tab, with no ring. Without it both sides draw the same in every engine.
			await chat.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
		},
	},
	'hovered tab': {
		tabUnderPointer: 'Suppliers',
		reach: async (chat) => {
			await chat.tab('Suppliers').hover();
		},
	},
	'hovered header button': {
		reach: async (chat) => {
			await chat.headerButton(1).hover();
		},
	},
	'focused tab': {
		reach: async (chat) => {
			// By keyboard, from the tab before it, so the focus ring shows.
			await chat.tab('Flavors').focus();
			await chat.page.keyboard.press('Tab');
			expect(await chat.focusPlace()).toBe('button Suppliers');
		},
	},
	'focused send button': {
		reach: async (chat) => {
			await chat.type('Which flavor sold best?');
			await chat.page.keyboard.press('Tab');
			expect(await chat.focusPlace()).toBe('button Send');
		},
	},
	'long texts': { options: { dataset: 'long' }, reach: async () => undefined },
	'long texts scrolled to the end': {
		options: { dataset: 'long' },
		reach: async (chat) => {
			await chat.conversation.evaluate((conversation) => conversation.scrollTo(0, conversation.scrollHeight));
		},
	},
	'constrained frame': { options: { frame: 'constrained' }, reach: async () => undefined },
};

/**
 * Checks that each side draws its unselected tabs in its own ink: upstream in
 * the default ink at half opacity, the port in the muted ink. Then draws the
 * port's as upstream's for the screenshot. Under the pointer both sides draw
 * the tab alike, so it is left alone.
 */
async function screenshotWithReferenceInk(chat: ChatComposerDriver, side: Side, theme: Theme, state: State, take: () => Promise<Buffer>): Promise<Buffer> {
	const overridden: Locator[] = [];
	try {
		const [ink, muted] = await computeIn(chat.page, [
			{ property: 'color', value: themeValue('--theme-bui-text-default', theme) },
			{ property: 'color', value: themeValue('--theme-bui-text-muted', theme) },
		]);
		for (const tab of await chat.unselectedTabs.all()) {
			if (await tab.textContent() === state.tabUnderPointer) {
				await expect(tab, `the ${side} draws the tab under the pointer as upstream does`).toHaveCSS('color', ink);
				await expect(tab).toHaveCSS('opacity', '0.75');
				continue;
			}
			await expect(tab, `the ${side} draws an unselected tab in its own ink`).toHaveCSS('color', side === 'catalog' ? muted : ink);
			await expect(tab).toHaveCSS('opacity', side === 'catalog' ? '1' : '0.5');
			if (side === 'catalog') {
				await tab.evaluate((element: HTMLElement, color) => {
					element.style.setProperty('color', color, 'important');
					element.style.setProperty('opacity', '0.5', 'important');
				}, ink);
				overridden.push(tab);
			}
		}
		return await take();
	} finally {
		for (const tab of overridden) {
			await tab.evaluate((element: HTMLElement) => {
				element.style.removeProperty('color');
				element.style.removeProperty('opacity');
			});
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
 * the frame and its documentation below, so the frame would sit on other
 * fractions of a pixel, and on other tiles of the page, on each side.
 */
const frameAlone = [
	'.fixture-page { align-items: flex-start !important; }',
	'.page-header, main:not(.fixture-page) > :not(.fixture-section), .fixture-log { display: none !important; }',
].join('\n');

async function take(chat: ChatComposerDriver): Promise<Buffer> {
	return chat.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', style: pageBehindFrame });
}

/**
 * Where a side's frame and controls lie, and the computed styles that draw
 * each control. It goes with the images of a failed comparison, to tell a
 * change of layout from a change of paint.
 */
async function located(chat: ChatComposerDriver): Promise<unknown> {
	const controls = await chat.scope.locator('button, input').evaluateAll((elements) => elements.map((element) => {
		const { x, y, width, height } = element.getBoundingClientRect();
		const style = getComputedStyle(element);
		return {
			name: element.getAttribute('aria-label') ?? element.textContent,
			box: { x, y, width, height },
			color: style.color,
			backgroundColor: style.backgroundColor,
			outline: style.outline,
			font: `${style.fontWeight} ${style.fontSize}/${style.lineHeight} ${style.fontFamily}`,
			opacity: style.opacity,
		};
	}));
	return { frame: await chat.frame.boundingBox(), panel: await chat.panelBox(), conversation: await chat.conversationScroll(), controls };
}

async function capture(page: Page, side: Side, theme: Theme, state: State): Promise<{ shot: Buffer; chat: ChatComposerDriver }> {
	const chat = await ChatComposerDriver.openPaused(page, side, { ...state.options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await state.reach(chat);
	// The clock is stopped, so the page draws no frames of its own to wait for.
	// A reply's entrance stays in force once it has ended: it holds a resolving
	// reply at full opacity, so no ended animation is cancelled here.
	await animationsDone(page, { frames: false });
	const shot = await screenshotWithReferenceInk(chat, side, theme, state, () => take(chat));
	return { shot, chat };
}

for (const { name: layout, width } of layouts) {
	test.describe(`ChatComposer screenshots at ${layout}`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of themes) {
			for (const [name, state] of Object.entries(states)) {
				test(`${theme} · ${layout} · ${name}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await capture(await context.newPage(), 'reference', theme, state);
					const port = await capture(await context.newPage(), 'catalog', theme, state);

					const comparison = await comparePngs(port.chat.page, reference.shot, port.shot);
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
								located: { reference: await located(reference.chat), port: await located(port.chat) },
							}, null, '\t'),
							contentType: 'application/json',
						});
					}
					expect(comparison.sizes.second, 'the port frame has the reference frame\'s size').toEqual(comparison.sizes.first);
					expect(comparison.differing, `pixels that differ, by up to ${comparison.largest} per channel, within ${JSON.stringify(comparison.region)}`).toBe(0);
					if (process.env.BUI_SAVE_ACCEPTED_SCREENSHOTS && layout === '1280px') {
						const folder = new URL('./screenshots/', import.meta.url);
						mkdirSync(folder, { recursive: true });
						const file = `${theme}-${name.replaceAll(' ', '-')}`;
						writeFileSync(new URL(`${file}.reference.png`, folder), reference.shot);
						// The record shows the port's real inks, without the screenshot's override.
						writeFileSync(new URL(`${file}.port.png`, folder), await take(port.chat));
					}
				});
			}
		}
	});
}
