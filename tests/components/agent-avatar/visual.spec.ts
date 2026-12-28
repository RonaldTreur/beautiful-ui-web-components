// Paired AgentAvatar screenshots. In one run of the pinned Chromium, each case
// opens the React reference and the catalog page with the same viewport, theme
// and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs (decision 0002).
//
// The swirl moves with the page's clock, so each case draws the same number of
// frames on both sides. The hop is held 450ms in, at its highest.
//
// screenshots/ holds the reviewed images at 1280px, a record for review that
// is never compared. After a reviewed change, refresh them with
// BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images only when it passes.

import { writeFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { AgentAvatarDriver, type FixtureOptions, type Side, type Theme } from '../../drivers/agent-avatar.ts';
import { animationsDone, dropEndedAnimations, holdAnimationsAt, redrawPage } from '../../support/animations.ts';
import { comparePngs } from '../../support/pixels.ts';

interface State {
	options: FixtureOptions;
	reduced?: boolean;
}

/** The swirl of every name at every size is compared canvas by canvas, in AVATAR-07. */
const states: Record<string, State> = {
	'demo, idle': { options: { state: 'idle' } },
	'demo, working': { options: { state: 'working' } },
	'demo, waiting': { options: { state: 'waiting' } },
	'demo, waiting, reduced motion': { options: { state: 'waiting' }, reduced: true },
	'demo, constrained': { options: { frame: 'constrained' } },
	'names, at rest': { options: { dataset: 'names' }, reduced: true },
	'names, salt 7, at rest': { options: { dataset: 'names', salt: '7' }, reduced: true },
};

/** Leaves the frame alone on both pages, on one flat color: Chromium anti-aliases by where the frame lies (decision 0014). */
const frameAlone = [
	'html, body { background: rgb(128 128 128) !important; }',
	'.fixture-page { align-items: flex-start !important; }',
	'.page-header, main:not(.fixture-page) > :not(.fixture-section) { display: none !important; }',
].join('\n');

/**
 * Shows the marbles as they stand without a layer of their own: the hop's pose
 * as a plain transform, and each canvas as an image of its pixels. A running
 * or paused hop and a canvas each get a layer, and so does the badge over them.
 * Chromium then blends the edge of the badge's ring from a transparent layer,
 * and on CI's Linux one pixel of it came out a shade apart (decision 0035).
 */
async function flatten(face: AgentAvatarDriver): Promise<void> {
	await face.avatars.evaluateAll(async (avatars) => {
		for (const animation of avatars.flatMap((avatar) => avatar.getAnimations({ subtree: true }))) {
			animation.commitStyles();
			animation.cancel();
		}
		await Promise.all(avatars.flatMap((avatar) => [...avatar.querySelectorAll('canvas')]).map(async (canvas) => {
			const image = new Image();
			// The image looks as the canvas did, also where a rule selects the canvas by its tag.
			const shown = getComputedStyle(canvas);
			for (const property of shown) {
				image.style.setProperty(property, shown.getPropertyValue(property));
			}
			image.src = canvas.toDataURL();
			await image.decode();
			canvas.replaceWith(image);
		}));
	});
}

async function capture(page: Page, side: Side, theme: Theme, { options, reduced = false }: State): Promise<Buffer> {
	await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
	const face = await AgentAvatarDriver.openAtStart(page, side, { ...options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await face.advance(10);
	expect((await face.bitmaps()).every(({ drawn }) => drawn), `${side}: every marble is drawn`).toBe(true);
	await animationsDone(page, { frames: false });
	await dropEndedAnimations(page);
	await holdAnimationsAt(face.scope, 450);
	await flatten(face);
	await redrawPage(page);
	return face.frame.screenshot({ animations: 'allow', caret: 'hide', scale: 'css' });
}

for (const width of [375, 1280]) {
	test.describe(`AgentAvatar screenshots at ${width}px`, () => {
		// Tall enough for the ten rows of `names`, as the port draws only what is in view.
		test.use({ viewport: { width, height: 1500 }, deviceScaleFactor: 1 });

		for (const theme of ['light', 'dark'] as const) {
			for (const [name, state] of Object.entries(states)) {
				test(`${theme} · ${width}px · ${name}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await capture(await context.newPage(), 'reference', theme, state);
					const page = await context.newPage();
					const port = await capture(page, 'catalog', theme, state);
					const comparison = await comparePngs(page, reference, port);
					if (comparison.differing > 0) {
						const info = test.info();
						await info.attach('reference.png', { body: reference, contentType: 'image/png' });
						await info.attach('port.png', { body: port, contentType: 'image/png' });
						if (comparison.diff) {
							await info.attach('difference.png', { body: comparison.diff, contentType: 'image/png' });
						}
					}
					expect(comparison.sizes.second, 'the port frame has the reference frame\'s size').toEqual(comparison.sizes.first);
					expect(comparison.differing, `pixels that differ, by up to ${comparison.largest} per channel, within ${JSON.stringify(comparison.region)}`).toBe(0);
					if (process.env.BUI_SAVE_ACCEPTED_SCREENSHOTS && width === 1280) {
						const file = `${theme}-${name.replaceAll(',', '').replaceAll(' ', '-')}`;
						writeFileSync(new URL(`./screenshots/${file}.reference.png`, import.meta.url), reference);
						writeFileSync(new URL(`./screenshots/${file}.port.png`, import.meta.url), port);
					}
				});
			}
		}
	});
}
