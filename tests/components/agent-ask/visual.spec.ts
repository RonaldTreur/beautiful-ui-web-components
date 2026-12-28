// Paired AgentAsk screenshots. In one run of the pinned Chromium, each case
// opens the React reference and the catalog page with the same viewport, theme
// and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs (decision 0002).
//
// Four things differ by decision (0032), and each is put aside for the
// screenshot only:
// - Upstream draws a product's logo for each ask, and the page passes neutral
//   marks. Each has the size and the place of the other, which is checked, and
//   then both are left out.
// - The port draws some texts in other inks, for contrast. `inks` lists every
//   pair that may differ, and each text of each case is checked against it.
//   Then the port's texts take the reference's inks.
// - The focus ring of a waiting card has a color that hardly shows in
//   upstream, and the accent color in the port. Neither side draws it.
// - React has the space in "3 suggestions" and the "· " in "· this month" in
//   text nodes of their own, which moves a letter by a fraction of a pixel.
//   The port's texts are split there.
//
// screenshots/ holds the reviewed images at 1280px, a record for review that
// is never compared. After a reviewed change, refresh them with
// BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images only when it passes.

import { writeFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { AgentAskDriver, type FixtureOptions, type Side, type Theme } from '../../drivers/agent-ask.ts';
import { animationsDone, dropEndedAnimations, holdAnimationsAt, redrawPage } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { comparePngs } from '../../support/pixels.ts';
import { figma, linear, stripe, timing } from './expected.ts';

interface State {
	options?: FixtureOptions;
	/** Reaches the state with the same actions on both sides. The page's clock is stopped. */
	reach?: (ask: AgentAskDriver) => Promise<void>;
	/** The pointer stays where `reach` put it. */
	keepPointer?: boolean;
	/** The pulse and the shimmer run without end, so both are held at one moment. */
	held?: boolean;
}

const states: Record<string, State> = {
	'rest': {},
	'fanned': { keepPointer: true, reach: (ask) => ask.pointAt(figma.title, 5) },
	'focused waiting card': {
		reach: async (ask) => {
			await ask.accept(figma.action).focus();
			await ask.page.keyboard.press('Shift+Tab');
		},
	},
	'hovered waiting card': { keepPointer: true, reach: (ask) => ask.pointAt(figma.title, -4) },
	'focused button': {
		reach: async (ask) => {
			await ask.cover(linear.title).focus();
			await ask.page.keyboard.press('Tab');
			await ask.expectFocus(`button ${figma.action}`);
		},
	},
	'hovered button': { keepPointer: true, reach: (ask) => ask.accept(figma.action).hover() },
	'hovered not now': { keepPointer: true, reach: (ask) => ask.notNow.hover() },
	'working': {
		held: true,
		reach: async (ask) => {
			await ask.accept(figma.action).click();
			await expect(ask.text(figma.workingText)).toBeVisible();
		},
	},
	'done': {
		reach: async (ask) => {
			await ask.accept(figma.action).click();
			await ask.advance(timing.working);
			await expect(ask.text(figma.doneText)).toBeVisible();
		},
	},
	'second ask': {
		reach: async (ask) => {
			await ask.notNow.click();
			await ask.advance(timing.exit);
			await expect(ask.accept(stripe.action)).toBeVisible();
		},
	},
	'folded': {
		reach: async (ask) => {
			await ask.fold.click();
			await ask.advance(timing.fold);
			await expect(ask.pill).toBeVisible();
		},
	},
	'focused pill': {
		reach: async (ask) => {
			await ask.press(ask.fold);
			await ask.advance(timing.fold);
			await ask.expectFocus('button Show 3 suggestions');
		},
	},
	'empty': {
		reach: async (ask) => {
			for (const { action } of [figma, stripe, linear]) {
				await expect(ask.accept(action)).toBeVisible();
				await ask.notNow.click();
				await ask.advance(timing.exit);
			}
			await expect(ask.emptyText).toBeVisible();
		},
	},
	'constrained': { options: { frame: 'constrained' } },
};

/** Every accepted difference: for an ink of upstream's, the inks the port may use instead. `white` is upstream's own. */
const inks: Record<Theme, Array<[upstream: string, port: string]>> = {
	light: [
		// The prefix and the time in the evidence, and the empty state.
		['--theme-bui-text-subtle', '--theme-bui-text-muted'],
		// The evidence rows in the accent color.
		['--theme-bui-accent', '--theme-bui-accent-text'],
		// The primary button.
		['white', '--theme-bui-text-on-status'],
		// The result.
		['--theme-bui-status-success', '--theme-bui-status-success-text'],
	],
	dark: [
		['--theme-bui-text-subtle', '--theme-bui-text-muted'],
		['white', '--theme-bui-text-on-status'],
		['white', '--theme-bui-accent-contrast'],
		['--theme-bui-status-success', '--theme-bui-status-success-text'],
	],
};

interface DrawnText {
	text: string;
	color: string;
}

/** Every text of the front card, the pill or the empty state and its ink, in order. With `next`, each text takes the ink at its place in that list first. */
async function drawnTexts(ask: AgentAskDriver, next?: DrawnText[]): Promise<DrawnText[]> {
	return ask.frame.evaluate((frame, next) => {
		const texts: Text[] = [];
		const visit = (node: Node): void => {
			if (node instanceof Text) {
				if (node.data.trim() !== '') {
					texts.push(node);
				}
			} else if (node instanceof Element && node.localName !== 'style' && getComputedStyle(node).display !== 'none') {
				(node.shadowRoot ?? node).childNodes.forEach(visit);
			}
		};
		visit(frame);
		for (const [index, { color }] of (next ?? []).entries()) {
			const { parentElement } = texts[index];
			if (parentElement && getComputedStyle(parentElement).color !== color) {
				parentElement.style.transition = 'none';
				parentElement.style.color = color;
			}
		}
		return texts.map((text) => ({ text: text.data, color: text.parentElement ? getComputedStyle(text.parentElement).color : '' }));
	}, next);
}

/** The texts with neighbours joined, so that the sides compare without their node structure. */
const joined = (texts: DrawnText[]): string => texts.map(({ text }) => text).join('').replaceAll(/\s+/g, ' ');

/** The inks of upstream for each of the port's texts: that of the reference's text that holds its first character. */
function inksFor(port: DrawnText[], reference: DrawnText[]): DrawnText[] {
	const compact = (text: string): string => text.replaceAll(/\s+/g, '');
	const colors = reference.flatMap(({ text, color }) => Array.from(compact(text), () => color));
	let at = 0;
	return port.map(({ text }) => {
		const color = colors[at];
		at += Array.from(compact(text)).length;
		return { text, color };
	});
}

/** Checks that each ink that differs is an accepted difference. */
async function expectAcceptedInks(page: Page, theme: Theme, reference: DrawnText[], port: DrawnText[]): Promise<void> {
	const computed = await computeIn(page, inks[theme].flat().map((ink) => ({ property: 'color', value: ink.startsWith('--') ? themeValue(ink, theme) : ink })));
	const accepted = new Set(inks[theme].map((_, index) => `${computed[index * 2]} → ${computed[index * 2 + 1]}`));
	const differing = port.flatMap(({ text, color }, index) => color === reference[index].color ? [] : [{ text, pair: `${reference[index].color} → ${color}` }]);
	expect(differing.filter(({ pair }) => !accepted.has(pair)), 'inks that differ and are not accepted').toEqual([]);
}

/** Hides every mark. Returns the boxes of those that show, within the frame and to a tenth of a pixel. */
async function hideMarks(ask: AgentAskDriver): Promise<string[]> {
	return ask.frame.evaluate((frame) => {
		const found: string[] = [];
		const { left, top } = frame.getBoundingClientRect();
		const visit = (node: Element): void => {
			// Upstream's logos are the drawings with colors of their own. Its icons are outlines.
			const isMark = node instanceof HTMLImageElement || (node instanceof SVGSVGElement && getComputedStyle(node).stroke === 'none');
			if (isMark) {
				const box = node.getBoundingClientRect();
				if (box.width > 0) {
					found.push([box.left - left, box.top - top, box.width, box.height].map((value) => value.toFixed(1)).join(' '));
				}
				node.style.visibility = 'hidden';
			}
			[...(node.shadowRoot ?? node).children].forEach(visit);
		};
		visit(frame);
		return found.sort();
	});
}

/** Leaves out the focus ring of a waiting card. */
async function hideCoverRing(ask: AgentAskDriver): Promise<void> {
	await ask.covers.evaluateAll((covers) => (covers as HTMLElement[]).forEach((cover) => {
		cover.style.boxShadow = 'none';
	}));
}

/** Gives the space after the pill's number, and the "· " before a time, a text node of its own, as React does. */
async function splitTexts(ask: AgentAskDriver): Promise<void> {
	await ask.element.evaluate((element) => {
		const walker = document.createTreeWalker(element.shadowRoot ?? element, NodeFilter.SHOW_TEXT);
		while (walker.nextNode()) {
			const text = walker.currentNode as Text;
			const start = /^(?:· | )(?=\S)/.exec(text.data);
			if (start) {
				text.splitText(start[0].length);
			}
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

async function openState(page: Page, side: Side, theme: Theme, { options, reach, keepPointer, held }: State): Promise<AgentAskDriver> {
	const ask = await AgentAskDriver.openAtRest(page, side, { ...options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await reach?.(ask);
	if (!keepPointer) {
		await page.mouse.move(0, 0);
	}
	await animationsDone(page, { frames: false });
	await dropEndedAnimations(page);
	if (held) {
		expect(await holdAnimationsAt(ask.frame, 600)).toBeGreaterThan(1);
	}
	return ask;
}

async function shoot(ask: AgentAskDriver): Promise<Buffer> {
	await redrawPage(ask.page);
	return ask.frame.screenshot({ scale: 'css' });
}

for (const width of [375, 1280]) {
	test.describe(`AgentAsk screenshots at ${width}px`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of ['light', 'dark'] as const) {
			for (const [name, state] of Object.entries(states)) {
				test(`${theme} · ${width}px · ${name}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await openState(await context.newPage(), 'reference', theme, state);
					const referenceTexts = await drawnTexts(reference);
					const referenceMarks = await hideMarks(reference);
					await hideCoverRing(reference);
					const referenceShot = await shoot(reference);
					const port = await openState(await context.newPage(), 'catalog', theme, state);
					const portTexts = await drawnTexts(port);
					expect(joined(portTexts).replaceAll(' ', '')).toBe(joined(referenceTexts).replaceAll(' ', ''));
					const upstreamInks = inksFor(portTexts, referenceTexts);
					await expectAcceptedInks(port.page, theme, upstreamInks, portTexts);
					// The record shows the port's real inks and marks.
					const record = await shoot(port);
					expect(await hideMarks(port), 'the marks have the boxes of upstream\'s logos').toEqual(referenceMarks);
					await drawnTexts(port, upstreamInks);
					await hideCoverRing(port);
					await splitTexts(port);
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
