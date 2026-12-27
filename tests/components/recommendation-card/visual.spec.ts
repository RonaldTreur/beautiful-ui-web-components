// Paired RecommendationCard screenshots. In one run of the pinned Chromium,
// each case opens the React reference and the catalog page with the same
// viewport, theme and state, screenshots the fixture frame on both, and
// compares the two images pixel by pixel. No image is stored between runs
// (decision 0002).
//
// The port draws some texts in other inks than upstream, for contrast
// (decision 0025). `inks` lists every pair of inks that may differ, and each
// text of each case is checked against it. Then, for the screenshot only, the
// port's texts take the reference's inks, so every pixel must match.
//
// screenshots/ holds the reviewed images at 1280px, a record for review that
// is never compared. After a reviewed change, refresh them with
// BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images only when it passes.

import { writeFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { type FixtureOptions, RecommendationCardDriver, type Side, type Theme } from '../../drivers/recommendation-card.ts';
import { animationsDone, dropEndedAnimations, redrawPage } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { comparePngs } from '../../support/pixels.ts';
import { recommendationCardDatasets } from './dataset.ts';
import { acceptedLabel } from './expected.ts';

interface State {
	options?: FixtureOptions;
	/** Reaches the state with the same actions on both sides. */
	reach?: (card: RecommendationCardDriver) => Promise<void>;
	/** The pointer stays where `reach` put it. */
	keepPointer?: boolean;
}

const open = async (card: RecommendationCardDriver): Promise<void> => {
	await card.alternatives.click();
	await animationsDone(card.page);
};

/** Opens the drawer and picks the alternative with this text. */
const pick = (short: string) => async (card: RecommendationCardDriver): Promise<void> => {
	await open(card);
	await card.entry(short).click();
};

const accept = async (card: RecommendationCardDriver): Promise<void> => {
	await card.primary.click();
	await expect(card.primary).toHaveText(acceptedLabel);
};

const states: Record<string, State> = {
	'closed': {},
	'open': { reach: open },
	'picked': { reach: pick('Switch to Vanilla Madagascar') },
	'picked without a signal': { reach: pick('Full restock') },
	'accepted': { reach: accept },
	'hovered entry': {
		keepPointer: true,
		reach: async (card) => {
			await open(card);
			await card.entry('Full restock').hover();
		},
	},
	'hovered alternatives': { keepPointer: true, reach: (card) => card.alternatives.hover() },
	'hovered alternatives of an open drawer': { keepPointer: true, reach: open },
	'hovered accent button': { keepPointer: true, reach: (card) => card.primary.hover() },
	'hovered primary button': {
		keepPointer: true,
		reach: async (card) => {
			await pick('Switch to Vanilla Madagascar')(card);
			await animationsDone(card.page);
			await card.primary.hover();
		},
	},
	'hovered accepted button': { keepPointer: true, reach: accept },
	'focused entry': {
		reach: async (card) => {
			await open(card);
			await card.alternatives.focus();
			await card.page.keyboard.press('Shift+Tab');
		},
	},
	'every part': { options: { dataset: 'parts' }, reach: open },
	'long': { options: { dataset: 'long' }, reach: open },
	'constrained': { options: { frame: 'constrained' }, reach: open },
};

/** Every accepted difference: for an ink of upstream's, the inks the port may use instead. */
const inks: Record<Theme, Record<string, string[]>> = {
	light: {
		// The line above the entries, and their labels.
		'--theme-bui-text-subtle': ['--theme-bui-text-muted'],
		// The pills.
		'--theme-bui-status-success': ['--theme-bui-text-default'],
		'--theme-bui-status-warning': ['--theme-bui-text-default'],
		'--theme-bui-status-danger': ['--theme-bui-text-default'],
		'--theme-bui-accent-text': ['--theme-bui-text-default'],
		// The monogram, and the accent and accepted buttons.
		'--theme-bui-text-on-tone': ['--theme-bui-text-on-status'],
	},
	dark: {
		'--theme-bui-text-subtle': ['--theme-bui-text-muted'],
		'--theme-bui-status-danger': ['--theme-bui-text-default'],
		// The last is the accent button under the pointer.
		'--theme-bui-text-on-tone': ['--theme-bui-text-on-status', '--theme-bui-accent-contrast'],
	},
};

interface DrawnText {
	text: string;
	color: string;
}

/**
 * Every text the frame draws and its ink, in order. With `next`, each text
 * takes the ink at its place in that list first.
 */
async function drawnTexts(card: RecommendationCardDriver, next?: DrawnText[]): Promise<DrawnText[]> {
	return card.frame.evaluate((frame, next) => {
		const texts: Text[] = [];
		const visit = (node: Node): void => {
			if (node instanceof Text) {
				if (node.data.trim() !== '') {
					texts.push(node);
				}
			} else if (node instanceof Element && getComputedStyle(node).display !== 'none' && node.localName !== 'style') {
				(node.shadowRoot ?? node).childNodes.forEach(visit);
			}
		};
		visit(frame);
		for (const [index, { color }] of (next ?? []).entries()) {
			const { parentElement } = texts[index];
			// Each text whose ink differs is alone in its element.
			if (parentElement && getComputedStyle(parentElement).color !== color) {
				parentElement.style.transition = 'none';
				parentElement.style.color = color;
			}
		}
		return texts.map((text) => ({
			text: text.data,
			color: text.parentElement ? getComputedStyle(text.parentElement).color : '',
		}));
	}, next);
}

/** Checks that both sides draw the same texts, and that each ink that differs is an accepted difference. */
async function expectAcceptedInks(page: Page, theme: Theme, reference: DrawnText[], port: DrawnText[]): Promise<void> {
	const pairs = Object.entries(inks[theme]).flatMap(([from, to]) => to.map((ink) => [from, ink]));
	const computed = await computeIn(page, pairs.flat().map((ink) => ({ property: 'color', value: themeValue(ink, theme) })));
	const accepted = new Set(pairs.map((_, index) => `${computed[index * 2]} → ${computed[index * 2 + 1]}`));
	expect(port.map(({ text }) => text)).toEqual(reference.map(({ text }) => text));
	const differing = port.flatMap(({ text, color }, index) => color === reference[index].color ? [] : [{ text, pair: `${reference[index].color} → ${color}` }]);
	expect(differing.filter(({ pair }) => !accepted.has(pair)), 'inks that differ and are not accepted').toEqual([]);
}

/**
 * Leaves the frame alone on both pages, 32px from the top on one flat color.
 * The pages differ around it, and Chromium anti-aliases by where the frame
 * lies on the page (decision 0014).
 */
const frameAlone = [
	'html, body { background: rgb(128 128 128) !important; }',
	'.fixture-page { align-items: flex-start !important; }',
	'.fixture-log, .page-header, main:not(.fixture-page) > :not(.fixture-section) { display: none !important; }',
].join('\n');

/** A screenshot of the frame, drawn afresh. */
async function shoot(card: RecommendationCardDriver): Promise<Buffer> {
	await redrawPage(card.page);
	return card.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });
}

