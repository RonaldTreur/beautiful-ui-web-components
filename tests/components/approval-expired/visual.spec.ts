// Paired ApprovalExpired screenshots. In one run of the pinned Chromium, each
// case opens the React reference and the catalog page with the same viewport,
// theme and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs, so a case never
// compares against another platform's rendering (decision 0002).
//
// The clock is stopped, so the countdown stands still, and every entrance has
// ended before a screenshot. The sending text never stops shimmering, so it is
// paused 300ms into its sweep on both sides. The catalog page's other cards
// are taken out first, so both pages hold one card (decision 0013).
//
// The port draws several texts in other inks than upstream, for contrast
// (decision 0013). Each side is first checked for its own ink. Then, for the
// screenshot only, those texts alone are drawn on the port as the reference
// draws them, so every other pixel must still match. The override is removed
// straight after. Any other accepted difference is listed in
// `acceptedDifferences()` with its reason, and in decision 0013.
//
// screenshots/ holds the reviewed reference and port images at 1280px, a
// record for review. They are never compared. After a reviewed change,
// refresh them with BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images
// only when it passes.

import { mkdirSync, writeFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { ApprovalExpiredDriver, type Side, type Theme, sides } from '../../drivers/approval-expired.ts';
import { animationsDone, dropEndedAnimations, holdAnimationsAt } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { type Allowance, comparePngs } from '../../support/pixels.ts';
import type { ApprovalExpiredStatus } from './dataset.ts';
import { countdownInk, restockExpected, timing } from './expected.ts';

const layouts: ReadonlyArray<{ name: string; width: number }> = [
	{ name: '375px', width: 375 },
	{ name: '1280px', width: 1280 },
];

const themes: readonly Theme[] = ['light', 'dark'];

interface State {
	status: ApprovalExpiredStatus;
	/** Brings the fixture there. Upstream has no way to `sending` or `declined` but a press. */
	reach: (card: ApprovalExpiredDriver) => Promise<void>;
}

const pressOnReference = (status: 'sending' | 'declined') => async (card: ApprovalExpiredDriver): Promise<void> => {
	if (card.side === 'reference') {
		await (status === 'sending' ? card.approveButton : card.declineButton).click();
	} else {
		await card.setStatus(status);
	}
};

const states: Record<string, State> = {
	'waiting': { status: 'waiting', reach: async () => {} },
	'waiting, urgent': { status: 'waiting', reach: (card) => card.advance((timing.countdown.length - 5) * 1000) },
	'sending': { status: 'sending', reach: pressOnReference('sending') },
	'expired': { status: 'expired', reach: (card) => card.setStatus('expired') },
	'timed out': { status: 'timed-out', reach: (card) => card.setStatus('timed-out') },
	'failed': { status: 'failed', reach: (card) => card.setStatus('failed') },
	'approved': { status: 'approved', reach: (card) => card.setStatus('approved') },
	'declined': { status: 'declined', reach: pressOnReference('declined') },
};

/** One thing the port draws otherwise than upstream, on a text a test can find. */
interface Ink {
	name: string;
	locate: (card: ApprovalExpiredDriver) => Locator;
	property: 'color' | 'opacity';
	/** The port's value and the reference's: a theme token's value, or a number. */
	port: string;
	reference: string;
}

/** The texts the port draws in another ink than upstream, in a theme and state. Decision 0013 has the same list. */
function inksFor(theme: Theme, state: string): Ink[] {
	const { status } = states[state];
	const token = (name: string): string => themeValue(name, theme);
	const muted = token('--theme-bui-text-muted');
	const subtle = token('--theme-bui-text-subtle');
	const color = (name: string, locate: Ink['locate'], port: string, reference: string): Ink => ({ name, locate, property: 'color', port, reference });
	if (status === 'approved' || status === 'declined') {
		return [
			color('the folded line', (card) => card.text(restockExpected.messages[status]), muted, subtle),
			color('Undo', (card) => card.undoButton, muted, subtle),
		];
	}
	const inks: Ink[] = [color('the detail', (card) => card.text(restockExpected.detail), muted, subtle)];
	const strip = status === 'waiting' || status === 'sending' ? 'why' : status;
	const [label, text] = restockExpected.strips[strip];
	inks.push({ name: 'the strip\'s text is not dimmed', locate: (card) => card.text(text), property: 'opacity', port: '1', reference: '0.9' });
	const stripInk = {
		'why': null,
		'timed-out': null,
		'expired': [token('--theme-bui-status-warning-text'), token('--theme-bui-status-warning')],
		'failed': [token('--theme-bui-text-default'), token('--theme-bui-status-danger')],
	}[strip];
	if (stripInk) {
		const [port, reference] = stripInk;
		inks.push(
			color('the strip\'s label', (card) => card.text(label), port, reference),
			color('the strip\'s dot', (card) => card.scope.getByText('·', { exact: true }).filter({ visible: true }), port, reference),
			color('the strip\'s text', (card) => card.text(text), port, reference),
		);
	}
	if (status === 'waiting') {
		const urgent = state === 'waiting, urgent';
		inks.push(
			color('the countdown\'s label', (card) => card.countdown, muted, subtle),
			// Upstream's time has its own ink, so the label's override must not reach it.
			color('the countdown\'s time', (card) => card.time, urgent ? token(countdownInk.urgent.port) : muted, urgent ? token(countdownInk.urgent.reference) : muted),
		);
	} else if (status !== 'sending') {
		inks.push(color('the "asked at" line', (card) => card.text(restockExpected.askedAt), muted, subtle));
	}
	return inks;
}

interface AcceptedDifference extends Allowance {
	reason: string;
}

/**
 * Differences accepted after review, for one case. Each allows a number of
 * pixels in one rectangle of the frame to differ by up to a channel limit.
 * Every other pixel must match exactly. Decision 0013 lists the same ones.
 */
async function acceptedDifferences(state: string, port: ApprovalExpiredDriver): Promise<AcceptedDifference[]> {
	if (state !== 'waiting') {
		return [];
	}
	const countdown = await port.countdown.boundingBox();
	const frame = await port.frame.boundingBox();
	if (!countdown || !frame) {
		throw new Error('The countdown or the frame has no box.');
	}
	// The glyph is 12px wide and 6px left of the label.
	return [{
		x: Math.floor(countdown.x - frame.x) - 20,
		y: Math.floor(countdown.y - frame.y),
		width: 20,
		height: Math.ceil(countdown.height),
		channel: 64,
		pixels: 144,
		reason: 'The clock glyph before the countdown has no text to find it by. It takes the footer\'s ink, which the port '
			+ 'darkened from upstream\'s subtle ink to the muted ink for contrast (decision 0013). In the urgent state both '
			+ 'sides draw it orange, and it matches.',
	}];
}

/**
 * The page shows through the frame's rounded corners. The reference page has
 * upstream's striped page background, which belongs to the site and not to the
 * component, so both pages paint one flat colour there during a screenshot.
 */
const pageBehindFrame = 'html, body { background: rgb(128 128 128) !important; }';

/** Animations are left as they are held: disabling them would put the shimmer back at its start. */
function take(card: ApprovalExpiredDriver): Promise<Buffer> {
	return card.frame.screenshot({ animations: 'allow', caret: 'hide', scale: 'css', style: pageBehindFrame });
}

async function resolved(page: Page, { property, port, reference }: Ink): Promise<{ port: string; reference: string }> {
	if (property === 'opacity') {
		return { port, reference };
	}
	const [own, upstream] = await computeIn(page, [{ property, value: port }, { property, value: reference }]);
	return { port: own, reference: upstream };
}

async function capture(page: Page, side: Side, theme: Theme, state: string): Promise<{ shot: Buffer; card: ApprovalExpiredDriver }> {
	const card = await ApprovalExpiredDriver.openAtStart(page, side, { theme });
	// Both pages then hold one card, and nothing on either animates but what the case holds still.
	await card.alone();
	const { status, reach } = states[state];
	await reach(card);
	await card.expectStatus(status);
	// A press leaves the pointer over the card, and focus where the button was.
	await page.mouse.move(0, 0);
	await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
	// The entrance and the card's height come to rest. The clock is stopped, so the page draws no frames of its own to wait for.
	await animationsDone(page, { frames: false });
	await dropEndedAnimations(page);
	if (status === 'sending') {
		expect(await holdAnimationsAt(card.scope, 300), 'the sending text shimmers').toBe(1);
	}

	const inks = inksFor(theme, state);
	for (const ink of inks) {
		const values = await resolved(page, ink);
		await expect(ink.locate(card), `the ${side} draws ${ink.name} its own way`).toHaveCSS(ink.property, side === 'catalog' ? values.port : values.reference);
	}
	if (side === 'reference') {
		return { shot: await take(card), card };
	}
	try {
		for (const ink of inks) {
			const { reference } = await resolved(page, ink);
			await ink.locate(card).evaluate((element: HTMLElement, [property, value]) => element.style.setProperty(property, value, 'important'), [ink.property, reference]);
		}
		// Undo and the countdown's time ease to a new colour.
		await animationsDone(page, { frames: false });
		return { shot: await take(card), card };
	} finally {
		for (const ink of inks) {
			await ink.locate(card).evaluate((element: HTMLElement, property) => element.style.removeProperty(property), ink.property);
		}
	}
}

test('the countdown is as wide on the port as on the reference, to the fraction of a pixel', async ({ context }) => {
	// A narrow card squeezes the clock glyph by an amount that follows this width, so a
	// difference too small to see here shows there as a glyph drawn another way.
	const widths: Array<Array<number | undefined>> = [];
	for (const side of sides) {
		const card = await ApprovalExpiredDriver.openAtStart(await context.newPage(), side);
		widths.push([(await card.countdown.boundingBox())?.width, (await card.time.boundingBox())?.width]);
	}
	const [reference, port] = widths;
	expect(reference).toEqual([expect.any(Number), expect.any(Number)]);
	expect(port).toEqual(reference);
});

for (const { name: layout, width } of layouts) {
	test.describe(`ApprovalExpired screenshots at ${layout}`, () => {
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
					}
					expect(comparison.sizes.second, 'the port frame has the reference frame\'s size').toEqual(comparison.sizes.first);
					expect(comparison.differing, `pixels that differ outside the accepted differences, by up to ${comparison.largest} per channel, within ${JSON.stringify(comparison.region)}`).toBe(0);
					if (process.env.BUI_SAVE_ACCEPTED_SCREENSHOTS && layout === '1280px') {
						const folder = new URL('./screenshots/', import.meta.url);
						mkdirSync(folder, { recursive: true });
						const name = `${theme}-${state.replaceAll(',', '').replaceAll(' ', '-')}`;
						writeFileSync(new URL(`${name}.reference.png`, folder), reference.shot);
						// The record shows the port's real inks, without the screenshot's override.
						writeFileSync(new URL(`${name}.port.png`, folder), await take(port.card));
					}
				});
			}
		}
	});
}
