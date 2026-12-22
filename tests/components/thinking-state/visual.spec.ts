// Paired ThinkingState screenshots. In one run of the pinned Chromium, each
// case opens the React reference and the catalog page with the same viewport,
// theme and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs, so a case never
// compares against another platform's rendering (decision 0002).
//
// The port draws the secondary text, the line below the sources and, in the
// light theme, the line counts in other inks than upstream, for contrast
// (decision 0011). Each side is first checked for its own ink. Then, for the
// screenshot only, those texts alone are drawn on the port in the reference's
// ink, so every other pixel must still match. The override is removed straight
// after. The one other accepted difference is listed in `acceptedDifferences()`
// with its reason, and in decision 0011.
//
// screenshots/ holds the reviewed reference and port images at 1280px, a
// record for review. They are never compared. After a reviewed change,
// refresh them with BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images
// only when it passes.

import { mkdirSync, writeFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { type FixtureOptions, type Side, type Theme, ThinkingStateDriver } from '../../drivers/thinking-state.ts';
import { animationsDone, dropEndedAnimations } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { type Allowance, comparePngs } from '../../support/pixels.ts';
import { timelines, times } from './expected.ts';

const layouts: ReadonlyArray<{ name: string; width: number }> = [
	{ name: '375px', width: 375 },
	{ name: '1280px', width: 1280 },
];

const themes: readonly Theme[] = ['light', 'dark'];

interface State {
	options: FixtureOptions;
	/** Reaches the state from the start of the timeline, with the same actions on both sides. */
	reach: (thinking: ThinkingStateDriver) => Promise<void>;
}

/** Each variant at four moments of upstream's timeline. Before 800ms the two sides differ on purpose (decision 0011). */
const timelineStates = Object.fromEntries(timelines.flatMap(({ dataset }): Array<[string, State]> => [
	[`${dataset}, open without rows`, { options: { dataset }, reach: (thinking) => thinking.advance(times.opens) }],
	[`${dataset}, two rows`, { options: { dataset }, reach: (thinking) => thinking.advance(times.firstRows) }],
	[`${dataset}, settled`, { options: { dataset }, reach: (thinking) => thinking.advance(times.settles) }],
	[`${dataset}, closed`, { options: { dataset }, reach: (thinking) => thinking.advance(times.closes) }],
]));

/**
 * Runs the timeline to `ms` and waits for the motion that starts there. A
 * pointer action comes after it, so it lands on the row where it comes to rest.
 */
async function restAt(thinking: ThinkingStateDriver, ms: number): Promise<void> {
	await thinking.advance(ms);
	await animationsDone(thinking.page, { frames: false });
}

const states: Record<string, State> = {
	...timelineStates,
	'closed while working': {
		options: { dataset: 'steps' },
		reach: async (thinking) => {
			await restAt(thinking, times.firstRows);
			await thinking.header.click();
		},
	},
	'custom icon': {
		options: { dataset: 'steps', icon: 'custom' },
		reach: (thinking) => thinking.advance(times.firstRows),
	},
	'pressed tool row': {
		options: { dataset: 'coding' },
		reach: async (thinking) => {
			await restAt(thinking, times.settles);
			await thinking.tool('Edit').click();
		},
	},
	'hovered tool row': {
		options: { dataset: 'coding' },
		reach: async (thinking) => {
			await restAt(thinking, times.settles);
			await thinking.tool('Run').hover();
		},
	},
	'hovered source': {
		options: { dataset: 'search' },
		reach: async (thinking) => {
			await restAt(thinking, times.settles);
			await thinking.source('WebstaurantStore').hover();
		},
	},
	'hovered header': {
		options: { dataset: 'steps' },
		reach: async (thinking) => {
			await restAt(thinking, times.settles);
			await thinking.header.hover();
		},
	},
	'focused header': {
		options: { dataset: 'coding' },
		reach: async (thinking) => {
			await restAt(thinking, times.settles);
			// By keyboard, from the first row, so the focus ring shows.
			await thinking.tool('Read').focus();
			await thinking.page.keyboard.press('Shift+Tab');
			expect(await thinking.focusPlace()).toBe('button Ran 3 tools');
		},
	},
};

interface AcceptedDifference extends Allowance {
	reason: string;
}

/**
 * Differences accepted after review, for one case. Each allows a number of
 * pixels in one rectangle of the frame to differ by up to a channel limit.
 * Every other pixel must match exactly. Decision 0011 lists the same one.
 */
async function acceptedDifferences(layoutWidth: number, port: ThinkingStateDriver): Promise<AcceptedDifference[]> {
	if (port.dataset.variant !== 'search' || layoutWidth !== 375) {
		return [];
	}
	// The sources that have arrived in this state.
	const shown = await port.scope.getByRole('link').all();
	const boxes = (await Promise.all(shown.map((source) => source.boundingBox()))).filter((box) => box !== null);
	const frame = await port.frame.boundingBox();
	if (boxes.length === 0 || !frame) {
		return [];
	}
	const [first, last] = [boxes[0], boxes[boxes.length - 1]];
	// The column of source dots: each row's 6px padding, the 14px dot, and a pixel on each side for anti-aliasing.
	return [{
		x: Math.floor(first.x - frame.x) + 5,
		y: Math.floor(first.y - frame.y),
		width: 16,
		height: Math.ceil(last.y + last.height - first.y),
		channel: 40,
		pixels: 32,
		reason: 'The source dots sit on a fraction of a pixel. Both sides compute the same box for each dot and its glyph, at the '
			+ 'same place in the frame, but at 375px Chromium anti-aliases the edge and the glyph of the second dot up to 36 '
			+ 'channel units apart over at most 29 pixels.',
	}];
}

interface Ink {
	/** The text drawn in another ink, and each side's ink as a theme token. */
	text: string;
	port: string;
	reference: string;
}

/**
 * The texts the port draws in another ink than upstream, for a dataset.
 * Upstream's text-ink-3, text-green and text-red are the port's subtle,
 * success and danger tokens.
 */
function inksFor(thinking: ThinkingStateDriver): Ink[] {
	const { rows, labels } = thinking.dataset;
	const subtle = { port: '--theme-bui-text-muted', reference: '--theme-bui-text-subtle' };
	return [
		...rows.flatMap((row) => row.secondary ? [{ text: row.secondary, ...subtle }] : []),
		...(labels.more ? [{ text: labels.more, ...subtle }] : []),
		...rows.flatMap((row) => row.add === undefined ? [] : [{ text: `+${row.add}`, port: '--theme-bui-status-success-text', reference: '--theme-bui-status-success' }]),
		...rows.flatMap((row) => row.del === undefined ? [] : [{ text: `−${row.del}`, port: '--theme-bui-status-danger-text', reference: '--theme-bui-status-danger' }]),
	];
}

async function screenshotWithReferenceInk(thinking: ThinkingStateDriver, side: Side, theme: Theme, take: () => Promise<Buffer>): Promise<Buffer> {
	const overridden: Locator[] = [];
	try {
		for (const ink of inksFor(thinking)) {
			const text = thinking.scope.getByText(ink.text, { exact: true });
			if (await text.count() === 0) {
				// The row has yet to arrive in this state.
				continue;
			}
			const [own, reference] = await computeIn(thinking.page, [
				{ property: 'color', value: themeValue(side === 'catalog' ? ink.port : ink.reference, theme) },
				{ property: 'color', value: themeValue(ink.reference, theme) },
			]);
			await expect(text, `the ${side} draws "${ink.text}" in its own ink`).toHaveCSS('color', own);
			if (side === 'catalog') {
				await text.evaluate((element: HTMLElement, color) => element.style.setProperty('color', color, 'important'), reference);
				overridden.push(text);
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
 * upstream's striped page background, which belongs to the site and not to the
 * component, so both pages paint one flat colour there during a screenshot.
 */
const pageBehindFrame = 'html, body { background: rgb(128 128 128) !important; }';

function take(thinking: ThinkingStateDriver): Promise<Buffer> {
	return thinking.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', style: pageBehindFrame });
}

async function capture(page: Page, side: Side, theme: Theme, state: string): Promise<{ shot: Buffer; thinking: ThinkingStateDriver }> {
	const { options, reach } = states[state];
	const thinking = await ThinkingStateDriver.openAtStart(page, side, { ...options, theme });
	await page.mouse.move(0, 0);
	await reach(thinking);
	// The clock is stopped, so the page draws no frames of its own to wait for.
	await animationsDone(page, { frames: false });
	await dropEndedAnimations(page);
	const shot = await screenshotWithReferenceInk(thinking, side, theme, () => take(thinking));
	return { shot, thinking };
}

for (const { name: layout, width } of layouts) {
	test.describe(`ThinkingState screenshots at ${layout}`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of themes) {
			for (const state of Object.keys(states)) {
				test(`${theme} · ${layout} · ${state}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await capture(await context.newPage(), 'reference', theme, state);
					const port = await capture(await context.newPage(), 'catalog', theme, state);

					const accepted = await acceptedDifferences(width, port.thinking);
					const comparison = await comparePngs(port.thinking.page, reference.shot, port.shot, accepted);
					if (comparison.differing > 0) {
						const info = test.info();
						await info.attach('reference.png', { body: reference.shot, contentType: 'image/png' });
						await info.attach('port.png', { body: port.shot, contentType: 'image/png' });
						if (comparison.diff) {
							await info.attach('difference.png', { body: comparison.diff, contentType: 'image/png' });
						}
						await info.attach('comparison.json', {
							body: JSON.stringify({ sizes: comparison.sizes, region: comparison.region, largest: comparison.largest }, null, '\t'),
							contentType: 'application/json',
						});
					}
					expect(comparison.sizes.second, 'the port frame has the reference frame\'s size').toEqual(comparison.sizes.first);
					expect(comparison.differing, `pixels that differ outside the accepted differences, by up to ${comparison.largest} per channel, within ${JSON.stringify(comparison.region)}`).toBe(0);
					if (process.env.BUI_SAVE_ACCEPTED_SCREENSHOTS && layout === '1280px') {
						const folder = new URL('./screenshots/', import.meta.url);
						mkdirSync(folder, { recursive: true });
						const name = `${theme}-${state.replaceAll(',', '').replaceAll(' ', '-')}`;
						writeFileSync(new URL(`${name}.reference.png`, folder), reference.shot);
						// The record shows the port's real inks, without the screenshot's override.
						writeFileSync(new URL(`${name}.port.png`, folder), await take(port.thinking));
					}
				});
			}
		}
	});
}
