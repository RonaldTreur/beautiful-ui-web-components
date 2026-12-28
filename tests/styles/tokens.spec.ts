// The design tokens, fonts and shared foundation, loaded from the built
// package in plain HTML pages. tokens.html loads the three document-level
// stylesheets a host page loads. defaults.html loads none of them.
// Both pages hold test-style-probe, a test-only element whose stylesheet imports
// the foundation and reads tokens with their point-of-use defaults.

import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { framesDrawn } from '../support/animations.ts';
import {
	type Mode,
	computeIn,
	guardPage,
	propertyFor,
	themeTokens,
	themeValue,
	tokens,
	visibleLayers,
} from '../support/css.ts';

const fontFamilies = ['BUI Inter', 'BUI JetBrains Mono'];
const declaredFaces = (readFileSync(new URL('../../packages/ui/src/fonts/fonts.css', import.meta.url), 'utf8')
	.match(/@font-face/g) ?? []).length;

const region = (page: Page, name: string): Locator => page.getByRole('region', { name, exact: true });
const probe = (container: Locator): Locator => container.getByRole('article', { name: 'Token probe' });

/** What a probe shows in one mode, computed by the page from the token files. */
async function expectedProbe(page: Page, mode: Mode): Promise<{ card: string; body: string; title: string; shadow: string }> {
	const [card, body, title, shadow] = await computeIn(page, [
		{ property: 'background-color', value: themeValue('--theme-bui-surface-card', mode) },
		{ property: 'color', value: themeValue('--theme-bui-text-muted', mode) },
		{ property: 'color', value: themeValue('--theme-bui-text-default', mode) },
		{ property: 'box-shadow', value: themeValue('--theme-bui-shadow-card', mode) },
	]);
	return { card, body, title, shadow };
}

/** Checks that the probe in `container` shows `mode`. Shadows compare by the layers that paint. */
async function expectProbeIn(page: Page, container: Locator, mode: Mode): Promise<void> {
	const expected = await expectedProbe(page, mode);
	const card = probe(container);
	await expect(card).toHaveCSS('background-color', expected.card);
	await expect(card.getByRole('heading', { name: 'Card title' })).toHaveCSS('color', expected.title);
	await expect(card.getByText('Body text in the default ink.')).toHaveCSS('color', expected.body);
	const shadow = await card.evaluate((element) => getComputedStyle(element).boxShadow);
	expect(visibleLayers(shadow)).toEqual(visibleLayers(expected.shadow));
}

/**
 * The rendered width of a sample in the sans token's stack, and in the same
 * stack without its first family. Equal widths mean the first family is not
 * in use and the text falls back to the system fonts.
 */
async function fallbackWidths(page: Page): Promise<{ withFamily: number; fallbackOnly: number }> {
	const [family, ...fallback] = (tokens.globals.get('--global-bui-font-family-sans') ?? '').split(',');
	expect(family, 'the sans font token').toBeTruthy();
	return page.evaluate(({ stack, fallbackStack }) => {
		const measure = (fontFamily: string): number => {
			const span = document.createElement('span');
			span.style.cssText = 'position: absolute; white-space: nowrap; font-size: 2rem;';
			span.style.fontFamily = fontFamily;
			span.textContent = 'Sphinx of black quartz, judge my vow 0123456789';
			document.body.append(span);
			const width = span.getBoundingClientRect().width;
			span.remove();
			return width;
		};
		return { withFamily: measure(stack), fallbackOnly: measure(fallbackStack) };
	}, { stack: [family, ...fallback].join(','), fallbackStack: fallback.join(',') });
}

