// What only the port has: the host contract (the methods, the attributes and
// the events), unusual plans, edits that new data or removal interrupts, the
// ends of a drag, focus, stable nodes, cleanup on detaching, theming
// (THEME-01) and an automated accessibility check. They run on the catalog
// page in Chromium, Firefox and WebKit.

import { type Page, expect, test } from '@playwright/test';
import type { BuiTaskRowsPlan, TaskRowsPlanLabels } from '../../../packages/ui/src/components/task-rows-plan/index.ts';
import { type FixtureOptions, TaskRowsPlanDriver, rowHeight } from '../../drivers/task-rows-plan.ts';
import { animationsDone } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { installProbe, lastPointerId, liveListeners } from '../records-table/support.ts';
import { type Step, taskRowsPlanDatasets } from './dataset.ts';
import { added, draft, edited, post, resetRequested, reworded, runRequested, said, sales, send, stopRequested, timing, titles, weekends } from './expected.ts';

const { demo } = taskRowsPlanDatasets;
const themes = ['light', 'dark'] as const;

const open = (page: Page, options?: FixtureOptions): Promise<TaskRowsPlanDriver> => TaskRowsPlanDriver.openAtRest(page, 'catalog', options);

/** Counts what the page has pending. The clock comes first, or it would replace the timers that are counted. */
async function trackTimers(page: Page): Promise<void> {
	await page.clock.install();
	await trackPending(page);
}

/** The demo's steps, with these states in order. */
const withStates = (...states: Array<Step['state']>): Step[] => demo.map((step, index) => ({ ...step, state: states[index] ?? 'todo' }));

const titlesOf = (...steps: Array<{ title: string }>): string[] => steps.map(({ title }) => title);

/** Calls a method with input a typed host cannot give, and says what it threw. */
async function errorOf(plan: TaskRowsPlanDriver, method: 'setSteps' | 'setLabels', input: unknown): Promise<string> {
	return plan.element.evaluate((element: BuiTaskRowsPlan, [method, input]) => {
		try {
			(element[method] as (input: unknown) => void)(input);
			return 'accepted';
		} catch (error) {
			return error instanceof TypeError ? 'TypeError' : String(error);
		}
	}, [method, input] as const);
}

/** Every inline style the rows have, and how many scripted motions run. */
async function leftovers(plan: TaskRowsPlanDriver): Promise<{ styles: string; motions: number }> {
	return plan.element.evaluate((element) => ({
		styles: [...element.shadowRoot?.querySelectorAll('li') ?? []].map(({ style }) => style.cssText).join(''),
		motions: (element.shadowRoot?.getAnimations() ?? []).filter((motion) => !(motion instanceof CSSAnimation) && !(motion instanceof CSSTransition)).length,
	}));
}
const none = { styles: '', motions: 0 };

