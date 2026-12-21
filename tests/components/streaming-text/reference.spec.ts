// Upstream behavior that only the reference has, observed on its production
// build. Decision 0010 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { type Locator, expect, test } from '@playwright/test';
import { StreamingTextDriver } from '../../drivers/streaming-text.ts';
import { tabReachesLinks } from '../../support/keyboard.ts';
import { demo, words } from './dataset.ts';
import { actionNames, demoFirstFive, demoText, demoTokenCount, loopRestart, streamFinished } from './expected.ts';

/** The opacity an element is painted with: its own times that of every ancestor. */
async function effectiveOpacity(locator: Locator): Promise<number> {
	return locator.evaluate((element) => {
		let opacity = 1;
		for (let node: Element | null = element; node; node = node.parentElement) {
			opacity *= Number(getComputedStyle(node).opacity);
		}
		return opacity;
	});
}

test.describe('StreamingText reference: the demo loop (dropped in the port)', () => {
	test('with loop left out, as by default, the text holds 3400ms after the last token, starts again, and onDone never runs', async ({ page }) => {
		await page.clock.install();
		const text = await StreamingTextDriver.open(page, 'reference', { loop: 'default' });
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		await text.setContent(demo.tokens);
		await text.settleReact();
		await text.reveal(demoTokenCount);
		await text.expectText(demoText);

		await page.clock.runFor(loopRestart.holdMs - 1);
		await text.settleReact();
		await text.expectText(demoText);
		await page.clock.runFor(1);
		await text.settleReact();
		await text.expectText('');
		await text.reveal(1);
		await text.expectText(loopRestart.afterRestart);
		await text.expectEvents([]);
	});
});

test.describe('StreamingText reference: the fill prop (dropped in the port)', () => {
	test('left out, the text keeps the 380px gallery measure in a wider host; with fill, it takes the host\'s width', async ({ page }) => {
		const widths: Record<string, { text: number; host: number }> = {};
		for (const fill of ['default', 'true'] as const) {
			const text = await StreamingTextDriver.open(page, 'reference', { fill });
			const host = await text.frame.evaluate((frame) => {
				const style = getComputedStyle(frame);
				return frame.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
			});
			const box = await text.response.boundingBox();
			widths[fill] = { text: box?.width ?? 0, host };
		}
		expect(widths).toEqual({ default: { text: 380, host: 456 }, true: { text: 456, host: 456 } });
	});
});

test.describe('StreamingText reference: actions and reachability (fixed in the port)', () => {
	test('the four actions are all named "Action", and choosing one reports nothing', async ({ page }) => {
		const text = await StreamingTextDriver.open(page, 'reference');
		await text.expectEvents([streamFinished]);
		const names = await text.scope.getByRole('button', { name: 'Action', exact: true }).evaluateAll(
			(buttons) => buttons.map((button) => button.getAttribute('aria-label')),
		);
		expect(names).toEqual(actionNames.reference);
		for (let index = 0; index < 4; index++) {
			await text.action('Action').nth(index).click();
		}
		await text.expectEvents([streamFinished]);
	});

	test('while the text streams, Tab reaches the invisible actions, toggle and closed sources list', async ({ page, browserName }) => {
		await page.clock.install();
		const text = await StreamingTextDriver.open(page, 'reference');
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		await text.setContent(words(demoFirstFive));
		await text.settleReact();
		await text.reveal(2);
		await text.response.evaluate((paragraph) => {
			paragraph.setAttribute('tabindex', '-1');
			paragraph.focus();
		});
		// Where the engine puts links in the Tab order, Tab also reaches the closed list's links.
		const links = tabReachesLinks(browserName) ? [
			'link Scoop Datascoopdata.io',
			'link Trends Indextrends.google.com',
			'link Market Basketmarketbasket.io',
		] : [];
		const order: string[] = [];
		for (let tab = 0; tab < 5 + links.length; tab++) {
			await page.keyboard.press('Tab');
			order.push(await text.focusPlace());
		}
		expect(order).toEqual([
			'button Action',
			'button Action',
			'button Action',
			'button Action',
			`button ${demo.labels.sources}`,
			...links,
		]);
		// None of them can be seen.
		for (const control of [text.action('Action').first(), text.sourcesToggle(), text.source('Scoop Data')]) {
			expect(await effectiveOpacity(control)).toBe(0);
		}
	});

	test('appending tokens after the text is done reports onDone again once they show', async ({ page }) => {
		const text = await StreamingTextDriver.open(page, 'reference');
		await text.expectEvents([streamFinished]);
		await text.appendTokens(words('More to say.'));
		await text.expectText(`${demoText} More to say.`);
		await text.expectEvents([streamFinished, streamFinished]);
	});
});
