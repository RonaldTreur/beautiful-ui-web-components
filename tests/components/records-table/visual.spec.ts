// Paired RecordsTable screenshots. In one run of the pinned Chromium, each
// case opens the React reference and the catalog page with the same viewport,
// theme and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs (decision 0002).
//
// The port draws some texts in other inks than upstream, for contrast, and has
// no buttons in its last header cell yet (decision 0034). Each text is first
// checked: its ink is the reference's, or the one the port has in its place.
// Then, for the screenshot only, the port's texts take the reference's inks
// and the reference's two buttons are hidden, so every pixel must match but
// for the shades of the gutter below.
//
// screenshots/ holds the reviewed images at 1280px, a record for review that
// is never compared. After a reviewed change, refresh them with
// BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images only when it passes.

import { writeFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { type FixtureOptions, RecordsTableDriver, type Side, type Theme } from '../../drivers/records-table.ts';
import { animationsDone, framesDrawn, redrawPage } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { type Allowance, comparePngs } from '../../support/pixels.ts';

interface State {
	options?: FixtureOptions;
	/** Reaches the state with the same actions on both sides. */
	reach?: (table: RecordsTableDriver) => Promise<void>;
	/** The pointer stays where `reach` put it. */
	keepPointer?: boolean;
}

const scrolledRight = (table: RecordsTableDriver): Promise<void> => table.region.evaluate((region) => {
	region.scrollLeft = region.scrollWidth;
});

const states: Record<string, State> = {
	'demo': {},
	'scrolled right': { reach: scrolledRight },
	'scrolled down': {
		reach: (table) => table.region.evaluate((region) => {
			region.scrollTop = region.scrollHeight;
		}),
	},
	'sorted': {
		reach: async (table) => {
			// By keyboard, as the first column can cover the button.
			await table.sortButton('Connection strength').press('Enter');
			await table.sortButton('Connection strength').press('Enter');
			// Each side scrolls the button into view in its own way.
			await scrolledRight(table);
		},
	},
	'hovered row': { keepPointer: true, reach: (table) => table.rows.nth(2).hover({ position: { x: 100, y: 10 } }) },
	'selected rows': {
		reach: async (table) => {
			await table.press({ row: 'Aurora Scoops — Reykjavík' });
			await table.press({ row: 'Cacao Norte — Oaxaca' });
		},
	},
	'all rows selected': { reach: (table) => table.press('all') },
	'hovered handle': {
		keepPointer: true,
		reach: (table) => table.handle('Company').hover({ position: { x: 3, y: 15 } }),
	},
	'resized': { reach: (table) => table.drag('Categories', -155) },
	'focused region': {
		reach: async (table) => {
			await table.page.keyboard.press('Shift');
			await table.region.focus();
		},
	},
	'constrained frame': { options: { frame: 'constrained' } },
	'filled': { options: { fill: true } },
	'sixty rows': { options: { dataset: 'sixty' } },
};

/**
 * The gutter, where Chromium draws the check marks, and in the dark theme the
 * row numbers, up to one shade apart. On Linux it also draws up to four pixels
 * at the corners of a check box two shades apart (decision 0034). A
 * constrained frame puts the gutter up to 108px further.
 */
const gutterShade = (isConstrained: boolean): Allowance[] => {
	const gutter = { x: 0, y: 0, width: isConstrained ? 168 : 60, height: 500 };
	return [{ ...gutter, channel: 1, pixels: 600 }, { ...gutter, channel: 2, pixels: 4 }];
};

interface Ink {
	text: string;
	color: string;
}

/**
 * Every text that shows in the table, in order and without its spaces, with its color. With `inks`,
 * each takes the color at its place there. The color goes on the button around
 * a text, which colors its icon too.
 */
async function texts(table: RecordsTableDriver, inks?: readonly Ink[]): Promise<Ink[]> {
	return table.region.evaluate((region, inks) => {
		const found: Ink[] = [];
		let last: Element | null = null;
		const walker = document.createTreeWalker(region, NodeFilter.SHOW_TEXT);
		while (walker.nextNode()) {
			const text = walker.currentNode.textContent?.trim();
			const parent = walker.currentNode.parentElement;
			if (text && parent?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && getComputedStyle(parent).clipPath === 'none') {
				if (parent === last) {
					// React writes the parts of one text as nodes of their own.
					found[found.length - 1].text += text.replaceAll(' ', '');
					continue;
				}
				last = parent;
				const colored = parent.closest('button') ?? parent;
				if (inks) {
					colored.style.transition = 'none';
					colored.style.color = inks[found.length].color;
				}
				found.push({ text: text.replaceAll(' ', ''), color: getComputedStyle(colored).color });
			}
		}
		return found;
	}, inks);
}

/** Checks each text of the port: it is the reference's, in the same ink or in the one decision 0034 puts in its place. */
async function expectOwnInks(page: Page, theme: Theme, reference: readonly Ink[], port: readonly Ink[]): Promise<void> {
	expect(port.map(({ text }) => text)).toEqual(reference.map(({ text }) => text));
	const value = (name: string): string => themeValue(`--theme-bui-${name}`, theme);
	const [strong, muted, subtle, link, tintedLink] = await computeIn(page, [
		value('text-default'),
		value('text-muted'),
		value('text-subtle'),
		value('accent-text'),
		`color-mix(in srgb, ${value('accent-text')} 90%, ${value('text-default')})`,
	].map((value) => ({ property: 'color', value })));
	for (const [index, { text, color }] of port.entries()) {
		const own = reference[index].color;
		// What else differs is a tag, whose ink upstream mixes from its hue, and a link on a tinted row.
		expect(own === link ? [link, tintedLink] : [own === subtle ? muted : /^color\(/.test(own) ? strong : own], `the ink of "${text}"`).toContain(color);
	}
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
 * Makes Chromium draw every cell again, as redrawPage() does for the page.
 * The cells that stay in view are in layers of their own, which that leaves as
 * they are. It seems that a new ink draws only a part of such a layer again,
 * and that what lies at the edge of that part is anti-aliased a shade apart.
 */
async function redrawCells(table: RecordsTableDriver): Promise<void> {
	const cells = table.region.getByRole('cell').or(table.region.getByRole('columnheader'));
	const set = (property: string, value: string): Promise<void> => cells.evaluateAll((cells, [property, value]) => {
		for (const cell of cells as HTMLElement[]) {
			cell.style.setProperty(property, value, 'important');
		}
	}, [property, value]);
	await set('transition', 'none');
	for (const background of ['rgb(127 127 127)', '']) {
		await set('background', background);
		await framesDrawn(table.page);
	}
	await set('transition', '');
}

/**
 * A screenshot of the frame, drawn afresh. Chromium keeps the contents of a
 * scrolling box apart, so the table is drawn afresh in a layer made for the
 * screenshot, and the rest with the whole page.
 */
async function shoot(table: RecordsTableDriver): Promise<Buffer> {
	const setLayer = (value: string): Promise<void> => table.scope.getByRole('table').evaluate((table, value) => {
		table.style.willChange = value;
	}, value);
	await setLayer('transform');
	await framesDrawn(table.page);
	await redrawPage(table.page);
	await redrawCells(table);
	const shot = await table.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });
	await setLayer('');
	return shot;
}

async function openState(page: Page, side: Side, theme: Theme, { options, reach, keepPointer }: State): Promise<RecordsTableDriver> {
	const table = await RecordsTableDriver.open(page, side, { ...options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await reach?.(table);
	if (!keepPointer) {
		await page.mouse.move(0, 0);
	}
	await animationsDone(page);
	return table;
}

// On Linux, Chromium draws the initials of the port with coloured edges (LCD
// anti-aliasing) and those of the reference in greys, so here both sides draw
// all text in greys (decision 0034).
test.use({
	launchOptions: [
		async ({ browserName }, use) => use(browserName === 'chromium' ? { args: ['--disable-lcd-text'] } : {}),
		{ scope: 'worker' },
	],
});

for (const width of [375, 1280]) {
	test.describe(`RecordsTable screenshots at ${width}px`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of ['light', 'dark'] as const) {
			for (const [name, state] of Object.entries(states)) {
				test(`${theme} · ${width}px · ${name}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await openState(await context.newPage(), 'reference', theme, state);
					const inks = await texts(reference);
					const referenceRecord = await shoot(reference);
					for (const button of ['New property', 'Table options']) {
						await reference.scope.getByRole('button', { name: button }).evaluate((button) => {
							button.style.visibility = 'hidden';
						});
					}
					const referenceShot = await shoot(reference);

					const port = await openState(await context.newPage(), 'catalog', theme, state);
					const record = await shoot(port);
					await expectOwnInks(port.page, theme, inks, await texts(port));
					await texts(port, inks);
					const portShot = await shoot(port);

					const comparison = await comparePngs(port.page, referenceShot, portShot, gutterShade(state.options?.frame === 'constrained'));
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
						writeFileSync(new URL(`./screenshots/${file}.reference.png`, import.meta.url), referenceRecord);
						writeFileSync(new URL(`./screenshots/${file}.port.png`, import.meta.url), record);
					}
				});
			}
		}
	});
}
