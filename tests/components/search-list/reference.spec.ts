// The SearchList fixture of the React reference app (apps/reference). These
// tests prove the reference is a stable baseline: it renders the shared
// dataset, loads its fonts from local files, makes no request to another host,
// and renders the same pixels twice from a clean start.

import { type BrowserContext, type Page, expect, test as base } from '@playwright/test';
import { sevenItems } from './dataset.ts';
import { sevenItemsExpected } from './expected.ts';

const themes = ['light', 'dark'] as const;
type Theme = typeof themes[number];

// One character for every face each family must declare, written out here and
// not read from the stylesheet, so a missing @font-face fails a test. These
// are the subsets Google Fonts returns to upstream's next/font loader.
// Each sample is a glyph the family's file contains (checked against the
// files' cmap tables), so a glyph check can require that family.
const subsetSamples: Record<string, Record<string, string>> = {
	'Inter': {
		'latin': 'a',
		'latin-ext': 'Ā',
		'cyrillic': 'Ж',
		'cyrillic-ext': 'Ѣ',
		'greek': 'Ω',
		'greek-ext': 'ἀ',
		'vietnamese': 'ạ',
	},
	'JetBrains Mono': {
		'latin': 'a',
		'latin-ext': 'Ā',
		'cyrillic': 'Ж',
		'cyrillic-ext': 'Ү', // U+04AE. JetBrains Mono has no Ѣ, so it would fall back on upstream too.
		'greek': 'Ω',
		'vietnamese': 'ạ',
	},
};
// Google declares latin-ext up to U+20C4 for both families, so the boundary
// code point itself must reach a face. A range cut short anywhere below it
// then fails. Neither file has a glyph for U+20C0–U+20C4, on upstream or here,
// so it is checked against the declared ranges only, never in a glyph check.
const rangeOnlySamples: Record<string, string> = { 'latin-ext up to U+20C4': '\u20C4' };
const fontFamilies = Object.keys(subsetSamples);
// What the font-load check asks for: every subset sample plus the range-only ones.
const loadSamples = Object.fromEntries(fontFamilies.map((family) => [
	family,
	{ ...subsetSamples[family], ...rangeOnlySamples },
]));
const sampleText = (family: string): string => Object.values(subsetSamples[family]).join('');

const test = base.extend<{
	// Opens a page in a new browser context: empty cache, no storage. Requests
	// to any other origin are blocked. When the test ends, every context is
	// closed and the test fails if a page tried another origin or threw.
	cleanPage: () => Promise<Page>;
}>({
	cleanPage: async ({ browser, baseURL }, use) => {
		if (!baseURL) {
			throw new Error('playwright.config.ts must set use.baseURL.');
		}
		const { origin } = new URL(baseURL);
		const contexts: BrowserContext[] = [];
		const foreignRequests: string[] = [];
		const errors: string[] = [];

		await use(async () => {
			const context = await browser.newContext({
				baseURL,
				viewport: { width: 1280, height: 800 },
				deviceScaleFactor: 1,
			});
			contexts.push(context);
			await context.route((url) => url.origin !== origin, (route) => {
				foreignRequests.push(route.request().url());
				return route.abort('blockedbyclient');
			});
			const page = await context.newPage();
			page.on('pageerror', (error) => errors.push(error.message));
			return page;
		});

		await Promise.all(contexts.map((context) => context.close()));
		expect(foreignRequests, 'requests to other hosts').toEqual([]);
		expect(errors, 'errors thrown by the page').toEqual([]);
	},
});

async function openFixture(page: Page, theme: Theme): Promise<void> {
	await page.goto(`/reference/search-list/?theme=${theme}`);
	await expect(page.getByRole('textbox', { name: sevenItems.labels.ariaLabel })).toBeVisible();
}

// Accessible names of the result buttons, in order. Upstream's clear button
// is a button too, but it is not a result.
async function resultNames(page: Page): Promise<string[]> {
	const snapshot = await page.getByRole('main').ariaSnapshot();
	return [...snapshot.matchAll(/^\s*- button "(.*)"/gm)]
		.map(([, name]) => name)
		.filter((name) => name !== sevenItemsExpected.clearButtonName);
}