test.describe('TaskRowsPlan host contract', () => {
	test('methods called before it connects count, and without steps it is a proposed plan of none', async ({ page }) => {
		const plan = await open(page, { dataset: 'empty' });
		await expect(plan.text('0 steps')).toBeVisible();
		await expect(plan.run).toBeVisible();
		await plan.element.evaluate((element: BuiTaskRowsPlan, steps) => {
			const other = document.createElement('bui-task-rows-plan');
			other.heading = 'Another plan';
			other.setSteps(steps);
			other.setLabels({ stop: 'Halt' });
			element.replaceWith(other);
		}, withStates('done', 'running'));
		await expect(plan.scope.getByRole('heading', { name: 'Another plan' })).toBeVisible();
		await expect(plan.button('Halt')).toBeVisible();
		await plan.expectSteps([said.done(sales), said.working(weekends), ...[draft, send, post].map(said.todo)]);
	});

	test('setSteps() rejects steps of the wrong shape and keeps what it had', async ({ page }) => {
		const plan = await open(page);
		const [first] = demo;
		const wrong: unknown[] = [
			null, {}, [null], [{ ...first, id: '' }], [{ ...first, id: 1 }], [first, first], [{ id: 'x' }], [{ ...first, title: 3 }], [{ ...first, doing: 1 }],
			[{ ...first, result: null }], [{ ...first, ask: true }], [{ ...first, state: 'busy' }], [{ ...first, state: 'waiting' }], [{ ...first, state: 'waiting', ask: ' ' }],
		];
		for (const steps of wrong) {
			expect(await errorOf(plan, 'setSteps', steps), JSON.stringify(steps)).toBe('TypeError');
		}
		await plan.expectSteps([sales, weekends, draft, send, post].map(said.todo));
	});

	test('the status follows from the states, and the element changes none itself', async ({ page }) => {
		const plan = await open(page);
		const cases: Array<[states: Array<Step['state']>, announced: string, footer: string]> = [
			[['done', 'waiting', 'running', 'waiting'].map((state, index) => index === 1 ? 'done' : state as Step['state']), 'Waiting for you: Send order to Frostline Supply', 'Paused on step 4'],
			[['done', 'running', 'stopped'], 'Running', 'Step 2 of 5'],
			[['done', 'skipped', 'stopped'], 'Stopped', 'Stopped after 1 of 5'],
			[['done', 'done'], 'Running', 'Step 3 of 5'],
			[['done', 'done', 'skipped', 'skipped', 'done'], 'Done', '3 of 5 steps in 0:00'],
			[[], '', ''],
		];
		for (const [states, announced, footer] of cases) {
			await plan.setSteps(withStates(...states));
			await plan.expectAnnounced(announced);
			if (footer) {
				await expect(plan.scope.getByText(footer, { exact: true })).toBeAttached();
			}
		}
		await expect(plan.run).toBeVisible();
		await plan.press(plan.run);
		await plan.advance(20_000);
		// The page's host stopped at its question.
		await plan.expectAnnounced('Waiting for you: Send order to Frostline Supply');
	});

	test('elapsed-ms shows the host\'s time and stops the count while it is present', async ({ page }) => {
		const plan = await open(page);
		const set = (value: string | null): Promise<void> => plan.element.evaluate((element, value) => {
			if (value === null) {
				element.removeAttribute('elapsed-ms');
			} else {
				element.setAttribute('elapsed-ms', value);
			}
		}, value);
		await plan.setSteps(withStates('running'));
		await plan.advance(2000);
		await expect(plan.clock).toHaveText('0:02');
		for (const [ms, text] of [['59999', '0:59'], ['60000', '1:00'], ['3600000', '60:00'], ['-5', '0:00'], ['soon', '0:00']]) {
			await set(ms);
			await expect(plan.clock).toHaveText(text);
		}
		await set('61000');
		await plan.advance(5000);
		await expect(plan.clock).toHaveText('1:01');
		expect(await plan.element.evaluate((element: BuiTaskRowsPlan) => element.elapsedMs)).toBe(61_000);
		await set(null);
		await expect(plan.clock).toHaveText('0:07');
		await plan.element.evaluate((element: BuiTaskRowsPlan) => {
			element.elapsedMs = 125_000;
		});
		await plan.setSteps(withStates('done', 'done', 'done', 'done', 'done'));
		await expect(plan.foldLine).toHaveText('Plan finished in 2:05 · 5 steps');
	});

	test('each event fires once with a copy as its detail, after the element settled', async ({ page }) => {
		const plan = await open(page);
		await plan.element.evaluate((element: BuiTaskRowsPlan) => {
			element.addEventListener('plan-edited', ({ detail }) => {
				detail.steps.forEach((step) => {
					step.title = 'Changed by a listener';
				});
				detail.steps.length = 1;
			});
		});
		await plan.press(plan.edit);
		await plan.field(4).fill('Order');
		await plan.expectFields(titlesOf(sales, weekends, draft, { title: 'Order' }, post));
		const order = reworded(send, 'Order');
		expect(order).toMatchObject({ doing: 'Order', ask: 'Order?' });
		await plan.press(plan.finish);
		await plan.press(plan.run);
		await plan.press(plan.stop);
		await plan.press(plan.reset);
		expect(await plan.events()).toEqual([edited(sales, weekends, draft, order, post), runRequested(sales, weekends, draft, order, post), stopRequested, resetRequested]);
		await page.evaluate(() => {
			document.addEventListener('plan-run-requested', (event) => {
				document.body.dataset.flags = JSON.stringify([event.bubbles, event.composed, event.cancelable]);
			}, { once: true });
		});
		await plan.press(plan.run);
		await expect(page.locator('body')).toHaveAttribute('data-flags', '[true,true,false]');
	});

	test('a listener may answer an edit with setSteps()', async ({ page }) => {
		const plan = await open(page);
		await plan.element.evaluate((element: BuiTaskRowsPlan) => {
			element.addEventListener('plan-edited', ({ detail }) => element.setSteps(detail.steps));
		});
		await plan.press(plan.edit);
		await plan.field(1).fill('Pull sales');
		await plan.expectFocus('field Step 1');
		await page.keyboard.press('Enter');
		await plan.expectFocus('field Step 2');
		await page.keyboard.press('Backspace');
		await animationsDone(page, { frames: false });
		await plan.press(plan.handle(1), 'ArrowDown');
		await plan.expectFields(titlesOf(weekends, { title: 'Pull sales' }, draft, send, post));
		await plan.expectFocus('button Move step 2: Pull sales. Use the up and down arrow keys');
	});

	test('setLabels() names every text, starts from the defaults and rejects what it does not take', async ({ page }) => {
		const plan = await open(page);
		await plan.setLabels({ countMany: '{count} Schritte', edit: 'Bearbeiten', todo: 'Offen' });
		await expect(plan.text('5 Schritte')).toBeVisible();
		await expect(plan.button('Bearbeiten')).toBeVisible();
		await plan.setLabels({ finishEditing: 'Fertig', move: '{number} {title} {other}', moved: '{title} → {number}', addedResult: 'Erledigt', field: 'Nr. {number}' } satisfies Partial<TaskRowsPlanLabels>);
		await plan.press(plan.edit);
		await plan.press(plan.button(`2 ${weekends.title} {other}`), 'ArrowUp');
		await plan.expectAnnounced(`${weekends.title} → 1`);
		await plan.press(plan.add);
		await plan.expectFocus('field Nr. 6');
		expect((await plan.events()).at(-1)).toEqual(edited(weekends, sales, draft, send, post, { ...added('added-0'), result: 'Erledigt' }));
		for (const wrong of [null, [], 'x', { unknown: 'x' }, { edit: 1 }, { edit: ' ' }]) {
			expect(await errorOf(plan, 'setLabels', wrong), JSON.stringify(wrong)).toBe('TypeError');
		}
		await expect(plan.button('Fertig')).toBeVisible();
	});

	test('a plan without a heading has none, blank titles show the fallback, and texts are never markup', async ({ page }) => {
		const plan = await open(page, { dataset: 'edge' });
		const [long, , plain] = taskRowsPlanDatasets.edge;
		await plan.expectSteps([`To do | ${long.title}`, 'To do | New step', `To do | ${plain.title}`]);
		await plan.element.evaluate((element: BuiTaskRowsPlan) => {
			element.heading = '';
			element.setSteps([{ id: 'x', title: '<b>bold</b>', result: '<i>ok</i>', state: 'done' }, { id: 'y', title: 'y', state: 'running', doing: '{title}' }]);
		});
		await expect(plan.scope.getByRole('heading')).toHaveCount(0);
		await plan.expectSteps(['Done | <b>bold</b> | <i>ok</i>', 'Working | {title}']);
	});

	test('one step that is done counts in the singular', async ({ page }) => {
		const plan = await open(page, { dataset: 'one' });
		await expect(plan.text('1 step')).toBeVisible();
		await plan.press(plan.run);
		await plan.advanceSteps('sales');
		await expect(plan.foldLine).toHaveText('Plan finished in 0:01 · 1 step');
	});
});

