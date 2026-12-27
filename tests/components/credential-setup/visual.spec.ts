// Paired CredentialSetup screenshots. In one run of the pinned Chromium, each
// case opens the React reference and the catalog page with the same viewport,
// theme and state, screenshots the fixture frame on both, and compares the two
// images pixel by pixel. No image is stored between runs (decision 0002).
//
// The logo's box is masked on both sides, as upstream's mark is a third
// party's. A state with values in the fields masks the fields too.
//
// The port draws some texts in other inks than upstream, for contrast
// (decision 0028). `inks` lists every pair of inks that may differ, and each
// text of each case is checked against it. Then, for the screenshot only, the
// port's texts take the reference's inks. After that every pixel must match.
//
// screenshots/ holds the reviewed images at 1280px, a record for review that
// is never compared. After a reviewed change, refresh them with
// BUI_SAVE_ACCEPTED_SCREENSHOTS=1; a case writes its images only when it passes.

import { writeFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { CredentialSetupDriver, type FixtureOptions, type Side, type Theme, noArtifacts, sides } from '../../drivers/credential-setup.ts';
import { animationsDone, redrawPage } from '../../support/animations.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { comparePngs } from '../../support/pixels.ts';
import { buildValue } from './dataset.ts';

test.use(noArtifacts);

interface State {
	options?: FixtureOptions;
	/** Reaches the state with the same actions on both sides. */
	reach?: (setup: CredentialSetupDriver) => Promise<void>;
	/** The fields hold values, so the screenshot masks them. */
	filled?: boolean;
	/** Focus and the pointer stay where `reach` put them. */
	keep?: boolean;
}

const pressConnect = (setup: CredentialSetupDriver): Promise<void> => setup.button('Connect').press('Enter');

const states: Record<string, State> = {
	'empty': {},
	'errors': { reach: pressConnect },
	'focused field with an error': { reach: pressConnect, keep: true },
	'moved': { filled: true, reach: (setup) => setup.paste(setup.secret, buildValue('token')) },
	'checking': { filled: true, reach: (setup) => setup.connect() },
	'rejected': { filled: true, reach: (setup) => setup.connectAndFinish('unknownToken') },
	'connected': { reach: (setup) => setup.connectAndFinish() },
	'replacing': {
		keep: true,
		reach: async (setup) => {
			await setup.connectAndFinish();
			await setup.button('Replace keys').press('Enter');
			await setup.nextFrame();
		},
	},
	'hovered link': { keep: true, reach: (setup) => setup.scope.getByRole('link').hover() },
	'constrained': { options: { frame: 'constrained' }, reach: pressConnect },
	'constrained, connected': { options: { frame: 'constrained' }, reach: (setup) => setup.connectAndFinish() },
};

/** Every accepted difference in ink: for an ink of upstream's, the ink the port uses instead. */
const inks: Record<Theme, Record<string, string>> = {
	light: {
		// Where to find a value.
		'--theme-bui-text-subtle': '--theme-bui-text-muted',
		// The error of a field.
		'--theme-bui-status-danger': '--theme-bui-status-danger-text',
	},
	dark: { '--theme-bui-text-subtle': '--theme-bui-text-muted' },
};

interface DrawnText {
	text: string;
	color: string;
}

/**
 * Every element of the frame that holds text of its own, with its ink, in
 * order. With `next`, each takes the ink at its place in that list first. What
 * is folded away is left out.
 */
async function drawnTexts(setup: CredentialSetupDriver, next?: DrawnText[]): Promise<DrawnText[]> {
	return setup.frame.evaluate((frame, next) => {
		const found: Array<{ element: HTMLElement; text: string }> = [];
		const visit = (element: Element): void => {
			const { display, opacity } = getComputedStyle(element);
			if (element.localName === 'style' || display === 'none' || opacity === '0') {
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
	'.page-header, main:not(.fixture-page) > :not(.fixture-section) { display: none !important; }',
].join('\n');

/** A screenshot of the frame, drawn afresh, without the mark and without a value. */
async function shoot(setup: CredentialSetupDriver, { filled }: State): Promise<Buffer> {
	await redrawPage(setup.page);
	const mask = [setup.logo, ...(filled ? [setup.inputs] : [])];
	return setup.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', mask, maskColor: 'rgb(128 128 128)' });
}

async function openState(page: Page, side: Side, theme: Theme, { options, reach, keep }: State): Promise<CredentialSetupDriver> {
	const setup = await CredentialSetupDriver.open(page, side, { ...options, theme });
	await page.addStyleTag({ content: frameAlone });
	await page.mouse.move(0, 0);
	await reach?.(setup);
	if (!keep) {
		await page.mouse.move(0, 0);
		await page.evaluate(() => {
			const active = document.activeElement?.shadowRoot?.activeElement ?? document.activeElement;
			if (active instanceof HTMLElement) {
				active.blur();
			}
		});
	}
	await animationsDone(page, { frames: false });
	return setup;
}

const saving = Boolean(process.env.BUI_SAVE_ACCEPTED_SCREENSHOTS);

for (const width of [375, 1280]) {
	test.describe(`CredentialSetup screenshots at ${width}px`, () => {
		test.use({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });

		for (const theme of ['light', 'dark'] as const) {
			for (const [name, state] of Object.entries(states)) {
				test(`${theme} · ${width}px · ${name}: the port matches the reference`, async ({ context, browserName }) => {
					test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
					const reference = await openState(await context.newPage(), sides[0], theme, state);
					const referenceTexts = await drawnTexts(reference);
					const referenceShot = await shoot(reference, state);
					// Both pages share the context's clock, so the port's opens once the reference is done with it.
					const port = await openState(await context.newPage(), sides[1], theme, state);
					await expectAcceptedInks(port.page, theme, referenceTexts, await drawnTexts(port));
					// The record shows the port's real inks.
					const record = await shoot(port, state);
					expect(await drawnTexts(port, referenceTexts)).toEqual(referenceTexts);
					const portShot = await shoot(port, state);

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
						for (const [side, image] of [['reference', referenceShot], ['port', record]] as const) {
							writeFileSync(new URL(`./screenshots/${theme}-${name.replaceAll(/\W+/g, '-')}.${side}.png`, import.meta.url), image);
						}
					}
				});
			}
		}
	});
}
