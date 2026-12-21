// Paired ApprovalCard screenshots. In one run of the pinned Chromium, each case
// opens the React reference and the catalog page with the same viewport,
// theme and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs, so a case never
// compares against another platform's rendering (decision 0002).
//
// The port draws two texts in other inks than upstream, for contrast
// (decision 0007): Continue and Send in the dark theme, and the sent message
// in the light theme. Each side is first checked for its own ink. Then, for
// the screenshot only, the port's located text alone is drawn in the
// reference's ink, so every other pixel must still match. The override is
// removed straight after. Every other accepted difference is listed in
// `acceptedDifferences()` with its reason, and in decision 0007.
//
// screenshots/ holds the reviewed reference and port images at 1280px, a
// record for review. They are never compared. After a reviewed change,
// refresh them with BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images
// only when it passes.

import { mkdirSync, writeFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { ApprovalCardDriver, type Side, type Theme } from '../../drivers/approval-card.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { type Allowance, comparePngs } from '../../support/pixels.ts';
import { threeQuestionsExpected } from './expected.ts';

const [, q2, q3] = threeQuestionsExpected.questions;

const layouts: ReadonlyArray<{ name: string; width: number }> = [
	{ name: '375px', width: 375 },
	{ name: '1280px', width: 1280 },
];

const themes: readonly Theme[] = ['light', 'dark'];

/**
 * Waits until no animation or transition runs on the page or in its shadow
 * roots, then two more frames: the slide, the counter's roll, the card's
 * entrance and the highlight's glide have ended on either side. The counter's
 * frames and timer are not animations, so a fixed wait covers them first.
 */
async function animationsDone(page: Page): Promise<void> {
	await page.waitForTimeout(450);
	await page.evaluate(async () => {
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
			// A canceled animation, such as a roll column the counter removes, counts as done.
			await Promise.all(running.map((animation) => animation.finished.catch(() => undefined)));
		}
		for (let frame = 0; frame < 2; frame++) {
			await new Promise((resolve) => requestAnimationFrame(resolve));
		}
	});
}

/** Moves the pointer away and waits for every motion to end, so neither side is caught mid-way. */
async function settle(card: ApprovalCardDriver): Promise<void> {
	await card.page.mouse.move(0, 0);
	await animationsDone(card.page);
}

/** The states each case reaches, with the same actions on both sides. */
const states: Record<string, (card: ApprovalCardDriver) => Promise<void>> = {
	'initial': async (card) => {
		await settle(card);
	},
	'checkboxes selected': async (card) => {
		await card.choose('Five (full case)');
		await card.expectQuestion(q2);
		await card.choose('Chocolate chips');
		await card.choose('Sprinkles');
		await settle(card);
	},
	'typed answer': async (card) => {
		await card.nextButton.click();
		await card.nextButton.click();
		await card.expectQuestion(q3);
		await settle(card);
		// Focused without scrolling, then typed, on both sides. fill() and click()
		// scroll the field into view, which scrolls upstream's overflow-hidden
		// viewport and moves its question (decision 0007).
		await card.customField.evaluate((field: HTMLElement) => field.focus({ preventScroll: true }));
		await card.page.keyboard.type('Farmers markets');
		await expect(card.customField).toHaveValue('Farmers markets');
		await settle(card);
	},
	'sent': async (card) => {
		await card.nextButton.click();
		await card.nextButton.click();
		await card.choose('Food trucks');
		await expect(card.sentMessage).toBeVisible();
		await settle(card);
	},
	'hovered option': async (card) => {
		await settle(card);
		await card.option('Five (full case)').hover();
		await animationsDone(card.page);
	},
	'focused option': async (card) => {
		await settle(card);
		await card.customField.focus();
		await card.page.keyboard.press('Shift+Tab');
		expect(await card.focusPlace()).toBe('button Just one hero');
		await animationsDone(card.page);
	},
};

interface AcceptedDifference extends Allowance {
	reason: string;
}

/**
 * Differences accepted after review, for one case. Each allows a number of
 * pixels in one rectangle of the frame to differ by up to a channel limit.
 * Every other pixel must match exactly. Decision 0007 lists the same ones.
 */