test.describe('TaskRowsPlan while the host replaces the steps', () => {
	test('the focused field keeps its text and caret, and every other row takes the host\'s title', async ({ page }) => {
		const plan = await open(page);
		await plan.press(plan.edit);
		await plan.field(2).fill('Compare shops');
		await plan.field(1).evaluate((field: HTMLInputElement) => field.setAttribute('data-same', ''));
		await plan.field(2).evaluate((field: HTMLInputElement) => field.setSelectionRange(3, 7));
		const [first, second, ...rest] = demo;
		await plan.setSteps([rest[2], { ...second, title: 'From the host' }, { ...first, title: 'First, from the host' }, rest[0]]);
		await plan.expectFields(titlesOf(post, { title: 'Compare shops' }, { title: 'First, from the host' }, draft));
		await plan.expectFocus('field Step 2');
		expect(await plan.field(2).evaluate((field: HTMLInputElement) => [field.selectionStart, field.selectionEnd])).toEqual([3, 7]);
		await expect(plan.field(3)).toHaveAttribute('data-same');
		// Without focus the field takes the host's title.
		await plan.finish.focus();
		await plan.setSteps(demo);
		await plan.expectFields(titles);
	});

	test('it lands a drag without an event, and the row can be dragged again', async ({ page }) => {
		const plan = await open(page);
		await plan.press(plan.edit);
		const drag = await plan.grab(1);
		await drag.to(rowHeight + 10);
		await plan.setSteps(demo);
		expect(await leftovers(plan)).toEqual(none);
		await drag.to(3 * rowHeight);
		await drag.release();
		await plan.expectFields(titles);
		expect(await plan.events()).toEqual([]);
		const again = await plan.grab(1);
		await again.to(rowHeight + 10);
		await again.release();
		await plan.advance(timing.glide);
		await plan.expectFields(titlesOf(weekends, sales, draft, send, post));
	});

	test('a status other than proposed ends editing without the tidy, and focus moves to Stop', async ({ page }) => {
		const plan = await open(page);
		await plan.press(plan.edit);
		await plan.field(1).fill('');
		const events = (await plan.events()).length;
		await plan.setSteps(withStates('running'));
		await plan.expectFocus('button Stop');
		await plan.expectSteps([said.working(sales), ...[weekends, draft, send, post].map(said.todo)]);
		expect(await plan.events()).toHaveLength(events);
		await plan.setSteps(demo);
		await plan.expectFocus('button Edit');
	});

	test('a step that leaves goes also when the host supplies the list again, unless it would be the last', async ({ page }) => {
		const plan = await open(page);
		await plan.press(plan.edit);
		// In one task, so the row is still there when the list comes.
		const removeAndSet = async (steps: Step[]): Promise<void> => {
			const button = await plan.remove(1).elementHandle();
			await plan.element.evaluate((element: BuiTaskRowsPlan, { button, steps }) => {
				(button as HTMLButtonElement).click();
				element.setSteps(steps);
			}, { button, steps });
		};
		await removeAndSet(demo);
		await expect(plan.fields).toHaveCount(4);
		await expect.poll(() => plan.events()).toEqual([edited(weekends, draft, send, post)]);
		await removeAndSet([demo[1]]);
		await animationsDone(page, { frames: false });
		await plan.expectFields([weekends.title]);
		expect(await plan.events()).toHaveLength(1);
	});

	test('focus moves on when the step that has it goes, and stays when another does', async ({ page }) => {
		const plan = await open(page);
		await plan.press(plan.edit);
		await plan.field(3).focus();
		await plan.setSteps(demo.filter(({ id }) => id !== 'sales'));
		await plan.expectFocus('field Step 2');
		await plan.setSteps([demo[0]]);
		await plan.expectFocus('button Finish editing');
		await plan.setSteps(withStates('done', 'done', 'done', 'waiting'));
		await plan.approve.focus();
		await plan.setSteps(withStates('done', 'done', 'done', 'running'));
		await plan.expectFocus('button Stop');
		await plan.setSteps(withStates('done', 'done', 'done', 'done', 'done'));
		await plan.expectFocus('button Plan finished in 0:00 · 5 steps');
		// Focus outside the element is left alone.
		await page.getByRole('button', { name: 'Clear the log' }).focus();
		await plan.setSteps(demo);
		await plan.expectFocus('button Clear the log');
	});
});

