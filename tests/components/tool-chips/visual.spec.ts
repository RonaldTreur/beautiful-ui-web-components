// Paired ToolChips screenshots. In one run of the pinned Chromium, each case
// opens the React reference and the catalog page with the same viewport, theme
// and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs, so a case never
// compares against another platform's rendering (decision 0002).
//
// The port draws the control after the chips, the line counts and the added
// and removed lines in other inks than upstream, for contrast (decision 0014).
// Each side is first checked for its own ink. Then, for the screenshot only,
// those texts alone are drawn on the port in the reference's ink, so every
// other pixel must still match. The override is removed straight after. Any
// other accepted difference is listed in `acceptedDifferences(theme, await previewInShot(port.tool, state))` with its
// reason, and in decision 0014.
//
// screenshots/ holds the reviewed reference and port images at 1280px, a
// record for review. They are never compared. After a reviewed change,
// refresh them with BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images
// only when it passes.

import { mkdirSync, writeFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { type Box, type FixtureOptions, type Side, type Theme, ToolChipsDriver } from '../../drivers/tool-chips.ts';
import { animationsDone, dropEndedAnimations } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { type Allowance, comparePngs } from '../../support/pixels.ts';
import { stepInterval } from './dataset.ts';
import { tool01 } from './expected.ts';

const layouts: ReadonlyArray<{ name: string; width: number }> = [
	{ name: '375px', width: 375 },
	{ name: '1280px', width: 1280 },
];

const themes: readonly Theme[] = ['light', 'dark'];

interface State {
	options?: FixtureOptions;
	/** Reaches the state from the start of the timeline, with the same actions on both sides. */
	reach: (tool: ToolChipsDriver) => Promise<void>;
	/** How far below the frame the screenshot reaches, for a preview that hangs out of it. */
	below?: number;
	/** The pointer rests on the control after the chips, which upstream then draws in the ink the port always gives it. */
	moreUnderPointer?: boolean;
	/** A line of the preview the state shows. The accepted differences of the top layer then apply. */
	preview?: string;
}

/** Runs the timeline to its end and waits for the motion that starts there, so a pointer lands on a control where it rests. */
async function finish(tool: ToolChipsDriver): Promise<void> {
	await tool.advance(tool.duration);
	await animationsDone(tool.page, { frames: false });
}

/**
 * Runs the timeline to its end and then takes the entrances away, so that a
 * preview opened next shows where it rests at once. Chromium keeps what it drew
 * of a preview during its entrance, on other fractions of a pixel than where it
 * rests, and draws a part of it again when that part changes. The edge of a
 * line then lies a pixel apart from one screenshot to the next. The motion
 * scenarios cover the entrance.
 */
async function finishWithoutEntrances(tool: ToolChipsDriver): Promise<void> {
	await finish(tool);
	await tool.page.evaluate(() => {
		const sheet = new CSSStyleSheet();
		sheet.replaceSync('*, *::before, *::after { animation: none !important; }');
		const roots: Array<Document | ShadowRoot> = [document];
		for (const element of document.querySelectorAll('*')) {
			if (element.shadowRoot) {
				roots.push(element.shadowRoot);
			}
		}
		for (const root of roots) {
			root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
		}
	});
}

const states: Record<string, State> = {
	'header only': { reach: async () => undefined },
	'two rows': { reach: (tool) => tool.advance(stepInterval * 2) },
	'four rows': { reach: (tool) => tool.advance(stepInterval * 4) },
	'finished': { reach: finish },
	'open rows': {
		reach: async (tool) => {
			await finish(tool);
			// One with prose detail and one with added lines in the monospace face.
			await tool.row('Thinking').click();
			await tool.row('Write 204 lines').click();
			await tool.page.mouse.move(0, 0);
		},
	},
	'closed': {
		reach: async (tool) => {
			await finish(tool);
			await tool.header.click();
			await tool.page.mouse.move(0, 0);
			await tool.expectOpen(false);
		},
	},
	'hovered header': {
		reach: async (tool) => {
			await finish(tool);
			await tool.header.hover();
		},
	},
	'hovered row': {
		reach: async (tool) => {
			await finish(tool);
			await tool.row('Rebuild and verify').hover();
		},
	},
	'hovered control after the chips': {
		moreUnderPointer: true,
		reach: async (tool) => {
			await finish(tool);
			await tool.more(tool01.more).hover();
		},
	},
	'focused row': {
		reach: async (tool) => {
			await finish(tool);
			// By keyboard, from the header, so the focus ring shows.
			await tool.header.focus();
			await tool.page.keyboard.press('Tab');
			expect(await tool.focusPlace()).toBe('button Thinking Planning the churn schedule…');
		},
	},
	'preview below a hovered chip': {
		below: 120,
		preview: '.scoop-card {',
		reach: async (tool) => {
			await finishWithoutEntrances(tool);
			await tool.chip('flavors.css').hover();
			await expect(tool.previewText('.scoop-card {')).toBeVisible();
		},
	},
	'preview below a focused chip': {
		below: 120,
		preview: '.scoop-card {',
		reach: async (tool) => {
			await finishWithoutEntrances(tool);
			// By keyboard, from the last row, so the focus ring shows.
			await tool.row('Read image').focus();
			await tool.page.keyboard.press('Tab');
			await expect(tool.previewText('.scoop-card {')).toBeVisible();
		},
	},
	'preview above its chip': {
		preview: '.scoop-card {',
		reach: async (tool) => {
			await finishWithoutEntrances(tool);
			await tool.leaveRoomBelow(tool.chip('flavors.css'), 60);
			await tool.pointAt(tool.chip('flavors.css'));
			await expect(tool.previewText('.scoop-card {')).toBeVisible();
		},
	},
	'repeated labels and names': { options: { dataset: 'repeated' }, reach: finish },
	'constrained frame': { options: { frame: 'constrained' }, reach: finish },
};

interface AcceptedDifference extends Allowance {
	reason: string;
}

/**
 * Differences accepted after review, for one case. Each allows a number of
 * pixels in one rectangle of the frame to differ by up to a channel limit.
 * Every other pixel must match exactly. Decision 0014 lists the same ones.
 */
function acceptedDifferences(theme: Theme, preview: Box | undefined): AcceptedDifference[] {
	if (!preview) {
		return [];
	}
	const box = {
		x: Math.floor(preview.x),
		y: Math.floor(preview.y),
		width: Math.ceil(preview.width) + 1,
		height: Math.ceil(preview.height) + 1,
	};
	if (theme === 'dark') {
		return [{
			...box,
			channel: 2,
			pixels: box.width * box.height,
			reason: 'The port shows the preview in the top layer, where Chromium rounds a translucent tint over the dark surface, and the edge of a glyph on it, a shade apart from the same colours in the page. The computed colours are the same on both sides.',
		}];
	}
	if (process.platform !== 'linux') {
		return [];
	}
	// The three pixels where each top corner's curve meets the straight side: the first and the last column of
	// the preview, 8px to 10px below its top.
	return [box.x, Math.floor(preview.x + preview.width) - 1].map((x) => ({
		x,
		y: box.y + 8,
		width: 1,
		height: 3,
		channel: 5,
		pixels: 3,
		reason: 'On Linux, Chromium anti-aliases the rounded hairline of a preview in the top layer a shade apart from the same hairline in the page, in these three pixels of each top corner, by up to 5 per channel.',
	}));
}

interface Ink {
	/** The text drawn in another ink, and each side's ink as a theme token. */
	text: string;
	port: string;
	reference: string;
	/** A preview line colors its sign and its text from the line, the element above both. */
	line?: boolean;
}

/**
 * The texts the port draws in another ink than upstream, for a dataset.
 * Upstream's text-ink-3, text-green and text-red are the port's subtle,
 * success and danger tokens.
 */
function inksFor(tool: ToolChipsDriver, state: State): Ink[] {
	const { steps, diffs, labels } = tool.dataset;
	const added = { port: '--theme-bui-status-success-text', reference: '--theme-bui-status-success' };
	const removed = { port: '--theme-bui-status-danger-text', reference: '--theme-bui-status-danger' };
	const unique = (texts: string[]): string[] => [...new Set(texts)];
	return [
		{ text: labels.more, port: '--theme-bui-text-muted', reference: state.moreUnderPointer ? '--theme-bui-text-muted' : '--theme-bui-text-subtle' },
		...unique(diffs.map((diff) => `+${diff.add}`)).map((text) => ({ text, ...added })),
		...unique(diffs.flatMap((diff) => diff.del > 0 ? [`−${diff.del}`] : [])).map((text) => ({ text, ...removed })),
		...unique(steps.flatMap((step) => step.detail.flatMap((line) => line.tone === 'add' ? [line.text] : []))).map((text) => ({ text, ...added })),
		...unique(diffs.flatMap((diff) => (diff.lines ?? []).flatMap((line) => line.tone === 'add' ? [line.text] : []))).map((text) => ({ text, ...added, line: true })),
		...unique(diffs.flatMap((diff) => (diff.lines ?? []).flatMap((line) => line.tone === 'del' ? [line.text] : [])))
			.map((text) => ({ text, port: '--theme-bui-text-default', reference: '--theme-bui-status-danger', line: true })),
	];
}

async function screenshotWithReferenceInk(tool: ToolChipsDriver, side: Side, theme: Theme, state: State, take: () => Promise<Buffer>): Promise<Buffer> {
	const overridden: Array<{ text: Locator; line: boolean }> = [];
	try {
		for (const ink of inksFor(tool, state)) {
			const [own, reference] = await computeIn(tool.page, [
				{ property: 'color', value: themeValue(side === 'catalog' ? ink.port : ink.reference, theme) },
				{ property: 'color', value: themeValue(ink.reference, theme) },
			]);
			// Every place the text shows in this state: a count shows in its chip and in the preview, which upstream
			// keeps on <body>. None before the text arrives, and none for a preview that is closed.
			const root = side === 'catalog' ? tool.scope : tool.page.locator('body');
			for (const text of await root.getByText(ink.text, { exact: true }).filter({ visible: true }).all()) {
				await expect(text, `the ${side} draws "${ink.text}" in its own ink`).toHaveCSS('color', own);
				if (side === 'reference') {
					continue;
				}
				const line = ink.line === true;
				await text.evaluate((element: HTMLElement, { color, line }) => {
					(line ? element.parentElement : element)?.style.setProperty('color', color, 'important');
				}, { color: reference, line });
				overridden.push({ text, line });
			}
		}
		return await take();
	} finally {
		for (const { text, line } of overridden) {
			await text.evaluate((element: HTMLElement, line) => {
				(line ? element.parentElement : element)?.style.removeProperty('color');
			}, line);
		}
	}
}

/**
 * The page shows through the frame's rounded corners, and below the frame
 * where a preview hangs out of it. The reference page has upstream's striped
 * page background, which belongs to the page and not to the component, so both
 * pages paint one flat colour there during a screenshot.
 */
const pageBehindFrame = 'html, body { background: rgb(128 128 128) !important; }';

/**
 * Leaves the frame alone on both pages, 32px from the top. The reference page
 * centres its frame in the viewport, and the catalog page has its heading above
 * the frame and its documentation below. Two things would differ that are the
 * pages' and not the component's. A run taller than the frame's minimum has a
 * height with a fraction, so the centred frame, and every glyph in it, sits on
 * a fraction of a pixel. And Chromium draws a page in tiles, laid out by the
 * size of the page and where the frame lies on it: a rounded corner or a glyph
 * that crosses the edge of a tile is anti-aliased a shade apart from one that
 * does not.
 */
const frameAlone = [
	'.fixture-page { align-items: flex-start !important; }',
	'.page-header, main:not(.fixture-page) > :not(.fixture-section), .fixture-log { display: none !important; }',
].join('\n');

/** The part of the page a screenshot holds: the frame and `below` pixels under it, as far as the viewport shows them. */
async function clipOf(tool: ToolChipsDriver, below = 0): Promise<Box> {
	const box = await tool.frame.boundingBox();
	const viewport = tool.page.viewportSize();
	if (!box || !viewport) {
		throw new Error('The fixture frame has no box.');
	}
	const y = Math.round(box.y);
	return { x: Math.round(box.x), y, width: Math.round(box.width), height: Math.min(Math.round(box.height) + below, viewport.height - y) };
}

/**
 * A screenshot of the page and not of the frame's element, which Playwright
 * would first scroll into view: that moves the page under the pointer and
 * closes a preview.
 */
async function take(tool: ToolChipsDriver, below = 0): Promise<Buffer> {
	const clip = await clipOf(tool, below);
	return tool.page.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', style: pageBehindFrame, clip });
}

/** The port's preview in the coordinates of its screenshot, when the state shows one. */
async function previewInShot(tool: ToolChipsDriver, state: State): Promise<Box | undefined> {
	if (state.preview === undefined) {
		return undefined;
	}
	const [preview, clip] = [await tool.previewBox(state.preview), await clipOf(tool, state.below)];
	return { ...preview, x: preview.x - clip.x, y: preview.y - clip.y };
}

/**
 * Where a side's frame, controls and preview lie, and the computed styles that
 * draw each control. It goes with the images of a failed comparison, to tell a
 * change of layout from a change of paint.
 */
async function located(tool: ToolChipsDriver, state: State): Promise<unknown> {
	const controls = await tool.scope.getByRole('button').evaluateAll((buttons) => buttons.map((button) => {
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
			transform: style.transform,
		};
	}));
	return {
		frame: await tool.frame.boundingBox(),
		controls,
		preview: state.preview === undefined ? undefined : await tool.previewBox(state.preview),
	};
}

