// Paired PromptBar screenshots. In one run of the pinned Chromium, each case
// opens the React reference and the catalog page with the same viewport,
// theme and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs, so a case never
// compares against another platform's rendering (decision 0002). The
// reference's walkthrough is off. The cases of the sweep are at the end. No
// other case selects the model that plays it.
//
// Three differences are accepted, each recorded in decision 0017:
//
// - Upstream's canvas. The port has one only while a sweep plays. Idle, upstream's paints nothing, but
//   it is a layer of its own behind the controls, and Chromium then smooths
//   the glyphs of the controls above it differently, by an amount that
//   depends on the platform. The reference is photographed without its
//   canvas. reference.spec.ts shows that the canvas changes nothing else.
// - The icons of three sources. Upstream draws the marks of three products.
//   The catalog page slots a neutral glyph for each. The 22px icon box of
//   those rows is left out of the comparison, and nothing else of the row.
// - Inks that fail the contrast rule upstream. The port draws the row
//   descriptions, the model tags, the hint and the "no matches" text in the
//   muted ink where upstream has its subtle ink, and "Connected" in the
//   success text ink where upstream has its green. Each side is first checked
//   for its own ink. Then, for the screenshot only, those texts alone are
//   drawn on the port as the reference draws them, so every other pixel must
//   still match. The override is removed straight after.
//
// screenshots/ holds the reviewed reference and port images at 1280px, a
// record for review. They are never compared. After a reviewed change,
// refresh them with BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images
// only when it passes.

