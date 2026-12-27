// Upstream behavior that only the reference has, observed on its production
// build. Decision 0024 triages each one. The scenarios hold the observations
// that both sides share an action for. Runs in Chromium, Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { ContextCardsDriver } from '../../drivers/context-cards.ts';
import { holdAnimationsAt } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { tones } from './dataset.ts';

for (const theme of ['light', 'dark'] as const) {
	test(`ContextCards reference: the sizes and the badges fail the contrast check in the ${theme} theme`, async ({ page }) => {
		const cards = await ContextCardsDriver.open(page, 'reference', { theme, dataset: 'tones' });
		await expect.poll(async () => (await cards.drawn()).some(({ text, opacity }) => text === tones.chunks[4].source && opacity === 1)).toBe(true);
		await holdAnimationsAt(cards.scope, 2000);
		const contrast = (await axeViolations(page)).find(({ rule }) => rule === 'color-contrast');
		// The five sizes, and the red, orange and accent badges. The texts of the other two reach past their
		// squares, so the check cannot measure them. Decision 0024 gives the green's contrast.
		expect(contrast?.targets).toHaveLength(8);
	});
}

test('ContextCards reference: nothing marks the cards as a list, and the chip is text', async ({ page }) => {
	const cards = await ContextCardsDriver.open(page, 'reference');
	for (const role of ['list', 'listitem', 'heading', 'link', 'button'] as const) {
		await expect(cards.scope.getByRole(role)).toHaveCount(0);
	}
});