test.describe('TaskRowsPlan editing', () => {
	for (const end of ['release', 'pointercancel', 'lost capture', 'Escape', 'another button', 'removal'] as const) {
		test(`a drag that ends by ${end} leaves nothing behind, and the row drags again`, async ({ page }) => {
			await trackTimers(page);
			await installProbe(page);
			const plan = await open(page);
			await plan.press(plan.edit);
			await plan.advance(1000);
			const before = await pending(page);
			const listeners = await liveListeners(page);
			const drag = await plan.grab(1);
			await plan.expectFocus(`button Move step 1: ${sales.title}. Use the up and down arrow keys`);
			await drag.to(rowHeight + 10);
			expect(await liveListeners(page)).toEqual(listeners);
			const id = await lastPointerId(page);
			const moved = titlesOf(weekends, sales, draft, send, post);
			if (end === 'pointercancel') {
				await plan.handle(1).dispatchEvent('pointercancel', { pointerId: id });
			} else if (end === 'lost capture') {
				await plan.handle(1).evaluate((handle, id) => handle.releasePointerCapture(id), id);
				await drag.to(rowHeight + 12);
			} else if (end === 'Escape') {
				await page.keyboard.press('Escape');
				expect(await leftovers(plan)).toEqual(none);
				await plan.expectSteps([weekends, sales, draft, send, post].map(said.todo));
				await plan.expectFocus('button Edit');
				await plan.press(plan.edit);
			} else if (end === 'another button') {
				await page.mouse.down({ button: 'middle' });
				await page.mouse.up();
				await drag.to(rowHeight + 12);
				await page.mouse.up({ button: 'middle' });
			} else if (end === 'removal') {
				const rows = await plan.element.evaluate((element) => {
					const { parentElement } = element;
					element.remove();
					const styles = [...element.shadowRoot?.querySelectorAll('li') ?? []].map(({ style }) => style.cssText).join('');
					parentElement?.append(element);
					return styles;
				});
				expect(rows).toBe('');
			}
			if (end !== 'release') {
				await drag.to(3 * rowHeight);
			}
			await drag.release();
			await plan.advance(timing.glide);
			await plan.expectFields(moved);
			expect(await leftovers(plan)).toEqual(none);
			expect(await pending(page)).toEqual(before);

			const again = await plan.grab(1);
			await again.to(rowHeight + 10);
			await again.release();
			await plan.advance(timing.glide);
			await plan.expectFields(titles);
			expect(await plan.events()).toEqual([edited(weekends, sales, draft, send, post), edited(sales, weekends, draft, send, post)]);
		});
	}

	test('a landing puts the order and the cleared offsets in place before anything else runs', async ({ page }) => {
		const plan = await open(page);
		await plan.press(plan.edit);
		await plan.element.evaluate((element: BuiTaskRowsPlan) => {
			element.addEventListener('plan-edited', () => {
				const rows = [...element.shadowRoot?.querySelectorAll('li') ?? []];
				element.dataset.landed = JSON.stringify([rows.map((row) => row.querySelector('input')?.value), rows.map(({ style }) => style.cssText).join('')]);
			});
		});
		const drag = await plan.grab(1);
		await drag.to(rowHeight + 10);
		await drag.release();
		await plan.advance(timing.glide);
		await expect(plan.element).toHaveAttribute('data-landed', JSON.stringify([titlesOf(weekends, sales, draft, send, post), '']));
	});

	test('a step can be dragged to the first and the last place, and in a zoomed page', async ({ page }) => {
		const plan = await open(page);
		await plan.press(plan.edit);
		const drag = async (place: number, y: number): Promise<void> => {
			const held = await plan.grab(place);
			await held.to(y);
			await held.release();
			await plan.advance(timing.glide);
		};
		await drag(3, -200);
		await plan.expectFields(titlesOf(draft, sales, weekends, send, post));
		await drag(1, 300);
		await plan.expectFields(titlesOf(sales, weekends, send, post, draft));
		await plan.scope.evaluate((scope) => {
			scope.style.zoom = '0.5';
		});
		await drag(1, rowHeight / 2 + 4);
		await plan.expectFields(titlesOf(weekends, sales, send, post, draft));
	});

	test('a press with another button, another pointer or beside the handle drags nothing', async ({ page }) => {
		await installProbe(page);
		const plan = await open(page);
		await plan.press(plan.edit);
		const box = await plan.handle(1).boundingBox();
		await page.mouse.move((box?.x ?? 0) + 8, (box?.y ?? 0) + 8);
		await page.mouse.down({ button: 'right' });
		await page.mouse.move((box?.x ?? 0) + 8, (box?.y ?? 0) + 60, { steps: 3 });
		expect(await leftovers(plan)).toEqual(none);
		await page.mouse.up({ button: 'right' });
		const drag = await plan.grab(1);
		await drag.to(rowHeight + 10);
		const id = await lastPointerId(page);
		for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
			await plan.handle(3).dispatchEvent(type, { pointerId: id + 1, button: 0, buttons: 1, clientY: 5 });
		}
		await drag.release();
		await plan.advance(timing.glide);
		await plan.expectFields(titlesOf(weekends, sales, draft, send, post));
		expect(await plan.events()).toHaveLength(1);
	});

	test('an action during a landing or a removal finishes that first', async ({ page }) => {
		const plan = await open(page);
		await plan.press(plan.edit);
		const drag = await plan.grab(1);
		await drag.to(rowHeight + 10);
		await drag.release();
		// The clock stands still, so the row still lands.
		await plan.press(plan.handle(3), 'ArrowDown');
		await plan.expectFields(titlesOf(weekends, sales, send, draft, post));
		const run = await plan.run.elementHandle();
		await plan.remove(1).evaluate((remove: HTMLElement, run) => {
			remove.click();
			(run as HTMLElement).click();
		}, run);
		expect(await plan.events()).toEqual([
			edited(weekends, sales, draft, send, post),
			edited(weekends, sales, send, draft, post),
			edited(sales, send, draft, post),
			runRequested(sales, send, draft, post),
		]);
		await expect(plan.text('Step 1 of 4')).toBeVisible();
		expect(await leftovers(plan)).toEqual(none);
	});

	test('two steps removed at once both go, and one of the last two stays', async ({ page }) => {
		const plan = await open(page);
		await plan.setSteps(demo.slice(0, 3));
		await plan.press(plan.edit);
		await plan.button(/^Remove step /).evaluateAll((buttons) => buttons.forEach((button) => (button as HTMLElement).click()));
		await animationsDone(page, { frames: false });
		await plan.expectFields([draft.title]);
		await expect(plan.remove(1)).toBeDisabled();
		await plan.expectFocus('field Step 1');
	});

	test('an arrow key at either end does nothing, and a blank step is announced by its fallback', async ({ page }) => {
		const plan = await open(page, { dataset: 'edge' });
		await plan.press(plan.edit);
		await plan.press(plan.handle(1), 'ArrowUp');
		await plan.press(plan.handle(3), 'ArrowDown');
		expect(await plan.events()).toEqual([]);
		await plan.press(plan.button('Move step 2: New step. Use the up and down arrow keys'), 'ArrowUp');
		await plan.expectAnnounced('New step, now step 1 of 3');
		await plan.expectFocus('button Move step 1: New step. Use the up and down arrow keys');
	});

	test('a held Enter counts once, and a key that composes text is left alone', async ({ page }) => {
		const plan = await open(page);
		await plan.press(plan.edit);
		await plan.field(1).focus();
		await plan.field(1).dispatchEvent('keydown', { key: 'Enter', isComposing: true });
		await plan.field(1).dispatchEvent('keydown', { key: 'Escape', isComposing: true });
		await plan.expectFields(titles);
		await plan.press(plan.finish);
		await plan.run.focus();
		await page.keyboard.down('Enter');
		await plan.expectFocus('button Stop');
		await page.keyboard.down('Enter');
		await page.keyboard.down('Enter');
		await page.keyboard.up('Enter');
		await expect(plan.stop).toBeVisible();
		expect(await plan.events()).toEqual([runRequested(sales, weekends, draft, send, post)]);
	});

	test('rows keep their nodes through an edit, a run and a new order', async ({ page }) => {
		const plan = await open(page);
		const rows = (): Promise<string[]> => plan.rows.evaluateAll((rows) => rows.map((row) => (row as HTMLElement).dataset.mark ?? ''));
		await plan.rows.evaluateAll((rows) => rows.forEach((row, index) => {
			(row as HTMLElement).dataset.mark = String(index);
		}));
		await plan.press(plan.edit);
		await plan.press(plan.handle(1), 'ArrowDown');
		expect(await rows()).toEqual(['1', '0', '2', '3', '4']);
		await plan.press(plan.run);
		await plan.advanceSteps('weekends');
		await plan.setSteps([...demo].reverse());
		expect(await rows()).toEqual(['4', '3', '2', '1', '0']);
	});
});

