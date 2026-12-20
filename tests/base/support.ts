import type { Page } from '@playwright/test';

export interface PageProblems {
	/** Uncaught errors, including those thrown from lifecycle callbacks. */
	errors: string[];
	/** Text of each `console.error` and `console.warn` call. */
	reports: string[];
}

/** Opens the empty regression page and records what goes wrong on it. */
export async function openBasePage(page: Page): Promise<PageProblems> {
	const problems: PageProblems = { errors: [], reports: [] };
	page.on('pageerror', (error) => problems.errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error' || message.type() === 'warning') {
			problems.reports.push(message.text());
		}
	});
	await page.goto('/tests/base/base.html');
	return problems;
}

/**
 * Loads one built module from tests/base/elements/, which defines its elements.
 * A different `copy` loads the same module again as a separate instance, the
 * way a second copy of the package would arrive on a page.
 */
export async function defineElements(page: Page, name: string, copy?: string): Promise<void> {
	const query = copy ? `?copy=${encodeURIComponent(copy)}` : '';
	await page.addScriptTag({ type: 'module', url: `/tests/base/dist/${name}.js${query}` });
}