async function acceptedDifferences(state: string, port: ApprovalCardDriver): Promise<AcceptedDifference[]> {
	if (state === 'typed answer') {
		const [field, frame] = await Promise.all([port.customField.boundingBox(), port.frame.boundingBox()]);
		if (!field || !frame) {
			throw new Error('The field or the frame has no box.');
		}
		// The field's row: the field plus the row's padding, and a pixel for anti-aliasing.
		return [{
			x: Math.floor(field.x - frame.x) - 12,
			y: Math.floor(field.y - frame.y) - 6,
			width: Math.ceil(field.width) + 22,
			height: Math.ceil(field.height) + 12,
			channel: 4,
			pixels: 80,
			reason: 'While its field has keyboard focus, the port paints the row in the highlight\'s colour, so focus stays visible '
				+ 'when the pointer leaves the menu. Over the highlight, which has the same colour and corners, the rounded edges blend '
				+ 'a little differently: about 47 pixels by up to 3 channel units.',
		}];
	}
	if (state !== 'focused option') {
		return [];
	}
	const [ring, frame] = await Promise.all([port.option('Just one hero').boundingBox(), port.frame.boundingBox()]);
	if (!ring || !frame) {
		throw new Error('The focused option or the frame has no box.');
	}
	// The ring is drawn 2px outside the row and 2px wide.
	return [{
		x: Math.floor(ring.x - frame.x) - 4,
		y: Math.floor(ring.y - frame.y) - 4,
		width: Math.ceil(ring.width) + 8,
		height: Math.ceil(ring.height) + 8,
		channel: 80,
		pixels: 8,
		reason: 'Under a full parallel run, Chromium once anti-aliased the four top corner pixels of the focus ring differently, '
			+ 'by up to 68 channel units, while every other pixel of the ring matched. It passed 60 of 60 runs alone. '
			+ 'Both sides set the same ring, radius and offset, so this is rasterisation, not geometry.',
	}];
}

interface Ink {
	locate: (card: ApprovalCardDriver) => Locator;
	/** The port's ink, as a token, and the reference's. */
	port: string;
	reference: string;
}

/** The texts the port draws in another ink than upstream, in a theme and state. */
function inksFor(theme: Theme, state: string): Ink[] {
	const inks: Ink[] = [];
	if (theme === 'dark' && state !== 'sent') {
		inks.push({
			locate: (card) => card.scope.getByRole('button', { name: /^(Continue|Send)$/ }),
			port: themeValue('--theme-bui-accent-contrast', theme),
			// Upstream's text-white. The reference page has no BUI tokens to resolve.
			reference: 'rgb(255 255 255)',
		});
	}
	if (theme === 'light' && state === 'sent') {
		inks.push({
			locate: (card) => card.sentMessage,
			port: themeValue('--theme-bui-status-success-text', theme),
			reference: themeValue('--theme-bui-status-success', theme),
		});
	}
	return inks;
}

async function screenshotWithReferenceInks(card: ApprovalCardDriver, side: Side, inks: Ink[], take: () => Promise<Buffer>): Promise<Buffer> {
	for (const ink of inks) {
		const [own] = await computeIn(card.page, [{ property: 'color', value: side === 'catalog' ? ink.port : ink.reference }]);
		await expect(ink.locate(card), `the ${side} draws this text in its own ink`).toHaveCSS('color', own);
	}
	if (side === 'reference') {
		return take();
	}
	for (const ink of inks) {
		const [reference] = await computeIn(card.page, [{ property: 'color', value: ink.reference }]);
		await ink.locate(card).evaluate((element: HTMLElement, color) => element.style.setProperty('color', color, 'important'), reference);
	}
	try {
		return await take();
	} finally {
		for (const ink of inks) {
			await ink.locate(card).evaluate((element: HTMLElement) => element.style.removeProperty('color'));
		}
	}
}

/**
 * The page shows through the frame's rounded corners. The reference page has
 * upstream's striped page background, which belongs to the site and not to the
 * component, so both pages paint one flat colour there during a screenshot.
 */
const pageBehindFrame = 'html, body { background: rgb(128 128 128) !important; }';

async function capture(page: Page, side: Side, theme: Theme, state: string): Promise<{ shot: Buffer; card: ApprovalCardDriver }> {
	const card = await ApprovalCardDriver.open(page, side, { theme });
	await states[state](card);
	await card.fontsReady();
	const take = (): Promise<Buffer> => card.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', style: pageBehindFrame });
	const shot = await screenshotWithReferenceInks(card, side, inksFor(theme, state), take);
	return { shot, card };
}

for (const { name: layout, width } of layouts) {
	test.describe(`ApprovalCard screenshots at ${layout}`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of themes) {
			for (const state of Object.keys(states)) {
				test(`${theme} · ${layout} · ${state}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await capture(await context.newPage(), 'reference', theme, state);
					const port = await capture(await context.newPage(), 'catalog', theme, state);

					const accepted = await acceptedDifferences(state, port.card);
					const comparison = await comparePngs(port.card.page, reference.shot, port.shot, accepted);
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
						const actual = await port.card.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', style: pageBehindFrame });
						writeFileSync(new URL(`${name}.port.png`, folder), actual);
					}
				});
			}
		}
	});
}
