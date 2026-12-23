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

	test('the canvas of the sweep is in the bar, and idle it paints nothing', async ({ page, browserName }) => {
		const bar = await PromptBarDriver.openPaused(page, 'reference');
		const canvas = bar.scope.locator('canvas');
		await expect(canvas).toHaveCount(1);
		test.skip(browserName !== 'chromium', 'Screenshots are compared in the pinned Chromium only.');
		await animationsDone(page, { frames: false });
		await dropEndedAnimations(page);

		// Its bitmap is transparent throughout.
		const bitmap = await canvas.evaluate((source: HTMLCanvasElement) => {
			const copy = document.createElement('canvas');
			copy.width = source.width;
			copy.height = source.height;
			const context = copy.getContext('2d');
			if (!context) {
				throw new Error('No 2D canvas context.');
			}
			context.drawImage(source, 0, 0);
			const { data } = context.getImageData(0, 0, copy.width, copy.height);
			let painted = 0;
			for (let index = 3; index < data.length; index += 4) {
				if (data[index] !== 0) {
					painted++;
				}
			}
			return { pixels: copy.width * copy.height, painted };
		});
		expect(bitmap.pixels).toBeGreaterThan(0);
		expect(bitmap.painted).toBe(0);

		// And the bar looks the same with it and without. The canvas is a layer of its own behind the controls, and
		// Chromium smooths the glyphs and the round edges of what lies above such a layer differently, by an amount
		// that depends on the platform. So the controls are left out of both images, which opens the whole of the
		// bar's inside to the canvas behind it, and what is left must match to the pixel.
		const noControls = '[data-testid="fixture-frame"] :is(button, textarea) { visibility: hidden !important; }';
		const take = (style: string) => bar.frame.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css', style: `${noControls}\n${style}` });
		const withCanvas = await take('');
		const without = await take('canvas { display: none !important; }');
		const comparison = await comparePngs(page, withCanvas, without);
		if (comparison.differing > 0) {
			await test.info().attach('with-canvas.png', { body: withCanvas, contentType: 'image/png' });
			await test.info().attach('without-canvas.png', { body: without, contentType: 'image/png' });
			if (comparison.diff) {
				await test.info().attach('difference.png', { body: comparison.diff, contentType: 'image/png' });
			}
		}
		expect(comparison.sizes.second).toEqual(comparison.sizes.first);
		expect(comparison.differing, `pixels that differ, by up to ${comparison.largest} per channel, within ${JSON.stringify(comparison.region)}`).toBe(0);

		// The comparison would see paint on the canvas: tinted, it shows wherever the field and the buttons were.
		const tinted = await comparePngs(page, await take('canvas { background: rgb(255 0 0) !important; }'), without);
		let controls = 0;
		for (const control of [bar.field, ...await bar.scope.getByRole('button').all()]) {
			const { width, height } = await bar.boxOf(control);
			controls += width * height;
		}
		expect(tinted.differing).toBeGreaterThan(controls);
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
