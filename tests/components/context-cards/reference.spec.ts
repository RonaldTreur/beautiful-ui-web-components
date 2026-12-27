// Upstream behavior that only the reference has, observed on its production
// build. Decision 0024 triages each one. The scenarios hold the observations
// that both sides share an action for. Runs in Chromium, Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { ContextCardsDriver } from '../../drivers/context-cards.ts';
import { axeViolations } from '../../support/axe.ts';
import { shortBadges } from './dataset.ts';

for (const theme of ['light', 'dark'] as const) {
	test(`ContextCards reference: every size and every badge fails the contrast check in the ${theme} theme`, async ({ page }) => {
		const cards = await ContextCardsDriver.open(page, 'reference', { theme, dataset: 'tones' });
		await cards.setChunks(shortBadges);
		await cards.settled();
		const contrast = (await axeViolations(page)).find(({ rule }) => rule === 'color-contrast');
		// Five chunks have texts, each with a size and a badge.
		expect(contrast?.targets).toHaveLength(10);
	});
}

test('ContextCards reference: nothing marks the cards as a list, and the chip is text', async ({ page }) => {
	const cards = await ContextCardsDriver.open(page, 'reference');
	for (const role of ['list', 'listitem', 'heading', 'link', 'button'] as const) {
		await expect(cards.scope.getByRole(role)).toHaveCount(0);
	}
});
