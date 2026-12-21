import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { loadSupportedComponents } from '../../packages/ui/scripts/supported-components.ts';
import { recordConsoleErrors } from './support.ts';

declare global {
	interface Window {
		/** Every name passed to customElements.define(), in order. */
		definedNames?: string[];
	}
}

const packageDir = fileURLToPath(new URL('../../packages/ui/', import.meta.url));

test('the installed aggregate entry registers exactly the components in supported-components.json', async ({ page }) => {
	const tags = loadSupportedComponents(packageDir).map((name) => `bui-${name}`);
	const errors: Error[] = [];
	page.on('pageerror', (error) => errors.push(error));
	const consoleErrors = recordConsoleErrors(page);
	// Records each definition before any of the page's scripts run.
	await page.addInitScript(() => {
		const names: string[] = [];
		const define = customElements.define.bind(customElements);
		customElements.define = (name, constructor, options) => {
			names.push(name);
			define(name, constructor, options);
		};
		window.definedNames = names;
	});

	await page.goto('/tests/consumer/smoke.html');

	await expect(page.getByRole('status')).toHaveText('Aggregate module loaded');
	const defined = await page.evaluate(() => window.definedNames ?? []);
	expect([...defined].sort()).toEqual([...tags].sort());
	expect(errors).toEqual([]);
	expect(consoleErrors).toEqual([]);
});
