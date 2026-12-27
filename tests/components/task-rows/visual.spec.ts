// Paired TaskRows screenshots. In one run of the pinned Chromium, each case
// opens the React reference and the catalog page with the same viewport, theme
// and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs (decision 0002).
//
// The port draws some texts in other inks than upstream, for contrast
// (decision 0027). `inks` lists every pair of inks that may differ, and each
// text of each case is checked against it. Then, for the screenshot only, the
// port's texts take the reference's inks. After that every pixel must match.
//
// screenshots/ holds the reviewed images at 1280px, a record for review that
// is never compared. After a reviewed change, refresh them with
// BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images only when it passes.

import { writeFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { type FixtureOptions, type Side, TaskRowsDriver, type Theme, sides } from '../../drivers/task-rows.ts';
import { animationsDone, dropEndedAnimations, redrawPage } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { comparePngs } from '../../support/pixels.ts';
import { statuses, timeline, variants } from './dataset.ts';

interface State {
	options?: FixtureOptions;
	/** Where the timeline stands, in milliseconds. */
	at: number;
	/** Reaches the state with the same actions on both sides. */
	reach?: (rows: TaskRowsDriver) => Promise<void>;
	/** The pointer stays where `reach` put it. */
	keepPointer?: boolean;
}

const pressAll = async (rows: TaskRowsDriver): Promise<void> => {
	for (const row of await rows.rows.all()) {
		await row.click();
	}
};

const [opened, failed, done] = timeline.map(({ at }) => at);

const states: Record<string, State> = {
	'start': { at: 0 },
	'opened': { at: opened },
	'failed': { at: failed },
	'done': { at: done },
	'all open': { at: done, reach: pressAll },
	'hovered row': { at: done, keepPointer: true, reach: (rows) => rows.rows.nth(1).hover() },
	'long': { at: 0, options: { dataset: 'long' }, reach: pressAll },
	'empty': { at: 0, options: { dataset: 'empty' } },
	'constrained': { at: failed, options: { frame: 'constrained' }, reach: pressAll },
};

/** Every accepted difference in ink: for an ink of upstream's, the ink the port uses instead. */
const inks: Record<Theme, Record<string, string>> = {
	light: {
		// The end of a detail line.
		'--theme-bui-text-subtle': '--theme-bui-text-muted',
		// The failed pill.
		'--theme-bui-status-danger': '--theme-bui-text-default',
		// The completed pill.
		'--theme-bui-status-success': '--theme-bui-status-success-text',
	},
	dark: {
		'--theme-bui-text-subtle': '--theme-bui-text-muted',
		'--theme-bui-status-danger': '--theme-bui-text-default',
	},
};

interface DrawnText {
	text: string;
	color: string;
}

/**
 * Every element of the frame that holds text of its own, with its ink, in
 * order. With `next`, each takes the ink at its place in that list first. What
 * is folded away, or there for assistive technology only, is left out.
 */
async function drawnTexts(rows: TaskRowsDriver, next?: DrawnText[]): Promise<DrawnText[]> {
	return rows.frame.evaluate((frame, next) => {
		const found: Array<{ element: HTMLElement; text: string }> = [];
		const visit = (element: Element): void => {
			const { display, opacity, clipPath } = getComputedStyle(element);
			if (element.localName === 'style' || display === 'none' || opacity === '0' || clipPath !== 'none') {
				return;
			}
			const text = [...element.childNodes].filter((node) => node instanceof Text).map(({ data }) => data).join('').trim();
			if (text !== '' && element instanceof HTMLElement) {
				found.push({ element, text });
			}
			[...(element.shadowRoot ?? element).children].forEach(visit);
		};
		visit(frame);
		for (const [index, { color }] of (next ?? []).entries()) {
			found[index].element.style.color = color;
		}
		return found.map(({ element, text }) => ({ text, color: getComputedStyle(element).color }));
	}, next);
}

/** Checks that both sides draw the same texts, and that each difference in ink is an accepted one. */
async function expectAcceptedInks(page: Page, theme: Theme, reference: DrawnText[], port: DrawnText[]): Promise<void> {
	const pairs = Object.entries(inks[theme]);
	const computed = await computeIn(page, pairs.flat().map((ink) => ({ property: 'color', value: themeValue(ink, theme) })));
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

/** A screenshot of the frame, drawn afresh. */
async function shoot(rows: TaskRowsDriver): Promise<Buffer> {
	await redrawPage(rows.page);
	return rows.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });
}

/** Lets the motion under way end, and rests. */
async function settle(rows: TaskRowsDriver): Promise<void> {
	await animationsDone(rows.page, { frames: false });
	await dropEndedAnimations(rows.page);
}

async function openState(page: Page, side: Side, theme: Theme, { options, at, reach, keepPointer }: State): Promise<TaskRowsDriver> {
	const rows = await TaskRowsDriver.openAtStart(page, side, { ...options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await rows.advanceTo(at);
	await animationsDone(page, { frames: false });
	await reach?.(rows);
	if (!keepPointer) {
		await page.mouse.move(0, 0);
	}
	await settle(rows);
	return rows;
}

function save(file: string, image: Buffer): void {
	writeFileSync(new URL(`./screenshots/${file}.png`, import.meta.url), image);
}

const saving = Boolean(process.env.BUI_SAVE_ACCEPTED_SCREENSHOTS);

for (const width of [375, 1280]) {
	test.describe(`TaskRows screenshots at ${width}px`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of ['light', 'dark'] as const) {
			for (const variant of variants) {
				for (const [name, state] of Object.entries(states)) {
					test(`${theme} · ${width}px · ${variant} · ${name}: the port matches the reference`, async ({ context, browserName }) => {
						test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
						const withVariant = { ...state, options: { ...state.options, variant } };
						const reference = await openState(await context.newPage(), sides[0], theme, withVariant);
						const referenceTexts = await drawnTexts(reference);
						const referenceShot = await shoot(reference);
						// Both pages share the context's clock, so the port's opens once the reference is done with it.
						const port = await openState(await context.newPage(), sides[1], theme, withVariant);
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
						if (saving && width === 1280) {
							const file = `${theme}-${variant}-${name.replaceAll(' ', '-')}`;
							save(`${file}.reference`, referenceShot);
							save(`${file}.port`, record);
						}
					});
				}
			}

			// Upstream cannot show a failed row without the retry icon, so this one has no pair. port.spec.ts checks the pill.
			test(`${theme} · ${width}px · every status: the record of the port`, async ({ page, browserName }) => {
				test.skip(browserName !== 'chromium' || width !== 1280 || !saving, 'Only writes the record.');
				const rows = await openState(page, 'catalog', theme, { at: 0, reach: (rows) => rows.setRows(statuses) });
				save(`${theme}-every-status.port`, await shoot(rows));
			});
		}
	});
}
