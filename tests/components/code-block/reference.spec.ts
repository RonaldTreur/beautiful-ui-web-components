// Upstream behavior that only the reference has, observed on its production
// build. Decision 0023 triages each one; these tests keep the observations
// true. Runs in Chromium, Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { CodeBlockDriver, keepCopied, replaceClipboard } from '../../drivers/code-block.ts';
import { axeViolations } from '../../support/axe.ts';

test.describe('CodeBlock reference: what the port fixes', () => {
	for (const how of ['refuse', 'missing'] as const) {
		test(`a copy ends in an uncaught error when the clipboard is ${how === 'refuse' ? 'refused' : 'missing'}`, async ({ page }) => {
			await replaceClipboard(page, how);
			const block = await CodeBlockDriver.open(page, 'reference');
			const error = page.waitForEvent('pageerror');
			await block.copyButton.click();
			await error;
			await expect(block.copyButton).toHaveText('Copy');
			await block.expectCopied([]);
		});
	}

	test('while it shows "Copied" the button is still named "Copy code", and nothing announces the copy', async ({ page }) => {
		await replaceClipboard(page, 'record');
		await keepCopied(page);
		const block = await CodeBlockDriver.open(page, 'reference');
		await block.copyButton.click();
		await expect(block.copyButton).toHaveText('Copied');
		await expect(block.copyButton).toHaveAccessibleName('Copy code');
		await expect(block.scope.getByRole('status')).toHaveCount(0);
		await expect(block.scope.locator('[aria-live]')).toHaveCount(0);
		expect((await axeViolations(page)).map(({ rule }) => rule)).toContain('label-content-name-mismatch');
	});

	test('nothing says in text that a row is added or removed', async ({ page }) => {
		const block = await CodeBlockDriver.open(page, 'reference', { variant: 'diff' });
		await expect(block.scope.getByText(/added|removed/i)).toHaveCount(0);
	});

	for (const theme of ['light', 'dark'] as const) {
		for (const variant of ['code', 'diff'] as const) {
			test(`the automated check refuses inks of the ${variant} view in the ${theme} theme`, async ({ page }) => {
				await CodeBlockDriver.open(page, 'reference', { theme, variant, dataset: 'unusual' });
				expect((await axeViolations(page)).map(({ rule }) => rule)).toContain('color-contrast');
			});
		}
	}
});
