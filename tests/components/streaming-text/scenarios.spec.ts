// Paired StreamingText scenarios. Each test runs the same actions against the
// React reference route and the catalog page, in Chromium, Firefox and WebKit,
// and checks the same visible outcome on both. Where the port's approved
// behavior differs from the reference, the test checks each side against its
// own value in expected.ts, so a change on either side is noticed. Both
// fixtures log their events in one shape, so the counts of both sides are
// checked.
//
// Playwright's clock stands in for the page's timers, so each 55ms reveal
// step is counted exactly.

import { type Page, expect, test } from '@playwright/test';
import { StreamingTextDriver, fixtureUrl, sides } from '../../drivers/streaming-text.ts';
import { demo, repeatedFollowUps, replacementFollowUps, replacementSources, words } from './dataset.ts';
import {
	demoTokenCount,
	stream01,
	stream02,
	stream03,
	stream04,
	stream05,
	stream06,
} from './expected.ts';

/** Installs the clock and opens the fixture with its timers stopped. Until the next runFor(), no token shows. */
async function openPaused(page: Page, side: typeof sides[number], dataset: 'demo' | 'citations' = 'demo'): Promise<StreamingTextDriver> {
	await page.clock.install();
	const driver = await StreamingTextDriver.open(page, side, { dataset });
	await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
	return driver;
}

for (const side of sides) {
	const own = side === 'catalog' ? 'port' : 'reference';

	test.describe(`StreamingText scenarios on the ${side}`, () => {
		test('refuses an unknown dataset or frame instead of falling back', async ({ page }) => {
			for (const [option, value] of [['dataset', 'nine'], ['frame', 'tiny']]) {
				const url = fixtureUrl(side).replace(new RegExp(`${option}=[a-z]+`), `${option}=${value}`);
				await page.goto(url);
				await expect(page.getByRole('alert')).toContainText(`Unknown ${option} "${value}"`);
				await expect(page.getByRole('button')).toHaveCount(0);
			}
		});

		test('STREAM-01 · one token every 55ms, then the actions and follow-ups, and one finish', async ({ page }) => {
			const text = await openPaused(page, side);
			await text.setContent(demo.tokens);
			await text.settleReact();
			await text.clearEvents();
			await text.expectText('');

			await text.reveal(5);
			await text.expectText(stream01.afterFive);
			// 54ms more shows nothing new; the 55th shows the sixth token.
			await page.clock.runFor(54);
			await text.settleReact();
			await text.expectText(stream01.afterFive);
			await page.clock.runFor(1);
			await text.settleReact();
			await text.expectText(`${stream01.afterFive} —`);
			await text.expectEvents([]);

			await text.reveal(demoTokenCount - 6);
			await text.expectText(stream01.full);
			await text.expectEvents(stream01.events);
			await expect(text.followUp(demo.followUps[0])).toBeVisible();
			await expect(text.sourcesToggle()).toBeVisible();

			// Finished once: nothing more arrives later.
			await page.clock.runFor(5000);
			await text.settleReact();
			await text.expectEvents(stream01.events);
			await text.expectText(stream01.full);
		});

		test('STREAM-02 · appending while the reveal runs shows every token once, in order, and finishes once', async ({ page }) => {
			const text = await openPaused(page, side);
			await text.setStreaming(true);
			await text.setContent(demo.tokens.slice(0, stream02.first));
			await text.settleReact();
			await text.clearEvents();

			await text.reveal(4);
			await text.expectText(stream02.afterFour);
			// Two chunks at once, faster than they can show: the pace stays one token every 55ms.
			await text.appendTokens(demo.tokens.slice(stream02.chunks[0], stream02.chunks[1]));
			await text.appendTokens(demo.tokens.slice(stream02.chunks[1]));
			await text.settleReact();
			await text.reveal(6);
			await text.expectText(stream02.afterTen);

			// The last chunk has arrived: the host ends the stream before the last token shows.
			await text.setStreaming(false);
			await text.reveal(demoTokenCount - 11);
			await text.expectEvents([]);
			await text.reveal(1);
			await text.expectText(stream02.full);
			await text.expectEvents(stream02.events);
			await page.clock.runFor(5000);
			await text.settleReact();
			await text.expectEvents(stream02.events);
		});

		test('STREAM-03 · setContent during a reveal starts over cleanly: one stream, one finish', async ({ page }) => {
			const text = await openPaused(page, side);
			await text.setContent(words(stream03.firstWords));
			await text.settleReact();
			await text.clearEvents();
			await text.reveal(2);
			await text.expectText(stream03.afterTwo);

			await text.setContent(words(stream03.replacement));
			await text.settleReact();
			await text.expectText('');
			await text.reveal(words(stream03.replacement).length);
			await text.expectText(stream03.replacement);
			await text.expectEvents(stream03.events);
			await page.clock.runFor(5000);
			await text.settleReact();
			await text.expectEvents(stream03.events);
			await text.expectText(stream03.replacement);
		});

		test('STREAM-04 · a follow-up chosen once the stream is finished is reported with its index, repeated ones included', async ({ page }) => {
			const text = await StreamingTextDriver.open(page, side);
			await text.expectEvents([stream04.events[0]]);
			await text.followUp(stream04.followUp).click();
			await text.expectEvents(stream04.events);

			// The same follow-up twice: the second is its own entry, reported by its index.
			await text.setFollowUps(repeatedFollowUps);
			await expect(text.followUp(stream04.repeated)).toHaveCount(2);
			await text.followUp(stream04.repeated).nth(1).click();
			await text.expectEvents([...stream04.events, stream04.repeatedEvent]);

			await text.setFollowUps(replacementFollowUps);
			await expect.poll(() => text.scope.getByRole('button', { name: /^Compare/ }).allTextContents()
				.then((names) => names.map((name) => name.trim()))).toEqual(stream04.replaced[own]);
		});

		test('STREAM-05 · each citation shows its source, two sources from one domain are both listed, and a replacement updates both', async ({ page }) => {
			const text = await StreamingTextDriver.open(page, side, { dataset: 'citations' });
			await text.expectText(stream05.text[own]);
			await expect(text.chips).toHaveCount(3);
			const links = await text.chips.evaluateAll((chips) => chips.map((chip) => chip.getAttribute('href')));
			expect(links).toEqual(stream05.chipLinks[own]);

			await text.sourcesToggle().click();
			for (const name of stream05.sourceNames) {
				await expect(text.source(name)).toBeVisible();
			}

			await text.setSources(replacementSources);
			await expect.poll(() => text.listedSources()).toEqual(stream05.replaced[own].listed);
			await text.expectText(stream05.replaced[own].text);
		});

		test('STREAM-06 · the toggle opens the sources list, and without a label it reads its side\'s default', async ({ page }) => {
			const text = await StreamingTextDriver.open(page, side);
			await text.expectEvents([stream04.events[0]]);
			const toggle = text.sourcesToggle();
			await expect(toggle).toHaveAttribute('aria-expanded', 'false');
			await toggle.click();
			await expect(toggle).toHaveAttribute('aria-expanded', 'true');
			for (const name of stream06.sourceNames) {
				await expect(text.source(name)).toBeVisible();
			}
			await toggle.click();
			await expect(toggle).toHaveAttribute('aria-expanded', 'false');

			await text.setLabels({ followUps: demo.labels.followUps });
			await expect(text.sourcesToggle(stream06.defaultLabel[own])).toBeVisible();
		});
	});
}
