// Paired CodeBlock screenshots. In one run of the pinned Chromium, each case
// opens the React reference and the catalog page with the same viewport, theme
// and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs (decision 0002).
//
// The port draws some texts in other inks than upstream, for contrast
// (decision 0023). `inks` lists every pair of inks that may differ, and each
// text of each case is checked against it. Then, for the screenshot only, the
// port's texts take the reference's inks, so every pixel must match.
//
// screenshots/ holds the reviewed images at 1280px, a record for review that
// is never compared. After a reviewed change, refresh them with
// BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images only when it passes.

import { writeFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { CodeBlockDriver, type FixtureOptions, type Side, type Theme, keepCopied, replaceClipboard } from '../../drivers/code-block.ts';
import { animationsDone, framesDrawn } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { comparePngs } from '../../support/pixels.ts';

interface State {
	options?: FixtureOptions;
	/** Reaches the state with the same actions on both sides. */
	reach?: (block: CodeBlockDriver) => Promise<void>;
	/** The pointer stays where `reach` put it. */
	keepPointer?: boolean;
}

const copy = async (block: CodeBlockDriver): Promise<void> => {
	await block.copyButton.click();
	await expect(block.copyButton).toHaveText('Copied');
};

const states: Record<string, State> = {
	'code': {},
	'diff': { options: { variant: 'diff' } },
	'hovered copy': { keepPointer: true, reach: (block) => block.copyButton.hover() },
	'copied': { reach: copy },
	'copied under the pointer': { keepPointer: true, reach: copy },
	'focused copy': {
		reach: async (block) => {
			await block.copyButton.focus();
			// A key press makes the focus one that shows.
			await block.page.keyboard.press('Shift');
		},
	},
	'long code': { options: { dataset: 'wrapping' } },
	'long diff': { options: { dataset: 'wrapping', variant: 'diff' } },
	'unusual code': { options: { dataset: 'unusual' } },
	'unusual diff': { options: { dataset: 'unusual', variant: 'diff' } },
	'constrained code': { options: { frame: 'constrained' } },
	'constrained diff': { options: { frame: 'constrained', variant: 'diff' } },
};

/** Every accepted difference: for an ink of upstream's, the inks the port may use instead. */
const inks: Record<Theme, Record<string, string[]>> = {
	light: {
		// Line numbers and the resting Copy text.
		'--theme-bui-text-subtle': ['--theme-bui-text-muted'],
		// The counts, the numbers of changed rows and "Copied".
		'--theme-bui-status-success': ['--theme-bui-text-default'],
		'--theme-bui-status-danger': ['--theme-bui-text-default'],
		// Strings and numbers.
		'--theme-bui-status-warning': ['--theme-bui-text-literal'],
		// Keywords on a tint or a highlight.
		'--theme-bui-accent-text': ['--theme-bui-text-default'],
		// Plain code in a highlight.
		'--theme-bui-text-muted': ['--theme-bui-text-default'],
	},
	dark: {
		'--theme-bui-text-subtle': ['--theme-bui-text-muted'],
		// The number of a removed row.
		'--theme-bui-status-danger': ['--theme-bui-text-default'],
		// Strings and numbers in a highlight.
		'--theme-bui-status-warning': [`color-mix(in oklab, ${themeValue('--theme-bui-text-literal', 'dark')} 75%, ${themeValue('--theme-bui-text-default', 'dark')})`],
		'--theme-bui-text-muted': ['--theme-bui-text-default'],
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
async function drawnTexts(block: CodeBlockDriver, next?: DrawnText[]): Promise<DrawnText[]> {
	return block.frame.evaluate((frame, next) => {
		const texts: Text[] = [];
		const visit = (node: Node): void => {
			if (node instanceof Text) {
				if (node.data.trim() !== '' || node.parentElement?.closest('code')) {
					texts.push(node);
				}
			} else if (node instanceof Element) {
				const { display, clipPath } = getComputedStyle(node);
				// The port's texts for assistive technology are clipped away.
				if (display !== 'none' && clipPath === 'none' && node.localName !== 'style') {
					(node.shadowRoot ?? node).childNodes.forEach(visit);
				}
			}
		};
		visit(frame);
		const read = (): Array<{ text: string; color: string }> => texts.map((text) => ({
			text: text.data,
			color: text.parentElement ? getComputedStyle(text.parentElement).color : '',
		}));
		if (next) {
			for (const [index, text] of texts.entries()) {
				const { color } = next[index];
				const button = text.parentElement?.closest('button');
				if (button) {
					// Its icon takes the button's ink too.
					button.style.transition = 'none';
					button.style.color = color;
				} else {
					const ink = document.createElement('span');
					ink.style.color = color;
					text.replaceWith(ink);
					ink.append(text);
				}
			}
		}
		return read();
	}, next);
}

/** Checks that both sides draw the same texts, and that each ink that differs is an accepted difference. */
async function expectAcceptedInks(page: Page, theme: Theme, reference: DrawnText[], port: DrawnText[]): Promise<void> {
	const value = (ink: string): string => ink.startsWith('--') ? themeValue(ink, theme) : ink;
	const pairs = Object.entries(inks[theme]).flatMap(([from, to]) => to.map((ink) => [from, ink]));
	const computed = await computeIn(page, pairs.flat().map((ink) => ({ property: 'color', value: value(ink) })));
	const accepted = new Set(pairs.map((_, index) => `${computed[index * 2]} → ${computed[index * 2 + 1]}`));
	expect(port.map(({ text }) => text)).toEqual(reference.map(({ text }) => text));
	const differing = port.flatMap(({ text, color }, index) => color === reference[index].color ? [] : [{ text, pair: `${reference[index].color} → ${color}` }]);
	expect(differing.filter(({ pair }) => !accepted.has(pair)), 'inks that differ and are not accepted').toEqual([]);
}

/**
 * Leaves the frame alone on both pages, 32px from the top on one flat colour.
 * The pages differ around it, and Chromium anti-aliases by where the frame
 * lies on the page (decision 0014).
 */
const frameAlone = [
	'html, body { background: rgb(128 128 128) !important; }',
	'.fixture-page { align-items: flex-start !important; }',
	'.fixture-log, .page-header, main:not(.fixture-page) > :not(.fixture-section) { display: none !important; }',
].join('\n');

/** A screenshot of the frame, drawn afresh in a layer made for it, so what was drawn before leaves no trace (decision 0022). */
async function shoot(block: CodeBlockDriver): Promise<Buffer> {
	const setLayer = async (value: string): Promise<void> => {
		await block.frame.evaluate((frame, value) => frame.style.setProperty('will-change', value), value);
		await framesDrawn(block.page);
	};
	await setLayer('transform');
	const shot = await block.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });
	await setLayer('');
	return shot;
}

async function openState(page: Page, side: Side, theme: Theme, { options, reach, keepPointer }: State): Promise<CodeBlockDriver> {
	await replaceClipboard(page, 'record');
	await keepCopied(page);
	const block = await CodeBlockDriver.open(page, side, { ...options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await reach?.(block);
	if (!keepPointer) {
		await page.mouse.move(0, 0);
	}
	await animationsDone(page);
	return block;
}

for (const width of [375, 1280]) {
	test.describe(`CodeBlock screenshots at ${width}px`, () => {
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
