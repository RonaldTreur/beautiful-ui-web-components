// Helpers that let the browser under test turn CSS values into computed
// values, so a test compares what each engine resolves and never how it
// serializes a color.

import { fileURLToPath } from 'node:url';
import { type Locator, type Page, expect } from '@playwright/test';
import { modes, type Mode, type TokenSet, loadTokens, resolvedTheme } from '../../packages/ui/scripts/tokens.ts';

const packageDir = fileURLToPath(new URL('../../packages/ui/', import.meta.url));

export const tokens: TokenSet = loadTokens(packageDir);
export { modes, type Mode };

/** The CSS property a test applies a token to: box-shadow for shadows, background-color for colors. */
export function propertyFor(name: string): 'box-shadow' | 'background-color' {
	return name.includes('-shadow-') ? 'box-shadow' : 'background-color';
}

export const themeTokens = [...tokens.themes.light.keys()];

/** A theme token's raw value in one mode. Throws for an unknown token. */
export function themeValue(name: string, mode: Mode): string {
	const value = resolvedTheme(tokens, name, mode);
	if (value === null) {
		throw new Error(`${name} is not a theme token.`);
	}
	return value;
}

export interface Probe {
	property: string;
	value: string;
}

/**
 * Computes each value on a new element appended to `container` (the body when
 * omitted), so light-dark() and var() resolve as they would there.
 */
export async function computeIn(page: Page, probes: Probe[], container?: Locator): Promise<string[]> {
	const compute = (root: Element, list: Probe[]): string[] => list.map(({ property, value }) => {
		const element = document.createElement('div');
		element.style.setProperty(property, value);
		root.append(element);
		const computed = getComputedStyle(element).getPropertyValue(property);
		element.remove();
		return computed;
	});
	return container
		? container.evaluate(compute, probes)
		: page.locator('body').evaluate(compute, probes);
}

/** The layers of a computed box-shadow that paint something. */
export function visibleLayers(computed: string): string[] {
	const layers: string[] = [];
	let depth = 0;
	let current = '';
	for (const char of computed) {
		depth += char === '(' ? 1 : char === ')' ? -1 : 0;
		if (char === ',' && depth === 0) {
			layers.push(current.trim());
			current = '';
		} else {
			current += char;
		}
	}
	layers.push(current.trim());
	return layers.filter((layer) => !/^(?:rgba\(0, 0, 0, 0\)|transparent)(?:\s|$)|\s(?:rgba\(0, 0, 0, 0\)|transparent)$/.test(layer));
}

/**
 * Blocks requests to other hosts and records them, with failed responses and
 * page errors. Call the returned check at the end of the test.
 */
export async function guardPage(page: Page, baseURL: string | undefined): Promise<() => void> {
	if (!baseURL) {
		throw new Error('playwright.config.ts must set use.baseURL.');
	}
	const { origin } = new URL(baseURL);
	const foreign: string[] = [];
	const failed: string[] = [];
	const errors: string[] = [];
	await page.route((url) => url.origin !== origin, (route) => {
		foreign.push(route.request().url());
		return route.abort('blockedbyclient');
	});
	page.on('response', (response) => {
		if (response.status() >= 400) {
			failed.push(`${response.status()} ${response.url()}`);
		}
	});
	page.on('pageerror', (error) => errors.push(error.message));
	return () => {
		expect(foreign, 'requests to other hosts').toEqual([]);
		expect(failed, 'failed requests').toEqual([]);
		expect(errors, 'errors thrown by the page').toEqual([]);
	};
}
