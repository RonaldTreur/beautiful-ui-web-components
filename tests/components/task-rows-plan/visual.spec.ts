// Paired TaskRowsPlan screenshots. In one run of the pinned Chromium, each case
// opens the React reference and the catalog page with the same viewport, theme
// and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs (decision 0002).
//
// Two things differ by decision (0033), and each is put aside for the
// screenshot only:
// - The port draws some texts in other inks, for contrast. `inks` lists every
//   pair that may differ, and each text of each case is checked against it.
//   Then the port's texts take the reference's inks.
// - React has some texts in several text nodes, such as "5 steps" in three,
//   which moves a letter by a fraction of a pixel. The port's are split there.
//
// screenshots/ holds the reviewed images at 1280px, a record for review that
// is never compared. After a reviewed change, refresh them with
// BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images only when it passes.

import { writeFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { type FixtureOptions, type Side, TaskRowsPlanDriver, type Theme, rowHeight } from '../../drivers/task-rows-plan.ts';
import { animationsDone, dropEndedAnimations, holdAnimationsAt, redrawPage } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { comparePngs } from '../../support/pixels.ts';

interface State {
	options?: FixtureOptions;
	/** Reaches the state with the same actions on both sides. The page's clock is stopped. */
	reach?: (plan: TaskRowsPlanDriver) => Promise<void>;
	/** The pointer stays where `reach` put it. */
	keepPointer?: boolean;
	/** The ring and the shimmer run without end, so both are held at one moment. */
	held?: boolean;
}

const edit = (plan: TaskRowsPlanDriver): Promise<void> => plan.edit.click();

async function runUntilAsk(plan: TaskRowsPlanDriver): Promise<void> {
	await plan.run.click();
	await plan.advanceSteps('sales', 'weekends', 'draft');
	await expect(plan.approve).toBeVisible();
}

async function runToEnd(plan: TaskRowsPlanDriver): Promise<void> {
	await runUntilAsk(plan);
	await plan.skip.click();
	await plan.advanceSteps('post');
	await expect(plan.foldLine).toBeVisible();
}

const states: Record<string, State> = {
	'proposed': {},
	'hovered run': { keepPointer: true, reach: (plan) => plan.run.hover() },
	'focused run': {
		reach: async (plan) => {
			await plan.edit.focus();
			await plan.page.keyboard.press('Tab');
			await plan.expectFocus('button Run plan⏎');
		},
	},
	'editing': { reach: edit },
	'focused field': {
		reach: async (plan) => {
			await edit(plan);
			await plan.field(2).focus();
			// The caret blinks.
			await plan.page.addStyleTag({ content: 'body { caret-color: transparent; }' });
		},
	},
	'added step': {
		reach: async (plan) => {
			await edit(plan);
			await plan.add.click();
			await animationsDone(plan.page, { frames: false });
			await plan.page.keyboard.press('Shift+Tab');
		},
	},
	'focused remove': {
		reach: async (plan) => {
			await edit(plan);
			await plan.field(2).focus();
			await plan.page.keyboard.press('Tab');
		},
	},
	'hovered remove': {
		keepPointer: true,
		reach: async (plan) => {
			await edit(plan);
			await plan.remove(3).hover();
		},
	},
	'dragging': {
		keepPointer: true,
		reach: async (plan) => {
			await edit(plan);
			await (await plan.grab(2)).to(rowHeight + 10);
		},
	},
	'running': {
		held: true,
		reach: async (plan) => {
			await plan.run.click();
			await plan.advanceSteps('sales');
		},
	},
	'waiting': { reach: runUntilAsk },
	'focused approve': {
		reach: async (plan) => {
			await runUntilAsk(plan);
			await plan.skip.focus();
			await plan.page.keyboard.press('Shift+Tab');
			await plan.expectFocus('button Approve');
		},
	},
	'stopped': {
		reach: async (plan) => {
			await runUntilAsk(plan);
			await plan.stop.click();
		},
	},
	'folded': { reach: runToEnd },
	'hovered fold line': {
		keepPointer: true,
		reach: async (plan) => {
			await runToEnd(plan);
			await plan.foldLine.hover();
		},
	},
	'opened': {
		reach: async (plan) => {
			await runToEnd(plan);
			await plan.foldLine.click();
		},
	},
	'constrained': { options: { frame: 'constrained' }, reach: runUntilAsk },
	'constrained editing': { options: { frame: 'constrained' }, reach: edit },
};

/** Every accepted difference: for an ink of upstream's, the ink the port uses instead. */
const inks: Array<[upstream: string, port: string]> = [
	// The count, the clock, a result, "Skipped", a skipped title, the footer and the placeholder.
	['--theme-bui-text-subtle', '--theme-bui-text-muted'],
	// The tags "Running" and "Waiting for you".
	['--theme-bui-status-success', '--theme-bui-status-success-text'],
	['--theme-bui-status-warning', '--theme-bui-status-warning-text'],
];

interface DrawnText {
	text: string;
	color: string;
}

/** Every text node of the card that is not in a closed fold, and every placeholder, with its ink. With `like`, the port's texts are first split as those are, and with `paint` they take those inks. */
async function drawnTexts(plan: TaskRowsPlanDriver, { like, paint = false }: { like?: DrawnText[]; paint?: boolean } = {}): Promise<DrawnText[]> {
	return plan.frame.evaluate((frame, { like, paint }) => {
		const texts: Text[] = [];
		const fields: HTMLInputElement[] = [];
		const visit = (node: Node): void => {
			if (node instanceof Text) {
				texts.push(node);
			} else if (node instanceof Element && node.localName !== 'style' && !node.hasAttribute('inert') && getComputedStyle(node).display !== 'none') {
				if (node instanceof HTMLInputElement) {
					fields.push(node);
				}
				[...(node.shadowRoot ?? node).childNodes].forEach(visit);
			}
		};
		visit(frame);
		// The port's own markup has line breaks between its elements.
		let nodes = texts.filter(({ data }) => data.trim() !== '' || data === ' ');
		if (like) {
			const wanted = like.map(({ text }) => text);
			nodes = nodes.flatMap((node) => {
				const parts = [node];
				while (wanted.length > 0) {
					const next = wanted.shift() ?? '';
					const last = parts[parts.length - 1];
					if (last.data === next || !last.data.startsWith(next)) {
						break;
					}
					parts.push(last.splitText(next.length));
				}
				return parts;
			});
		}
		const drawn = nodes.map((node, index) => {
			const { parentElement } = node;
			const color = like?.[index]?.color;
			if (paint && color !== undefined && parentElement) {
				parentElement.style.transition = 'none';
				parentElement.style.color = color;
				// The line through a skipped title belongs to the box around it.
				const struck = parentElement.parentElement;
				if (struck && getComputedStyle(struck).textDecorationLine === 'line-through') {
					struck.style.transition = 'none';
					struck.style.color = color;
				}
			}
			return { text: node.data, color: parentElement ? getComputedStyle(parentElement).color : '' };
		});
		return [...drawn, ...fields.map((field, index) => {
			const color = like?.[nodes.length + index]?.color;
			const root = field.getRootNode();
			if (paint && color !== undefined && root instanceof ShadowRoot && index === 0) {
				const style = document.createElement('style');
				style.textContent = `input::placeholder { color: ${color} !important; }`;
				root.append(style);
			}
			return { text: field.placeholder, color: getComputedStyle(field, '::placeholder').color };
		})];
	}, { like, paint });
}

/** Checks that each ink that differs is an accepted difference. */
async function expectAcceptedInks(page: Page, theme: Theme, reference: DrawnText[], port: DrawnText[]): Promise<void> {
	const computed = await computeIn(page, inks.flat().map((ink) => ({ property: 'color', value: themeValue(ink, theme) })));
	const accepted = new Set(inks.map((_, index) => `${computed[index * 2]} → ${computed[index * 2 + 1]}`));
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

async function openState(page: Page, side: Side, theme: Theme, { options, reach, keepPointer, held }: State): Promise<TaskRowsPlanDriver> {
	const plan = await TaskRowsPlanDriver.openAtRest(page, side, { ...options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await reach?.(plan);
	if (!keepPointer) {
		await page.mouse.move(0, 0);
	}
	await animationsDone(page, { frames: false });
	await dropEndedAnimations(page);
	if (held) {
		expect(await holdAnimationsAt(plan.frame, 600)).toBeGreaterThan(1);
	}
	return plan;
}

async function shoot(plan: TaskRowsPlanDriver): Promise<Buffer> {
	await redrawPage(plan.page);
	return plan.frame.screenshot({ scale: 'css' });
}

for (const width of [375, 1280]) {
	test.describe(`TaskRowsPlan screenshots at ${width}px`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of ['light', 'dark'] as const) {
			for (const [name, state] of Object.entries(states)) {
				test(`${theme} · ${width}px · ${name}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await openState(await context.newPage(), 'reference', theme, state);
					const referenceTexts = await drawnTexts(reference);
					const referenceShot = await shoot(reference);
					const port = await openState(await context.newPage(), 'catalog', theme, state);
					// The record shows the port's real inks.
					const record = await shoot(port);
					const portTexts = await drawnTexts(port, { like: referenceTexts });
					expect(portTexts.map(({ text }) => text)).toEqual(referenceTexts.map(({ text }) => text));
					await expectAcceptedInks(port.page, theme, referenceTexts, portTexts);
					await drawnTexts(port, { like: referenceTexts, paint: true });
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
