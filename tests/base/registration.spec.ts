import { expect, test } from '@playwright/test';
import { defineElements, openBasePage } from './support.ts';

test('a second registration of the same class under its tag is ignored', async ({ page }) => {
	const problems = await openBasePage(page);
	await defineElements(page, 'registration-same');
	await page.evaluate(() => document.querySelector('main')?.append(document.createElement('test-base-twice')));

	await expect(page.getByRole('status')).toHaveText('Registered');
	expect(problems).toEqual({ errors: [], reports: [] });
});

test('a different class for a tag that is already defined is reported and not registered', async ({ page }) => {
	const problems = await openBasePage(page);
	await defineElements(page, 'registration-conflict');
	const first = await page.evaluate(() => {
		Reflect.set(window, 'firstConflictClass', customElements.get('test-base-conflict'));
		return customElements.get('test-base-conflict') !== undefined;
	});
	expect(first).toBe(true);

	// A second copy of the module, as a second copy of the package would load.
	await defineElements(page, 'registration-conflict', 'second');
	const kept = await page.evaluate(() => customElements.get('test-base-conflict') === Reflect.get(window, 'firstConflictClass'));

	expect(kept).toBe(true);
	expect(problems.errors).toEqual([]);
	expect(problems.reports).toHaveLength(1);
	expect(problems.reports[0]).toContain('<test-base-conflict>');
});
