// Confirms the token inventory against upstream as it renders. Every inventory
// row names an upstream CSS expression: a whole custom property, such as
// `--surface`, or the value after → that a utility class or inline style
// produces, such as `calc(var(--spacing) * 2)`. In the React reference
// (upstream's own stylesheet, built with Tailwind and shadow-plugin) that
// expression and the token value must compute to the same value in the same
// engine. Only the font families differ on purpose: the package names its own
// faces.

import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parseInventory, resolveGlobals } from '../../packages/ui/scripts/tokens.ts';
import { type Mode, computeIn, guardPage, modes, tokens } from '../support/css.ts';

const inventory = readFileSync(new URL('../../packages/ui/src/styles/tokens/inventory.md', import.meta.url), 'utf8');

interface Comparison {
	token: string;
	property: string;
	upstream: string;
	value: string;
}

/** The CSS property that shows a token's value, chosen by its name. */
function propertyFor(name: string): string | null {
	const byName: [RegExp, string][] = [
		[/-shadow-/, 'box-shadow'],
		[/-radius-/, 'border-radius'],
		[/-(size-unit|border-width)-/, 'width'],
		[/-font-size-/, 'font-size'],
		[/-font-weight-/, 'font-weight'],
		[/-line-height-/, 'line-height'],
		[/-letter-spacing-/, 'letter-spacing'],
		[/-motion-duration-/, 'transition-duration'],
		[/-motion-easing-/, 'transition-timing-function'],
		[/-color-opacity-/, 'opacity'],
		[/-z-index-/, 'z-index'],
		[/-color-|^--theme-bui-(surface|text|border|accent|status|tag|label)-|^--theme-bui-accent$/, 'background-color'],
	];
	return byName.find(([pattern]) => pattern.test(name))?.[1] ?? null;
}

/** The upstream expression of a row: the value after →, else the whole custom property it names. */
function upstreamExpression(upstream: string): string | null {
	const computed = /→ `([^`]+)`$/.exec(upstream)?.[1];
	if (computed) {
		return computed;
	}
	// `--surface` or `--surface: oklch(1 0 0)`, without an ellipsis for a part of a value.
	const property = /^`(--[a-z0-9-]+)(?::[^`…]*)?`/.exec(upstream)?.[1];
	return property ? `var(${property})` : null;
}

const { rows } = parseInventory(inventory);
const fontFamilies = rows.filter(({ name }) => name.startsWith('--global-bui-font-family-'));
const uncompared: string[] = [];
const table: Record<Mode, Comparison[]> = { light: [], dark: [] };
for (const { name, mode, upstream, chosen } of rows) {
	if (fontFamilies.some((row) => row.name === name)) {
		continue;
	}
	const property = propertyFor(name);
	const expression = upstreamExpression(upstream);
	if (!property || !expression) {
		uncompared.push(name);
		continue;
	}
	// Global rows name the scope of their declaration; :root and Tailwind's theme are light.
	const rowMode: Mode = mode === 'dark' || (mode === null && upstream.includes('(`.dark`)')) ? 'dark' : 'light';
	table[rowMode].push({ token: name, property, upstream: expression, value: resolveGlobals(chosen, tokens.globals) });
}

async function computeAll(page: Page, list: Comparison[], pick: 'upstream' | 'value'): Promise<Record<string, string>> {
	const values = await computeIn(page, list.map((row) => ({ property: row.property, value: row[pick] })));
	return Object.fromEntries(list.map(({ token }, i) => [token, values[i]]));
}

test('every inventory row except the font families names an upstream expression to compare', () => {
	expect(uncompared).toEqual([]);
	expect(fontFamilies.length).toBe(2);
	expect(table.light.length + table.dark.length).toBe(rows.length - fontFamilies.length);
});

for (const mode of modes) {
	test(`every inventoried token computes to upstream's ${mode} value`, async ({ page, baseURL }) => {
		const check = await guardPage(page, baseURL);
		await page.goto(`/reference/search-list/?theme=${mode}`);
		await expect(page.getByRole('main')).toBeVisible();

		const list = table[mode];
		// Every theme token has a row in each mode, and each is compared.
		expect(list.filter(({ token }) => token.startsWith('--theme-bui-')).length).toBe(tokens.themes[mode].size);
		// Every custom property an upstream expression reads is defined on the page,
		// so no comparison passes on a fallback or an initial value.
		const read = [...new Set(list.flatMap(({ upstream }) => [...upstream.matchAll(/var\((--[a-z0-9-]+)/g)].map((match) => match[1])))];
		const undefinedProperties = await page.locator('body').evaluate(
			(body, names) => names.filter((name) => getComputedStyle(body).getPropertyValue(name).trim() === ''),
			read,
		);
		expect(undefinedProperties, 'upstream custom properties the reference does not define').toEqual([]);
		const upstream = await computeAll(page, list, 'upstream');
		expect(await computeAll(page, list, 'value')).toEqual(upstream);
		check();
	});
}
