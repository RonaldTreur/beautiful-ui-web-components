// Paired ThinkingState scenarios. Each test runs the same actions against the
// React reference route and the catalog page, in Chromium, Firefox and WebKit,
// and checks the same visible outcome on both. Where the port's approved
// behavior differs from the reference, the test checks each side against its
// own value in expected.ts, so a change on either side is noticed.
//
// Upstream's timeline runs inside its component; the port's runs in the
// catalog page, which is its host. Playwright's clock stands in for the page's
// timers, so each boundary is checked to the millisecond.

import { expect, test } from '@playwright/test';
import { ThinkingStateDriver, fixtureUrl, sides } from '../../drivers/thinking-state.ts';
import { mark } from '../../support/fixture.ts';
import { coding } from './dataset.ts';
import {
	headerBeforeOpening,
	settled,
	sourceLinks,
	think06,
	think07,
	think08,
	think09,
	timelines,
	times,
} from './expected.ts';

for (const side of sides) {
	const own = side === 'catalog' ? 'port' : 'reference';

	test.describe(`ThinkingState scenarios on the ${side}`, () => {
		test('refuses an unknown dataset, frame or icon instead of falling back', async ({ page }) => {
			for (const [option, value] of [['dataset', 'nine'], ['frame', 'tiny'], ['icon', 'star']]) {
				const url = fixtureUrl(side).replace(new RegExp(`${option}=[a-z]+`), `${option}=${value}`);
				await page.goto(url);
				await expect(page.getByRole('alert')).toContainText(`Unknown ${option} "${value}"`);
				await expect(page.getByRole('main').getByRole('button')).toHaveCount(0);
			}
		});

		for (const timeline of timelines) {
			test(`${timeline.id} · ${timeline.dataset}: closed, open, two rows, every row and settled, closed`, async ({ page }) => {
				const thinking = await ThinkingStateDriver.openAtStart(page, side, { dataset: timeline.dataset });

				// 0ms: closed, before any row.
				await thinking.expectOpen(false);
				await expect(thinking.status).toHaveText(headerBeforeOpening(timeline, own));
				await thinking.expectTrace(timeline.empty);
				await thinking.advance(times.opens - 1);
				await thinking.expectOpen(false);

				// 800ms: open, working, still without rows.
				await thinking.advance(1);
				await thinking.expectOpen(true);
				await expect(thinking.status).toHaveText(timeline.active);
				await thinking.expectTrace(timeline.empty);
				await thinking.advance(times.firstRows - times.opens - 1);
				await thinking.expectTrace(timeline.empty);

				// 1400ms: the first two rows.
				await thinking.advance(1);
				await thinking.expectTrace(timeline.firstRows);
				await thinking.advance(times.settles - times.firstRows - 1);
				await thinking.expectTrace(timeline.firstRows);
				await expect(thinking.status).toHaveText(timeline.active);
				await thinking.expectEvents([]);

				// 3200ms: every row, the done label and one `settled`. The trace stays open.
				await thinking.advance(1);
				await thinking.expectTrace(timeline.allRows);
				await expect(thinking.status).toHaveText(timeline.done);
				await thinking.expectEvents([settled]);
				await thinking.expectOpen(true);
				if (timeline.dataset === 'search') {
					for (const { name, href } of sourceLinks) {
						await expect(thinking.source(name)).toHaveAttribute('href', href);
						await expect(thinking.source(name)).toHaveAttribute('target', '_blank');
					}
				}
				if (timeline.dataset === 'coding') {
					expect(await thinking.pressed()).toEqual(['false', 'false', 'false']);
				}

				// 5800ms: closed, with its rows kept.
				await thinking.advance(times.closes - times.settles - 1);
				await thinking.expectOpen(true);
				await thinking.advance(1);
				await thinking.expectOpen(false);
				await thinking.expectTrace(timeline.allRows);
				await expect(thinking.status).toHaveText(timeline.done);

				// Settled once, and nothing more happens.
				await thinking.advance(5000);
				await thinking.expectOpen(false);
				await thinking.expectEvents([settled]);
			});
		}

		test('THINK-05 · closing from the header while the trace works keeps it closed, and opening it later keeps it open', async ({ page }) => {
			const thinking = await ThinkingStateDriver.openAtStart(page, side, { dataset: 'coding' });
			await thinking.advance(1000);
			await thinking.expectOpen(true);

			await thinking.header.click();
			await thinking.expectOpen(false);
			// Rows arrive and the trace settles: it stays closed.
			await thinking.advance(times.settles - 1000);
			await thinking.expectTrace(timelines[3].allRows);
			await thinking.expectEvents([settled]);
			await thinking.expectOpen(false);
			await thinking.advance(times.closes - times.settles + 1000);
			await thinking.expectOpen(false);

			// Opened by the user after it settled: nothing closes it again.
			await thinking.header.press('Enter');
			await thinking.expectOpen(true);
			await thinking.advance(10_000);
			await thinking.expectOpen(true);
			await thinking.expectEvents([settled]);
		});

		test('THINK-05 · opening from the header before the trace opens keeps it open past the time it would close', async ({ page }) => {
			const thinking = await ThinkingStateDriver.openAtStart(page, side);
			await thinking.advance(400);
			await thinking.expectOpen(false);
			await thinking.header.click();
			await thinking.expectOpen(true);

			await thinking.advance(times.settles - 400);
			await thinking.expectTrace(timelines[0].allRows);
			await thinking.expectOpen(true);
			await thinking.advance(times.closes - times.settles + 3000);
			await thinking.expectOpen(true);
			await thinking.expectEvents([settled]);
		});

		test('THINK-06 · one tool row is pressed at a time, by pointer and by keyboard', async ({ page }) => {
			const thinking = await ThinkingStateDriver.openAtStart(page, side, { dataset: 'coding' });
			await thinking.advance(times.settles);
			await thinking.clearEvents();

			const [byPointer, byEnter, bySpace] = think06.steps;
			await thinking.tool(byPointer.press).click();
			expect(await thinking.pressed()).toEqual(byPointer.pressed);
			await thinking.tool(byEnter.press).focus();
			await page.keyboard.press('Enter');
			expect(await thinking.pressed()).toEqual(byEnter.pressed);
			await page.keyboard.press('Space');
			expect(await thinking.pressed()).toEqual(bySpace.pressed);
			await thinking.expectEvents(think06.events[own]);
		});

		test('THINK-07 · two rows with the same text', async ({ page }) => {
			const thinking = await ThinkingStateDriver.openAtStart(page, side, { dataset: 'repeated' });
			await thinking.advance(times.settles);
			await thinking.clearEvents();
			await thinking.expectTrace(think07.rows);
			await expect(thinking.tool('Read')).toHaveCount(2);

			await thinking.tool('Read').nth(1).click();
			expect(await thinking.pressed()).toEqual(think07.pressed[own]);
			await thinking.expectEvents(think07.events[own]);
		});

		test('THINK-08 · a longer list keeps the rows that were there, and what was pressed', async ({ page }) => {
			const thinking = await ThinkingStateDriver.openAtStart(page, side, { dataset: 'coding' });
			await thinking.advance(times.settles);
			await thinking.tool('Edit').click();
			await mark(thinking.tool('Read'), 'read');
			await mark(thinking.tool('Edit'), 'edit');
			await thinking.clearEvents();

			await thinking.setRows([...coding.rows, think08.added]);
			await thinking.expectTrace(think08.rows);
			expect(await thinking.pressed()).toEqual(think08.pressed);
			await expect(thinking.tool('Read')).toHaveAttribute('data-test-mark', 'read');
			await expect(thinking.tool('Edit')).toHaveAttribute('data-test-mark', 'edit');
			// Supplying rows reports nothing.
			await thinking.expectEvents([]);
		});

		test('THINK-09 · the header shows the labels the host gives, for the state it is in', async ({ page }) => {
			const thinking = await ThinkingStateDriver.openAtStart(page, side);
			await thinking.advance(1000);
			await thinking.setLabels(think09.labels);
			await expect(thinking.status).toHaveText(think09.labels.active);

			await thinking.advance(times.settles - 1000);
			// The catalog's host gives its own labels as it settles, so give them again.
			await thinking.setLabels(think09.labels);
			await expect(thinking.status).toHaveText(think09.labels.done);
		});
	});
}
