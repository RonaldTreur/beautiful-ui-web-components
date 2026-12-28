// Paired TaskRowsPlan scenarios. Each runs on the React reference and on the
// catalog page through one driver, in Chromium, Firefox and WebKit. Upstream
// runs its own plan. On the catalog page the page's script does that as a
// host, with upstream's timing. The page's clock is stopped, and each test
// moves it.

import { expect, test } from '@playwright/test';
import { TaskRowsPlanDriver, rowHeight, sides } from '../../drivers/task-rows-plan.ts';
import { animationsDone, framesDrawn } from '../../support/animations.ts';
import { lastPointerId, installProbe } from '../records-table/support.ts';
import { addedStepMs, demoHeading, stepMs } from './dataset.ts';
import {
	type FocusPlace, type LoggedEvent, added, approved, draft, edited, post, resetRequested, reworded, runRequested, said, sales, send, skipped,
	stopRequested, timing, titles, weekends,
} from './expected.ts';

const beforeAsk = stepMs.sales + stepMs.weekends + stepMs.draft;

for (const side of sides) {
	test.describe(`TaskRowsPlan on the ${side}`, () => {
		/** Checks focus. Upstream lets it fall to the page in several places (decision 0033). */
		const expectFocus = (plan: TaskRowsPlanDriver, port: FocusPlace, reference: FocusPlace = port): Promise<void> => plan.expectFocus(side === 'catalog' ? port : reference);

		/** Checks that the catalog logged exactly these events since the page opened. Upstream reports nothing. */
		const expectEvents = async (plan: TaskRowsPlanDriver, events: LoggedEvent[]): Promise<void> => {
			if (side === 'catalog') {
				await expect.poll(() => plan.events()).toEqual(events);
			}
		};

		test('PLAN-01 · a plan is reworded, extended, cut and reordered, and then runs through its approval to the fold', async ({ page }) => {
			const plan = await TaskRowsPlanDriver.openAtRest(page, side);
			await expect(plan.scope.getByRole('heading', { name: demoHeading })).toBeVisible();
			await expect(plan.text('5 steps')).toBeVisible();
			await plan.expectSteps([sales, weekends, draft, send, post].map(said.todo));

			await plan.press(plan.edit);
			await plan.expectFields(titles);
			await expectFocus(plan, 'button Finish editing');
			const total = reworded(weekends, 'Compare weekends');
			await plan.field(2).fill(total.title);
			const order = reworded(send, 'Order from Frostline');
			await plan.field(4).fill(order.title);

			// Enter adds a step below, and Backspace in the empty one takes it away again.
			await plan.press(plan.field(2));
			await plan.expectFields([sales.title, total.title, '', draft.title, order.title, post.title]);
			await expectFocus(plan, 'field Step 3');
			await page.keyboard.press('Backspace');
			await expectFocus(plan, 'field Step 2');
			await plan.expectFields([sales.title, total.title, draft.title, order.title, post.title]);
			await plan.press(plan.field(2));
			await expectFocus(plan, 'field Step 3');
			await plan.field(3).fill('Call the shops');
			const call = added('added-1', 'Call the shops');
			await plan.press(plan.remove(1));
			await expectFocus(plan, 'field Step 2');
			await plan.expectFields([total.title, call.title, draft.title, order.title, post.title]);
			await expectFocus(plan, 'field Step 1');

			const drag = await plan.grab(1);
			await drag.to(rowHeight + 10);
			await plan.expectFields([total.title, call.title, draft.title, order.title, post.title]);
			await drag.release();
			await plan.advance(timing.glide);
			await plan.expectFields([call.title, total.title, draft.title, order.title, post.title]);
			await plan.press(plan.handle(5), 'ArrowUp');
			await expectFocus(plan, `button Move step 4: ${post.title}. Use the up and down arrow keys`);
			await plan.expectAnnounced(`${post.title}, now step 4 of 5`);
			await page.keyboard.press('ArrowUp');
			await plan.expectAnnounced(`${post.title}, now step 3 of 5`);
			await plan.expectFields([call.title, total.title, post.title, draft.title, order.title]);

			await plan.press(plan.finish);
			await expectFocus(plan, 'button Edit');
			const steps = [call, total, post, draft, order];
			await plan.expectSteps(steps.map(said.todo));
			await plan.expectAnnounced('');

			await plan.press(plan.run);
			await expectFocus(plan, 'button Stop', 'page');
			await plan.expectSteps([said.working(call), ...steps.slice(1).map(said.todo)]);
			await expect(plan.text('Step 1 of 5')).toBeVisible();
			await plan.expectAnnounced('Running');
			await plan.advanceSteps(call.id);
			await plan.expectSteps([said.done(call), said.working(total), ...steps.slice(2).map(said.todo)]);
			await expect(plan.text('Step 2 of 5')).toBeVisible();
			await plan.advanceSteps('weekends', 'post', 'draft');
			await plan.expectSteps([...steps.slice(0, 4).map(said.done), said.waiting(order)]);
			await expect(plan.text('Order from Frostline?')).toBeVisible();
			await expect(plan.text('Paused on step 5')).toBeVisible();
			await plan.expectAnnounced(`Waiting for you: ${order.title}`);

			await plan.press(plan.approve);
			await expectFocus(plan, 'button Stop', 'page');
			await plan.expectSteps([...steps.slice(0, 4).map(said.done), said.working(order)]);
			await plan.advanceSteps('send');
			const ran = addedStepMs + stepMs.weekends + stepMs.post + stepMs.draft + stepMs.send;
			const line = `Plan finished in 0:0${Math.floor(ran / 1000)} · 5 steps`;
			await expect(plan.foldLine).toHaveText(line);
			await expectFocus(plan, `button ${line}`, 'page');
			await plan.expectAnnounced('Done');
			await expectEvents(plan, [
				edited(sales, total, draft, send, post),
				edited(sales, total, draft, order, post),
				edited(sales, total, added('added-0'), draft, order, post),
				edited(sales, total, draft, order, post),
				edited(sales, total, added('added-1'), draft, order, post),
				edited(sales, total, call, draft, order, post),
				edited(total, call, draft, order, post),
				edited(call, total, draft, order, post),
				edited(call, total, draft, post, order),
				edited(call, total, post, draft, order),
				runRequested(...steps),
				approved('send'),
			]);
		});

		test('PLAN-02 · a skipped step is left out of the summary, and a finished plan opens, folds and starts over', async ({ page }) => {
			const plan = await TaskRowsPlanDriver.openAtRest(page, side);
			await plan.press(plan.run);
			await plan.advanceSteps('sales', 'weekends', 'draft');
			await plan.press(plan.skip);
			await expectFocus(plan, 'button Stop', 'page');
			const after = [said.done(sales), said.done(weekends), said.done(draft), said.skipped(send)];
			await plan.expectSteps([...after, said.working(post)]);
			await plan.advanceSteps('post');
			const line = 'Plan finished in 0:06 · 4 of 5 steps';
			await expect(plan.foldLine).toHaveText(line);
			await expectFocus(plan, `button ${line}`, 'page');
			await expect(plan.foldLine).toHaveAttribute('aria-expanded', 'false');

			await plan.press(plan.foldLine);
			await expectFocus(plan, 'button Fold the plan', 'page');
			await expect(plan.fold).toHaveAttribute('aria-expanded', 'true');
			await plan.expectSteps([...after, said.done(post)]);
			await expect(plan.scope.getByText('4 of 5 steps in 0:06')).toBeVisible();
			await plan.press(plan.fold);
			await expectFocus(plan, `button ${line}`, 'page');
			await plan.press(plan.foldLine);
			await plan.press(plan.reset, 'Escape');
			await expectFocus(plan, `button ${line}`, 'page');

			await plan.press(plan.foldLine);
			await plan.press(plan.reset);
			await expectFocus(plan, 'button Edit', 'page');
			await plan.expectSteps([sales, weekends, draft, send, post].map(said.todo));
			await expect(plan.text('5 steps')).toBeVisible();
			await plan.expectAnnounced('');
			await expectEvents(plan, [runRequested(sales, weekends, draft, send, post), skipped('send'), resetRequested]);
		});

		test('PLAN-03 · Stop and Escape stop a run, and Start over proposes the plan again', async ({ page }) => {
			const plan = await TaskRowsPlanDriver.openAtRest(page, side);
			await plan.press(plan.run);
			await plan.advanceSteps('sales');
			await plan.press(plan.stop);
			await expectFocus(plan, 'button Start over', 'page');
			await plan.expectSteps([said.done(sales), said.stopped(weekends), ...[draft, send, post].map(said.todo)]);
			await expect(plan.text('Stopped after 1 of 5')).toBeVisible();
			await plan.expectAnnounced('Stopped');
			await plan.advance(10_000);
			await expect(plan.clock).toHaveText('0:01');

			await plan.press(plan.reset);
			await expectFocus(plan, 'button Edit', 'page');
			await plan.press(plan.run);
			await plan.advanceSteps('sales', 'weekends', 'draft');
			await plan.press(plan.approve, 'Escape');
			await plan.expectSteps([said.done(sales), said.done(weekends), said.done(draft), said.stopped(send), said.todo(post)]);
			await expect(plan.text('Stopped after 3 of 5')).toBeVisible();
			await expectFocus(plan, 'button Start over', 'page');
			const run = runRequested(sales, weekends, draft, send, post);
			await expectEvents(plan, [run, stopRequested, resetRequested, run, stopRequested]);
		});

		test('PLAN-04 · the clock counts while the plan waits, and shows minutes from 1:00 on', async ({ page }) => {
			const plan = await TaskRowsPlanDriver.openAtRest(page, side);
			await plan.press(plan.run);
			await plan.advanceSteps('sales', 'weekends', 'draft');
			await expect(plan.clock).toHaveText('0:05');
			await plan.advance(59_800 - beforeAsk);
			await expect(plan.clock).toHaveText('0:59');
			await plan.advance(timing.tick);
			await expect(plan.clock).toHaveText('1:00');
			await plan.press(plan.approve);
			await plan.advanceSteps('send', 'post');
			await expect(plan.foldLine).toHaveText('Plan finished in 1:02 · 5 steps');
		});

		test('PLAN-05 · a drag starts after 4px, stretches past the ends, and lands on a release and on a pointercancel', async ({ page }) => {
			await installProbe(page);
			const plan = await TaskRowsPlanDriver.openAtRest(page, side);
			const offsets = (): Promise<string[]> => plan.rows.evaluateAll((rows) => rows.map((row) => (row as HTMLElement).style.translate));
			const still = ['', '', '', '', ''];
			await plan.press(plan.edit);
			const small = await plan.grab(2);
			await small.to(3);
			expect(await offsets()).toEqual(still);
			await small.release();

			const up = await plan.grab(3);
			await up.to(-2 * rowHeight - 40);
			// 40px past the end give 14 × 40 / 80.
			expect((await offsets())[2]).toBe(`0px ${-2 * rowHeight - 7}px`);
			await up.to(-rowHeight - 10);
			expect(await offsets()).toEqual(['', `0px ${rowHeight}px`, `0px ${-rowHeight - 10}px`, '', '']);
			await up.release();
			expect(await offsets()).toEqual(['', `0px ${rowHeight}px`, `0px ${-rowHeight}px`, '', '']);
			await plan.advance(timing.glide);
			await plan.expectFields([sales, draft, weekends, send, post].map(({ title }) => title));
			expect(await offsets()).toEqual(still);

			// A canceled drag keeps the place it had reached.
			const canceled = await plan.grab(1);
			await canceled.to(2 * rowHeight + 6);
			await plan.handle(1).dispatchEvent('pointercancel', { pointerId: await lastPointerId(page) });
			await plan.advance(timing.glide);
			await plan.expectFields([draft, weekends, sales, send, post].map(({ title }) => title));
			expect(await offsets()).toEqual(still);
			await canceled.release();
			await expectEvents(plan, [edited(sales, draft, weekends, send, post), edited(draft, weekends, sales, send, post)]);
		});

		test('PLAN-06 · the end of editing removes steps without a title, and with none left the plan returns', async ({ page }) => {
			const plan = await TaskRowsPlanDriver.openAtRest(page, side);
			await plan.press(plan.edit);
			await plan.press(plan.add);
			await expectFocus(plan, 'field Step 6');
			// An empty field adds nothing.
			await page.keyboard.press('Enter');
			await plan.expectFields([...titles, '']);
			await plan.field(2).fill('  ');
			await page.keyboard.press('Escape');
			await plan.expectSteps([sales, draft, send, post].map(said.todo));
			await expectFocus(plan, 'button Edit', 'page');

			await plan.press(plan.edit);
			for (const place of [1, 2, 3, 4]) {
				await plan.field(place).fill('');
			}
			await plan.press(plan.finish);
			await plan.expectSteps([sales, weekends, draft, send, post].map(said.todo));
			const without = reworded(weekends, '  ');
			const gone = [sales, draft, send, post].map((step) => reworded(step, ''));
			await expectEvents(plan, [
				edited(sales, weekends, draft, send, post, added('added-0')),
				edited(sales, without, draft, send, post, added('added-0')),
				edited(sales, draft, send, post),
				edited(gone[0], draft, send, post),
				edited(gone[0], gone[1], send, post),
				edited(gone[0], gone[1], gone[2], post),
				edited(...gone),
				edited(sales, weekends, draft, send, post),
			]);
		});

		test('PLAN-07 · the last step cannot be removed', async ({ page }) => {
			const plan = await TaskRowsPlanDriver.openAtRest(page, side);
			await plan.press(plan.edit);
			for (const left of [4, 3, 2, 1]) {
				await plan.press(plan.remove(1));
				await expect(plan.fields).toHaveCount(left);
				await expectFocus(plan, 'field Step 1');
			}
			await expect(plan.remove(1)).toBeDisabled();
			await plan.field(1).fill('');
			await page.keyboard.press('Backspace');
			await animationsDone(page, { frames: false });
			await plan.expectFields(['']);
		});

		test('PLAN-08 · with reduced motion every change is there at once', async ({ page }) => {
			await page.emulateMedia({ reducedMotion: 'reduce' });
			const plan = await TaskRowsPlanDriver.openAtRest(page, side);
			/** No motion of ordinary length was started, by a style or by a script. */
			const expectNoMotion = async (): Promise<void> => {
				await framesDrawn(page);
				await framesDrawn(page);
				expect(await plan.scope.evaluate((scope) => {
					const roots = [scope, ...[...scope.querySelectorAll('*')].flatMap(({ shadowRoot }) => shadowRoot ?? [])];
					return roots.flatMap((root) => root instanceof ShadowRoot ? root.getAnimations() : root.getAnimations({ subtree: true }))
						.filter(({ playState }) => playState === 'running').length;
				})).toBe(0);
			};
			await plan.press(plan.edit);
			await expectNoMotion();
			await plan.press(plan.remove(1));
			await expect(plan.fields).toHaveCount(4);
			await plan.press(plan.add);
			await expect(plan.fields).toHaveCount(5);
			await expectNoMotion();
			await page.keyboard.press('Backspace');
			await expect(plan.fields).toHaveCount(4);
			const drag = await plan.grab(1);
			await drag.to(rowHeight + 10);
			await drag.release();
			// The clock stands still, so no timer landed it.
			await plan.expectFields([draft, weekends, send, post].map(({ title }) => title));
			await plan.press(plan.run);
			await page.mouse.move(0, 0);
			await expectNoMotion();
			await plan.expectSteps([said.working(draft), ...[weekends, send, post].map(said.todo)]);
		});
	});
}
