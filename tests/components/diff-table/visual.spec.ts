// Paired DiffTable screenshots. In one run of the pinned Chromium, each case
// opens the React reference and the catalog page with the same viewport, theme
// and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs (decision 0002).
//
// The port draws some texts in other inks than upstream, and does not fade the
// pill of an included removal, both for contrast (decision 0026). `inks` lists
// every pair of inks that may differ, and each text of each case is checked
// against it. Then, for the screenshot only, the port's texts take the
// reference's inks and fading, and its text nodes: React writes a count and
// the word after it as nodes of their own, which Chromium shapes a fraction of
// a pixel apart. After that every pixel must match.
//
// screenshots/ holds the reviewed images at 1280px, a record for review that
// is never compared. After a reviewed change, refresh them with
// BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images only when it passes.

import { writeFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { DiffTableDriver, type FixtureOptions, type Side, type Theme, sides } from '../../drivers/diff-table.ts';
import { animationsDone, dropEndedAnimations, redrawPage } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { comparePngs } from '../../support/pixels.ts';
import { stageTimes } from './dataset.ts';

interface State {
	options?: FixtureOptions;
	/** Where the stages stand, in milliseconds. The last stage when left out. */
	at?: number;
	/** Reaches the state with the same actions on both sides. */
	reach?: (table: DiffTableDriver) => Promise<void>;
	/** The pointer stays where `reach` put it. */
	keepPointer?: boolean;
}

const excludeAll = async (table: DiffTableDriver): Promise<void> => {
	for (const row of ['Rocky Road', 'Bubblegum', 'Pistachio']) {
		await table.pressRow(row);
	}
	await expect(table.apply).toBeDisabled();
};

const apply = async (table: DiffTableDriver): Promise<void> => {
	await table.apply.click();
	await expect(table.apply).toHaveCount(0);
};

const states: Record<string, State> = {
	'plain': { at: 0 },
	'removals': { at: stageTimes.removals },
	'complete': {},
	'one excluded': { reach: (table) => table.pressRow('Rocky Road') },
	'all excluded': { reach: excludeAll },
	'applied': { reach: apply },
	'applied without the addition': {
		reach: async (table) => {
			await table.pressRow('Pistachio');
			await apply(table);
		},
	},
	'hovered removed row': { keepPointer: true, reach: (table) => table.scope.getByText('Rocky Road').hover() },
	'hovered added row': { keepPointer: true, reach: (table) => table.scope.getByText('Pistachio').hover() },
	'hovered unchanged row': { keepPointer: true, reach: (table) => table.scope.getByText('Mint Chip').hover() },
	'hovered button': { keepPointer: true, reach: (table) => table.apply.hover() },
	'focused button': {
		reach: async (table) => {
			await table.control('Pistachio').focus();
			await table.page.keyboard.press('Tab');
			await expect(table.apply).toBeFocused();
		},
	},
	'long': { options: { dataset: 'long' } },
	'constrained': { options: { frame: 'constrained' } },
};

/** Every accepted difference in ink: for an ink of upstream's, the inks the port may use instead. */
const inks: Record<Theme, Record<string, string[]>> = {
	light: {
		// The hint, the column headers, the summary and an excluded addition.
		'--theme-bui-text-subtle': ['--theme-bui-text-muted'],
		// An included removal.
		'--theme-bui-status-danger': ['--theme-bui-text-default'],
		// An included addition and the applied message.
		'--theme-bui-status-success': ['--theme-bui-status-success-text'],
		// The button.
		'--theme-bui-text-on-tone': ['--theme-bui-text-on-status'],
	},
	dark: {
		'--theme-bui-text-subtle': ['--theme-bui-text-muted'],
		'--theme-bui-status-danger': ['--theme-bui-text-default'],
		// The last is the button under the pointer.
		'--theme-bui-text-on-tone': ['--theme-bui-text-on-status', '--theme-bui-accent-contrast'],
	},
};

interface DrawnText {
	text: string;
	/** The text nodes that make up the text. */
	nodes: string[];
	color: string;
	/** The opacity of the box around the text's element, which is the pill for a category. */
	opacity: string;
}

/**
 * Every element of the frame that holds text of its own, with its ink, in
 * order. With `next`, each takes the ink, the fading and the text nodes at its
 * place in that list first. What is folded away is left out.
 */
async function drawnTexts(table: DiffTableDriver, next?: DrawnText[]): Promise<DrawnText[]> {
	return table.frame.evaluate((frame, next) => {
		const found: Array<{ element: HTMLElement; nodes: string[] }> = [];
		const visit = (element: Element): void => {
			const { display, opacity } = getComputedStyle(element);
			if (element.localName === 'style' || display === 'none' || opacity === '0') {
				return;
			}
			const nodes = [...element.childNodes].filter((node) => node instanceof Text).map(({ data }) => data);
			if (nodes.join('').trim() !== '' && element instanceof HTMLElement) {
				found.push({ element, nodes });
			}
			[...(element.shadowRoot ?? element).children].forEach(visit);
		};
		visit(frame);
		const opacityOf = ({ parentElement }: HTMLElement): string => parentElement ? getComputedStyle(parentElement).opacity : '';
		for (const [index, { nodes, color, opacity }] of (next ?? []).entries()) {
			const { element } = found[index];
			element.style.transition = 'none';
			element.style.color = color;
			element.replaceChildren(...nodes);
			if (element.parentElement && opacityOf(element) !== opacity) {
				element.parentElement.style.opacity = opacity;
			}
		}
		return found.map(({ element, nodes }, index) => ({ text: nodes.join('').trim(), nodes: next?.[index].nodes ?? nodes, color: getComputedStyle(element).color, opacity: opacityOf(element) }));
	}, next);
}

/** Checks that both sides draw the same texts, and that each difference in ink or fading is an accepted one. */
async function expectAcceptedInks(page: Page, theme: Theme, reference: DrawnText[], port: DrawnText[]): Promise<void> {
	const pairs = Object.entries(inks[theme]).flatMap(([from, to]) => to.map((ink) => [from, ink]));
	const computed = await computeIn(page, pairs.flat().map((ink) => ({ property: 'color', value: themeValue(ink, theme) })));
	const accepted = new Set(pairs.map((_, index) => `${computed[index * 2]} → ${computed[index * 2 + 1]}`));
	expect(port.map(({ text }) => text)).toEqual(reference.map(({ text }) => text));
	const differing = port.flatMap(({ text, color }, index) => color === reference[index].color ? [] : [{ text, pair: `${reference[index].color} → ${color}` }]);
	expect(differing.filter(({ pair }) => !accepted.has(pair)), 'inks that differ and are not accepted').toEqual([]);
	// Only the pills of included removals fade upstream, and nothing does on the port.
	const faded = reference.filter(({ opacity }) => opacity !== '1');
	expect(faded.filter(({ text, opacity }) => !['Classic', 'Retro'].includes(text) || opacity !== '0.55')).toEqual([]);
	expect(port.filter(({ opacity }) => opacity !== '1')).toEqual([]);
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
async function shoot(table: DiffTableDriver): Promise<Buffer> {
	await redrawPage(table.page);
	return table.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });
}

async function openState(page: Page, side: Side, theme: Theme, { options, at = stageTimes.complete, reach, keepPointer }: State): Promise<DiffTableDriver> {
	const table = await DiffTableDriver.openAtStart(page, side, { ...options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await table.advance(at);
	await animationsDone(page, { frames: false });
	await reach?.(table);
	if (!keepPointer) {
		await page.mouse.move(0, 0);
	}
	await animationsDone(page, { frames: false });
	await dropEndedAnimations(page);
	return table;
}

for (const width of [375, 1280]) {
	test.describe(`DiffTable screenshots at ${width}px`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of ['light', 'dark'] as const) {
			for (const [name, state] of Object.entries(states)) {
				test(`${theme} · ${width}px · ${name}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await openState(await context.newPage(), sides[0], theme, state);
					const referenceTexts = await drawnTexts(reference);
					const referenceShot = await shoot(reference);
					// Both pages share the context's clock, so the port's opens once the reference is done with it.
					const port = await openState(await context.newPage(), sides[1], theme, state);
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
