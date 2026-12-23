// Paired LoadingState screenshots. In one run of the pinned Chromium, each
// case opens the React reference and the catalog page with the same viewport,
// theme and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs, so a case never
// compares against another platform's rendering (decision 0002).
//
// The loader never stops moving, so a case holds it still first. Either every
// animation is paused 300ms after it began, which shows the grid mid-wave and
// the label mid-shimmer, or the page asks for reduced motion, where the grid
// rests. The clock is stopped, so the time reads 0.0s, and the video is paused
// on one frame.
//
// The port draws the elapsed time in another ink than upstream, for contrast
// (decision 0012). Each side is first checked for its own ink. Then, for the
// screenshot only, the time alone is drawn on the port in the reference's ink,
// so every other pixel must still match. The override is removed straight after.
// The one other accepted difference is listed in `acceptedDifferences()` with
// its reason, and in decision 0012.
//
// screenshots/ holds the reviewed reference and port images at 1280px, a
// record for review. They are never compared. After a reviewed change,
// refresh them with BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images
// only when it passes.

import { mkdirSync, writeFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { type FixtureOptions, LoadingStateDriver, type Side, type Theme } from '../../drivers/loading-state.ts';
import { animationsDone, dropEndedAnimations, holdAnimationsAt, runningMotion } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { type Allowance, comparePngs, samplePixels } from '../../support/pixels.ts';
import { sampleTime, videoUnavailable } from './expected.ts';

const layouts: ReadonlyArray<{ name: string; width: number }> = [
	{ name: '375px', width: 375 },
	{ name: '1280px', width: 1280 },
];

const themes: readonly Theme[] = ['light', 'dark'];

interface State {
	options: FixtureOptions;
	/** Reduced motion, where the grid rests. Otherwise every animation is held 300ms in. */
	reduced?: boolean;
}

const states: Record<string, State> = {
	'drive, 300ms in': { options: { dataset: 'drive' } },
	'dots, 300ms in': { options: { dataset: 'dots' } },
	'orbit, 300ms in': { options: { dataset: 'orbit' } },
	'drive, at rest with reduced motion': { options: { dataset: 'drive' }, reduced: true },
	'dots, at rest with reduced motion': { options: { dataset: 'dots' }, reduced: true },
	'orbit, at rest with reduced motion': { options: { dataset: 'orbit' }, reduced: true },
	'surfer, with a clip': { options: { dataset: 'surfer', video: 'clip' } },
	'surfer, video failed': { options: { dataset: 'surfer', video: 'missing' } },
};

interface AcceptedDifference extends Allowance {
	reason: string;
}

/**
 * Differences accepted after review, for one case. Each allows a number of
 * pixels in one rectangle of the frame to differ by up to a channel limit.
 * Every other pixel must match exactly. Decision 0012 lists the same one.
 */
async function acceptedDifferences(state: string, port: LoadingStateDriver): Promise<AcceptedDifference[]> {
	if (!states[state].reduced) {
		return [];
	}
	const grid = await port.gridBox();
	const frame = await port.frame.boundingBox();
	if (!grid || !frame) {
		return [];
	}
	return [{
		x: Math.floor(grid.x - frame.x),
		y: Math.floor(grid.y - frame.y),
		width: Math.ceil(grid.width) + 1,
		height: Math.ceil(grid.height) + 1,
		channel: 1,
		// Nine cells of 4 by 4 pixels.
		pixels: 144,
		reason: 'With reduced motion upstream\'s cells each wait for their turn before they rest, and the port\'s rest at once '
			+ '(decision 0012). Chromium draws a resting cell whose animation waited one channel unit apart from one that '
			+ 'never waited: with its cells\' animations taken away, the reference draws the port\'s pixels.',
	}];
}

/** The port's ink for the elapsed time, and upstream's text-ink-3. */
const timeInk = { port: '--theme-bui-text-muted', reference: '--theme-bui-text-subtle' };

/**
 * The page shows through the frame's rounded corners. The reference page has
 * upstream's striped page background, which belongs to the site and not to the
 * component, so both pages paint one flat colour there during a screenshot.
 */
const pageBehindFrame = 'html, body { background: rgb(128 128 128) !important; }';

/** Animations are left as they are held: disabling them would put each back at its start. */
function take(loading: LoadingStateDriver): Promise<Buffer> {
	return loading.frame.screenshot({ animations: 'allow', caret: 'hide', scale: 'css', style: pageBehindFrame });
}

/**
 * Pauses the video on its first frame, so both sides show the same picture.
 * `seeked` fires before the frame that was sought is drawn, and on a busy
 * machine Chromium can leave the frame the video was paused on in the picture
 * until the video is given another frame to draw. So the video is sent to its
 * start until a picture of it shows the first frame: the one frame with the
 * clip's white block at the left edge (make-clip.ts), where every other frame
 * shows the first colour bar, a grey of 192.
 */
async function holdVideo(loading: LoadingStateDriver): Promise<void> {
	await expect(loading.video).toBeVisible();
	await loading.video.evaluate(async (video: HTMLVideoElement) => {
		if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
			await new Promise((resolve) => video.addEventListener('loadeddata', resolve, { once: true }));
		}
		video.pause();
	});
	await expect.poll(async () => {
		await loading.video.evaluate((video: HTMLVideoElement) => new Promise((resolve) => {
			video.addEventListener('seeked', resolve, { once: true });
			video.currentTime = 0;
		}));
		const box = await loading.video.boundingBox();
		const shot = await loading.video.screenshot({ animations: 'allow', scale: 'css' });
		const [[red, green, blue]] = await samplePixels(loading.page, shot, [[4, Math.round((box?.height ?? 0) / 2)]]);
		return Math.min(red, green, blue);
	}, 'the video draws its first frame, with the white block at its left edge').toBeGreaterThan(230);
}

