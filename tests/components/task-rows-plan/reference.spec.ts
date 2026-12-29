// Upstream behavior that only the reference has, observed on its production
// build. Decision 0039 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { TaskRowsPlanDriver, fixtureUrl, rowHeight } from '../../drivers/task-rows-plan.ts';
import { sales, timing, titles } from './expected.ts';

test.describe('TaskRowsPlan reference: what the port drops or fixes', () => {
	test('a pilot runs, approves and resets the plan by itself, and stops at the first key', async ({ page }) => {
		await page.clock.install();
		await page.goto(`${fixtureUrl('reference')}&script=demo`);
		const plan = TaskRowsPlanDriver.on(page, 'reference');
		await expect(plan.run).toBeVisible();
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		// The pilot's 1800ms began when the page did, so at most 800ms of them are left. Each
		// check below then lies 100ms after the pilot's step and over a second before its next.
		await plan.advance(900);
		await expect(plan.text('Step 1 of 5')).toBeVisible();
		await plan.advanceSteps('sales', 'weekends', 'draft');
		await expect(plan.approve).toBeVisible();
		await plan.advance(2000);
		await expect(plan.text('Step 4 of 5')).toBeVisible();
		await plan.advanceSteps('send', 'post');
		await expect(plan.foldLine).toBeVisible();
		await plan.advance(3200);
		await expect(plan.run).toBeVisible();
		await plan.press(plan.run, 'Shift');
		await plan.advance(20_000);
		await expect(plan.run).toBeVisible();
	});

	test('a drag that loses its capture stays open: its offsets stay and it follows a pointer that is not pressed', async ({ page }) => {
		const plan = await TaskRowsPlanDriver.openAtRest(page, 'reference');
		await plan.press(plan.edit);
		const drag = await plan.grab(1);
		await drag.to(rowHeight + 10);
		await plan.handle(1).evaluate((handle: HTMLElement) => handle.addEventListener('pointermove', (event) => handle.releasePointerCapture(event.pointerId), { once: true }));
		await drag.to(rowHeight + 12);
		await drag.to(rowHeight + 200);
		await drag.release();
		await plan.advance(timing.glide);
		await plan.expectFields(titles);
		expect(await plan.rows.first().evaluate((row) => (row as HTMLElement).style.translate)).not.toBe('');
	});

	test('a step cannot be dragged to the first or the last place, only next to it', async ({ page }) => {
		const plan = await TaskRowsPlanDriver.openAtRest(page, 'reference');
		await plan.press(plan.edit);
		for (const [place, offset] of [[2, -200], [4, 200]]) {
			const drag = await plan.grab(place);
			await drag.to(offset);
			await drag.release();
			await plan.advance(timing.glide);
			await plan.expectFields(titles);
		}
	});

	test('Enter runs or approves from a button only: outside editing nothing else in the card takes focus', async ({ page }) => {
		const plan = await TaskRowsPlanDriver.openAtRest(page, 'reference');
		const others = (): Promise<number> => plan.scope.locator('a, input, textarea, select, [tabindex], [contenteditable]').count();
		expect(await others()).toBe(0);
		await page.keyboard.press('Enter');
		await expect(plan.run).toBeVisible();
		await plan.press(plan.run);
		await plan.advanceSteps('sales', 'weekends', 'draft');
		expect(await others()).toBe(0);
		// Focus fell to the page when Run plan went, so neither key reaches the card.
		await page.keyboard.press('Enter');
		await page.keyboard.press('Escape');
		await expect(plan.approve).toBeVisible();
		await expect(plan.text('Paused on step 4')).toBeVisible();
	});

	test('a plan with one step says "1 steps" once it is done', async ({ page }) => {
		const plan = await TaskRowsPlanDriver.openAtRest(page, 'reference');
		await plan.press(plan.edit);
		for (const left of [4, 3, 2, 1]) {
			await plan.press(plan.remove(2));
			await expect(plan.fields).toHaveCount(left);
		}
		await plan.press(plan.run);
		await plan.advanceSteps('sales');
		await expect(plan.foldLine).toHaveText('Plan finished in 0:01 · 1 steps');
	});

	test('a step whose row still shrinks when the plan runs takes part in the run', async ({ page }) => {
		const plan = await TaskRowsPlanDriver.openAtRest(page, 'reference');
		await plan.press(plan.edit);
		await plan.scope.evaluate((scope) => {
			const buttons = [...scope.querySelectorAll('button')];
			buttons.find((button) => button.getAttribute('aria-label')?.startsWith('Remove step 1:'))?.click();
			buttons.find((button) => button.textContent.startsWith('Run plan'))?.click();
		});
		await expect(plan.text('Step 1 of 5')).toBeVisible();
		await expect(plan.rows.first()).toContainText(sales.title);
	});
});
