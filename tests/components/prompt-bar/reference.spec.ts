// Upstream behavior that only the reference has, observed on its production
// build. Decision 0017 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { PromptBarDriver, fixtureUrl } from '../../drivers/prompt-bar.ts';
import { animationsDone, dropEndedAnimations } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { comparePngs } from '../../support/pixels.ts';
import { demo } from './dataset.ts';
import { prompt03, prompt04, prompt06 } from './expected.ts';

test.describe('PromptBar reference: what the port fixes or drops', () => {
	test('left to itself the walkthrough types into the field, and the first key or press stops it', async ({ page }) => {
		await page.clock.install();
		await page.goto(`${fixtureUrl('reference')}&walkthrough=on`);
		const field = page.getByRole('textbox', { name: 'Prompt', exact: true });
		await expect(field).toBeVisible();
		// Its second step, 1100ms in, types the `@` that opens the sources.
		await page.clock.runFor(1200);
		await expect(field).toHaveValue('@');
		await expect(page.getByText(prompt03.hint)).toBeVisible();

		await page.keyboard.press('Shift');
		await page.clock.runFor(10000);
		await expect(field).toHaveValue('');
		await expect(page.getByText(prompt03.hint)).toHaveCount(0);
	});

	test('the canvas of the sweep is in the bar, and idle it changes no pixel by more than a few levels', async ({ page, browserName }) => {
		const bar = await PromptBarDriver.openPaused(page, 'reference');
		await expect(bar.scope.locator('canvas')).toHaveCount(1);
		test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
		await animationsDone(page, { frames: false });
		await dropEndedAnimations(page);
		const options = { animations: 'disabled', caret: 'hide', scale: 'css' } as const;
		const withCanvas = await bar.frame.screenshot(options);
		const without = await bar.frame.screenshot({ ...options, style: 'canvas { display: none !important; }' });
		const comparison = await comparePngs(page, withCanvas, without);
		// Only the edges of the glyphs above it differ, each by a few levels of one channel.
		expect(comparison.differing).toBeLessThan(100);
		expect(comparison.largest).toBeLessThanOrEqual(8);
	});

	test('the model menu leaves focus on its button, and Escape on the button does not close it', async ({ page }) => {
		const bar = await PromptBarDriver.openPaused(page, 'reference');
		await bar.modelButton.focus();
		await bar.press('Enter');
		await bar.expectRows(prompt06.all);
		expect(await bar.focusPlace()).toBe(prompt06.focusOpen.reference);
		await bar.press('Escape');
		await bar.expectRows(prompt06.all);
		// The arrow keys do nothing there either.
		await bar.press('ArrowDown');
		expect(await bar.focusPlace()).toBe(prompt06.focusOpen.reference);
	});

	test('"Connect" is a button inside its row\'s button, and switches the connection on and off by itself', async ({ page }) => {
		const bar = await PromptBarDriver.openPaused(page, 'reference');
		await bar.type('@');
		const connect = bar.source(prompt04.key).getByRole('button', { name: prompt04.connect, exact: true });
		await expect(connect).toBeVisible();
		await bar.click(connect);
		const connected = bar.source(prompt04.key).getByRole('button', { name: prompt04.connected, exact: true });
		await expect(connected).toBeVisible();
		// Nothing was written, the menu is open, and the host was told nothing.
		await expect(bar.field).toHaveValue('@');
		await bar.expectRows(prompt03.all);
		await bar.click(connected);
		await expect(connect).toBeVisible();
		await bar.expectEvents([]);
	});

	test('a send with a key on the send button leaves focus on the disabled button, so the next key is lost', async ({ page }) => {
		const bar = await PromptBarDriver.openPaused(page, 'reference');
		await bar.type('First');
		await bar.sendButton.focus();
		await bar.press('Enter');
		await expect(bar.field).toHaveValue('');
		await expect(bar.sendButton).toBeDisabled();
		await page.keyboard.type('next');
		await expect(bar.field).toHaveValue('');
	});

	test('Enter picks a row while an input method is composing text', async ({ page }) => {
		const bar = await PromptBarDriver.openPaused(page, 'reference');
		await bar.type('@');
		await bar.field.evaluate((field) => {
			field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true }));
		});
		// The first row, the one that attaches a file, was picked: the typed word is gone and a chip shows.
		await expect(bar.field).toHaveValue('');
		await bar.expectChips([demo.files[0]]);
	});

	for (const theme of ['light', 'dark'] as const) {
		test(`the automated accessibility check refuses the model button's name, the nested button and five inks in the ${theme} theme`, async ({ page, browserName }) => {
			test.skip(browserName !== 'chromium', 'The automated accessibility check runs in the pinned Chromium.');
			const bar = await PromptBarDriver.open(page, 'reference', { theme });
			await animationsDone(page);
			// At rest: the button shows the model's name, and its accessible name leaves it out.
			expect((await axeViolations(page)).map(({ rule }) => rule)).toContain('label-content-name-mismatch');

			await bar.type('@');
			await animationsDone(page);
			const open = await axeViolations(page);
			expect(open.map(({ rule }) => rule)).toContain('nested-interactive');
			// Every description and the hint.
			const contrast = open.find(({ rule }) => rule === 'color-contrast');
			expect(contrast?.targets).toHaveLength(demo.sources.length + 1);

			await bar.click(bar.source(prompt04.key).getByRole('button', { name: prompt04.connect, exact: true }));
			await bar.page.mouse.move(0, 0);
			await animationsDone(page);
			const connected = (await axeViolations(page)).find(({ rule }) => rule === 'color-contrast');
			// "Connected" is green, which fails on the light surface alone.
			expect(connected?.targets).toHaveLength(demo.sources.length + (theme === 'light' ? 2 : 1));

			await bar.field.fill(`@${prompt03.noMatchQuery}`);
			await animationsDone(page);
			expect((await axeViolations(page)).find(({ rule }) => rule === 'color-contrast')?.targets).toHaveLength(2);

			await bar.field.fill('');
			await bar.click(bar.modelButton);
			await bar.page.mouse.move(0, 0);
			await animationsDone(page);
			expect((await axeViolations(page)).find(({ rule }) => rule === 'color-contrast')?.targets).toHaveLength(demo.models.length);
		});
	}

	test.describe('at 375px', () => {
		test.use({ viewport: { width: 375, height: 800 } });

		test('the field keeps the height it measured for its wrapped placeholder while "Listening…" takes one line', async ({ page }) => {
			const bar = await PromptBarDriver.openPaused(page, 'reference');
			const before = await bar.boxOf(bar.field);
			await bar.click(bar.dictateButton);
			await expect(bar.field).toHaveAttribute('placeholder', 'Listening…');
			expect(await bar.boxOf(bar.field)).toEqual(before);
		});
	});
});
