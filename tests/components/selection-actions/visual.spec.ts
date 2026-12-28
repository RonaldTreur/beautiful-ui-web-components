// Paired SelectionActions screenshots. In one run of the pinned Chromium, each
// case opens the React reference and the catalog page with the same viewport,
// theme and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs, so a case never
// compares against another platform's rendering (decision 0002).
//
// The port draws the field's placeholder and Try again in another ink than
// upstream, for contrast (decision 0031). For the screenshot only, those two
// are drawn on the port as the reference draws them, so every other pixel must
// still match. The override is removed straight after, and each side is then
// checked for its own ink.
//
// The light highlight is a mix of two colors. The package's build writes it
// in whole steps of 8 bits, and the reference keeps the fraction. The two fill
// alike, and the edges of the letters on them differ by one step. So both are
// checked to be the same color in whole steps, and the port takes the
// reference's fraction for the screenshot. No other difference is accepted.
//
// screenshots/ holds the reviewed reference and port images at 1280px, a
// record for review. They are never compared. After a reviewed change,
// refresh them with BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images
// only when it passes.

import { mkdirSync, writeFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { type FixtureOptions, type Geometry, SelectionActionsDriver, type Side, type Theme } from '../../drivers/selection-actions.ts';
import { animationsDone, dropEndedAnimations, redrawPage } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { comparePngs } from '../../support/pixels.ts';
import { select03, select07 } from './expected.ts';

const layouts: ReadonlyArray<{ name: string; width: number }> = [
	{ name: '375px', width: 375 },
	{ name: '1280px', width: 1280 },
];

const themes: readonly Theme[] = ['light', 'dark'];

interface State {
	options?: FixtureOptions;
	/** Reaches the state from the finished start, with the same actions on both sides. */
	reach: (selection: SelectionActionsDriver) => Promise<void>;
	/** The pointer rests on Try again, which both sides then draw in the muted ink. */
	retryUnderPointer?: true;
}

/** Presses a button by script, which works for one that the bar cuts off at 375px, and leaves the pointer out of the way. */
async function press(selection: SelectionActionsDriver, name: string): Promise<void> {
	await selection.button(name).evaluate((button: HTMLElement) => button.click());
	await selection.settle();
}

async function run(selection: SelectionActionsDriver): Promise<void> {
	await press(selection, 'Improve');
	await selection.finish();
}

const states: Record<string, State> = {
	'idle': { reach: async () => undefined },
	'hovered action': {
		reach: async (selection) => {
			await selection.button('Improve').hover();
		},
	},
	'expanded': { reach: (selection) => press(selection, 'Show more actions') },
	'typed draft': { reach: (selection) => selection.type(select07.typed.trim()) },
	'thinking': { reach: (selection) => press(selection, 'Improve') },
	'part of the rewrite': {
		reach: async (selection) => {
			await press(selection, 'Improve');
			await selection.finishTo(select03.partialTicks);
		},
	},
	'result': { reach: run },
	'hovered Keep': {
		reach: async (selection) => {
			await run(selection);
			await selection.button('Keep').hover();
		},
	},
	'hovered Try again': {
		retryUnderPointer: true,
		reach: async (selection) => {
			await run(selection);
			await selection.button('Try again').hover();
		},
	},
	'focused Discard': {
		reach: async (selection) => {
			await run(selection);
			// By keyboard, from the button before it, so the focus ring shows.
			await selection.button('Keep').focus();
			await selection.key('Tab');
			expect(await selection.focusPlace()).toBe('button Discard');
		},
	},
	'long texts': { options: { dataset: 'long' }, reach: async () => undefined },
	'long texts expanded': { options: { dataset: 'long' }, reach: (selection) => press(selection, 'Show more actions') },
	'constrained frame': { options: { frame: 'constrained' }, reach: async () => undefined },
};

/**
 * Draws the port as the reference: the placeholder and Try again in upstream's
 * subtle ink, and the highlight in `highlight`, the reference's tint. It is in
 * force before the state is reached. Later it would redraw a part of the bar
 * on one side only, and leave the edges there a shade apart. Under the pointer
 * both sides draw Try again alike, so it is left alone. Returns what takes it
 * away again.
 */
async function drawAsReference(selection: SelectionActionsDriver, theme: Theme, state: State, highlight: string): Promise<() => Promise<void>> {
	const [subtle] = await computeIn(selection.page, [{ property: 'color', value: themeValue('--theme-bui-text-subtle', theme) }]);
	await selection.element.evaluate((element, { subtle, overrideRetry, highlight }) => {
		element.style.setProperty('--theme-bui-surface-highlight', highlight);
		const style = document.createElement('style');
		style.textContent = `input::placeholder { color: ${subtle} !important; }`
			+ (overrideRetry ? ` [aria-label="Try again"] { color: ${subtle} !important; }` : '');
		style.dataset.override = '';
		element.shadowRoot?.append(style);
	}, { subtle, overrideRetry: !state.retryUnderPointer, highlight });
	return async () => {
		await selection.element.evaluate((element) => {
			element.style.removeProperty('--theme-bui-surface-highlight');
			element.shadowRoot?.querySelector('style[data-override]')?.remove();
		});
		await animationsDone(selection.page, { frames: false });
	};
}

/** Checks that a side draws the placeholder and Try again in its own ink: upstream in the subtle ink, the port in the muted one. */
async function expectOwnInks(selection: SelectionActionsDriver, side: Side, theme: Theme, state: State): Promise<void> {
	const [subtle, muted] = await computeIn(selection.page, [
		{ property: 'color', value: themeValue('--theme-bui-text-subtle', theme) },
		{ property: 'color', value: themeValue('--theme-bui-text-muted', theme) },
	]);
	const own = side === 'catalog' ? muted : subtle;
	if (await selection.field.isVisible()) {
		expect(await selection.field.evaluate((field) => getComputedStyle(field, '::placeholder').color), `the ${side}'s placeholder`).toBe(own);
	}
	const retry = selection.button('Try again');
	if (await retry.isVisible()) {
		await expect(retry, `the ${side}'s Try again`).toHaveCSS('color', state.retryUnderPointer ? muted : own);
	}
}

/**
 * The page shows through the frame's rounded corners. The reference page has
 * upstream's striped page background, which belongs to the page and not to
 * the component, so both pages paint one flat colour there during a screenshot.
 */
const pageBehindFrame = 'html, body { background: rgb(128 128 128) !important; }';

/**
 * Leaves the frame alone on both pages, 32px from the top. The reference page
 * centres its frame in the viewport, and the catalog page has its heading above
 * the frame and its documentation below, so the frame would sit on other
 * fractions of a pixel, and on other tiles of the page, on each side.
 */
const frameAlone = [
	'.fixture-page { align-items: flex-start !important; }',
	'.page-header, main:not(.fixture-page) > :not(.fixture-section), .fixture-log { display: none !important; }',
].join('\n');

async function take(selection: SelectionActionsDriver): Promise<Buffer> {
	return selection.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', style: pageBehindFrame });
}

/** The highlighted part's computed background. */
async function highlightTint(selection: SelectionActionsDriver): Promise<string> {
	return selection.scope.evaluate((scope) => {
		const parts = window.selectionParts?.(scope);
		return parts ? getComputedStyle(parts.highlight).backgroundColor : '';
	});
}

/** A computed color with its sRGB channels in whole steps of 8 bits. Any other color stays as it is. */
function inWholeSteps(color: string): string {
	const channels = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)\)$/.exec(color)?.slice(1);
	return channels ? `rgb(${channels.map((channel) => Math.min(255, Math.round(Number(channel) * 255))).join(', ')})` : color;
}

