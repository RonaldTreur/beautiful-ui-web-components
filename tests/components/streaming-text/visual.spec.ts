// Paired StreamingText screenshots. In one run of the pinned Chromium, each
// case opens the React reference and the catalog page with the same viewport,
// theme and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs, so a case never
// compares against another platform's rendering (decision 0002).
//
// The port draws the sources' domains in another ink than upstream, for
// contrast (decision 0010). Each side is first checked for its own ink. Then,
// for the screenshot only, the port's domains alone are drawn in the
// reference's ink, so every other pixel must still match. The override is
// removed straight after. Every other accepted difference is listed in
// `acceptedDifferences()` with its reason, and in decision 0010.
//
// screenshots/ holds the reviewed reference and port images at 1280px, a
// record for review. They are never compared. After a reviewed change,
// refresh them with BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images
// only when it passes.

import { mkdirSync, writeFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { StreamingTextDriver, type Side, type Theme } from '../../drivers/streaming-text.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { type Allowance, comparePngs } from '../../support/pixels.ts';
import { demo } from './dataset.ts';
import { demoFollowUps, demoSources, streamFinished } from './expected.ts';

const layouts: ReadonlyArray<{ name: string; width: number }> = [
	{ name: '375px', width: 375 },
	{ name: '1280px', width: 1280 },
];

const themes: readonly Theme[] = ['light', 'dark'];

/**
 * Waits until no animation or transition runs on the page or in its shadow
 * roots, then two more frames. With the clock installed and paused the page
 * draws no frames, so `frames: false` leaves those out.
 */
async function animationsDone(page: Page, { frames = true } = {}): Promise<void> {
	await page.evaluate(async (frames) => {
		for (let round = 0; round < 20; round++) {
			const roots: Array<Document | ShadowRoot> = [document];
			for (const element of document.querySelectorAll('*')) {
				if (element.shadowRoot) {
					roots.push(element.shadowRoot);
				}
			}
			const running = roots.flatMap((root) => root.getAnimations()).filter((animation) => animation.playState === 'running');
			if (running.length === 0) {
				break;
			}
			await Promise.all(running.map((animation) => animation.finished.catch(() => undefined)));
		}
		for (let frame = 0; frame < (frames ? 2 : 0); frame++) {
			await new Promise((resolve) => requestAnimationFrame(resolve));
		}
	}, frames);
}

/** Waits for the stream to finish, moves the pointer away and waits for every motion to end. */
async function finished(text: StreamingTextDriver): Promise<void> {
	await text.expectEvents([streamFinished]);
	await text.page.mouse.move(0, 0);
	await animationsDone(text.page);
}

/** The states each case reaches, with the same actions on both sides. */
const states: Record<string, { clock?: boolean; reach: (text: StreamingTextDriver) => Promise<void> }> = {
	'streaming': {
		clock: true,
		reach: async (text) => {
			await text.setContent(demo.tokens);
			await text.settleReact();
			// Past the citation, so the chip and the caret both show.
			await text.reveal(22);
			await animationsDone(text.page, { frames: false });
		},
	},
	'finished': {
		reach: finished,
	},
	'sources open': {
		reach: async (text) => {
			await finished(text);
			await text.sourcesToggle().click();
			await text.page.mouse.move(0, 0);
			await animationsDone(text.page);
		},
	},
	'hovered source': {
		reach: async (text) => {
			await finished(text);
			await text.sourcesToggle().click();
			await animationsDone(text.page);
			await text.source(demoSources[1].name).hover();
			await animationsDone(text.page);
		},
	},
	'hovered follow-up': {
		reach: async (text) => {
			await finished(text);
			await text.followUp(demoFollowUps[1]).hover();
			await animationsDone(text.page);
		},
	},
	'focused follow-up': {
		reach: async (text) => {
			await finished(text);
			// From the next follow-up: upstream's closed sources list still takes Tab after the toggle.
			await text.followUp(demoFollowUps[1]).focus();
			await text.page.keyboard.press('Shift+Tab');
			expect(await text.focusPlace()).toBe(`button ${demoFollowUps[0]}`);
			await animationsDone(text.page);
		},
	},
};

interface AcceptedDifference extends Allowance {
	reason: string;
}

/**
 * Differences accepted after review, for one case. Each allows a number of
 * pixels in one rectangle of the frame to differ by up to a channel limit.
 * Every other pixel must match exactly. Decision 0010 lists the same ones.
 */
async function acceptedDifferences(state: string, layoutWidth: number, port: StreamingTextDriver): Promise<AcceptedDifference[]> {
	if (state !== 'sources open' && state !== 'hovered source') {
		return [];
	}
	const [first, last, frame] = await Promise.all([
		port.source(demoSources[0].name).boundingBox(),
		port.source(demoSources[2].name).boundingBox(),
		port.frame.boundingBox(),
	]);
	if (!first || !last || !frame) {
		throw new Error('A source or the frame has no box.');
	}
	// The fixture frame's bottom corners: its 14px radius and 1px ring.
	const corner = (x: number): AcceptedDifference => ({
		x,
		y: Math.floor(frame.height) - 16,
		width: 16,
		height: 16,
		channel: 16,
		pixels: 24,
		reason: 'The open list makes the fixture frame 6px taller. The reference page centres its frame and moves it up 3px; the '
			+ 'catalog page does not. At 1280px Chromium then anti-aliases the frame\'s rounded bottom corners, which belong to '
			+ 'the page and not to the element, up to 14 channel units apart over about 16 pixels each.',
	});
	const corners = layoutWidth === 1280 ? [corner(0), corner(Math.floor(frame.width) - 16)] : [];
	// The column of source images: each row's 6px padding, the 16px image and its 1px ring, and a pixel for anti-aliasing.
	return [{
		x: Math.floor(first.x - frame.x) + 4,
		y: Math.floor(first.y - frame.y),
		width: 20,
		height: Math.ceil(last.y + last.height - first.y),
		channel: 2,
		pixels: 4,
		reason: 'The source images sit on a half pixel. Both sides compute the same size, radius, ring and frame-relative '
			+ 'position, but the two pages put the frame at different page offsets, so Chromium rasterises one corner pixel of '
			+ 'the last image 1 channel unit apart.',
	}, ...corners];
}

interface Ink {
	/** The port's ink for the sources' domains, as a token, and the reference's. */
	port: string;
	reference: string;
}

/** The domains' inks in a theme and state, when the sources list shows. */
function inkFor(theme: Theme, state: string): Ink | null {
	if (state !== 'sources open' && state !== 'hovered source') {
		return null;
	}
	return {
		port: themeValue('--theme-bui-text-muted', theme),
		// Upstream's text-ink-3, which the port's subtle text token copies.
		reference: themeValue('--theme-bui-text-subtle', theme),
	};
}

/** Each source's domain, inside its link in the sources list. */
function sourceDomains(text: StreamingTextDriver): Locator[] {
	return demoSources.map(({ name, domain }) => text.source(name).getByText(domain, { exact: true }));
}

async function screenshotWithReferenceInk(text: StreamingTextDriver, side: Side, ink: Ink | null, take: () => Promise<Buffer>): Promise<Buffer> {
	if (!ink) {
		return take();
	}
	const [own, reference] = await computeIn(text.page, [
		{ property: 'color', value: side === 'catalog' ? ink.port : ink.reference },
		{ property: 'color', value: ink.reference },
	]);
	for (const domain of sourceDomains(text)) {
		await expect(domain, `the ${side} draws the domain in its own ink`).toHaveCSS('color', own);
	}
	if (side === 'reference') {
		return take();
	}
	for (const domain of sourceDomains(text)) {
		await domain.evaluate((element: HTMLElement, color) => element.style.setProperty('color', color, 'important'), reference);
	}
	try {
		return await take();
	} finally {
		for (const domain of sourceDomains(text)) {
			await domain.evaluate((element: HTMLElement) => element.style.removeProperty('color'));
		}
	}
}

/**
 * The page shows through the frame's rounded corners. The reference page has
 * upstream's striped page background, which belongs to the site and not to the
 * component, so both pages paint one flat colour there during a screenshot.
 */
const pageBehindFrame = 'html, body { background: rgb(128 128 128) !important; }';

async function capture(page: Page, side: Side, theme: Theme, state: string): Promise<{ shot: Buffer; text: StreamingTextDriver }> {
	const { clock, reach } = states[state];
	if (clock) {
		await page.clock.install();
	}
	const text = await StreamingTextDriver.open(page, side, { theme });
	if (clock) {
		// Stopped at once: the state's setContent() starts the stream over.
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
	}
	await reach(text);
	await text.fontsReady();
	const take = (): Promise<Buffer> => text.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', style: pageBehindFrame });
	const shot = await screenshotWithReferenceInk(text, side, inkFor(theme, state), take);
	return { shot, text };
}

for (const { name: layout, width } of layouts) {
	test.describe(`StreamingText screenshots at ${layout}`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of themes) {
			for (const state of Object.keys(states)) {
				test(`${theme} · ${layout} · ${state}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await capture(await context.newPage(), 'reference', theme, state);
					const port = await capture(await context.newPage(), 'catalog', theme, state);

					const accepted = await acceptedDifferences(state, width, port.text);
					const comparison = await comparePngs(port.text.page, reference.shot, port.shot, accepted);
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
						const name = `${theme}-${state.replaceAll(' ', '-')}`;
						writeFileSync(new URL(`${name}.reference.png`, folder), reference.shot);
						// The record shows the port's real inks, without the screenshot's override.
						const actual = await port.text.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', style: pageBehindFrame });
						writeFileSync(new URL(`${name}.port.png`, folder), actual);
					}
				});
			}
		}
	});
}
