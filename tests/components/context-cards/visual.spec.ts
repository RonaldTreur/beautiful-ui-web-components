// Paired ContextCards screenshots. In one run of the pinned Chromium, each case
// opens the React reference and the catalog page with the same viewport, theme
// and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs (decision 0002).
//
// The port draws two kinds of text in other inks than upstream, for contrast
// (decision 0024): the size of a chunk and the text of a badge. Each text is
// first checked: its ink is the reference's, or that accepted difference. Then,
// for the screenshot only, the port's texts take the reference's inks, so every
// pixel must match.
//
// screenshots/ holds the reviewed images at 1280px, a record for review that
// is never compared. After a reviewed change, refresh them with
// BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images only when it passes.

import { writeFileSync } from 'node:fs';
import { type Browser, expect, test } from '@playwright/test';
import { ContextCardsDriver, type DrawnText, type FixtureOptions, type Side, type Theme } from '../../drivers/context-cards.ts';
import { animationsDone, dropEndedAnimations, redrawPage } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { comparePngs } from '../../support/pixels.ts';
import { demo, long } from './dataset.ts';
import { chipsWait } from './expected.ts';

interface State {
	options?: FixtureOptions;
	/** How far the page's clock runs. Default until the chips show. */
	wait?: number;
	/** Reaches the state with the same actions on both sides. */
	reach?: (cards: ContextCardsDriver) => Promise<void>;
}

const states: Record<string, State> = {
	'demo': {},
	'before the chips': { wait: chipsWait - 1 },
	'hovered chip': { reach: (cards) => cards.pointAt(demo.chunks[0].source) },
	'tones': { options: { dataset: 'tones' } },
	'long title': { reach: (cards) => cards.setChunks([long.chunks[0], ...demo.chunks]) },
	'constrained': { options: { frame: 'constrained' } },
};

/** Every accepted difference: an ink of upstream's and the ink the port uses instead. */
const acceptedInks = (theme: Theme): ReadonlyArray<[reference: string, port: string]> => [
	// The size of a chunk.
	[themeValue('--theme-bui-text-subtle', theme), themeValue('--theme-bui-text-muted', theme)],
	// The text of a badge.
	['rgb(255 255 255)', themeValue('--theme-bui-text-on-status', theme)],
];

/** Leaves the frame alone on both pages, 32px from the top on one flat color (decision 0014). */
const frameAlone = [
	'html, body { background: rgb(128 128 128) !important; }',
	'.fixture-page { align-items: flex-start !important; }',
	'.page-header, main:not(.fixture-page) > :not(.fixture-section) { display: none !important; }',
].join('\n');

/** Opens a state in a context of its own, because a context has one clock. */
async function openState(browser: Browser, side: Side, theme: Theme, width: number, { options, wait = chipsWait, reach }: State): Promise<ContextCardsDriver> {
	const context = await browser.newContext({ viewport: { width, height: 1000 }, deviceScaleFactor: 1 });
	const page = await context.newPage();
	const cards = await ContextCardsDriver.openAtStart(page, side, { ...options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await cards.advance(wait);
	await animationsDone(page, { frames: false });
	await reach?.(cards);
	await animationsDone(page, { frames: false });
	// An entrance that has ended keeps its card in a layer of its own, which Chromium draws a shade apart (decision 0014).
	await dropEndedAnimations(page);
	return cards;
}

/** Draws each text of the port in the ink at its place in `inks`. */
async function takeInks(cards: ContextCardsDriver, inks: DrawnText[]): Promise<void> {
	await cards.element.evaluate((element, colors) => {
		const walker = document.createTreeWalker(element.shadowRoot ?? element, NodeFilter.SHOW_TEXT, (node) =>
			node.textContent?.trim() && node.parentElement?.localName !== 'style' ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT);
		for (const color of colors) {
			walker.nextNode()?.parentElement?.style.setProperty('color', color);
		}
	}, inks.map(({ color }) => color));
	// Each text holds its ink alone in its element, so nothing else took it.
	expect((await cards.drawn()).map(({ text, color }) => [text, color])).toEqual(inks.map(({ text, color }) => [text, color]));
}

async function shoot(cards: ContextCardsDriver): Promise<Buffer> {
	await redrawPage(cards.page);
	return cards.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });
}

for (const width of [375, 1280]) {
	for (const theme of ['light', 'dark'] as const) {
		for (const [name, state] of Object.entries(states)) {
			test(`${theme} · ${width}px · ${name}: the port matches the reference`, async ({ browser, browserName }) => {
				test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
				const reference = await openState(browser, 'reference', theme, width, state);
				const port = await openState(browser, 'catalog', theme, width, state);
				const referenceTexts = await reference.drawn();
				const portTexts = await port.drawn();

				expect(portTexts.map(({ text }) => text)).toEqual(referenceTexts.map(({ text }) => text));
				const inks = await computeIn(port.page, acceptedInks(theme).flat().map((value) => ({ property: 'color', value })));
				const accepted = [`${inks[0]} → ${inks[1]}`, `${inks[2]} → ${inks[3]}`];
				const differing = portTexts.map(({ color }, index) => [referenceTexts[index].color, color])
					.filter(([from, to]) => from !== to).map(([from, to]) => `${from} → ${to}`);
				expect([...new Set(differing)].sort()).toEqual([...accepted].sort());

				const referenceShot = await shoot(reference);
				// The record shows the port's real inks.
				const record = await shoot(port);
				await takeInks(port, referenceTexts);
				const portShot = await shoot(port);

				const comparison = await comparePngs(port.page, referenceShot, portShot);
				if (comparison.differing > 0) {
					const info = test.info();
					await info.attach('reference.png', { body: referenceShot, contentType: 'image/png' });
					await info.attach('port.png', { body: portShot, contentType: 'image/png' });
					if (comparison.diff) {
						await info.attach('difference.png', { body: comparison.diff, contentType: 'image/png' });
					}
				}
				expect(comparison.sizes.second, 'the port frame has the reference frame\'s size').toEqual(comparison.sizes.first);
				expect(comparison.differing, `pixels that differ, by up to ${comparison.largest} per channel, within ${JSON.stringify(comparison.region)}`).toBe(0);
				if (process.env.BUI_SAVE_ACCEPTED_SCREENSHOTS && width === 1280) {
					const file = `${theme}-${name.replaceAll(' ', '-')}`;
					writeFileSync(new URL(`./screenshots/${file}.reference.png`, import.meta.url), referenceShot);
					writeFileSync(new URL(`./screenshots/${file}.port.png`, import.meta.url), record);
				}
				await reference.page.context().close();
				await port.page.context().close();
			});
		}
	}
}
