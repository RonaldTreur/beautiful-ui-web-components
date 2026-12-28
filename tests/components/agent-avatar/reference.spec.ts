// Upstream behavior that the port changes, observed on the reference's
// production build. Decision 0035 triages each one; these tests keep the
// observations true. Runs in Chromium, Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { AgentAvatarDriver } from '../../drivers/agent-avatar.ts';
import { framesDrawn } from '../../support/animations.ts';
import { trackDrawing } from './drawing.ts';

test.describe('AgentAvatar reference: what the port changes', () => {
	test('the frame loop runs on with nothing to draw', async ({ page }) => {
		await trackDrawing(page);
		await page.emulateMedia({ reducedMotion: 'reduce' });
		const face = await AgentAvatarDriver.open(page, 'reference');
		test.skip((await page.evaluate(() => window.drawing?.contexts.length)) === 0, 'This browser gives no WebGL context, so there is no loop.');
		await face.allDrawn();
		const before = await page.evaluate(() => window.drawing?.frames ?? 0);
		await expect.poll(() => page.evaluate(() => window.drawing?.frames ?? 0)).toBeGreaterThan(before + 5);
	});

	test('with a lost context no avatar has its own marble, and it is not restored', async ({ page, browserName }) => {
		await trackDrawing(page);
		const face = await AgentAvatarDriver.open(page, 'reference');
		test.skip((await page.evaluate(() => window.drawing?.contexts.length)) === 0, 'This browser gives no WebGL context.');
		await face.allDrawn();
		// The roster: five agents at one size.
		const roster = async () => (await face.bitmaps()).slice(3);
		expect(new Set((await roster()).map(({ data }) => data)).size).toBe(5);
		const expectNoneItsOwn = async (): Promise<void> => {
			await expect.poll(async () => new Set((await roster()).map(({ data }) => data)).size).toBe(1);
			// WebKit goes on copying the last frame, so every avatar shows one agent's marble. The others copy nothing.
			expect((await roster())[0].drawn).toBe(browserName === 'webkit');
		};
		await page.evaluate(() => window.drawing?.lose());
		await expectNoneItsOwn();
		await page.evaluate(() => window.drawing?.restore());
		await framesDrawn(page);
		await framesDrawn(page);
		await expectNoneItsOwn();
		expect(await page.evaluate(() => window.drawing?.contexts[0].isContextLost())).toBe(true);
	});
});
