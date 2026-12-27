// Shared TaskRows scenarios. Each block runs on the React reference route and
// on the catalog page with the same actions, in Chromium, Firefox and WebKit.
// What only one side has is in reference.spec.ts and port.spec.ts.

import { expect, test } from '@playwright/test';
import { TaskRowsDriver, fixtureUrl, sides } from '../../drivers/task-rows.ts';
import { framesDrawn, runningMotion } from '../../support/animations.ts';
import { mark } from '../../support/fixture.ts';
import { type Row, demo, taskRowsDatasets, timeline, variants } from './dataset.ts';
import { type ShownRow, draftDone, draftDoneOpen, draftPending, index, indexOpen, opened, task01, verify, verifyOpen } from './expected.ts';

const presses = {
	'the pointer': (rows: TaskRowsDriver, label: string) => rows.row(label).click(),
	'Space': (rows: TaskRowsDriver, label: string) => rows.row(label).press('Space'),
	'Enter': (rows: TaskRowsDriver, label: string) => rows.row(label).press('Enter'),
};

for (const side of sides) {
	test.describe(`TaskRows on the ${side}`, () => {
		test('refuses an unknown dataset, variant or frame instead of falling back', async ({ page }) => {
			for (const search of ['dataset=nope', 'variant=nope', 'frame=nope']) {
				await page.goto(`${fixtureUrl(side).split('?')[0]}?${search}`);
				await expect(page.getByRole('alert')).toContainText('nope');
			}
		});

		for (const variant of variants) {
			test(`TASK-01 · ${variant}: the second row opens at 1500ms, the third fails at 3900ms and is done at 5300ms`, async ({ page }) => {
				const rows = await TaskRowsDriver.openAtStart(page, side, { variant });
				await rows.expectShown(task01.start);
				let before: readonly ShownRow[] = task01.start;
				for (const [step, after] of [task01.opened, task01.failed, task01.done].entries()) {
					await rows.advanceTo(timeline[step].at - 1);
					await rows.expectShown(before);
					await rows.advanceTo(timeline[step].at);
					await rows.expectShown(after);
					before = after;
				}
				await rows.advanceTo(12_000);
				await rows.expectShown(task01.done);
				await rows.expectEvents([]);
			});

			for (const [name, press] of Object.entries(presses)) {
				test(`TASK-02 · ${variant}: after the run every row opens and closes by ${name}, with one event per press`, async ({ page }) => {
					const rows = await TaskRowsDriver.openFinished(page, side, { variant });
					await press(rows, 'Verified vendor records');
					await rows.expectShown([verifyOpen, index, draftDone]);
					await press(rows, 'Build reorder task list');
					await press(rows, 'Draft supplier emails');
					await rows.expectShown([verifyOpen, indexOpen, draftDoneOpen]);
					await press(rows, 'Verified vendor records');
					await press(rows, 'Draft supplier emails');
					await press(rows, 'Build reorder task list');
					await rows.expectShown(task01.done);
					await rows.expectEvents([
						{ key: 'verify', index: 0, open: true },
						{ key: 'index', index: 1, open: true },
						{ key: 'draft', index: 2, open: true },
						{ key: 'verify', index: 0, open: false },
						{ key: 'draft', index: 2, open: false },
						{ key: 'index', index: 1, open: false },
					]);
				});
			}
		}

		test('TASK-03 · a row the user closed while the timeline had it open stays closed', async ({ page }) => {
			const rows = await TaskRowsDriver.openAtStart(page, side);
			await rows.advanceTo(timeline[0].at);
			await rows.expectShown(task01.opened);
			await rows.row('Build reorder task list').click();
			await rows.expectShown(task01.start);
			await rows.setRows(side === 'catalog' ? timeline[0].rows : demo);
			await rows.expectShown(task01.start);
			await rows.advanceTo(timeline[2].at);
			await rows.expectShown(task01.done);
			await rows.expectEvents([{ key: 'index', index: 1, open: false }]);
		});

		test('TASK-03 · a row the user opened stays open when the timeline closes it', async ({ page }) => {
			const rows = await TaskRowsDriver.openAtStart(page, side);
			await rows.row('Build reorder task list').click();
			await rows.expectShown(task01.opened);
			await rows.advanceTo(timeline[2].at);
			await rows.expectShown([verify, indexOpen, draftDone]);
			await rows.expectEvents([{ key: 'index', index: 1, open: true }]);
		});

		test('TASK-04 · rows are added, removed and reordered, and those that stay keep their node and stay open', async ({ page }) => {
			const rows = await TaskRowsDriver.openAtStart(page, side);
			await rows.row('Verified vendor records').click();
			await rows.row('Draft supplier emails').focus();
			for (const { label } of demo) {
				await mark(rows.row(label), label);
			}
			const added: Row = { key: 'added', label: 'Book the van', amount: '1 van', status: 'running' };
			const addedShown: ShownRow = { texts: ['Book the van', '1 van'], badge: 'running ring', retrying: false, open: false, details: [] };
			await rows.setRows([demo[2], added, demo[0]]);
			await rows.expectShown([draftPending, addedShown, verifyOpen]);
			for (const label of [demo[2].label, demo[0].label]) {
				await expect(rows.row(label)).toHaveAttribute('data-test-mark', label);
			}
			await expect(rows.row('Draft supplier emails')).toBeFocused();
		});

		for (const variant of variants) {
			test(`TASK-05 · ${variant}: at 375px a long label is cut off, and text that looks like HTML shows literally`, async ({ page }) => {
				await page.setViewportSize({ width: 375, height: 800 });
				const rows = await TaskRowsDriver.openAtStart(page, side, { variant, dataset: 'long' });
				const [long, markup, plain] = taskRowsDatasets.long;
				const measured = await rows.scope.getByText(long.label, { exact: true }).evaluate((element) => ({
					cut: element.scrollWidth > element.clientWidth,
					overflow: getComputedStyle(element).textOverflow,
				}));
				expect(measured).toEqual({ cut: true, overflow: 'ellipsis' });
				expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
				await rows.row(markup.label).click();
				// A row without details still opens.
				await rows.row(plain.label).click();
				const row = { retrying: false, open: false, details: [] };
				await rows.expectShown([
					{ ...row, texts: [long.label, '48 notes', 'Completed'], badge: 'check' },
					opened({ ...row, texts: ['12', markup.label, '<i>3</i>'], badge: 'running ring' }, ['<u>Menu</u>', '&lt;1']),
					opened({ ...row, texts: [plain.label, '1 ledger', 'Completed'], badge: 'check' }, []),
				]);
			});

			test(`TASK-06 · ${variant}: an empty list shows no row, and rows that come later show`, async ({ page }) => {
				const rows = await TaskRowsDriver.openAtStart(page, side, { variant, dataset: 'empty' });
				await rows.expectShown([]);
				await rows.setRows(demo);
				await rows.expectShown(task01.start);
			});
		}

		test('TASK-07 · with reduced motion each step ends at once', async ({ browser }) => {
			const context = await browser.newContext({ reducedMotion: 'reduce' });
			const page = await context.newPage();
			const rows = await TaskRowsDriver.openAtStart(page, side);
			// Only motion at the cap of 0.01ms may be left after two frames. Nothing waits for longer motion to end.
			const expectAtOnce = async (expected: readonly ShownRow[]): Promise<void> => {
				await framesDrawn(page);
				expect((await runningMotion(rows.scope)).filter(({ duration, delay }) => duration > 0.01 || (side === 'catalog' && delay > 0))).toEqual([]);
				expect(await rows.shown()).toEqual(expected);
			};
			await page.mouse.move(0, 0);
			await expectAtOnce(task01.start);
			for (const [step, shown] of [task01.opened, task01.failed, task01.done].entries()) {
				await rows.advanceTo(timeline[step].at);
				await expectAtOnce(shown);
			}
			await rows.row('Verified vendor records').press('Enter');
			await expectAtOnce([verifyOpen, index, draftDone]);
			await context.close();
		});
	});
}
