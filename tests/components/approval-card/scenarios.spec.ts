// Paired ApprovalCard scenarios. Each test runs the same actions against the
// React reference route and the catalog page, in Chromium, Firefox and WebKit,
// and checks the same visible outcome on both. Where the port's approved
// behavior differs from the reference, the test checks each side against its
// own value in expected.ts, so a change on either side is noticed. Both
// fixtures log their events in one shape, so the change-event counts of both
// sides are checked.
//
// Playwright's clock stands in for the page's timers where a step must happen
// inside the 480ms a radio answer waits before it moves on.

import { type Page, expect, test } from '@playwright/test';
import { ApprovalCardDriver, fixtureUrl, sides } from '../../drivers/approval-card.ts';
import { replacementQuestions } from './dataset.ts';
import {
	approve01,
	approve02,
	approve03,
	approve04,
	approve05,
	threeQuestionsExpected,
} from './expected.ts';

const [q1, q2, q3] = threeQuestionsExpected.questions;

/** Stops the page's timers. Until the next runFor(), a radio answer's 480ms never passes. */
async function pauseTimers(page: Page): Promise<void> {
	await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
}

for (const side of sides) {
	const own = side === 'catalog' ? 'port' : 'reference';

	test.describe(`ApprovalCard scenarios on the ${side}`, () => {
		test('refuses an unknown dataset or frame instead of falling back', async ({ page }) => {
			for (const [option, value] of [['dataset', 'nine'], ['frame', 'tiny']]) {
				const url = fixtureUrl(side).replace(new RegExp(`${option}=[a-z]+`), `${option}=${value}`);
				await page.goto(url);
				await expect(page.getByRole('alert')).toContainText(`Unknown ${option} "${value}"`);
				await expect(page.getByRole('textbox')).toHaveCount(0);
			}
		});

		test('shows the first question with its options, the counter and the footer', async ({ page }) => {
			const card = await ApprovalCardDriver.open(page, side);
			await card.expectQuestion(q1);
			for (const name of threeQuestionsExpected.options[0]) {
				await expect(card.option(name)).toHaveAttribute('aria-pressed', 'false');
			}
			await card.expectStep(threeQuestionsExpected.steps[0]);
			await expect(card.previousButton).toBeDisabled();
			await expect(card.nextButton).toBeEnabled();
			await expect(card.skipButton).toBeEnabled();
			await expect(card.continueButton).toBeDisabled();
			await expect(card.customField).toHaveAttribute('placeholder', card.labels.customPlaceholder);
			await expect(card.dismissButton).toBeVisible();
		});

		test('APPROVE-01 · a radio answer moves on, then two checkbox answers wait', async ({ page }) => {
			const card = await ApprovalCardDriver.open(page, side);
			await card.choose(approve01.radio);
			await card.expectQuestion(approve01.questionAfterRadio);
			await card.expectStep(approve01.stepAfterRadio);
			expect(await card.focusPlace()).toBe(approve01.focusAfterAdvance[own]);

			for (const name of approve01.checkboxes) {
				await card.choose(name);
			}
			// Waiting past 480ms moves nothing on: checkbox answers wait for Continue.
			await page.waitForTimeout(600);
			await card.expectQuestion(approve01.questionAfterRadio);
			await card.expectPressed(approve01.pressedAfterCheckboxes);
			await card.expectStep(approve01.stepAfterRadio);
			await expect(card.continueButton).toBeEnabled();
			await card.expectEvents(approve01.events);
		});

		test('APPROVE-02 · going back, revising and sending carries the latest answer of every question', async ({ page }) => {
			await page.clock.install();
			const card = await ApprovalCardDriver.open(page, side);
			await card.choose(approve02.first);
			await card.expectQuestion(q2);
			await card.choose(approve02.second);
			await card.continueButton.click();
			await card.expectQuestion(q3);

			// Previous before the radio answer's 480ms have passed cancels its move.
			await pauseTimers(page);
			await card.choose(approve02.last);
			await card.previousButton.click();
			await page.clock.runFor(1000);
			await card.expectQuestion(approve02.questionAfterGoingBack);
			await card.expectPressed(approve02.pressedOnReturn);
			await page.clock.resume();

			await card.choose(approve02.second);
			await card.choose(approve02.secondRevised);
			await card.previousButton.click();
			await card.expectQuestion(q1);
			await card.choose(approve02.firstRevised);
			await card.expectQuestion(q2);
			await card.continueButton.click();
			await card.expectQuestion(q3);
			await card.expectPressed(approve02.pressedOnLastBeforeSending);
			// With the keyboard, so focus is on Send in every engine: WebKit does not focus a clicked button.
			await card.sendButton.press('Enter');

			await expect(card.sentMessage).toBeVisible();
			await card.expectEvents(approve02.events[own]);
			expect(await card.focusPlace()).toBe(approve02.focusAfterSending[own]);
		});

		test('APPROVE-03 · a typed answer sent with Enter', async ({ page }) => {
			const card = await ApprovalCardDriver.open(page, side);
			await card.choose(approve03.radio);
			await card.expectQuestion(q2);
			await card.choose(approve03.checkbox);
			await card.continueButton.click();
			await card.expectQuestion(q3);
			await expect(card.sendButton).toBeDisabled();

			await card.customField.fill(approve03.typed);
			await expect(card.sendButton).toBeEnabled();
			await card.customField.press('Enter');

			await expect(card.sentMessage).toBeVisible();
			await card.expectEvents(approve03.events[own]);
			const changes = (await card.events()).filter((event) => event.type === 'answer-change');
			expect(changes).toHaveLength(approve03.answerChangeCount[own]);
			// Sent once: nothing more arrives later.
			await page.waitForTimeout(600);
			await card.expectEvents(approve03.events[own]);
		});

		test('APPROVE-04 · a radio answer on the last question is sent by the 480ms timer', async ({ page }) => {
			const card = await ApprovalCardDriver.open(page, side);
			await card.choose(approve04.radio);
			await card.expectQuestion(q2);
			await card.choose(approve04.checkbox);
			await card.continueButton.click();
			await card.expectQuestion(q3);
			await card.choose(approve04.last);

			await expect(card.sentMessage).toBeVisible();
			await card.expectEvents(approve04.events[own]);
			const changes = (await card.events()).filter((event) => event.type === 'answer-change');
			expect(changes).toHaveLength(approve04.answerChangeCount[own]);
			await page.waitForTimeout(600);
			await card.expectEvents(approve04.events[own]);
		});

		test('APPROVE-05 · replacing the questions while a radio answer waits', async ({ page }) => {
			await page.clock.install();
			const card = await ApprovalCardDriver.open(page, side);
			const replacement = replacementQuestions[approve05.replacement];
			const expected = approve05[own];

			await pauseTimers(page);
			await card.choose(approve05.radio);
			await card.replaceQuestions(replacement);

			await card.expectQuestion(expected.questionAfterReplacing, replacement);
			await card.expectPressed(expected.pressedAfterReplacing);
			await page.clock.runFor(450);
			await card.expectStep(expected.stepAfterReplacing);
			if (expected.continueEnabled) {
				await expect(card.continueButton).toBeEnabled();
			} else {
				await expect(card.continueButton).toBeDisabled();
			}
			expect(await card.focusPlace()).toBe(expected.focus);

			// Well past the old 480ms.
			await page.clock.runFor(1000);
			await card.expectQuestion(expected.questionAfterTimer, replacement);
			await card.expectEvents(approve05.events);
		});
	});
}
