// Upstream behavior that only the reference has, observed on its production
// build. Decision 0007 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { ApprovalCardDriver } from '../../drivers/approval-card.ts';
import { answerChange, demoControls, submitted, threeQuestionsExpected } from './expected.ts';

const [q1, q2, q3] = threeQuestionsExpected.questions;

test.describe('ApprovalCard reference: demo controls (dropped in the port)', () => {
	test('Dismiss leaves only "Open approval", which shows the card again with its state', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'reference');
		await card.nextButton.click();
		await card.choose('Waffle bits');
		await card.dismissButton.click();
		const open = card.scope.getByRole('button', { name: demoControls.openApproval, exact: true });
		await expect(open).toBeVisible();
		await expect(card.scope.getByRole('button')).toHaveCount(1);
		expect(await card.focusPlace()).toBe('page');

		await open.click();
		await card.expectQuestion(q2);
		await card.expectPressed(['Waffle bits']);
		// Nothing tells a host that the card was dismissed.
		await card.expectEvents([answerChange(1, [1])]);
	});

	test('Skip on the last question closes the card and sends nothing', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'reference');
		await card.nextButton.click();
		await card.nextButton.click();
		await card.expectQuestion(q3);
		await card.skipButton.click();
		await expect(card.scope.getByRole('button', { name: demoControls.openApproval, exact: true })).toBeVisible();
		await card.expectEvents([]);
	});

	test('with resettable, "Start over" after sending clears every answer and shows the first question', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'reference', { resettable: true });
		await card.nextButton.click();
		await card.choose('Sprinkles');
		await card.nextButton.click();
		await card.customField.fill('Kiosks');
		await card.customField.press('Enter');
		await expect(card.sentMessage).toBeVisible();
		await card.scope.getByRole('button', { name: demoControls.startOver, exact: true }).click();
		await card.expectQuestion(q1);
		await card.nextButton.click();
		await card.expectPressed([]);
		await card.expectEvents([answerChange(1, [2]), submitted({ 1: [2], 2: [] })]);
	});
});

test.describe('ApprovalCard reference: change events (fixed in the port)', () => {
	test('choosing the selected radio option again reports it again', async ({ page }) => {
		await page.clock.install();
		const card = await ApprovalCardDriver.open(page, 'reference');
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		await card.choose('Five (full case)');
		await card.choose('Five (full case)');
		await card.expectEvents([answerChange(0, [1]), answerChange(0, [1])]);
	});

	test('typing clears a radio choice without a callback, and its timer still moves on', async ({ page }) => {
		await page.clock.install();
		const card = await ApprovalCardDriver.open(page, 'reference');
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		await card.choose('Five (full case)');
		await card.customField.fill('Seven');
		await card.expectPressed([]);
		await page.clock.runFor(1000);
		await card.expectQuestion(q2);
		await card.expectEvents([answerChange(0, [1])]);
	});

	test('a radio choice on the last question, then typing, sends neither', async ({ page }) => {
		await page.clock.install();
		const card = await ApprovalCardDriver.open(page, 'reference');
		await card.nextButton.click();
		await card.nextButton.click();
		await card.expectQuestion(q3);
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		await card.choose('Food trucks');
		await card.customField.fill('Kiosks');
		await page.clock.runFor(1000);
		await expect(card.sentMessage).toBeVisible();
		await card.expectEvents([answerChange(2, [0]), submitted({})]);
	});
});
