// Upstream behavior that only the reference has, observed on its production
// build. Decision 0031 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit. What a scenario compares on both sides, such as Keep,
// Enter in an empty field and where Tab goes, is in scenarios.spec.ts.

import { expect, test } from '@playwright/test';
import { SelectionActionsDriver } from '../../drivers/selection-actions.ts';
import { actionRequested, promptRequested, select03 } from './expected.ts';

test.describe('SelectionActions reference: what the port fixes or drops', () => {
	test('the bar takes focus before it has appeared', async ({ page }) => {
		const selection = await SelectionActionsDriver.openStopped(page, 'reference');
		expect((await selection.shown()).bar).toEqual([]);
		await selection.field.focus();
		expect(await selection.focusPlace()).toBe('field');
	});

	test('the hidden send button reports an empty string', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'reference');
		await selection.button('Send edit instruction').focus();
		await selection.key('Enter');
		await selection.expectEvents([promptRequested('')]);
	});

	test('a typed instruction that equals an action\'s string is taken for the action', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'reference');
		await selection.type('Improve');
		await selection.key('Enter');
		await selection.settle();
		await selection.expectShown(select03.thinking);
		await selection.expectEvents([actionRequested('improve')]);
	});

	test('the expand button shows without extra actions', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'reference');
		await selection.setActions({ primary: selection.dataset.primary, more: [] });
		await selection.settle();
		expect((await selection.shown()).bar).toEqual(['Describe edits', 'Explain', 'Improve', 'Show more actions']);
	});

	test.describe('with reduced motion', () => {
		test.use({ reducedMotion: 'reduce' });

		test('the rewrite is still revealed over time', async ({ page }) => {
			const selection = await SelectionActionsDriver.openPaused(page, 'reference');
			await selection.press('Improve');
			await selection.think();
			await selection.reveal(select03.partialTicks);
			await selection.expectShown(select03.partial);
		});
	});
});
