// Paired SearchList screenshots. In one run of the pinned Chromium, each case
// opens the React reference and the catalog page with the same viewport,
// frame, theme and state, screenshots the fixture frame on both, and compares
// the two images pixel by pixel. No image is stored between runs, so a case
// never compares against another platform's rendering (decision 0002).
//
// Every accepted difference is a rectangle with a pixel count and a channel
// limit, listed in `acceptedDifferences()` with its reason, and in
// docs/decisions/0005-search-list.md. When a comparison fails,
// the test attaches both images, a difference image, and the geometry and
// computed styles of the located elements on both sides.
//
// screenshots/ holds the reviewed reference and port images at 1280px, a
// record for review. They are never compared. After a reviewed change,
// refresh them with BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images
// only when it passes.

import { mkdirSync, writeFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { type Frame, SearchListDriver, type Side, type Theme } from '../../drivers/search-list.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { type Allowance, comparePngs } from '../../support/pixels.ts';
import { search02, search05, sevenItemsExpected } from './expected.ts';

const layouts: ReadonlyArray<{ name: string; width: number; frame: Frame }> = [
	{ name: '375px', width: 375, frame: 'default' },
	{ name: '1280px', width: 1280, frame: 'default' },
	{ name: 'constrained host', width: 1280, frame: 'constrained' },
];

const themes: readonly Theme[] = ['light', 'dark'];

/** The states each case reaches, with the same actions on both sides. */
const states: Record<string, (search: SearchListDriver) => Promise<void>> = {
	'initial': async (search) => {
		await search.expectResults(sevenItemsExpected.initialResults);
	},
	'filtered': async (search) => {
		await search.field.fill(search05.query);
		await search.expectResults(search05.resultsBefore);
	},
	'empty message': async (search) => {
		await search.field.fill(search02.unmatched);
		await expect(search.emptyTitle).toBeVisible();
	},
	'hovered result': async (search) => {
		await search.result(sevenItemsExpected.initialResults[1]).hover();
	},
	'focused result': async (search) => {
		await search.field.focus();
		await search.page.keyboard.press('Tab');
		expect(await search.focusPlace()).toBe(`result ${sevenItemsExpected.initialResults[0]}`);
	},
};

interface AcceptedDifference extends Allowance {
	reason: string;
}

/**
 * Differences accepted after review, for one case. Each allows a number of
 * pixels in one rectangle of the frame to differ by up to a channel limit.
 * Every other pixel must match exactly. Decision 0005 lists the same ones.
 */
function acceptedDifferences(layout: string): AcceptedDifference[] {
	return layout === 'constrained host'
		? [{
			x: 120, y: 44, width: 1, height: 2, channel: 1, pixels: 2,
			reason: 'In the 240px column, two pixels of the anti-aliased top-left corner of the card differ by one channel unit. '
				+ 'The geometry is identical, so this is rounding in the rasteriser.',
		}]
		: [];
}

/**
 * The port draws the empty message's hint in the muted ink, where upstream
 * uses the subtle one (decision 0005). Each side is first checked for its own
 * hint colour. Then, for the screenshot only, the port's located hint alone is
 * drawn in the subtle ink, so every other pixel of the hint, and every pixel of
 * everything else, must still match. The override is removed straight after.
 */
const hintInk = { reference: '--theme-bui-text-subtle', catalog: '--theme-bui-text-muted' } as const;

async function screenshotWithReferenceHintInk(search: SearchListDriver, side: Side, theme: Theme, take: () => Promise<Buffer>): Promise<Buffer> {
	const [own, reference] = await computeIn(search.page, [
		{ property: 'color', value: themeValue(hintInk[side], theme) },
		{ property: 'color', value: themeValue(hintInk.reference, theme) },
	]);
	await expect(search.emptyHint, `the ${side} hint is drawn in ${hintInk[side]}`).toHaveCSS('color', own);
	if (side === 'reference') {
		return take();
	}
	await search.emptyHint.evaluate((hint: HTMLElement, color) => hint.style.setProperty('color', color, 'important'), reference);
	try {
		return await take();
	} finally {
		await search.emptyHint.evaluate((hint: HTMLElement) => hint.style.removeProperty('color'));
	}
}

/**
 * The page shows through the frame's rounded corners. The reference page has
 * upstream's striped page background, which belongs to the site and not to the
 * component, so both pages paint one flat colour there during a screenshot.
 */
const pageBehindFrame = 'html, body { background: rgb(128 128 128) !important; }';

const styleProperties = [
	'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'color', 'background-color',
	'padding', 'border-radius', 'box-shadow', 'opacity', 'outline', 'outline-offset',
];

/**
 * Geometry relative to the frame, and computed styles, of every element the
 * driver locates, and the page's scrolling elements: in Chromium a scroller
 * anywhere on the page, such as a code block wider than its column, changes
 * the anti-aliasing of the frame's corners and icons by a few channel units.
 */
async function describeFixture(search: SearchListDriver): Promise<unknown> {
	const frame = await search.frame.boundingBox();
	const scrollers = await search.page.evaluate(() => [...document.body.querySelectorAll('*')]
		.filter((element) => {
			const style = getComputedStyle(element);
			return (element.scrollWidth > element.clientWidth && ['auto', 'scroll'].includes(style.overflowX))
				|| (element.scrollHeight > element.clientHeight && ['auto', 'scroll'].includes(style.overflowY));
		})
		.map((element) => `${element.localName}${element.id ? `#${element.id}` : ''}`));
	const located = {
		'field': search.field,
		'clear button': search.clearButton,
		'empty title': search.emptyTitle,
		'empty hint': search.emptyHint,
		...Object.fromEntries((await search.resultNames()).map((name) => [`result ${name}`, search.result(name)])),
	};
	const elements: Record<string, unknown> = {};
	for (const [name, locator] of Object.entries(located)) {
		if (!await locator.isVisible()) {
			continue;
		}
		const box = await locator.boundingBox();
		const styles = await locator.evaluate((element, properties) => {
			const computed = getComputedStyle(element);
			return Object.fromEntries(properties.map((property) => [property, computed.getPropertyValue(property)]));
		}, styleProperties);
		elements[name] = {
			box: box && frame ? { x: box.x - frame.x, y: box.y - frame.y, width: box.width, height: box.height } : null,
			styles,
		};
	}
	return { frame, scrollers, elements };
}

async function capture(page: Page, side: Side, theme: Theme, frame: Frame, state: string): Promise<{ shot: Buffer; search: SearchListDriver }> {
	const search = await SearchListDriver.open(page, side, { theme, frame });
	await states[state](search);
	await search.fontsReady();
	const take = (): Promise<Buffer> => search.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', style: pageBehindFrame });
	const shot = state === 'empty message' ? await screenshotWithReferenceHintInk(search, side, theme, take) : await take();
	return { shot, search };
}

for (const { name: layout, width, frame } of layouts) {
	test.describe(`SearchList screenshots at ${layout}`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of themes) {
			for (const state of Object.keys(states)) {
				const key = `${theme} · ${layout} · ${state}`;
				test(`${key}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await capture(await context.newPage(), 'reference', theme, frame, state);
					const port = await capture(await context.newPage(), 'catalog', theme, frame, state);

					const accepted = acceptedDifferences(layout);
					const comparison = await comparePngs(port.search.page, reference.shot, port.shot, accepted);
					if (comparison.differing > 0) {
						const info = test.info();
						await info.attach('reference.png', { body: reference.shot, contentType: 'image/png' });
						await info.attach('port.png', { body: port.shot, contentType: 'image/png' });
						if (comparison.diff) {
							await info.attach('difference.png', { body: comparison.diff, contentType: 'image/png' });
						}
						await info.attach('geometry-and-styles.json', {
							body: JSON.stringify({
								sizes: comparison.sizes,
								accepted: accepted.map((difference, index) => ({ ...difference, used: comparison.allowed[index] })),
								reference: await describeFixture(reference.search),
								port: await describeFixture(port.search),
							}, null, '\t'),
							contentType: 'application/json',
						});
					}
					expect(comparison.sizes.second, 'the port frame has the reference frame\'s size').toEqual(comparison.sizes.first);
					expect(comparison.differing, `pixels that differ outside the accepted differences, by up to ${comparison.largest} per channel, within ${JSON.stringify(comparison.region)}`).toBe(0);
					if (process.env.BUI_SAVE_ACCEPTED_SCREENSHOTS && layout === '1280px') {
						const folder = new URL('./screenshots/', import.meta.url);
						mkdirSync(folder, { recursive: true });
						const name = `${theme}-${state.replaceAll(' ', '-')}`;
						writeFileSync(new URL(`${name}.reference.png`, folder), reference.shot);
						// The record shows the port's real hint colour, without the screenshot's override.
						const actual = await port.search.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', style: pageBehindFrame });
						writeFileSync(new URL(`${name}.port.png`, folder), actual);
					}
				});
			}
		}
	});
}
