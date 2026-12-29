// Paired AgentScreen screenshots. In one run of the pinned Chromium, each case
// opens the React reference and the catalog page with the same viewport,
// theme and state and compares the two images pixel by pixel: the fixture
// frame for the card, and the whole page for the viewer. No image is stored
// between runs (decision 0002).
//
// The port draws some texts in other inks than upstream, for contrast
// (decision 0030). `inks` lists every pair of inks that may differ, and each
// text of each case is checked against it. Then, for the screenshot only, the
// port's texts take the reference's inks, so every pixel must match.
//
// Upstream's drawn window has an address and a letter that name a third-party
// site, and the port has not. Both are made transparent on the reference
// before anything is compared or saved.
//
// The spinner and the badge's dot never stop, so they are paused halfway, where
// one is turned by 180 degrees and the other has its full size. Anywhere else
// Chromium anti-aliases them a shade apart from run to run. A clip shows
// its first frame and does not play.
//
// Any other accepted difference is in `acceptedDifferences()`, with its reason.
//
// screenshots/ holds the reviewed images at 1280px, a record for review that
// is never compared. After a reviewed change, refresh them with
// BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images only when it passes.

import { writeFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { AgentScreenDriver, type FixtureOptions, type Side, type Theme } from '../../drivers/agent-screen.ts';
import { animationsDone, dropEndedAnimations, framesDrawn, holdAnimationsAt, redrawPage } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { type Allowance, comparePngs } from '../../support/pixels.ts';

interface State {
	options?: FixtureOptions;
	/** Reaches the state with the same actions on both sides. */
	reach?: (screen: AgentScreenDriver) => Promise<void>;
	/** The pointer stays where `reach` put it. */
	keepPointer?: boolean;
	/** The viewer is open, so the whole page is compared. */
	viewer?: boolean;
	/** The pixels that differ on Linux at 1280px, by theme. */
	onLinux?: Record<Theme, Allowance>;
}

/**
 * Opens the viewer, and takes focus off its control. The port moves focus
 * there and the reference does not, so only the port would show a ring.
 */
async function openViewer(screen: AgentScreenDriver, record = false): Promise<void> {
	await screen.openViewer();
	if (record) {
		await screen.teach.click();
	}
	await (record ? screen.end : screen.collapse).blur();
}

const states: Record<string, State> = {
	'image': {},
	'clip': { options: { dataset: 'clip' } },
	'placeholder': { options: { dataset: 'none' } },
	'loading': { options: { dataset: 'loading' } },
	'long name': { options: { dataset: 'long' } },
	'constrained': { options: { frame: 'constrained' } },
	'hovered card': {
		keepPointer: true,
		reach: async (screen) => {
			const { x, y } = await screen.cardBox();
			await screen.page.mouse.move(x + 20, y + 20);
		},
	},
	'hovered button': { keepPointer: true, reach: (screen) => screen.openButton.hover() },
	'viewer': { viewer: true, reach: (screen) => openViewer(screen) },
	'viewer with a clip': { viewer: true, options: { dataset: 'clip' }, reach: (screen) => openViewer(screen) },
	'viewer with a long name': {
		viewer: true,
		onLinux: {
			// The end of the End button.
			light: { x: 1207, y: 122, width: 1, height: 2, channel: 6, pixels: 2 },
			// The panel's bottom right corner.
			dark: { x: 1252, y: 691, width: 1, height: 1, channel: 4, pixels: 1 },
		},
		options: { dataset: 'long' },
		reach: async (screen) => {
			await openViewer(screen, true);
		},
	},
	'viewer recording': {
		viewer: true,
		reach: async (screen) => {
			await openViewer(screen, true);
			await screen.advance(65_000);
		},
	},
	'viewer loading': {
		viewer: true,
		reach: async (screen) => {
			await openViewer(screen);
			await screen.setLoading(true);
		},
	},
	'viewer with the pointer': {
		viewer: true,
		keepPointer: true,
		reach: async (screen) => {
			await openViewer(screen);
			const box = await screen.media('viewer').boundingBox();
			await screen.page.mouse.move(Math.round(box?.x ?? 0) + 120, Math.round(box?.y ?? 0) + 90);
			await expect.poll(() => screen.drawnPointer('viewer')).not.toBeNull();
		},
	},
};

/** Every accepted difference: for an ink of upstream's, the inks the port may use instead. */
const inks: Record<Theme, Record<string, string[]>> = {
	light: {
		// The Open and End buttons. Under the pointer the Open button changes both its colors.
		'--theme-bui-text-on-tone': ['--theme-bui-text-on-status', '--theme-bui-accent-contrast'],
		// The time.
		'--theme-bui-status-danger': ['--theme-bui-text-default'],
	},
	dark: {
		'--theme-bui-text-on-tone': ['--theme-bui-text-on-status', '--theme-bui-accent-contrast'],
		'--theme-bui-status-danger': ['--theme-bui-text-default'],
	},
};

interface DrawnText {
	text: string;
	color: string;
}

/**
 * Every element that shows a text of its own, in the fixture and in an open
 * viewer, and its ink, in order. A button is one element, with its icon and
 * its mark. With `next`, each takes the ink at its place in that list first.
 */
async function drawnTexts(screen: AgentScreenDriver, next?: DrawnText[]): Promise<DrawnText[]> {
	return screen.page.evaluate((next) => {
		// React splits one text over two nodes, so elements are listed and not text nodes.
		const holders = new Set<HTMLElement>();
		const visit = (node: Node): void => {
			if (node instanceof Text) {
				const { parentElement } = node;
				if (node.data.trim() !== '' && parentElement && getComputedStyle(parentElement).color !== 'rgba(0, 0, 0, 0)') {
					holders.add(parentElement.closest('button') ?? parentElement);
				}
			} else if (node instanceof Element && getComputedStyle(node).display !== 'none' && !['style', 'script', 'template'].includes(node.localName)) {
				(node.shadowRoot ?? node).childNodes.forEach(visit);
			}
		};
		// The reference's viewer is a child of <body>, and the port's is in the frame.
		document.querySelectorAll('[data-testid="fixture-frame"], body > [role="dialog"]').forEach(visit);
		const elements = [...holders];
		for (const [index, { color }] of (next ?? []).entries()) {
			const element = elements[index];
			if (getComputedStyle(element).color !== color) {
				element.style.transition = 'none';
				element.style.color = color;
			}
		}
		return elements.map((element) => ({ text: element.textContent?.trim() ?? '', color: getComputedStyle(element).color }));
	}, next);
}

/** Draws every text in another ink and then in the ink `texts` gives it, so both sides are repainted alike (decision 0029). */
async function repaintTexts(screen: AgentScreenDriver, texts: DrawnText[]): Promise<void> {
	await drawnTexts(screen, texts.map(({ text }) => ({ text, color: 'rgb(1, 2, 3)' })));
	await redrawPage(screen.page);
	expect(await drawnTexts(screen, texts)).toEqual(texts);
}

/** Tailwind mixes from its own white, and Chromium then writes the same color with another sixth decimal. */
const rounded = (color: string): string => color.replace(/[\d.]+(?:e-\d+)?/g, (part) => String(Math.round(Number(part) * 1000) / 1000));

/** Checks that both sides draw the same texts, and that each ink that differs is an accepted difference. */
async function expectAcceptedInks(page: Page, theme: Theme, reference: DrawnText[], port: DrawnText[]): Promise<void> {
	const pairs = Object.entries(inks[theme]).flatMap(([from, to]) => to.map((ink) => [from, ink]));
	const computed = await computeIn(page, pairs.flat().map((ink) => ({ property: 'color', value: themeValue(ink, theme) })));
	const accepted = new Set(pairs.map((_, index) => `${computed[index * 2]} → ${computed[index * 2 + 1]}`));
	expect(port.map(({ text }) => text)).toEqual(reference.map(({ text }) => text));
	const differing = port.flatMap(({ text, color }, index) => rounded(color) === rounded(reference[index].color) ? [] : [{ text, pair: `${reference[index].color} → ${color}` }]);
	expect(differing.filter(({ pair }) => !accepted.has(pair)), 'inks that differ and are not accepted').toEqual([]);
}

/**
 * Differences accepted after review, for one case with the viewer open.
 * Decision 0030 lists the same ones. Without the viewer there are none.
 *
 * - The port's viewer is in the top layer, where Chromium rounds a translucent
 *   color a step apart from the same color in the page (decision 0014). Behind
 *   the viewer that is the backdrop and the panel's shadow.
 * - At 375px the image's height puts the panel on a fraction of a pixel, and up
 *   to 60 pixels of the curves in it are anti-aliased apart: its bottom corners,
 *   those of the screen inside them, and the ends of the buttons.
 * - On Linux, where CI runs, one state at 1280px has two pixels in the light
 *   theme and one in the dark on such a curve, which its `onLinux` names.
 */
async function acceptedDifferences(port: AgentScreenDriver, { viewer, onLinux }: State, theme: Theme, width: number): Promise<Allowance[]> {
	if (!viewer) {
		return [];
	}
	const everywhere = { x: 0, y: 0, width, height: 800, channel: 3, pixels: width * 800 };
	const { x, y, width: screenWidth, height } = await port.viewerScreenBox();
	// The panel around the screen, with the hairline around that.
	const panel = { x: Math.floor(x) - 9, y: Math.floor(y) - 45, width: Math.ceil(screenWidth) + 19, height: Math.ceil(height) + 55 };
	if (width === 375) {
		return [everywhere, { ...panel, channel: 60, pixels: 60 }];
	}
	return process.platform === 'linux' && onLinux ? [everywhere, onLinux[theme]] : [everywhere];
}

/** Leaves the frame alone on both pages, 32px from the top on one flat color, as in the other visual specs (decision 0014). */
const frameAlone = [
	'html, body { background: rgb(128 128 128) !important; }',
	'.fixture-page { align-items: flex-start !important; }',
	'.fixture-log, .page-header, main:not(.fixture-page) > :not(.fixture-section) { display: none !important; }',
].join('\n');

/** A screenshot, drawn afresh. Animations are left as they are held. */
async function shoot(screen: AgentScreenDriver, { viewer }: State): Promise<Buffer> {
	await redrawPage(screen.page);
	const options = { animations: 'allow', caret: 'hide', scale: 'css' } as const;
	return viewer ? screen.page.screenshot(options) : screen.frame.screenshot(options);
}

async function openState(page: Page, side: Side, theme: Theme, { options, reach, keepPointer }: State): Promise<AgentScreenDriver> {
	const screen = await AgentScreenDriver.openWithClock(page, side, { ...options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await reach?.(screen);
	if (!keepPointer) {
		await page.mouse.move(0, 0);
	}
	await animationsDone(page, { frames: false });
	await dropEndedAnimations(page);
	await holdAnimationsAt(page.locator('body'), 550);
	// Chromium at times goes on drawing a held animation at the moment it was paused. Held again a frame later, it is drawn where it is held.
	await framesDrawn(page);
	await holdAnimationsAt(page.locator('body'), 550);
	for (const place of ['card', 'viewer'] as const) {
		for (const video of await screen.media(place).and(page.locator('video')).all()) {
			await video.evaluate(async (element: HTMLVideoElement) => {
				// Loaded again, and not paused and sought: Chromium at times goes on showing
				// the frame it had, after it reports the first one and the end of the seek.
				element.autoplay = false;
				const drawn = new Promise((resolve) => element.requestVideoFrameCallback(resolve));
				element.load();
				await drawn;
			});
		}
	}
	// React splits the caption over two text nodes, and Chromium spaces no letters across them.
	await screen.scope.evaluate((scope) => scope.normalize());
	if (side === 'reference' && options?.dataset === 'none') {
		// The caption is the one text of the fixture that is not in the drawn window or on the button.
		await screen.scope.evaluate((scope, caption) => {
			const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				if (node.parentElement && !node.parentElement.closest('button') && node.nodeValue !== caption && node.parentElement.textContent !== caption) {
					node.parentElement.style.color = 'transparent';
				}
			}
		}, await screen.caption.textContent());
	}
	return screen;
}

for (const width of [375, 1280]) {
	test.describe(`AgentScreen screenshots at ${width}px`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of ['light', 'dark'] as const) {
			for (const [name, state] of Object.entries(states)) {
				test(`${theme} · ${width}px · ${name}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await openState(await context.newPage(), 'reference', theme, state);
					const referenceTexts = await drawnTexts(reference);
					await repaintTexts(reference, referenceTexts);
					const referenceShot = await shoot(reference, state);
					const port = await openState(await context.newPage(), 'catalog', theme, state);
					await expectAcceptedInks(port.page, theme, referenceTexts, await drawnTexts(port));
					// The record shows the port's real inks.
					const record = await shoot(port, state);
					await repaintTexts(port, referenceTexts);
					const portShot = await shoot(port, state);

					const comparison = await comparePngs(port.page, referenceShot, portShot, await acceptedDifferences(port, state, theme, width));
					if (comparison.differing > 0) {
						const info = test.info();
						await info.attach('reference.png', { body: referenceShot, contentType: 'image/png' });
						await info.attach('port.png', { body: portShot, contentType: 'image/png' });
						if (comparison.diff) {
							await info.attach('difference.png', { body: comparison.diff, contentType: 'image/png' });
						}
					}
					expect(comparison.sizes.second, 'both images have one size').toEqual(comparison.sizes.first);
					expect(comparison.differing, `pixels that differ, by up to ${comparison.largest} per channel, within ${JSON.stringify(comparison.region)}`).toBe(0);
					if (process.env.BUI_SAVE_ACCEPTED_SCREENSHOTS && width === 1280) {
						const file = `${theme}-${name.replaceAll(' ', '-')}`;
						writeFileSync(new URL(`./screenshots/${file}.reference.png`, import.meta.url), referenceShot);
						writeFileSync(new URL(`./screenshots/${file}.port.png`, import.meta.url), record);
					}
				});
			}
		}
	});
}
