// Paired FilterTable screenshots. In one run of the pinned Chromium, each case
// opens the React reference and the catalog page with the same viewport, theme
// and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs (decision 0002).
//
// The port draws the pills and the counts of the chips that are not selected
// in other inks than upstream, for contrast, and its counts follow the rows,
// where upstream's are fixed (decision 0022). Each side is first checked for
// its own inks. Then, for the screenshot only, the port shows the reference's
// inks and counts, so every pixel must match.
//
// screenshots/ holds the reviewed images at 1280px, a record for review that
// is never compared. After a reviewed change, refresh them with
// BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images only when it passes.

import { writeFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { FilterTableDriver, type FixtureOptions, type Side, type Theme } from '../../drivers/filter-table.ts';
import { animationsDone, framesDrawn } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { comparePngs } from '../../support/pixels.ts';
import { demo } from './dataset.ts';

interface State {
	options?: FixtureOptions;
	/** Reaches the state with the same actions on both sides. */
	reach?: (table: FilterTableDriver) => Promise<void>;
	/** The pointer stays where `reach` put it. */
	keepPointer?: boolean;
}

const states: Record<string, State> = {
	'all': {},
	'to do': { reach: (table) => table.chip('To do').click() },
	'in progress': { reach: (table) => table.chip('In Progress').click() },
	'completed': { reach: (table) => table.chip('Completed').click() },
	'no matching row': {
		reach: async (table) => {
			await table.setRows(demo.rows.filter(({ status }) => status !== 'done'));
			await table.chip('Completed').click();
		},
	},
	'hovered chip': { keepPointer: true, reach: (table) => table.chip('In Progress').hover() },
	'hovered row': { keepPointer: true, reach: (table) => table.rows.nth(1).hover() },
	'focused chip': {
		reach: async (table) => {
			await table.chip('All').focus();
			await table.page.keyboard.press('Tab');
			await expect(table.chip('To do')).toBeFocused();
		},
	},
	'focused region': {
		reach: async (table) => {
			await table.chip('Completed').focus();
			await table.page.keyboard.press('Tab');
			await expect(table.region).toBeFocused();
		},
	},
	'repeated, blank and long texts': { options: { dataset: 'unusual' } },
	'constrained frame': { options: { frame: 'constrained' } },
	'constrained frame, scrolled': {
		options: { frame: 'constrained' },
		reach: (table) => table.region.evaluate((region) => {
			region.scrollLeft = region.scrollWidth;
		}),
	},
};

/** How a side draws the texts that differ on purpose: each chip's count and each row's pill, in order. */
interface Drawn {
	counts: Array<{ text: string; color: string }>;
	pills: string[];
}

async function drawn(table: FilterTableDriver): Promise<Drawn> {
	const texts = (nodes: Locator): Promise<Drawn['counts']> => nodes.evaluateAll((nodes) =>
		nodes.map((node) => ({ text: node.textContent ?? '', color: getComputedStyle(node).color })));
	await expect(table.chipCounts).toHaveCount(await table.chips.count());
	await expect(table.pills).toHaveCount(await table.rows.count());
	return {
		counts: await texts(table.chipCounts),
		pills: (await texts(table.pills)).map(({ color }) => color),
	};
}

/** Checks that a side draws its counts and pills in its own inks. */
async function expectOwnInks(table: FilterTableDriver, side: Side, theme: Theme, { counts, pills }: Drawn): Promise<void> {
	const [text, muted, subtle] = await computeIn(table.page, ['--theme-bui-text-default', '--theme-bui-text-muted', '--theme-bui-text-subtle']
		.map((name) => ({ property: 'color', value: themeValue(name, theme) })));
	const pressed = await table.chips.evaluateAll((chips) => chips.map((chip) => chip.getAttribute('aria-pressed') === 'true'));
	expect(counts.map(({ color }) => color), `count inks on the ${side}`).toEqual(pressed.map((selected) => side === 'catalog' || selected ? muted : subtle));
	for (const pill of pills) {
		if (side === 'catalog') {
			expect(pill).toBe(text);
		} else {
			expect(pill).not.toBe(text);
		}
	}
}

/** Draws the port's counts and pills as the reference draws them. */
async function drawLike(table: FilterTableDriver, { counts, pills }: Drawn): Promise<void> {
	await table.chipCounts.evaluateAll((nodes, counts) => nodes.forEach((node, index) => {
		node.textContent = counts[index].text;
		(node as HTMLElement).style.color = counts[index].color;
	}), counts);
	await table.pills.evaluateAll((nodes, pills) => nodes.forEach((node, index) => {
		(node as HTMLElement).style.color = pills[index];
	}), pills);
}

/**
 * Leaves the frame alone on both pages, 32px from the top on one flat colour.
 * The pages differ around it, and Chromium anti-aliases by where the frame
 * lies on the page (decision 0014).
 */
const frameAlone = [
	'html, body { background: rgb(128 128 128) !important; }',
	'.fixture-page { align-items: flex-start !important; }',
	'.page-header, main:not(.fixture-page) > :not(.fixture-section) { display: none !important; }',
].join('\n');

/**
 * A screenshot of the frame, drawn afresh. After a change Chromium draws again
 * only the part that changed, and anti-aliases a glyph or a corner at the edge
 * of that part a shade apart. In a layer of its own, made for the screenshot
 * on both sides, the frame is drawn in one go. At 375px the strip of chips and
 * the table scroll, and Chromium keeps the contents of a scrolling box apart,
 * so those get a layer too.
 */
async function shoot(table: FilterTableDriver): Promise<Buffer> {
	const setLayers = async (value: string): Promise<void> => {
		await table.frame.evaluate((frame, value) => frame.style.setProperty('will-change', value), value);
		for (const contents of [table.chips, table.table]) {
			await contents.evaluateAll((nodes, value) => nodes.forEach((node) => {
				let box = node.parentElement;
				while (box && getComputedStyle(box).overflowX !== 'auto') {
					box = box.parentElement;
				}
				if (box && box.scrollWidth > box.clientWidth) {
					(node as HTMLElement).style.setProperty('will-change', value);
				}
			}), value);
		}
		await framesDrawn(table.page);
	};
	await setLayers('transform');
	const shot = await table.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });
	await setLayers('');
	return shot;
}

