// Paired FineTuneCard screenshots. In one run of the pinned Chromium,
// each case opens the React reference and the catalog page with the same
// viewport, theme and state, screenshots the fixture frame on both, and
// compares the two images pixel by pixel. No image is stored between runs
// (decision 0002).
//
// The port draws some texts in other inks than upstream, for contrast
// (decision 0029). `inks` lists every pair of inks that may differ, and each
// text of each case is checked against it. Then, for the screenshot only, the
// port's texts take the reference's inks, so every pixel must match.
//
// "Adjust" never stops shimmering, so it is paused 300ms into its sweep on
// both sides. While it runs, Chromium draws parts of the card a shade apart
// from run to run.
//
// screenshots/ holds the reviewed images at 1280px, a record for review that
// is never compared. After a reviewed change, refresh them with
// BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images only when it passes.

import { writeFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { type FixtureOptions, FineTuneCardDriver, type Side, type Theme } from '../../drivers/fine-tune-card.ts';
import { animationsDone, dropEndedAnimations, holdAnimationsAt, redrawPage } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { comparePngs } from '../../support/pixels.ts';

interface State {
	options?: FixtureOptions;
	/** Reaches the state with the same actions on both sides. */
	reach?: (card: FineTuneCardDriver) => Promise<void>;
	/** The pointer stays where `reach` put it. */
	keepPointer?: boolean;
}

/** Opens the menu with the keyboard. The port then moves focus to the row `focused`, and the reference is given it. */
const openWithKeys = (focused: string) => async (card: FineTuneCardDriver): Promise<void> => {
	await card.trigger.focus();
	await card.page.keyboard.press('Enter');
	await expect(card.row(focused)).toBeVisible();
	if (card.side === 'reference') {
		// Upstream measures the row as it is drawn, which is smaller while the menu pops in.
		await animationsDone(card.page);
		await card.row(focused).focus();
	}
	await expect(card.row(focused)).toBeFocused();
};

const changeAll = async (card: FineTuneCardDriver): Promise<void> => {
	await card.layout('grid').click();
	await card.slider('W').press('Shift+ArrowUp');
	await card.slider('Opacity').press('Shift+ArrowDown');
	await card.choose('Classic');
	await card.trigger.blur();
};

const states: Record<string, State> = {
	'start': {},
	'col layout': { reach: (card) => card.layout('col').click() },
	'changed': { reach: changeAll },
	'hovered label': { keepPointer: true, reach: (card) => card.slider('Radius').hover() },
	'focused label': {
		reach: async (card) => {
			await card.slider('W').focus();
			await card.page.keyboard.press('Shift+ArrowUp');
		},
	},
	'focused input': { reach: (card) => card.input('H').focus() },
	'dragged': {
		keepPointer: true,
		reach: async (card) => {
			const move = await card.press('Radius');
			await move(20);
		},
	},
	'open menu': { reach: openWithKeys('Seasonal') },
	'open menu with a choice': {
		reach: async (card) => {
			await card.choose('Classic');
			// Left there, the pointer can or cannot count as over the row that opens under it.
			await card.page.mouse.move(0, 0);
			await openWithKeys('Classic')(card);
		},
	},
	'hovered row': {
		keepPointer: true,
		reach: async (card) => {
			await card.choose('Classic');
			await card.openMenu();
			await animationsDone(card.page);
			await card.row('Limited').hover();
		},
	},
	'mixed': { options: { dataset: 'mixed' } },
	'constrained': { options: { frame: 'constrained' }, reach: changeAll },
};

/** Every accepted difference: for an ink of upstream's, the inks the port may use instead. */
const inks: Record<Theme, Record<string, string[]>> = {
	light: {
		// The labels of the fields, the suffix, "Type" and the placeholder.
		'--theme-bui-text-subtle': ['--theme-bui-text-muted'],
		// A focused label.
		'--theme-bui-accent-text': ['--theme-bui-text-default'],
		// "Edited".
		'--theme-bui-status-success': ['--theme-bui-text-default'],
	},
	dark: {
		'--theme-bui-text-subtle': ['--theme-bui-text-muted'],
		'--theme-bui-accent-text': ['--theme-bui-text-default'],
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
async function drawnTexts(card: FineTuneCardDriver, next?: DrawnText[]): Promise<DrawnText[]> {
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

/**
 * Draws every text in another ink and then in the ink `texts` gives it. A new
 * ink makes Chromium anti-alias the corners around it a shade apart, and it
 * stays that way: the reference, recolored and put back, then has the port's
 * pixels. So both sides go through the same.
 */
async function repaintTexts(card: FineTuneCardDriver, texts: DrawnText[]): Promise<void> {
	await drawnTexts(card, texts.map(({ text }) => ({ text, color: 'rgb(1, 2, 3)' })));
	await redrawPage(card.page);
	expect(await drawnTexts(card, texts)).toEqual(texts);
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

/** A screenshot of the frame, drawn afresh. Animations are left as they are held: disabling them would put the shimmer back at its start. */
async function shoot(card: FineTuneCardDriver): Promise<Buffer> {
	await redrawPage(card.page);
	return card.frame.screenshot({ animations: 'allow', caret: 'hide', scale: 'css' });
}

async function openState(page: Page, side: Side, theme: Theme, { options, reach, keepPointer }: State): Promise<FineTuneCardDriver> {
	const card = await FineTuneCardDriver.open(page, side, { ...options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await reach?.(card);
	if (!keepPointer) {
		await page.mouse.move(0, 0);
	}
	await animationsDone(page);
	await dropEndedAnimations(page);
	await holdAnimationsAt(card.scope, 300);
	return card;
}

for (const width of [375, 1280]) {
	test.describe(`FineTuneCard screenshots at ${width}px`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of ['light', 'dark'] as const) {
			for (const [name, state] of Object.entries(states)) {
				test(`${theme} · ${width}px · ${name}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await openState(await context.newPage(), 'reference', theme, state);
					const referenceTexts = await drawnTexts(reference);
					await repaintTexts(reference, referenceTexts);
					const referenceShot = await shoot(reference);
					const port = await openState(await context.newPage(), 'catalog', theme, state);
					await expectAcceptedInks(port.page, theme, referenceTexts, await drawnTexts(port));
					// The record shows the port's real inks.
					const record = await shoot(port);
					await repaintTexts(port, referenceTexts);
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