async function openState(page: Page, side: Side, theme: Theme, { options, reach, keepPointer }: State): Promise<RecommendationCardDriver> {
	const card = await RecommendationCardDriver.open(page, side, { ...options, theme });
	await page.addStyleTag({ content: frameAlone });
	// Either side can have measured the primary button's text before its font
	// arrived (RECOMMEND-05). Another text and back measures it again.
	const { options: data } = recommendationCardDatasets[options?.dataset ?? 'demo'];
	await card.setOptions(data.map((option) => ({ ...option, cta: 'Another text' })));
	await expect(card.primary).toHaveText('Another text');
	await card.setOptions(data);
	await page.mouse.move(0, 0);
	await reach?.(card);
	if (!keepPointer) {
		await page.mouse.move(0, 0);
	}
	await animationsDone(page);
	await dropEndedAnimations(page);
	return card;
}

for (const width of [375, 1280]) {
	test.describe(`RecommendationCard screenshots at ${width}px`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of ['light', 'dark'] as const) {
			for (const [name, state] of Object.entries(states)) {
				test(`${theme} · ${width}px · ${name}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await openState(await context.newPage(), 'reference', theme, state);
					const referenceTexts = await drawnTexts(reference);
					const referenceShot = await shoot(reference);
					const port = await openState(await context.newPage(), 'catalog', theme, state);
					await expectAcceptedInks(port.page, theme, referenceTexts, await drawnTexts(port));
					// The record shows the port's real inks.
					const record = await shoot(port);
					expect(await drawnTexts(port, referenceTexts)).toEqual(referenceTexts);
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
				});
			}
		}
	});
}