import { mkdirSync, writeFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { type FixtureOptions, PromptBarDriver, type Side, type Theme, keepDrawings, sides } from '../../drivers/prompt-bar.ts';
import { animationsDone, dropEndedAnimations } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { type Allowance, comparePngs } from '../../support/pixels.ts';
import { demo } from './dataset.ts';
import { prompt03, prompt04, prompt05, prompt08, prompt11 } from './expected.ts';

const layouts: ReadonlyArray<{ name: string; width: number }> = [
	{ name: '375px', width: 375 },
	{ name: '1280px', width: 1280 },
];

const themes: readonly Theme[] = ['light', 'dark'];

interface State {
	options?: FixtureOptions;
	/** Reaches the state from the start, with the same actions on both sides unless the sides differ by decision. */
	reach: (bar: PromptBarDriver) => Promise<void>;
}

/** The sources whose icon upstream draws as the mark of a product. */
const productSources = ['figma', 'slack', 'gmail'];

async function away(bar: PromptBarDriver): Promise<void> {
	await bar.page.mouse.move(0, 0);
}

const states: Record<string, State> = {
	'at rest': { reach: async () => undefined },
	'focused field': {
		reach: async (bar) => {
			await bar.field.focus();
		},
	},
	'typed draft': {
		reach: async (bar) => {
			await bar.type('Which flavor sold best?');
		},
	},
	'sources menu': {
		reach: async (bar) => {
			await bar.type('@');
		},
	},
	'sources menu with the third row active': {
		reach: async (bar) => {
			await bar.type('@');
			await bar.press('ArrowDown');
			await bar.press('ArrowDown');
		},
	},
	'sources menu with a row under the pointer': {
		reach: async (bar) => {
			await bar.type('@');
			await bar.source('web').hover();
		},
	},
	'sources filtered': {
		reach: async (bar) => {
			await bar.type(`Compare @${prompt03.query}`);
		},
	},
	'no matches': {
		reach: async (bar) => {
			await bar.type(`@${prompt03.noMatchQuery}`);
		},
	},
	'source connected': {
		reach: async (bar) => {
			await bar.type('@');
			// Upstream connects from the button inside the row. The port's row asks its host, which connects it.
			await bar.click(bar.side === 'reference' ? bar.scope.getByRole('button', { name: prompt04.connect, exact: true }) : bar.source(prompt04.key));
			await expect(bar.source(prompt04.key)).toContainText(prompt04.connected);
			await away(bar);
		},
	},
	'commands menu with the second row active': {
		reach: async (bar) => {
			await bar.type('/');
			await bar.press('ArrowDown');
		},
	},
	'commands filtered': {
		reach: async (bar) => {
			await bar.type(`/${prompt05.query}`);
		},
	},
	'plus menu': {
		reach: async (bar) => {
			await bar.click(bar.addButton);
			await away(bar);
		},
	},
	'model menu': {
		reach: async (bar) => {
			await bar.click(bar.modelButton);
			await away(bar);
		},
	},
	'model menu with a row under the pointer': {
		reach: async (bar) => {
			await bar.click(bar.modelButton);
			await bar.model('freezer-burn').hover();
		},
	},
	'another model': {
		reach: async (bar) => {
			await bar.click(bar.modelButton);
			await bar.click(bar.model('freezer-burn'));
			await away(bar);
		},
	},
	'one attachment': {
		reach: async (bar) => {
			await bar.type('@add');
			await bar.press('Enter');
		},
	},
	'three attachments and a draft': {
		reach: async (bar) => {
			for (let count = 0; count < 3; count++) {
				await bar.type('@add');
				await bar.press('Enter');
			}
			await bar.type('Which of these sold best?');
		},
	},
	'remove button under the pointer': {
		reach: async (bar) => {
			await bar.type('@add');
			await bar.press('Enter');
			await bar.removeButton(demo.files[0]).hover();
		},
	},
	'wrapped draft': {
		reach: async (bar) => {
			await bar.type(prompt08.letter.repeat(prompt08.wraps));
		},
	},
	'three lines': {
		reach: async (bar) => {
			await bar.type('Compare pistachio');
			await bar.press('Shift+Enter');
			await bar.type('with last summer');
			await bar.press('Shift+Enter');
			await bar.type('by weekend');
		},
	},
	'more lines than fit': {
		reach: async (bar) => {
			for (let line = 1; line <= 8; line++) {
				await bar.type(`Line ${line}`);
				if (line < 8) {
					await bar.press('Shift+Enter');
				}
			}
		},
	},
	'listening': {
		reach: async (bar) => {
			await bar.click(bar.dictateButton);
			await away(bar);
		},
	},
	'plus button under the pointer': {
		reach: async (bar) => {
			await bar.addButton.hover();
		},
	},
	'model button under the pointer': {
		reach: async (bar) => {
			await bar.modelButton.hover();
		},
	},
	'send button focused by keyboard': {
		reach: async (bar) => {
			await bar.type('Which flavor sold best?');
			// Past the model and dictation buttons.
			await bar.press('Tab');
			await bar.press('Tab');
			await bar.press('Tab');
			expect(await bar.focusPlace()).toBe('button Send');
		},
	},
	'custom placeholder': { options: { placeholder: 'custom' }, reach: async () => undefined },
	'pill': { options: { variant: 'pill' }, reach: async () => undefined },
	'pill with the sources menu': {
		options: { variant: 'pill' },
		reach: async (bar) => {
			await bar.click(bar.addButton);
			await bar.press('ArrowDown');
			await away(bar);
		},
	},
	'pill with an attachment': {
		options: { variant: 'pill' },
		reach: async (bar) => {
			await bar.type('@add');
			await bar.press('Enter');
			await bar.removeButton(demo.files[0]).hover();
		},
	},
	'pill with a wrapped draft': {
		options: { variant: 'pill' },
		reach: async (bar) => {
			await bar.type(prompt08.letter.repeat(prompt08.wraps));
		},
	},
	'tall': { options: { tall: true }, reach: async () => undefined },
	'tall with a draft and the commands menu': {
		options: { tall: true },
		reach: async (bar) => {
			await bar.type('Then /');
		},
	},
	'tall pill': { options: { tall: true, variant: 'pill' }, reach: async () => undefined },
	'constrained frame': { options: { frame: 'constrained' }, reach: async () => undefined },
	'constrained frame with the commands menu': {
		options: { frame: 'constrained' },
		reach: async (bar) => {
			await bar.type('/');
		},
	},
};

/** Every text the port draws in another ink than upstream, with the token of each side's ink. */
const reinked: ReadonlyArray<{ text: string; reference: string; port: string }> = [
	...[...demo.sources, ...demo.commands].map(({ desc }) => desc),
	...demo.models.map(({ tag }) => tag),
	prompt03.hint,
	prompt05.hint,
	prompt03.noMatches,
].map((text) => ({ text, reference: '--theme-bui-text-subtle', port: '--theme-bui-text-muted' })).concat([
	{ text: prompt04.connected, reference: '--theme-bui-status-success', port: '--theme-bui-status-success-text' },
]);

/**
 * Checks that each side draws those texts in its own ink. Then draws the
 * port's as upstream's for the screenshot, and takes the override away.
 */
async function screenshotWithReferenceInk(bar: PromptBarDriver, side: Side, theme: Theme, take: () => Promise<Buffer>): Promise<Buffer> {
	const overridden: Locator[] = [];
	try {
		for (const { text, reference, port } of reinked) {
			const shown = bar.scope.getByText(text, { exact: true }).filter({ visible: true });
			if (await shown.count() === 0) {
				continue;
			}
			const [upstream, own] = await computeIn(bar.page, [
				{ property: 'color', value: themeValue(reference, theme) },
				{ property: 'color', value: themeValue(port, theme) },
			]);
			await expect(shown, `the ${side} draws "${text}" in its own ink`).toHaveCSS('color', side === 'catalog' ? own : upstream);
			if (side === 'catalog') {
				await shown.evaluate((element: HTMLElement, color) => element.style.setProperty('color', color, 'important'), upstream);
				overridden.push(shown);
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
 * The icon box of each row that shows the mark of a product upstream: 22px
 * square, 8px from the row's left edge and centred in its 36px. Every pixel in
 * it may differ, and no pixel outside it.
 */
async function iconBoxes(bar: PromptBarDriver): Promise<Allowance[]> {
	const boxes: Allowance[] = [];
	for (const key of productSources) {
		const row = bar.source(key);
		if (await row.isVisible()) {
			const { x, y } = await bar.boxOf(row);
			boxes.push({ x: Math.floor(x + 8), y: Math.floor(y + 7), width: 23, height: 23, channel: 255, pixels: 23 * 23 });
		}
	}
	return boxes;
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

/** Upstream's idle canvas is left out of the reference's image. See the head of this file. */
const withoutCanvas = 'canvas { display: none !important; }';

async function take(bar: PromptBarDriver): Promise<Buffer> {
	const style = bar.side === 'reference' ? `${pageBehindFrame}\n${withoutCanvas}` : pageBehindFrame;
	return bar.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', style });
}

/**
 * Where a side's frame and controls lie, and the computed styles that draw
 * each control. It goes with the images of a failed comparison, to tell a
 * change of layout from a change of paint.
 */
async function located(bar: PromptBarDriver): Promise<unknown> {
	const controls = await bar.scope.locator('button, textarea').evaluateAll((elements) => elements.map((element) => {
		const { x, y, width, height } = element.getBoundingClientRect();
		const style = getComputedStyle(element);
		return {
			name: element.getAttribute('aria-label') ?? element.textContent,
			box: { x, y, width, height },
			color: style.color,
			backgroundColor: style.backgroundColor,
			borderRadius: style.borderRadius,
			outline: style.outline,
			font: `${style.fontWeight} ${style.fontSize}/${style.lineHeight} ${style.fontFamily}`,
		};
	}));
	return { frame: await bar.frame.boundingBox(), controls };
}

/**
 * Cancels the animations that never end: the equalizer's bars. A screenshot
 * with animations disabled shows them cancelled too, at their own style, but
 * straight after the cancelling each bar is still in the layer its animation
 * gave it, and Chromium draws a bar 2.5px wide on a fraction of a pixel
 * differently in such a layer from run to run, on the reference as on the
 * port. One screenshot that is thrown away draws the frame that drops the
 * layers.
 */
async function stopEndlessAnimations(bar: PromptBarDriver): Promise<void> {
	const stopped = await bar.page.evaluate(() => {
		const roots: Array<Document | ShadowRoot> = [document];
		for (const element of document.querySelectorAll('*')) {
			if (element.shadowRoot) {
				roots.push(element.shadowRoot);
			}
		}
		const endless = roots.flatMap((root) => root.getAnimations()).filter((animation) => animation.effect?.getComputedTiming().iterations === Infinity);
		for (const animation of endless) {
			animation.cancel();
		}
		return endless.length;
	});
	if (stopped > 0) {
		await take(bar);
	}
}

async function capture(page: Page, side: Side, theme: Theme, state: State): Promise<{ shot: Buffer; bar: PromptBarDriver }> {
	const bar = await PromptBarDriver.openPaused(page, side, { ...state.options, theme });
	await page.addStyleTag({ content: frameAlone });
	await away(bar);
	// With the font there. A field that was measured before it can be a line taller on one side.
	await bar.measureAgain();
	await state.reach(bar);
	// The clock is stopped, so the page draws no frames of its own to wait for.
	await animationsDone(page, { frames: false });
	// A menu and a chip pop in and then keep a layer of their own. Each ends in its own style.
	await dropEndedAnimations(page);
	await stopEndlessAnimations(bar);
	const shot = await screenshotWithReferenceInk(bar, side, theme, () => take(bar));
	return { shot, bar };
}

for (const { name: layout, width } of layouts) {
	test.describe(`PromptBar screenshots at ${layout}`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of themes) {
			for (const [name, state] of Object.entries(states)) {
				test(`${theme} · ${layout} · ${name}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await capture(await context.newPage(), 'reference', theme, state);
					const port = await capture(await context.newPage(), 'catalog', theme, state);

					const accepted = await iconBoxes(port.bar);
					const comparison = await comparePngs(port.bar.page, reference.shot, port.shot, accepted);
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
								accepted,
								located: { reference: await located(reference.bar), port: await located(port.bar) },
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
						writeFileSync(new URL(`${file}.port.png`, folder), await take(port.bar));
					}
				});
			}
		}
	});
}

// PROMPT-11: the sweep itself. The clock starts at one fixed time on both
// sides, so both draw the same frames. Each frame is a screenshot of the
// canvas's area with the controls over it. toDataURL() does not compare
// (decision 0019).
test.describe('PromptBar sweep', () => {
	test.use({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });

	for (const theme of themes) {
		test(`PROMPT-11 · ${theme} · the frames of the sweep match the reference`, async ({ context, browserName }) => {
			test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
			const frames: Record<Side, Buffer[]> = { reference: [], catalog: [] };
			for (const side of sides) {
				const page = await context.newPage();
				await keepDrawings(page);
				const bar = await PromptBarDriver.openAtFixedTime(page, side, { theme });
				await page.addStyleTag({ content: frameAlone });
				await bar.startSweep();
				await away(bar);
				let elapsed = 0;
				for (const moment of prompt11.moments) {
					await bar.advance(moment - elapsed);
					elapsed = moment;
					await animationsDone(page, { frames: false });
					frames[side].push(await bar.canvas.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', style: pageBehindFrame }));
				}
			}

			const page = await context.newPage();
			for (const [index, moment] of prompt11.moments.entries()) {
				const [reference, port] = [frames.reference[index], frames.catalog[index]];
				const { sizes, differing, largest, region, diff } = await comparePngs(page, reference, port);
				if (differing > 0) {
					await test.info().attach(`${moment}ms-reference.png`, { body: reference, contentType: 'image/png' });
					await test.info().attach(`${moment}ms-port.png`, { body: port, contentType: 'image/png' });
					if (diff) {
						await test.info().attach(`${moment}ms-difference.png`, { body: diff, contentType: 'image/png' });
					}
				}
				expect(sizes.second, `${moment}ms: the canvas has the reference's size`).toEqual(sizes.first);
				expect(differing, `${moment}ms: pixels that differ, by up to ${largest} per channel, within ${JSON.stringify(region)}`).toBe(0);
			}
			// Three frames that show the band at three places, and not one image three times.
			expect(new Set(frames.catalog.map((frame) => frame.toString('base64'))).size).toBe(prompt11.moments.length);
			if (process.env.BUI_SAVE_ACCEPTED_SCREENSHOTS) {
				for (const [index, moment] of prompt11.moments.entries()) {
					const file = `${theme}-sweep-${moment}ms`;
					writeFileSync(new URL(`./screenshots/${file}.reference.png`, import.meta.url), frames.reference[index]);
					writeFileSync(new URL(`./screenshots/${file}.port.png`, import.meta.url), frames.catalog[index]);
				}
			}
		});
	}
});
