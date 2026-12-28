// Paired AutomationSentence screenshots. In one run of the pinned Chromium,
// each case opens the React reference and the catalog page with the same
// viewport, theme and state, screenshots the card and its menu on both, and
// compares the two images pixel by pixel. No image is stored between runs
// (decision 0002).
//
// Three things differ by decision (0031), and each is put aside for the
// screenshot only:
// - Upstream keeps 340px of height and 24px above its card. The reference
//   loses that, so both cards lie at the same place in the frame.
// - The port draws some texts in other inks, for contrast. `inks` lists every
//   pair that may differ, and each text of each case is checked against it.
//   Then the port's texts take the reference's inks.
// - Upstream shows a product's logo for some phrases, and the port the icon of
//   their kind. Where the reference has a logo, both sides draw no icon. The
//   phrases without one are compared with their icons.
//
// screenshots/ holds the reviewed images at 1280px, a record for review that
// is never compared. After a reviewed change, refresh them with
// BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images only when it passes.

import { writeFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { AutomationSentenceDriver, type FixtureOptions, type Side, type Theme } from '../../drivers/automation-sentence.ts';
import { animationsDone, dropEndedAnimations, redrawPage } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { type Allowance, comparePngs } from '../../support/pixels.ts';
import { box } from '../records-table/support.ts';
import { upstreamSentence } from './expected.ts';

interface State {
	options?: FixtureOptions;
	/** Reaches the state with the same actions on both sides. */
	reach?: (card: AutomationSentenceDriver) => Promise<void>;
	/** The pointer stays where `reach` put it. */
	keepPointer?: boolean;
	/** The port's boxes in which a few pixels may differ by a shade, each with its reason in decision 0031. */
	shades?: (card: AutomationSentenceDriver) => Array<{ box: Locator; channel: number; pixels: number }>;
}

/** The rounded corners of the highlight, which Chromium anti-aliases a shade apart in the top layer: up to 17 pixels, by up to 6. */
const menuShades: State['shades'] = (card) => [{ box: card.menu, channel: 6, pixels: 17 }];

const writeAll = async (card: AutomationSentenceDriver): Promise<void> => {
	await card.field.focus();
	await card.complete(...upstreamSentence.map(({ keys }) => keys));
	await card.page.keyboard.type('.');
};

const states: Record<string, State> = {
	'empty': {},
	'faint text': {
		reach: async (card) => {
			await card.field.focus();
			await card.page.keyboard.type('Please post to #sh');
			await card.expectGhost('op-ops');
		},
	},
	'list': {
		reach: async (card) => {
			await card.field.focus();
			await card.page.keyboard.type('every');
			await card.page.keyboard.press('ArrowDown');
		},
	},
	'list with logos': {
		reach: async (card) => {
			await card.field.focus();
			await card.page.keyboard.type('When a');
		},
	},
	'written': { reach: writeAll },
	'every kind': {
		reach: async (card) => {
			await card.field.focus();
			await card.complete('When a f', 'mentioning mel', ', sum', 'to #sh', 'right');
		},
	},
	// A tag at the start of the line, as upstream keeps the menu inside the line and the port inside the viewport.
	'open menu': {
		shades: menuShades,
		reach: async (card) => {
			await card.field.focus();
			await card.complete('right');
			await card.tag('right away').focus();
			await card.page.keyboard.press('Enter');
			await expect(card.menu).toBeFocused();
		},
	},
	'hovered menu row': {
		shades: menuShades,
		keepPointer: true,
		reach: async (card) => {
			await card.field.focus();
			await card.complete('#sh', 'and #su');
			await card.openMenu('#shop-ops');
			await animationsDone(card.page);
			await card.remove.hover();
		},
	},
	'focused tag': {
		reach: async (card) => {
			await card.writeReady();
			await card.page.keyboard.press('Shift+Tab');
			await expect(card.tag('open a Linear')).toBeFocused();
		},
	},
	'focused button': {
		reach: async (card) => {
			await card.writeReady();
			await card.page.keyboard.press('Tab');
			await expect(card.turnOn).toBeFocused();
		},
	},
	'hovered button': {
		keepPointer: true,
		reach: async (card) => {
			await card.writeReady();
			await card.turnOn.hover();
		},
	},
	'on': {
		// At 375px, four pixels of the last tag's right edge, by up to 4.
		shades: (card) => [{ box: card.tag('every weekday'), channel: 4, pixels: 4 }],
		reach: async (card) => {
			await writeAll(card);
			await card.page.keyboard.press('Enter');
			await expect(card.switch).toBeChecked();
		},
	},
	'off': {
		reach: async (card) => {
			await card.writeReady();
			await card.page.keyboard.press('Enter');
			await card.switch.click();
			await expect(card.switch).not.toBeChecked();
			await card.field.focus();
		},
	},
	'constrained': { options: { frame: 'constrained' }, reach: writeAll },
};

/** Every accepted difference: for an ink of upstream's, the inks the port may use instead. */
const inks: Record<Theme, Record<string, string[]>> = {
	light: {
		// The title, the faint text, the hints of the list, the heading of the menu and "Tab to complete".
		'--theme-bui-text-subtle': ['--theme-bui-text-muted'],
	},
	dark: {
		'--theme-bui-text-subtle': ['--theme-bui-text-muted'],
	},
};

interface DrawnText {
	text: string;
	color: string;
}

/**
 * Every text the frame draws and its ink, in order, with those of an open
 * menu last: the sides have it at another place in their tree. With `next`,
 * each text takes the ink at its place in that list first.
 */
async function drawnTexts(card: AutomationSentenceDriver, next?: DrawnText[]): Promise<DrawnText[]> {
	return card.frame.evaluate((frame, next) => {
		const inCard: Text[] = [];
		const inMenu: Text[] = [];
		const visit = (node: Node, texts: Text[]): void => {
			if (node instanceof Text) {
				if (node.data.trim() !== '') {
					texts.push(node);
				}
			} else if (node instanceof Element && getComputedStyle(node).display !== 'none' && getComputedStyle(node).visibility === 'visible' && node.localName !== 'style') {
				const list = node.getAttribute('role') === 'menu' ? inMenu : texts;
				(node.shadowRoot ?? node).childNodes.forEach((child) => visit(child, list));
			}
		};
		visit(frame, inCard);
		const texts = [...inCard, ...inMenu];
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
async function repaintTexts(card: AutomationSentenceDriver, texts: DrawnText[]): Promise<void> {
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
 * Hides the icon of each tag and each row of the list that has a logo in the
 * reference. Returns which those are, by place; the port gets that list.
 */
async function hideLogos(card: AutomationSentenceDriver, logos?: boolean[]): Promise<boolean[]> {
	const icons = card.scope.locator('button[aria-haspopup="menu"] svg, [role="option"]:visible svg');
	return icons.evaluateAll((icons, logos) => icons.map((icon, index) => {
		// Upstream draws an icon as an outline. A logo has colors of its own.
		const hidden = logos ? logos[index] : getComputedStyle(icon).fill !== 'none';
		if (hidden) {
			(icon as SVGElement).style.visibility = 'hidden';
		}
		return hidden;
	}), logos);
}

/**
 * Leaves the frame alone on both pages, 32px from the top on one flat color.
 * The pages differ around it, and Chromium anti-aliases by where the frame
 * lies on the page (decision 0014).
 */
const frameAlone = [
	'html, body { background: rgb(128 128 128) !important; }',
	'.fixture-page { align-items: flex-start !important; }',
	// Upstream's room for its menu and its list (decision 0031). The port has none.
	'main.fixture-page .fixture-content > * { min-height: 0 !important; padding-top: 0 !important; }',
	'.fixture-log, .page-header, main:not(.fixture-page) > :not(.fixture-section) { display: none !important; }',
].join('\n');

/** The state's accepted shades, as areas of the screenshot. */
async function allowances(card: AutomationSentenceDriver, { shades }: State): Promise<Allowance[]> {
	const frame = await box(card.frame);
	return Promise.all((shades?.(card) ?? []).map(async ({ box: locator, channel, pixels }) => {
		const area = await box(locator);
		return { x: area.x - frame.x, y: area.y - frame.y, width: area.width + 1, height: area.height + 1, channel, pixels };
	}));
}

/** A screenshot of the frame and of the room below it that an open menu can take, drawn afresh. */
async function shoot(card: AutomationSentenceDriver): Promise<Buffer> {
	await redrawPage(card.page);
	const frame = await box(card.frame);
	return card.page.screenshot({ clip: { ...frame, height: frame.height + 120 }, caret: 'hide', scale: 'css' });
}

async function openState(page: Page, side: Side, theme: Theme, { options, reach, keepPointer }: State): Promise<AutomationSentenceDriver> {
	const card = await AutomationSentenceDriver.open(page, side, { ...options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await reach?.(card);
	if (!keepPointer) {
		await page.mouse.move(0, 0);
	}
	await animationsDone(page);
	await dropEndedAnimations(page);
	// The port's menu is in the top layer. Chromium draws a shadow and a focus
	// ring a shade apart there, unless both menus have a layer of their own.
	for (const menu of await card.menu.all()) {
		await menu.evaluate((element) => {
			element.style.willChange = 'transform';
		});
	}
	return card;
}

for (const width of [375, 1280]) {
	test.describe(`AutomationSentence screenshots at ${width}px`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of ['light', 'dark'] as const) {
			for (const [name, state] of Object.entries(states)) {
				test(`${theme} · ${width}px · ${name}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await openState(await context.newPage(), 'reference', theme, state);
					const referenceTexts = await drawnTexts(reference);
					const logos = await hideLogos(reference);
					await repaintTexts(reference, referenceTexts);
					const referenceShot = await shoot(reference);
					const port = await openState(await context.newPage(), 'catalog', theme, state);
					await expectAcceptedInks(port.page, theme, referenceTexts, await drawnTexts(port));
					// The record shows the port's real inks and icons.
					const record = await shoot(port);
					expect(await hideLogos(port, logos)).toEqual(logos);
					await repaintTexts(port, referenceTexts);
					const portShot = await shoot(port);

					const comparison = await comparePngs(port.page, referenceShot, portShot, await allowances(port, state));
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