test.describe('TaskRowsPlan accessibility, theming and cleanup', () => {
	for (const theme of themes) {
		test(`an automated accessibility check passes in the ${theme} theme, in every state of the page`, async ({ page }) => {
			// The check waits for timers of its own, so the clock runs.
			const plan = await TaskRowsPlanDriver.open(page, 'catalog', { theme });
			await animationsDone(page);
			// The page shows a running, a waiting, a stopped and a finished plan too.
			expect(await axeViolations(page)).toEqual([]);
			await plan.press(plan.edit);
			await plan.press(plan.add);
			// A long event makes the log scroll, which is the page's and not the element's.
			await page.getByRole('button', { name: 'Clear the log' }).click();
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
			await plan.setSteps(withStates('done', 'done', 'done', 'skipped', 'done'));
			await plan.press(plan.foldLine);
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
		});
	}

	test('what the host sets while the element is detached shows when it is put back', async ({ page }) => {
		const plan = await open(page);
		await plan.element.evaluate((element: BuiTaskRowsPlan, steps) => {
			const { parentElement } = element;
			element.remove();
			element.heading = 'Put back';
			element.setSteps(steps);
			element.setLabels({ stop: 'Halt' });
			parentElement?.append(element);
		}, withStates('done', 'running'));
		await expect(plan.scope.getByRole('heading', { name: 'Put back' })).toBeVisible();
		await expect(plan.button('Halt')).toBeVisible();
		await plan.advance(3000);
		await expect(plan.clock).toHaveText('0:03');
	});

	test('detaching leaves no timer, frame, observer or listener, and reconnecting gives one event per action', async ({ page }) => {
		await trackTimers(page);
		const plan = await open(page);
		await plan.setSteps(demo);
		await plan.press(plan.edit);
		await plan.press(plan.remove(1));
		const settled = await pending(page);
		await plan.element.evaluate((element) => {
			const parent = element.parentElement;
			element.remove();
			(window as unknown as { detached: () => void }).detached = () => parent?.append(element);
		});
		const detached = await pending(page);
		expect(detached.listeners).toBe(settled.listeners - 8);
		expect([detached.intervals, detached.timeouts, detached.frames, detached.observed]).toEqual([settled.intervals, settled.timeouts, settled.frames, settled.observed]);
		await page.evaluate(() => (window as unknown as { detached: () => void }).detached());
		expect((await pending(page)).listeners).toBe(settled.listeners);
		expect(await plan.events()).toEqual([edited(weekends, draft, send, post)]);
		await plan.expectFields(titlesOf(weekends, draft, send, post));
		await plan.press(plan.run);
		expect(await plan.events()).toHaveLength(2);

		// While it runs the clock has one interval, and detached none.
		const running = await pending(page);
		await plan.element.evaluate((element) => {
			element.remove();
		});
		expect((await pending(page)).intervals).toBe(running.intervals - 1);
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			const plan = await open(page, { theme });
			await animationsDone(page, { frames: false });
			const headings = page.locator('bui-task-rows-plan[data-example="theme"]').getByRole('heading');
			const [plain, contained, own] = await headings.evaluateAll((headings) => headings.map((heading) => {
				// The card is the nearest box around the heading that paints a surface.
				let card = heading.parentElement;
				while (card && getComputedStyle(card).backgroundColor === 'rgba(0, 0, 0, 0)') {
					card = card.parentElement;
				}
				return { card: card ? getComputedStyle(card).backgroundColor : '', heading: getComputedStyle(heading).fontSize };
			}));
			const [surface] = await computeIn(plan.page, [{ property: 'background-color', value: themeValue('--theme-bui-surface-card', theme) }]);
			expect(plain).toEqual({ card: surface, heading: '13px' });
			expect(contained.card).not.toBe(surface);
			expect(own.card).not.toBe(surface);
			expect(own.card).not.toBe(contained.card);
			expect([contained.heading, own.heading]).toEqual(['13px', '13px']);
		});
	}
});
