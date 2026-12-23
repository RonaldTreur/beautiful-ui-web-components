// Upstream behavior that only the reference has, observed on its production
// build. Decision 0016 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { ChatComposerDriver } from '../../drivers/chat-composer.ts';
import { animationsDone } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { chat01 } from './expected.ts';

test.describe('ChatComposer reference: what the port fixes or drops', () => {
	test('two tabs with one text are both selected by a press on either', async ({ page }) => {
		const chat = await ChatComposerDriver.openPaused(page, 'reference');
		await chat.setSuggestions(['Flavors', 'Orders', 'Orders']);
		await chat.expectTabs([['Flavors', 'true'], ['Orders', 'false'], ['Orders', 'false']]);
		await chat.tab('Orders').first().click();
		await chat.expectTabs([['Flavors', 'false'], ['Orders', 'true'], ['Orders', 'true']]);
	});

	test('a tab whose text shows nothing is a button without a name', async ({ page }) => {
		const chat = await ChatComposerDriver.openPaused(page, 'reference');
		await chat.setSuggestions(['Flavors', ' ']);
		await expect(chat.tabs).toHaveCount(2);
		await expect(chat.tabs.nth(1)).toHaveAccessibleName('');
	});

	test('without labels the placeholder is the demo\'s own', async ({ page }) => {
		const chat = await ChatComposerDriver.openPaused(page, 'reference');
		await chat.setLabels({ placeholder: 'Ask about a supplier' });
		await chat.setLabels({});
		await expect(chat.field).toHaveAttribute('placeholder', chat01.placeholder);
	});

	test('the selected tab is the component\'s own: the host is not told and cannot set it', async ({ page }) => {
		const chat = await ChatComposerDriver.openPaused(page, 'reference');
		await chat.tab('Suppliers').click();
		await chat.expectTabs([['Flavors', 'false'], ['Suppliers', 'true']]);
		await chat.expectEvents([]);
	});

	test('in the light theme the unselected tab fails the contrast check', async ({ page, browserName }) => {
		test.skip(browserName !== 'chromium', 'The automated accessibility check runs in the pinned Chromium.');
		const chat = await ChatComposerDriver.open(page, 'reference', { theme: 'light' });
		await expect(chat.tab('Suppliers')).toHaveCSS('opacity', '0.5');
		// The replies rise in as the page opens. Their inks are checked once they are fully drawn.
		await animationsDone(page);
		const contrast = (await axeViolations(page)).filter(({ rule }) => rule === 'color-contrast');
		expect(contrast).toHaveLength(1);
		expect(contrast[0].targets).toHaveLength(1);
	});

	test.describe('at 375px', () => {
		test.use({ viewport: { width: 375, height: 800 } });

		test('a conversation that scrolls cannot take focus, which the accessibility check refuses', async ({ page, browserName }) => {
			test.skip(browserName !== 'chromium', 'The automated accessibility check runs in the pinned Chromium.');
			const chat = await ChatComposerDriver.open(page, 'reference', { dataset: 'long' });
			const scroll = await chat.conversationScroll();
			expect(scroll.content).toBeGreaterThan(scroll.height);
			await animationsDone(page);
			expect((await axeViolations(page)).map(({ rule }) => rule)).toContain('scrollable-region-focusable');
		});
	});
});