async function openState(page: Page, side: Side, theme: Theme, { options, reach, keepPointer }: State): Promise<{ table: FilterTableDriver; own: Drawn }> {
	const table = await FilterTableDriver.open(page, side, { ...options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await reach?.(table);
	if (!keepPointer) {
		await page.mouse.move(0, 0);
	}
	await animationsDone(page);
	const own = await drawn(table);
	await expectOwnInks(table, side, theme, own);
	return { table, own };
}

for (const width of [375, 1280]) {
	test.describe(`FilterTable screenshots at ${width}px`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of ['light', 'dark'] as const) {
			for (const [name, state] of Object.entries(states)) {
				test(`${theme} · ${width}px · ${name}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await openState(await context.newPage(), 'reference', theme, state);
					const referenceShot = await shoot(reference.table);
					const port = await openState(await context.newPage(), 'catalog', theme, state);
					// The record shows the port's real inks and counts.
					const record = await shoot(port.table);
					await drawLike(port.table, reference.own);
					const portShot = await shoot(port.table);

					const comparison = await comparePngs(port.table.page, referenceShot, portShot);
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
						const file = `${theme}-${name.replaceAll(',', '').replaceAll(' ', '-')}`;
						writeFileSync(new URL(`./screenshots/${file}.reference.png`, import.meta.url), referenceShot);
						writeFileSync(new URL(`./screenshots/${file}.port.png`, import.meta.url), record);
					}
				});
			}
		}
	});
}