// Loads each family's faces one subset at a time, with that subset's sample,
// and requires every load to return only loaded faces. A subset with no face
// returns none and fails. Then requires every face the page declares to be
// loaded. JetBrains Mono is loaded on purpose, because SearchList has no
// monospaced text.
async function expectFontsLoaded(page: Page): Promise<void> {
	const { bySubset, declared } = await page.evaluate(async (samples) => {
		const bySubset = await Promise.all(Object.entries(samples).flatMap(([family, subsets]) =>
			Object.entries(subsets).map(async ([subset, sample]) => {
				const faces = await document.fonts.load(`13px "${family}"`, sample);
				return { family, subset, statuses: faces.map((face) => face.status) };
			})));
		await document.fonts.ready;
		const declared = [...document.fonts].map((face) => ({
			family: face.family.replace(/^["']|["']$/g, ''),
			status: face.status,
		}));
		return { bySubset, declared };
	}, loadSamples);

	for (const { family, subset, statuses } of bySubset) {
		expect(statuses, `${family} ${subset} faces`).not.toEqual([]);
		expect(statuses.every((status) => status === 'loaded'), `${family} ${subset} loaded`).toBe(true);
	}
	for (const family of fontFamilies) {
		const notLoaded = declared.filter((face) => face.family === family && face.status !== 'loaded');
		expect(notLoaded, `${family} faces not loaded`).toEqual([]);
	}
}

// The fonts Chromium used to paint the text of the focused element, read
// through the DevTools protocol.
async function platformFontsOfFocused(page: Page): Promise<{ familyName: string; isCustomFont: boolean }[]> {
	const session = await page.context().newCDPSession(page);
	await session.send('DOM.enable');
	await session.send('CSS.enable');
	await session.send('DOM.getDocument');
	const { result } = await session.send('Runtime.evaluate', { expression: 'document.activeElement' });
	if (!result.objectId) {
		throw new Error('The focused element has no remote object.');
	}
	const { nodeId } = await session.send('DOM.requestNode', { objectId: result.objectId });
	const { fonts } = await session.send('CSS.getPlatformFontsForNode', { nodeId });
	await session.detach();
	return fonts.map(({ familyName, isCustomFont }) => ({ familyName, isCustomFont }));
}

test.describe('SearchList reference fixture', () => {
	for (const theme of themes) {
		test(`renders the dataset in the ${theme} theme with local fonts only`, async ({ cleanPage }) => {
			const page = await cleanPage();
			await openFixture(page, theme);

			const field = page.getByRole('textbox', { name: sevenItems.labels.ariaLabel });
			await expect(field).toHaveAttribute('placeholder', sevenItems.labels.placeholder);
			// The families and feature settings upstream's layout and globals.css set.
			await expect(field).toHaveCSS('font-family', /^"?Inter"?,/);
			await expect(page.locator('body')).toHaveCSS('font-feature-settings', '"cv11", "ss01"');
			await expectFontsLoaded(page);
		});
	}

	test('shows the first five items and finds the other two', async ({ cleanPage }) => {
		const page = await cleanPage();
		await openFixture(page, 'light');
		const field = page.getByRole('textbox', { name: sevenItems.labels.ariaLabel });

		await expect.poll(() => resultNames(page)).toEqual(sevenItemsExpected.initialResults);
		for (const { query, results } of sevenItemsExpected.laterItems) {
			await field.fill(query);
			await expect.poll(() => resultNames(page)).toEqual(results);
		}
	});

	test('renders text from every subset in the local faces', async ({ cleanPage, browserName }) => {
		test.skip(browserName !== 'chromium', 'Reading the fonts used for a node needs the Chromium DevTools protocol.');
		const page = await cleanPage();
		await openFixture(page, 'light');

		// Inter: typed into the fixture's own field.
		const field = page.getByRole('textbox', { name: sevenItems.labels.ariaLabel });
		await field.fill(sampleText('Inter'));
		await field.focus();
		await page.evaluate(() => document.fonts.ready);
		expect(await platformFontsOfFocused(page)).toEqual([{ familyName: 'Inter', isCustomFont: true }]);

		// JetBrains Mono: SearchList has no monospaced text, so a probe field
		// is added beside the fixture. It uses the variable upstream's layout
		// sets on <body> (--font-mono is inlined by Tailwind, not a variable).
		await page.evaluate((text) => {
			const probe = document.createElement('input');
			probe.setAttribute('aria-label', 'Monospaced font probe');
			probe.style.fontFamily = 'var(--font-mono-face), monospace';
			probe.value = text;
			document.body.append(probe);
		}, sampleText('JetBrains Mono'));
		await page.getByRole('textbox', { name: 'Monospaced font probe' }).focus();
		await page.evaluate(() => document.fonts.ready);
		expect(await platformFontsOfFocused(page)).toEqual([{ familyName: 'JetBrains Mono', isCustomFont: true }]);
	});

	test('refuses an unknown theme instead of falling back', async ({ cleanPage }) => {
		const page = await cleanPage();
		await page.goto('/reference/search-list/?theme=sepia');

		await expect(page.getByRole('alert')).toContainText('Unknown theme "sepia"');
		await expect(page.getByRole('textbox')).toHaveCount(0);
	});

	test('renders identical screenshots twice from a clean start', async ({ cleanPage, browserName }) => {
		test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');

		const shots: Record<Theme, Buffer[]> = { light: [], dark: [] };
		for (const theme of themes) {
			for (let run = 0; run < 2; run += 1) {
				const page = await cleanPage();
				await openFixture(page, theme);
				await expect.poll(() => resultNames(page)).toEqual(sevenItemsExpected.initialResults);
				await expectFontsLoaded(page);
				shots[theme].push(await page.screenshot({ animations: 'disabled', caret: 'hide' }));
				await page.context().close();
			}
		}

		for (const theme of themes) {
			const [first, second] = shots[theme];
			if (!first.equals(second)) {
				await test.info().attach(`${theme}-first`, { body: first, contentType: 'image/png' });
				await test.info().attach(`${theme}-second`, { body: second, contentType: 'image/png' });
			}
			expect(first.equals(second), `the two ${theme} renders are identical`).toBe(true);
		}
		// The theme parameter takes effect.
		expect(shots.light[0].equals(shots.dark[0])).toBe(false);
	});
});