interface Capture {
	shot: Buffer;
	selection: SelectionActionsDriver;
	/** The highlight's own color. */
	tint: string;
	geometry: Geometry;
}

/** `highlight` is the reference's tint, for the port. */
async function capture(page: Page, side: Side, theme: Theme, state: State, highlight?: string): Promise<Capture> {
	const selection = await SelectionActionsDriver.openPaused(page, side, { ...state.options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	const tint = await highlightTint(selection);
	const restore = highlight === undefined ? undefined : await drawAsReference(selection, theme, state, highlight);
	await selection.sizesReported();
	await selection.settle();
	await state.reach(selection);
	// The clock is stopped, so the page draws no frames of its own to wait for.
	await animationsDone(page, { frames: false });
	const geometry = await selection.geometry();
	// The bar's entrance has ended, and would keep the bar in a layer of its own.
	await dropEndedAnimations(page);
	await redrawPage(page);
	const shot = await take(selection);
	await restore?.();
	await expectOwnInks(selection, side, theme, state);
	return { shot, selection, tint, geometry };
}

for (const { name: layout, width } of layouts) {
	test.describe(`SelectionActions screenshots at ${layout}`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of themes) {
			for (const [name, state] of Object.entries(states)) {
				test(`${theme} · ${layout} · ${name}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await capture(await context.newPage(), 'reference', theme, state);
					const port = await capture(await context.newPage(), 'catalog', theme, state, reference.tint);
					expect(port.geometry, 'the bar and the highlight lie where the reference has them').toEqual(reference.geometry);
					expect(port.tint, 'the highlight has the reference\'s color').toBe(inWholeSteps(reference.tint));

					const comparison = await comparePngs(port.selection.page, reference.shot, port.shot);
					if (comparison.differing > 0) {
						const info = test.info();
						await info.attach('reference.png', { body: reference.shot, contentType: 'image/png' });
						await info.attach('port.png', { body: port.shot, contentType: 'image/png' });
						if (comparison.diff) {
							await info.attach('difference.png', { body: comparison.diff, contentType: 'image/png' });
						}
						await info.attach('comparison.json', {
							body: JSON.stringify({
								sizes: comparison.sizes,
								region: comparison.region,
								largest: comparison.largest,
								geometry: port.geometry,
							}, null, '\t'),
							contentType: 'application/json',
						});
					}
					expect(comparison.sizes.second, 'the port frame has the reference frame\'s size').toEqual(comparison.sizes.first);
					expect(comparison.differing, `pixels that differ, by up to ${comparison.largest} per channel, within ${JSON.stringify(comparison.region)}`).toBe(0);
					if (process.env.BUI_SAVE_ACCEPTED_SCREENSHOTS && layout === '1280px') {
						const folder = new URL('./screenshots/', import.meta.url);
						mkdirSync(folder, { recursive: true });
						const file = `${theme}-${name.replaceAll(' ', '-')}`;
						writeFileSync(new URL(`${file}.reference.png`, folder), reference.shot);
						// The record shows the port's real inks, without the screenshot's override.
						writeFileSync(new URL(`${file}.port.png`, folder), await take(port.selection));
					}
				});
			}
		}
	});
}
