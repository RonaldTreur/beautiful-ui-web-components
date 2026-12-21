// Runs axe-core in a page and returns its violations in a readable form.
// axe-core reads open shadow roots, so it checks inside custom elements too.

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { type Page } from '@playwright/test';
import type { AxeResults } from 'axe-core';

const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

/** The WCAG 2.1 A and AA rules plus axe's best practices. */
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];

export interface Violation {
	rule: string;
	help: string;
	targets: string[];
}

/** Runs axe on the whole page and returns every violation. */
export async function axeViolations(page: Page): Promise<Violation[]> {
	await page.addScriptTag({ content: axeSource });
	return page.evaluate(async (runOnly) => {
		const { axe } = window as unknown as { axe: { run: (context: Document, options: object) => Promise<AxeResults> } };
		const results = await axe.run(document, { runOnly: { type: 'tag', values: runOnly } });
		return results.violations.map((violation) => ({
			rule: violation.id,
			help: violation.help,
			targets: violation.nodes.map((node) => JSON.stringify(node.target)),
		}));
	}, tags);
}