test.describe('with the token and font stylesheets', () => {
	test('the fonts load from the built package', async ({ page, baseURL }) => {
		const check = await guardPage(page, baseURL);
		await page.goto('/tests/styles/tokens.html');
		await expect(probe(region(page, 'Unthemed'))).toBeVisible();

		const faces = await page.evaluate(async (families) => {
			for (const family of families) {
				await document.fonts.load(`1rem "${family}"`, 'a');
			}
			const declared = [...document.fonts].filter((face) => families.includes(face.family.replace(/^["']|["']$/g, '')));
			// Every face, not only Latin, so a missing file fails here.
			await Promise.allSettled(declared.map((face) => face.load()));
			return declared.map((face) => ({ family: face.family.replace(/^["']|["']$/g, ''), status: face.status }));
		}, fontFamilies);
		expect(faces).toHaveLength(declaredFaces);
		expect(faces.filter(({ status }) => status !== 'loaded')).toEqual([]);
		expect(new Set(faces.map(({ family }) => family))).toEqual(new Set(fontFamilies));

		// Components ask for the shipped families first, and the text renders in them.
		const card = probe(region(page, 'Unthemed'));
		await expect(card).toHaveCSS('font-family', /^"?BUI Inter"?,/);
		await expect(card.getByRole('code')).toHaveCSS('font-family', /^"?BUI JetBrains Mono"?,/);
		const { withFamily, fallbackOnly } = await fallbackWidths(page);
		expect(withFamily).not.toBe(fallbackOnly);
		check();
	});

	test('a data-theme container sets every theme token for its subtree', async ({ page, baseURL }) => {
		const check = await guardPage(page, baseURL);
		await page.goto('/tests/styles/tokens.html');

		const containers: Array<{ name: string; mode: Mode }> = [
			{ name: 'Light container', mode: 'light' },
			{ name: 'Dark container', mode: 'dark' },
			{ name: 'Light inside dark', mode: 'light' },
		];
		for (const { name, mode } of containers) {
			const container = region(page, name);
			await expect(container, name).toHaveCSS('color-scheme', mode);
			const actual = await computeIn(page, themeTokens.map((token) => ({ property: propertyFor(token), value: `var(${token})` })), container);
			const expected = await computeIn(page, themeTokens.map((token) => ({ property: propertyFor(token), value: themeValue(token, mode) })), container);
			expect(Object.fromEntries(themeTokens.map((token, i) => [token, actual[i]])), name)
				.toEqual(Object.fromEntries(themeTokens.map((token, i) => [token, expected[i]])));
		}

		// Every token whose two values differ in theme.css computes differently, so it really switched.
		const light = await computeIn(page, themeTokens.map((token) => ({ property: propertyFor(token), value: `var(${token})` })), region(page, 'Light container'));
		const dark = await computeIn(page, themeTokens.map((token) => ({ property: propertyFor(token), value: `var(${token})` })), region(page, 'Dark container'));
		const unchanged = themeTokens.filter((_token, i) => light[i] === dark[i]);
		const sameInBothModes = themeTokens.filter((token) => themeValue(token, 'light') === themeValue(token, 'dark'));
		expect(unchanged, 'tokens with the same value in both modes').toEqual(sameInBothModes);
		// The hues of tags and labels are the same in both modes on purpose (decisions 0022 and 0034). Few others are.
		const isHue = (token: string): boolean => /^--theme-bui-(?:tag|label)-/.test(token);
		expect(sameInBothModes.filter((token) => !isHue(token)).length).toBeLessThan(themeTokens.filter((token) => !isHue(token)).length / 4);
		check();
	});

	test('components follow the theme of their container', async ({ page, baseURL }) => {
		const check = await guardPage(page, baseURL);
		await page.goto('/tests/styles/tokens.html');

		await expectProbeIn(page, region(page, 'Light container'), 'light');
		await expectProbeIn(page, region(page, 'Dark container'), 'dark');
		await expectProbeIn(page, region(page, 'Light inside dark'), 'light');
		check();
	});

	test('a host page restyles a component by setting a theme token on a container', async ({ page, baseURL }) => {
		const check = await guardPage(page, baseURL);
		await page.goto('/tests/styles/tokens.html');

		const container = region(page, 'Restyled dark container');
		const card = probe(container);
		const [restyled] = await computeIn(page, [{ property: 'background-color', value: 'rgb(255 240 200)' }]);
		const expected = await expectedProbe(page, 'dark');
		await expect(card).toHaveCSS('background-color', restyled);
		// The other tokens keep the container's dark values.
		await expect(card.getByText('Body text in the default ink.')).toHaveCSS('color', expected.body);
		check();
	});

	test('an unthemed region sets no theme token and shows the light defaults', async ({ page, baseURL }) => {
		const check = await guardPage(page, baseURL);
		await page.goto('/tests/styles/tokens.html');

		const container = region(page, 'Unthemed');
		const set = await container.evaluate((element, names) => names.filter((name) => getComputedStyle(element).getPropertyValue(name) !== ''), themeTokens);
		expect(set, 'theme tokens set outside a data-theme container').toEqual([]);
		await expectProbeIn(page, container, 'light');
		check();
	});
});

test.describe('without any token or font stylesheet', () => {
	test('components resolve their defaults from the color-scheme', async ({ page, baseURL }) => {
		const check = await guardPage(page, baseURL);
		await page.goto('/tests/styles/defaults.html');

		await expectProbeIn(page, region(page, 'Unthemed'), 'light');
		await expectProbeIn(page, region(page, 'Dark color scheme'), 'dark');
		// data-theme only works with theme.css, which sets the color-scheme.
		await expectProbeIn(page, region(page, 'Dark theme without theme.css'), 'light');
		check();
	});

	test('text falls back to the system fonts', async ({ page, baseURL }) => {
		const check = await guardPage(page, baseURL);
		await page.goto('/tests/styles/defaults.html');
		const card = probe(region(page, 'Unthemed'));
		await expect(card).toBeVisible();

		const shipped = await page.evaluate((families) => [...document.fonts]
			.filter((face) => families.includes(face.family.replace(/^["']|["']$/g, ''))).length, fontFamilies);
		expect(shipped).toBe(0);
		await expect(card).toHaveCSS('font-family', /^"?BUI Inter"?,/);
		const { withFamily, fallbackOnly } = await fallbackWidths(page);
		expect(withFamily).toBe(fallbackOnly);
		check();
	});
});

test.describe('the foundation inside a component', () => {
	test('typography and preflight apply inside the shadow tree', async ({ page, baseURL }) => {
		const check = await guardPage(page, baseURL);
		await page.goto('/tests/styles/defaults.html');

		const card = probe(region(page, 'Unthemed'));
		const heading = card.getByRole('heading', { name: 'Card title' });
		await expect(card).toHaveCSS('font-size', '14px');
		await expect(card).toHaveCSS('line-height', '21px');
		await expect(card).toHaveCSS('letter-spacing', '-0.14px');
		await expect(heading).toHaveCSS('margin-top', '0px');
		await expect(heading).toHaveCSS('font-weight', '400');
		await expect(heading).toHaveCSS('box-sizing', 'border-box');
		await expect(card.getByRole('button', { name: 'Focus target' })).toHaveCSS('cursor', 'pointer');
		check();
	});

	test('the keyboard focus ring uses the focus token', async ({ page, baseURL }) => {
		const check = await guardPage(page, baseURL);
		await page.goto('/tests/styles/defaults.html');

		const button = probe(region(page, 'Unthemed')).getByRole('button', { name: 'Focus target' });
		await expect(button).toBeVisible();
		await page.keyboard.press('Tab');
		await expect(button).toBeFocused();
		const [focus] = await computeIn(page, [{ property: 'color', value: themeValue('--theme-bui-border-focus', 'light') }]);
		await expect(button).toHaveCSS('outline-color', focus);
		await expect(button).toHaveCSS('outline-style', 'solid');
		await expect(button).toHaveCSS('outline-width', '2px');
		await expect(button).toHaveCSS('outline-offset', '2px');
		// The layered focus radius wins over preflight's button reset, as upstream's does.
		await expect(button).toHaveCSS('border-radius', '4px');
		check();
	});

	test('the shared keyframes reach the component', async ({ page, baseURL }) => {
		const check = await guardPage(page, baseURL);
		await page.goto('/tests/styles/defaults.html');

		const status = probe(region(page, 'Unthemed')).getByRole('status');
		await expect(status).toHaveText('Revealed');
		const animations = await status.evaluate((element) => element.getAnimations().map((animation) => ({
			name: animation instanceof CSSAnimation ? animation.animationName : '',
			frames: animation.effect instanceof KeyframeEffect ? animation.effect.getKeyframes().length : 0,
			iterations: animation.effect?.getComputedTiming().iterations,
		})));
		expect(animations).toEqual([
			{ name: 'bui-fade-up', frames: 2, iterations: 1 },
			{ name: 'bui-shimmer-text', frames: 2, iterations: Infinity },
			{ name: 'bui-pop-in', frames: 2, iterations: 1 },
		]);
		// Paused at the first frame of bui-fade-up and bui-pop-in.
		await expect(status).toHaveCSS('opacity', '0');
		check();
	});
});

test.describe('with reduced motion', () => {
	test.use({ reducedMotion: 'reduce' });

	test('every animation ends at once, a repeating one included, and transitions are cut short', async ({ page, baseURL }) => {
		const check = await guardPage(page, baseURL);
		await page.goto('/tests/styles/defaults.html');

		const status = probe(region(page, 'Unthemed')).getByRole('status');
		await expect(status).toHaveText('Revealed');
		// A handle, because an animation that has ended is no longer listed on its element.
		const animations = await status.evaluateHandle((element) => {
			// Upstream's rule also gives every element a 0.01ms transition, so a style
			// change while the page settles may start instant transitions. Only the
			// keyframe animations matter here.
			const all = element.getAnimations().filter((animation) => animation instanceof CSSAnimation);
			all.forEach((animation) => animation.play());
			return all;
		});
		await framesDrawn(page);
		const result = await animations.evaluate((all) => ({
			names: all.map((animation) => animation.animationName),
			finished: all.every((animation) => animation.playState === 'finished'),
			timings: all.map((animation) => {
				const timing = animation.effect?.getComputedTiming();
				return { iterations: timing?.iterations, short: Number(timing?.duration) < 1 };
			}),
		}));
		expect(result).toEqual({
			names: ['bui-fade-up', 'bui-shimmer-text', 'bui-pop-in'],
			finished: true,
			timings: [{ iterations: 1, short: true }, { iterations: 1, short: true }, { iterations: 1, short: true }],
		});
		// The reveal reaches its visible end state.
		await expect(status).toHaveCSS('opacity', '1');

		// Transitions are capped inside the tree and on the host.
		const [reduced] = await computeIn(page, [{ property: 'transition-duration', value: '0.01ms' }]);
		await expect(probe(region(page, 'Unthemed')).getByRole('button', { name: 'Focus target' })).toHaveCSS('transition-duration', reduced);
		await expect(page.locator('test-style-probe').first()).toHaveCSS('transition-duration', reduced);
		check();
	});
});

// HTML reads the value of hidden in any case.
const untilFound = ['until-found', 'UNTIL-FOUND', 'Until-Found'];

test('the host hides for hidden, and keeps its box for hidden="until-found" in any case', async ({ page, baseURL }) => {
	const check = await guardPage(page, baseURL);
	await page.goto('/tests/styles/defaults.html');

	const host = page.locator('test-style-probe').first();
	await expect(host).toHaveCSS('display', 'block');
	for (const value of untilFound) {
		await host.evaluate((element, hidden) => element.setAttribute('hidden', hidden), value);
		await expect(host, `hidden="${value}"`).toHaveCSS('display', 'block');
	}
	await host.evaluate((element) => element.setAttribute('hidden', ''));
	await expect(host).toHaveCSS('display', 'none');
	check();
});

test('hidden hides the host even when a page rule sets its display', async ({ page, baseURL }) => {
	const check = await guardPage(page, baseURL);
	await page.goto('/tests/styles/defaults.html');
	await page.addStyleTag({ content: '.placed { display: grid; } .placed-important { display: grid !important; }' });

	const host = page.locator('test-style-probe').first();
	for (const className of ['placed', 'placed-important']) {
		await host.evaluate((element, name) => {
			element.setAttribute('class', name);
			element.removeAttribute('hidden');
		}, className);
		await expect(host, `.${className} without hidden`).toHaveCSS('display', 'grid');
		await host.evaluate((element) => element.setAttribute('hidden', ''));
		await expect(host, `.${className} with hidden`).toHaveCSS('display', 'none');
		await expect(host).toBeHidden();
		for (const value of untilFound) {
			await host.evaluate((element, hidden) => element.setAttribute('hidden', hidden), value);
			await expect(host, `.${className} with hidden="${value}"`).toHaveCSS('display', 'grid');
		}
	}
	check();
});

test('inside the tree, hidden hides and hidden="until-found" in any case keeps the box', async ({ page, baseURL }) => {
	const check = await guardPage(page, baseURL);
	await page.goto('/tests/styles/defaults.html');

	const status = probe(region(page, 'Unthemed')).getByRole('status');
	await expect(status).toHaveText('Revealed');
	// A hidden element leaves the accessibility tree, so keep hold of the node itself.
	const node = await status.elementHandle();
	if (!node) {
		throw new Error('The status element is missing.');
	}
	const displayWith = (hidden: string): Promise<string> => node.evaluate((element, value) => {
		element.setAttribute('hidden', value);
		return getComputedStyle(element).display;
	}, hidden);
	for (const value of untilFound) {
		expect(await displayWith(value), `hidden="${value}"`).toBe('block');
	}
	expect(await displayWith('')).toBe('none');
	check();
});
