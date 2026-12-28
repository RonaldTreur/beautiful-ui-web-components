// Paired InsightCards screenshots. In one run of the pinned Chromium, each
// case opens the React reference and the catalog page with the same viewport,
// theme and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs (decision 0002).
//
// The port draws some texts in other inks than upstream, for contrast
// (decision 0034). `inks` lists every pair of inks that may differ, and each
// text of each case is checked against it. Then, for the screenshot only, the
// port's texts take the reference's inks, and its lines the fixed colors
// upstream's charts have. What is left of the charts is the difference between
// a canvas and SVG, which `chartAllowances` bounds. Outside a chart every pixel
// must match.
//
// screenshots/ holds the reviewed images at 1280px, a record for review that
// is never compared. After a reviewed change, refresh them with
// BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images only when it passes.

import { writeFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { type FixtureOptions, InsightCardsDriver, type Side, type Theme } from '../../drivers/insight-cards.ts';
import { animationsDone, dropEndedAnimations, redrawPage } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { type Allowance, comparePngs } from '../../support/pixels.ts';
import { box } from '../records-table/support.ts';
import { allocation, anomaly, compare, insight02, insight03 } from './expected.ts';

interface State {
	options?: FixtureOptions;
	/** The follow-up of the page that shows. */
	page: string;
	/** Reaches the state with the same actions on both sides. */
	reach?: (cards: InsightCardsDriver) => Promise<void>;
	/** The pointer stays where `reach` put it. */
	keepPointer?: boolean;
	/** The chart is hidden on both sides, as upstream's still draws the first metric. */
	withoutChart?: boolean;
}

const states: Record<string, State> = {
	'compare': { page: compare.followUp },
	'anomaly': { page: anomaly.followUp },
	'allocation': { page: allocation.followUp },
	'other metric': { page: anomaly.followUp, withoutChart: true, reach: (cards) => cards.button(insight02.usage.button).click() },
	'other segment': { page: allocation.followUp, reach: (cards) => cards.button(insight03[1].key).click() },
	// At the first point both sides have the cursor and the tooltip in one place.
	'pointer on compare': { page: compare.followUp, keepPointer: true, reach: (cards) => cards.pointAt(0.002) },
	'pointer on anomaly': { page: anomaly.followUp, keepPointer: true, reach: (cards) => cards.pointAt(0.002) },
	'hovered next': { page: compare.followUp, keepPointer: true, reach: (cards) => cards.next.hover() },
	'hovered follow-up': { page: allocation.followUp, keepPointer: true, reach: (cards) => cards.button(allocation.followUp).hover() },
	'hovered legend': { page: allocation.followUp, keepPointer: true, reach: (cards) => cards.button(insight03[1].key).hover() },
	'constrained compare': { page: compare.followUp, options: { frame: 'constrained' } },
};

/** Every accepted difference: for an ink of upstream's, the inks the port may use instead. */
const inks = (theme: Theme): Array<[string, string]> => [
	// The count, the captions and the notes, and the metric that is not shown.
	['--theme-bui-text-subtle', '--theme-bui-text-muted'],
	['--theme-bui-status-danger', '--theme-bui-text-negative'],
	['--theme-bui-status-success', '--theme-bui-text-positive'],
	// The name in the box of an allocation.
	['--theme-bui-status-warning', '--theme-bui-text-literal'],
	['--theme-bui-text-default', '--theme-bui-text-muted'],
	// The letter of the mark.
	['--theme-bui-text-on-tone', '--theme-bui-text-on-status'],
].map(([from, to]) => [themeValue(from, theme), themeValue(to, theme)]);

interface DrawnText {
	text: string;
	color: string;
}

/**
 * The text of every element the frame draws and its ink, in order, without the
 * port's hidden table and a badge upstream's chart has and never shows. React splits a text into several nodes, so the nodes of
 * one element count as one. With `next`, each takes the ink at its place in
 * that list first.
 */
async function drawnTexts(cards: InsightCardsDriver, next?: DrawnText[]): Promise<DrawnText[]> {
	return cards.frame.evaluate((frame, next) => {
		const owners = new Map<HTMLElement, string>();
		const visit = (node: Node): void => {
			if (node instanceof Text) {
				const owner = node.parentElement;
				if (owner && node.data.trim() !== '') {
					owners.set(owner, (owners.get(owner) ?? '') + node.data);
				}
			} else if (node instanceof Element && getComputedStyle(node).display !== 'none' && getComputedStyle(node).opacity !== '0' && !['style', 'table'].includes(node.localName)) {
				(node.shadowRoot ?? node).childNodes.forEach(visit);
			}
		};
		visit(frame);
		const texts = [...owners];
		for (const [index, { color }] of (next ?? []).entries()) {
			const [owner] = texts[index];
			if (getComputedStyle(owner).color !== color) {
				owner.style.transition = 'none';
				owner.style.color = color;
			}
		}
		return texts.map(([owner, text]) => ({ text: text.replace(/\s+/g, ' ').trim(), color: getComputedStyle(owner).color }));
	}, next);
}

/** Draws every text in another ink and then in the ink `texts` gives it, on both sides alike (decision 0033). */
async function repaintTexts(cards: InsightCardsDriver, texts: DrawnText[]): Promise<void> {
	await drawnTexts(cards, texts.map(({ text }) => ({ text, color: 'rgb(1, 2, 3)' })));
	await redrawPage(cards.page);
	expect(await drawnTexts(cards, texts)).toEqual(texts);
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

/** Gives the port's lines the colors upstream's charts have in both themes. */
async function repaintLines(cards: InsightCardsDriver): Promise<void> {
	await cards.scope.getByRole('img', { name: /^Chart of / }).evaluateAll((drawings) => {
		const colors: Record<string, string> = { orange: '#f68f3c', accent: '#3d9aff', red: '#ee5c61' };
		for (const line of drawings.flatMap((drawing) => [...drawing.querySelectorAll<SVGElement>('[data-tone]')])) {
			line.style.setProperty('--tone', colors[line.dataset.tone ?? '']);
		}
	});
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
 * What only the reference draws and the port drops: the toggles over the
 * comparison's chart, and a blur of 0 that draws everything under the heading
 * in a layer of its own.
 */
const withoutDropped = [
	'.insight-chart-stage :is(button, :has(> button)) { visibility: hidden !important; }',
	'[style*="blur(0"] { filter: none !important; }',
].join('\n');

/** A screenshot of the frame, drawn afresh. */
async function shoot(cards: InsightCardsDriver): Promise<Buffer> {
	await redrawPage(cards.page);
	return cards.frame.screenshot({ caret: 'hide', scale: 'css' });
}

/**
 * React splits a text into several nodes, whose widths Chromium rounds one by
 * one. That puts what follows up to 1/64 of a pixel apart. This joins them, and
 * lays out each element anew, as Chromium keeps the widths it had otherwise.
 */
async function joinTexts(cards: InsightCardsDriver): Promise<void> {
	await cards.frame.evaluate((frame) => {
		const split = [...frame.querySelectorAll<HTMLElement>('p, span, button')].filter(({ childNodes }) =>
			[...childNodes].some((node) => node instanceof Text && node.nextSibling instanceof Text));
		for (const element of split) {
			element.normalize();
			element.style.display = 'none';
			element.getBoundingClientRect();
			element.style.display = '';
		}
	});
}

async function openState(page: Page, side: Side, theme: Theme, { options, page: followUp, reach, keepPointer, withoutChart }: State): Promise<InsightCardsDriver> {
	if (side === 'reference') {
		// The port has no time axis. Upstream's is the only text its canvas draws.
		await page.addInitScript(() => {
			CanvasRenderingContext2D.prototype.fillText = () => undefined;
		});
	}
	const cards = await InsightCardsDriver.open(page, side, { ...options, theme });
	await page.addStyleTag({ content: side === 'reference' ? `${frameAlone}\n${withoutDropped}` : frameAlone });
	await page.mouse.move(0, 0);
	await cards.goTo(followUp);
	await reach?.(cards);
	if (withoutChart) {
		await cards.stage.locator('canvas, [role="img"]').evaluate((drawing: HTMLElement) => {
			drawing.style.visibility = 'hidden';
		});
	}
	if (!keepPointer) {
		await page.mouse.move(0, 0);
	}
	await cards.drawn();
	await animationsDone(page, { frames: false });
	await dropEndedAnimations(page);
	await joinTexts(cards);
	return cards;
}

/**
 * The accepted differences of a chart (decision 0034), in pixels of the frame.
 * Each edge of a line is anti-aliased a little apart, by far less than the line
 * stands out from its surface, so a line half a pixel off fails.
 */
async function chartAllowances(cards: InsightCardsDriver, { page: followUp, withoutChart }: State): Promise<Allowance[]> {
	// A corner of a selected segment differs by one shade.
	const allowances: Allowance[] = [{ x: 0, y: 0, width: 480, height: 480, channel: 1, pixels: 4 }];
	if (followUp === allocation.followUp || withoutChart) {
		return allowances;
	}
	const [frame, { x: stageX, y: stageY, width, height }] = [await box(cards.frame), await box(cards.stage)];
	const [x, y] = [Math.floor(stageX - frame.x), Math.floor(stageY - frame.y)];
	const lines = { x, y, width: width + 1, height: height + 1 };
	if (await cards.tooltip.isVisible()) {
		// The tooltip's shadow and the cursor, which the reference draws in layers over its canvas.
		allowances.push({ ...lines, channel: 3, pixels: 9000 });
	}
	if (followUp === anomaly.followUp) {
		// The line up to its second point, which upstream leaves out.
		allowances.push({ x, y, width: Math.ceil(width * (1 / 7 - 0.05)) + 2, height: 140, channel: 220, pixels: 130 });
	}
	allowances.push({ ...lines, channel: 60, pixels: 1900 });
	return allowances;
}

test.use({
	contextOptions: { reducedMotion: 'reduce' },
	// On Linux, Chromium draws text with colored edges on some layers only (decision 0033).
	launchOptions: [
		async ({ browserName }, use) => use(browserName === 'chromium' ? { args: ['--disable-lcd-text'] } : {}),
		{ scope: 'worker' },
	],
});

for (const width of [375, 1280]) {
	test.describe(`InsightCards screenshots at ${width}px`, () => {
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
					await repaintLines(port);
					if (state.page === allocation.followUp) {
						// Upstream's legend runs out of a narrow card. The port's takes another row.
						await port.button(insight03[0].key).evaluate((key) => key.parentElement?.style.setProperty('flex-wrap', 'nowrap'));
					}
					const portShot = await shoot(port);

					const comparison = await comparePngs(port.page, referenceShot, portShot, await chartAllowances(port, state));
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