interface Capture {
	shot: Buffer;
	loading: LoadingStateDriver;
	/** Where the loader's parts were and how they were drawn when the shot was taken, for a failure report. */
	drawn: Awaited<ReturnType<LoadingStateDriver['drawn']>>;
}

async function capture(page: Page, side: Side, theme: Theme, state: string): Promise<Capture> {
	const { options, reduced = false } = states[state];
	await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
	const loading = await LoadingStateDriver.openAtStart(page, side, { ...options, theme });
	await page.mouse.move(0, 0);
	await expect(loading.time).toHaveText('0.0s');
	if (options.video === 'clip') {
		await holdVideo(loading);
	} else if (options.video === 'missing') {
		await expect(loading.status.getByText(videoUnavailable)).toBeVisible();
	}
	// The card's entrance ends. The clock is stopped, so the page draws no frames of its own to wait for.
	await animationsDone(page, { frames: false });
	await dropEndedAnimations(page);
	if (reduced) {
		// Upstream's cells each wait for their turn before they rest.
		await expect.poll(() => runningMotion(loading.scope)).toEqual([]);
	} else {
		expect(await holdAnimationsAt(loading.scope, sampleTime)).toBeGreaterThan(0);
	}

	const [own, reference] = await computeIn(page, [
		{ property: 'color', value: themeValue(side === 'catalog' ? timeInk.port : timeInk.reference, theme) },
		{ property: 'color', value: themeValue(timeInk.reference, theme) },
	]);
	await expect(loading.time, `the ${side} draws the elapsed time in its own ink`).toHaveCSS('color', own);
	if (side !== 'catalog') {
		return { shot: await take(loading), loading, drawn: await loading.drawn(videoUnavailable) };
	}
	try {
		await loading.time.evaluate((element: HTMLElement, color) => element.style.setProperty('color', color, 'important'), reference);
		return { shot: await take(loading), loading, drawn: await loading.drawn(videoUnavailable) };
	} finally {
		await loading.time.evaluate((element: HTMLElement) => element.style.removeProperty('color'));
	}
}

for (const { name: layout, width } of layouts) {
	test.describe(`LoadingState screenshots at ${layout}`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of themes) {
			for (const state of Object.keys(states)) {
				test(`${theme} · ${layout} · ${state}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await capture(await context.newPage(), 'reference', theme, state);
					const port = await capture(await context.newPage(), 'catalog', theme, state);

					const accepted = await acceptedDifferences(state, port.loading);
					const comparison = await comparePngs(port.loading.page, reference.shot, port.shot, accepted);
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
								// The geometry and computed styles of each part, on each side.
								elements: { reference: reference.drawn, port: port.drawn },
							}, null, '\t'),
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
						// The record shows the port's real ink, without the screenshot's override.
						writeFileSync(new URL(`${name}.port.png`, folder), await take(port.loading));
					}
				});
			}
		}
	});
}
