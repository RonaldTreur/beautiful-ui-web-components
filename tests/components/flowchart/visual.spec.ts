// Paired Flowchart screenshots. In one run of the pinned Chromium,
// each case opens the React reference and the catalog page with the same
// viewport, theme and state, screenshots the fixture frame on both, and
// compares the two images pixel by pixel. No image is stored between runs
// (decision 0002).
//
// The port draws some texts in other inks than upstream, for contrast
// (decision 0033). `inks` lists every pair of inks that may differ, and each
// text of each case is checked against it. Then, for the screenshot only, the
// port's texts take the reference's inks, so every pixel must match.
//
// screenshots/ holds the reviewed images at 1280px, a record for review that
// is never compared. After a reviewed change, refresh them with
// BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images only when it passes.

import { writeFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { type FixtureOptions, FlowchartDriver, type Side, type Theme } from '../../drivers/flowchart.ts';
import { animationsDone, dropEndedAnimations, redrawPage } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { type Allowance, comparePngs } from '../../support/pixels.ts';
import { box } from '../records-table/support.ts';
import { demo, rows } from './dataset.ts';

interface State {
	options?: FixtureOptions;
	/** Reaches the state with the same actions on both sides. */
	reach?: (chart: FlowchartDriver) => Promise<void>;
	/** The pointer stays where `reach` put it. */
	keepPointer?: boolean;
	/** A menu shows. The accepted differences of the top layer then apply. */
	menu?: boolean;
	/** At 375px the canvas cuts off this menu in the reference, so it is compared at 1280px only. */
	wideOnly?: boolean;
}

const trigger = 'New order created';

/**
 * Moves the mouse near the left edge of `target`. Playwright scrolls to what
 * it presses, and at 375px that would scroll the canvas sideways, which holds
 * more than it shows.
 */
async function point(target: Locator): Promise<void> {
	const { x, y } = await box(target);
	await target.page().mouse.move(x + 10, y + 10);
}

async function press(target: Locator): Promise<void> {
	await point(target);
	await target.page().mouse.down();
	await target.page().mouse.up();
}

/** Moves the pointer over a row of an open menu, where both sides show the highlight. */
const hoverOption = (chip: string, option: string) => async (chart: FlowchartDriver): Promise<void> => {
	await press(chart.chip(chip));
	await animationsDone(chart.page);
	await point(chart.option(option));
};

const states: Record<string, State> = {
	'demo': {},
	'rows': { options: { dataset: 'rows' } },
	'constrained': { options: { frame: 'constrained' } },
	'selected': {
		reach: async (chart) => {
			await chart.step(trigger).press('Enter');
			await chart.step(trigger).blur();
		},
	},
	'focused step': {
		reach: async (chart) => {
			await chart.page.keyboard.press('Shift');
			await chart.step(trigger).focus();
		},
	},
	'hovered step': { keepPointer: true, reach: (chart) => chart.step(trigger).hover() },
	'hovered chip': { keepPointer: true, reach: (chart) => chart.chip('topping').hover() },
	'moved': {
		reach: async (chart) => {
			await chart.drag(trigger, -40, 60);
			await chart.drag('If', 30, -20);
			// A press leaves focus on the step card.
			await chart.step(trigger).blur();
		},
	},
	'open menu with tags': { keepPointer: true, menu: true, reach: hoverOption('Rocky Road', 'Pistachio') },
	'open menu': { keepPointer: true, menu: true, reach: hoverOption('topping', 'topping') },
	'open wide menu': { keepPointer: true, menu: true, wideOnly: true, reach: hoverOption('Brown butter bourbon brittle crunch', 'Hot fudge') },
	'picked': {
		reach: async (chart) => {
			await press(chart.chip('Rocky Road'));
			await animationsDone(chart.page);
			await press(chart.option('Mint Chip'));
			await chart.chips.nth(1).blur();
		},
	},
};

/** Every accepted difference: an ink of upstream's, and the ink the port uses instead. */
const inks = (theme: Theme): Array<[string, string]> => [
	// The tags in a menu.
	[themeValue('--theme-bui-text-subtle', theme), themeValue('--theme-bui-text-muted', theme)],
	// A pill's text, which upstream mixes from the step's hue and the ink.
	...[...new Set([...demo.steps, ...rows.steps].flatMap(({ hue }) => hue ?? []))].map((hue): [string, string] => {
		const ink = themeValue('--theme-bui-text-default', theme);
		return [`color-mix(in srgb, ${hue} 80%, ${ink})`, ink];
	}),
];

interface DrawnText {
	text: string;
	color: string;
}

/**
 * Every text the frame draws and its ink. They are in alphabetical order and
 * equal ones from top to bottom, as the port's menu comes last in the document
 * and upstream's is beside its chip. With `next`, each text takes the ink at
 * its place in that list first.
 */
async function drawnTexts(chart: FlowchartDriver, next?: DrawnText[]): Promise<DrawnText[]> {
	return chart.frame.evaluate((frame, next) => {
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
		const topOf = (text: Text): number => text.parentElement?.getBoundingClientRect().top ?? 0;
		texts.sort((a, b) => a.data === b.data ? topOf(a) - topOf(b) : a.data < b.data ? -1 : 1);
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
async function repaintTexts(chart: FlowchartDriver, texts: DrawnText[]): Promise<void> {
	await drawnTexts(chart, texts.map(({ text }) => ({ text, color: 'rgb(1, 2, 3)' })));
	await redrawPage(chart.page);
	expect(await drawnTexts(chart, texts)).toEqual(texts);
}

/** Checks that both sides draw the same texts, and that each ink that differs is an accepted difference. */
async function expectAcceptedInks(page: Page, theme: Theme, reference: DrawnText[], port: DrawnText[]): Promise<void> {
	const pairs = inks(theme);
	const computed = await computeIn(page, pairs.flat().map((value) => ({ property: 'color', value })));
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

/**
 * The port's menu is in the top layer, where Chromium draws a shadow a shade
 * apart, unless both menus have a layer of their own. At 375px the cards are a
 * fraction of a pixel wide, and in such a layer their menu's text is drawn
 * another way, so there the menus stay as they are.
 */
const liftsMenu = (page: Page): boolean => page.viewportSize()?.width === 1280;

/** The accepted differences of an open menu (decision 0033). */
async function menuAllowance(chart: FlowchartDriver): Promise<Allowance> {
	const [frame, menu] = [await box(chart.frame), await chart.menuBox()];
	const x = menu.x - frame.x;
	const y = menu.y - frame.y;
	if (liftsMenu(chart.page)) {
		// The rounded corners of the highlight.
		return { x, y, width: menu.width, height: menu.height, channel: 6, pixels: 12 };
	}
	// The menu's shadow, which the canvas cuts off in the reference.
	return { x: x - 64, y: y - 64, width: menu.width + 128, height: menu.height + 128, channel: 12, pixels: 8000 };
}

/** A screenshot of the frame, drawn afresh. */
async function shoot(chart: FlowchartDriver): Promise<Buffer> {
	await redrawPage(chart.page);
	return chart.frame.screenshot({ caret: 'hide', scale: 'css' });
}

async function openState(page: Page, side: Side, theme: Theme, { options, reach, keepPointer }: State): Promise<FlowchartDriver> {
	const chart = await FlowchartDriver.open(page, side, { ...options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await reach?.(chart);
	if (!keepPointer) {
		await page.mouse.move(0, 0);
	}
	await animationsDone(page);
	await dropEndedAnimations(page);
	if (liftsMenu(page)) {
		await chart.liftMenu();
	}
	return chart;
}

// On Linux, Chromium draws text on an opaque part of the page with coloured
// edges (LCD anti-aliasing), and text in the top layer in greys. That would set
// every text of an open menu apart, so here both sides draw all text in greys.
test.use({
	launchOptions: [
		async ({ browserName }, use) => use(browserName === 'chromium' ? { args: ['--disable-lcd-text'] } : {}),
		{ scope: 'worker' },
	],
});

for (const width of [375, 1280]) {
	test.describe(`Flowchart screenshots at ${width}px`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of ['light', 'dark'] as const) {
			for (const [name, state] of Object.entries(states).filter(([, { wideOnly }]) => width === 1280 || !wideOnly)) {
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

					const comparison = await comparePngs(port.page, referenceShot, portShot, state.menu ? [await menuAllowance(port)] : []);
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
