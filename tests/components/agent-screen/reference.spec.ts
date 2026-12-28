// Upstream behavior that only the reference has, observed on its production
// build. Decision 0030 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { AgentScreenDriver, fixtureUrl } from '../../drivers/agent-screen.ts';
import { animationsDone } from '../../support/animations.ts';

test.describe('AgentScreen reference: what the port fixes or drops', () => {
	test('the viewer takes no focus, Tab moves behind it, and a pressed "Teach a task" loses its focus', async ({ page }) => {
		const screen = await AgentScreenDriver.open(page, 'reference');
		await screen.openButton.focus();
		await page.keyboard.press('Enter');
		await expect(screen.viewer).toBeVisible();
		await expect(screen.openButton).toBeFocused();
		await screen.teach.press('Enter');
		await expect(screen.end).toBeVisible();
		await expect(page.locator('body')).toBeFocused();
		await screen.collapse.focus();
		await page.keyboard.press('Enter');
		await expect(screen.viewer).toBeHidden();
		await expect(page.locator('body')).toBeFocused();
	});

	test('the Open button stays invisible with keyboard focus', async ({ page }) => {
		const screen = await AgentScreenDriver.open(page, 'reference');
		await page.keyboard.press('Shift');
		await screen.openButton.focus();
		await animationsDone(page);
		expect(await screen.openButton.evaluate((button) => {
			let shown = 1;
			for (let node: Element | null = button; node; node = node.parentElement) {
				shown *= Number(getComputedStyle(node).opacity);
			}
			return shown;
		})).toBe(0);
	});

	test('without an address it asks for a file of its own demo', async ({ page }) => {
		const asked = page.waitForRequest((request) => new URL(request.url()).pathname === '/agent-desktop.webp');
		await page.goto(`${fixtureUrl('reference')}&source=default`);
		await asked;
	});

	test('while a recording runs and the viewer is closed, the card shows no badge', async ({ page }) => {
		const screen = await AgentScreenDriver.open(page, 'reference');
		await screen.openViewer();
		await screen.teach.click();
		await expect(screen.time).toBeVisible();
		await screen.collapse.click();
		await expect(screen.viewer).toBeHidden();
		await expect(page.getByText(/^\d\d:\d\d$/)).toHaveCount(0);
	});
});
