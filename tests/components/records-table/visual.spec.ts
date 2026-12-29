// Paired RecordsTable screenshots. In one run of the pinned Chromium, each
// case opens the React reference and the catalog page with the same viewport,
// theme and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs (decision 0002).
//
// The port draws some texts in other inks than upstream, for contrast, and has
// no buttons in its last header cell yet (decision 0038). Each text is first
// checked: its ink is the reference's, or the one the port has in its place.
// Then, for the screenshot only, the port's texts take the reference's inks
// and the reference's two buttons are hidden, so every pixel must match but
// for the shades of the gutter below.
//
// With a panel open the whole viewport is compared, as the panel is outside
// the frame. Nothing has focus in those images: the port moves focus into the
// panel and shows it there, and upstream leaves it on the header. Where the
// port puts a picker over the panel, upstream's leaves the viewport, so for the
// screenshot it moves to the same place (decision 0040).
//
// screenshots/ holds the reviewed images at 1280px, a record for review that
// is never compared. After a reviewed change, refresh them with
// BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images only when it passes.

import { writeFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { type FixtureOptions, RecordsTableDriver, type Side, type Theme } from '../../drivers/records-table.ts';
import { animationsDone, dropEndedAnimations, framesDrawn, redrawPage } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { type Allowance, comparePngs } from '../../support/pixels.ts';

interface State {
	options?: FixtureOptions;
	/** Reaches the state with the same actions on both sides. */
	reach?: (table: RecordsTableDriver) => Promise<void>;
	/** The pointer stays where `reach` put it. */
	keepPointer?: boolean;
	/** A panel is open, which is outside the frame, so the whole viewport is compared. */
	hasPanel?: boolean;
	/** The page's clock stands still, so that upstream's calculation does too. */
	isPaused?: boolean;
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
	'panel': { hasPanel: true, reach: (table) => table.openPanel('Categories') },
	'panel with settings': {
		hasPanel: true,
		reach: async (table) => {
			await table.openPanel('Categories');
			await table.action('Pin').press('Enter');
			await table.panelSwitch('Grounding').press('Enter');
			await table.action('More settings').press('Enter');
		},
	},
	'type picker': { hasPanel: true, reach: (table) => openPicker(table, 'Type') },
	'tool picker': { hasPanel: true, reach: (table) => openPicker(table, 'Tool') },
	'inputs picker': { hasPanel: true, reach: (table) => openPicker(table, 'Inputs') },
	'calculating': {
		isPaused: true,
		reach: async (table) => {
			await table.openPanel('Categories');
			await table.page.clock.pauseAt(new Date(Date.now() + 60_000));
			await table.action('Go calculate').press('Enter');
			for (let beat = 0; beat < 3; beat++) {
				await table.page.clock.runFor(110);
			}
			await expect.poll(async () => (await table.columnTexts('Categories')).filter((text) => text === 'Calculating…').length).toBe(13);
			await scrolledRight(table);
		},
	},
};

async function openPicker(table: RecordsTableDriver, choice: 'Type' | 'Tool' | 'Inputs'): Promise<void> {
	await table.openPanel('Categories');
	await table.choice(choice).press('Enter');
	await expect(table.picker).toBeVisible();
}

/**
 * The gutter, where Chromium draws the check marks, and in the dark theme the
 * row numbers, up to one shade apart. On Linux it also draws up to four pixels
 * at the corners of a check box two shades apart (decision 0038). A
 * constrained frame puts the gutter up to 108px further.
 */
const gutterShade = (isConstrained: boolean, { x, y }: { x: number; y: number }): Allowance[] => {
	const gutter = { x, y, width: isConstrained ? 168 : 60, height: 500 };
	return [{ ...gutter, channel: 1, pixels: 600 }, { ...gutter, channel: 2, pixels: 4 }];
};

/**
 * The open panel and its picker. The port's are in the top layer, where
 * Chromium rounds the colors of anti-aliased edges another way: a shade apart,
 * in the dark theme in most of the text, and two shades at some corners. The
 * corners of the switches that are on are up to 12 shades apart in at most ten
 * pixels (decision 0040).
 */
async function panelShade(table: RecordsTableDriver, theme: Theme): Promise<Allowance[]> {
	const boxes = await Promise.all((await table.panel.or(pickerBox(table)).all()).map((node) => node.boundingBox()));
	return boxes.filter((box) => box !== null).flatMap((box) => [
		{ ...box, channel: 1, pixels: theme === 'dark' ? 6000 : 300 },
		{ ...box, channel: 2, pixels: 40 },
		{ ...box, channel: 12, pixels: 10 },
	]);
}

/** Where a text is. */
type Place = 'region' | 'panel' | 'picker';

interface Ink {
	text: string;
	color: string;
}

/**
 * Every text that shows in the table, in its open panel or in the open picker,
 * in order and without its spaces, with its color. With `inks`, each takes the color at its
 * place there. In the table the color goes on the button around a text, which
 * colors its icon too.
 */
async function texts(table: RecordsTableDriver, place: Place, inks?: readonly Ink[]): Promise<Ink[]> {
	const root = { region: table.region, panel: table.panel, picker: pickerBox(table) }[place];
	return root.evaluate((region, { place, inks }) => {
		const found: Ink[] = [];
		let last: Element | null = null;
		const walker = document.createTreeWalker(region, NodeFilter.SHOW_TEXT);
		while (walker.nextNode()) {
			const text = walker.currentNode.textContent?.trim();
			const parent = walker.currentNode.parentElement;
			// The picker is inside the panel, in another place on each side.
			const isElsewhere = place === 'panel' && parent?.closest('[role=menu], :popover-open') !== region && parent?.closest('[role=menu], :popover-open');
			if (!isElsewhere && text && parent?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && getComputedStyle(parent).clipPath === 'none') {
				if (parent === last) {
					// React writes the parts of one text as nodes of their own.
					found[found.length - 1].text += text.replaceAll(' ', '');
					continue;
				}
				last = parent;
				const colored = (place === 'region' ? parent.closest('button') : null) ?? parent;
				if (inks) {
					colored.style.transition = 'none';
					colored.style.color = inks[found.length].color;
				}
				found.push({ text: text.replaceAll(' ', ''), color: getComputedStyle(colored).color });
			}
		}
		return found;
	}, { place, inks });
}

/** Checks each text of the port: it is the reference's, in the same ink or in the one decision 0038 puts in its place. */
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
 * The cells that stay in view, and the panel, are in layers of their own, which that leaves as
 * they are. It seems that a new ink draws only a part of such a layer again,
 * and that what lies at the edge of that part is anti-aliased a shade apart.
 */
async function redrawCells(table: RecordsTableDriver, hasPanel: boolean): Promise<void> {
	const inTable = table.region.getByRole('cell').or(table.region.getByRole('columnheader'));
	const cells = hasPanel ? inTable.or(table.panel).or(pickerBox(table)) : inTable;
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
 * screenshot, and the rest with the whole page. The port's panel and picker
 * are in layers of their own, as they are in the top layer, and text is
 * anti-aliased a shade apart in one, so both sides get one there.
 */
async function shoot(table: RecordsTableDriver, hasPanel = false): Promise<Buffer> {
	const grid = table.scope.getByRole('table');
	const layers = hasPanel ? grid.or(table.panel).or(pickerBox(table)) : grid;
	const setLayer = (value: string): Promise<void> => layers.evaluateAll((layers, value) => {
		for (const layer of layers as HTMLElement[]) {
			layer.style.willChange = value;
		}
	}, value);
	await setLayer('transform');
	await framesDrawn(table.page);
	await redrawPage(table.page);
	await redrawCells(table, hasPanel);
	const options = { animations: 'disabled', caret: 'hide', scale: 'css' } as const;
	const shot = await (hasPanel ? table.page.screenshot(options) : table.frame.screenshot(options));
	await setLayer('');
	return shot;
}

async function openState(page: Page, side: Side, theme: Theme, { options, reach, keepPointer, hasPanel, isPaused }: State): Promise<RecordsTableDriver> {
	if (isPaused) {
		await page.clock.install();
	}
	const table = await RecordsTableDriver.open(page, side, { ...options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await reach?.(table);
	if (!keepPointer) {
		await page.mouse.move(0, 0);
	}
	if (hasPanel) {
		await table.panel.evaluate((panel) => {
			const focused = (panel.getRootNode() as Document | ShadowRoot).activeElement;
			if (focused instanceof HTMLElement) {
				focused.blur();
			}
		});
	}
	await animationsDone(page, { frames: !isPaused });
	if (hasPanel) {
		await dropEndedAnimations(page);
	}
	return table;
}

/** The box of the open picker, whose menu fills it on neither side. */
const pickerBox = (table: RecordsTableDriver) => table.side === 'reference' ? table.picker : table.picker.locator('..');

/** Moves upstream's picker from beside the panel to where the port has its own. */
async function moveReferencePicker(reference: RecordsTableDriver, port: RecordsTableDriver): Promise<void> {
	const [from, to] = [await pickerBox(reference).boundingBox(), await pickerBox(port).boundingBox()];
	if (!from || !to) {
		throw new Error('A picker has no box.');
	}
	expect(from.x + from.width, 'upstream\'s picker leaves the viewport').toBeGreaterThan(reference.page.viewportSize()?.width ?? 0);
	expect(from.y).toBeCloseTo(to.y, 0);
	await pickerBox(reference).evaluate((picker, by) => {
		picker.style.marginLeft = `${Number.parseFloat(getComputedStyle(picker).marginLeft) + by}px`;
	}, to.x - from.x);
}

// On Linux, Chromium draws the initials of the port with coloured edges (LCD
// anti-aliasing) and those of the reference in greys, so here both sides draw
// all text in greys (decision 0038).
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
					const { hasPanel } = state;
					const reference = await openState(await context.newPage(), 'reference', theme, state);
					const places: Place[] = ['region', ...hasPanel ? ['panel'] as const : [], ...name.endsWith('picker') ? ['picker'] as const : []];
					const inks = await Promise.all(places.map((place) => texts(reference, place)));
					const referenceRecord = await shoot(reference, hasPanel);
					for (const button of ['New property', 'Table options']) {
						await reference.scope.getByRole('button', { name: button }).evaluate((button) => {
							button.style.visibility = 'hidden';
						});
					}

					const port = await openState(await context.newPage(), 'catalog', theme, state);
					const record = await shoot(port, hasPanel);
					if (name.endsWith('picker') && width === 375) {
						await moveReferencePicker(reference, port);
					}
					const referenceShot = await shoot(reference, hasPanel);
					for (const [index, place] of places.entries()) {
						await expectOwnInks(port.page, theme, inks[index], await texts(port, place));
						await texts(port, place, inks[index]);
					}
					const portShot = await shoot(port, hasPanel);
					const gutterStart = hasPanel ? await port.frame.boundingBox() : null;

					const comparison = await comparePngs(port.page, referenceShot, portShot, [
						...gutterShade(state.options?.frame === 'constrained', gutterStart ?? { x: 0, y: 0 }),
						...hasPanel ? await panelShade(port, theme) : [],
					]);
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