async function capture(page: Page, side: Side, theme: Theme, state: State): Promise<{ shot: Buffer; tool: ToolChipsDriver }> {
	const { options, reach, below } = state;
	const tool = await ToolChipsDriver.openAtStart(page, side, { ...options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await reach(tool);
	// The clock is stopped, so the page draws no frames of its own to wait for.
	await animationsDone(page, { frames: false });
	await dropEndedAnimations(page);
	const shot = await screenshotWithReferenceInk(tool, side, theme, state, () => take(tool, below));
	return { shot, tool };
}

for (const { name: layout, width } of layouts) {
	test.describe(`ToolChips screenshots at ${layout}`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of themes) {
			for (const [name, state] of Object.entries(states)) {
				test(`${theme} · ${layout} · ${name}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await capture(await context.newPage(), 'reference', theme, state);
					const port = await capture(await context.newPage(), 'catalog', theme, state);

					const comparison = await comparePngs(port.tool.page, reference.shot, port.shot, acceptedDifferences(theme, await previewInShot(port.tool, state)));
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
								located: { reference: await located(reference.tool, state), port: await located(port.tool, state) },
							}, null, '\t'),
							contentType: 'application/json',
						});
					}
					expect(comparison.sizes.second, 'the port frame has the reference frame\'s size').toEqual(comparison.sizes.first);
					expect(comparison.differing, `pixels that differ outside the accepted differences, by up to ${comparison.largest} per channel, within ${JSON.stringify(comparison.region)}`).toBe(0);
					if (process.env.BUI_SAVE_ACCEPTED_SCREENSHOTS && layout === '1280px') {
						const folder = new URL('./screenshots/', import.meta.url);
						mkdirSync(folder, { recursive: true });
						const file = `${theme}-${name.replaceAll(' ', '-')}`;
						writeFileSync(new URL(`${file}.reference.png`, folder), reference.shot);
						// The record shows the port's real inks, without the screenshot's override.
						writeFileSync(new URL(`${file}.port.png`, folder), await take(port.tool, state.below));
					}
				});
			}
		}
	});
}
