// CodeBlock's one motion, the copy button's 100ms change of colour, on both
// sides. Runs in Chromium, Firefox and WebKit.

import { type Page, expect, test } from '@playwright/test';
import { CodeBlockDriver, type Side, keepCopied, replaceClipboard } from '../../drivers/code-block.ts';
import { animationsDone, holdNewMotion, runningMotion } from '../../support/animations.ts';

/** What a copy by keyboard starts, without the button's name, which differs. */
async function copyMotion(page: Page, side: Side): Promise<unknown[]> {
	await replaceClipboard(page, 'record');
	await keepCopied(page);
	const block = await CodeBlockDriver.open(page, side);
	await block.copyButton.focus();
	await animationsDone(page);
	await holdNewMotion(block.scope);
	await block.copyButton.press('Enter');
	await expect(block.copyButton).toHaveText('Copied');
	await expect.poll(async () => (await runningMotion(block.scope)).length).toBeGreaterThan(0);
	const motion = await runningMotion(block.scope);
	return [...new Set(motion.map(({ kind, duration, delay, easing }) => JSON.stringify({ kind, duration, delay, easing })))].sort();
}

test('a copy changes the button\'s colour with upstream\'s timing', async ({ context }) => {
	const [reference, port] = await Promise.all([
		context.newPage().then((page) => copyMotion(page, 'reference')),
		context.newPage().then((page) => copyMotion(page, 'catalog')),
	]);
	expect(reference).toContain(JSON.stringify({ kind: 'transition color', duration: 100, delay: 0, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }));
	expect(port).toEqual(reference);
});
