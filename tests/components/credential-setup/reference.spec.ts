// Upstream behavior that only the reference has, observed on its production
// build. Decision 0028 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { CredentialSetupDriver, noArtifacts } from '../../drivers/credential-setup.ts';
import { buildValue } from './dataset.ts';
import { connected, notes, start } from './expected.ts';

test.use(noArtifacts);

test.describe('CredentialSetup reference: what the port fixes or drops', () => {
	test('R19 · a storyboard pastes, connects and starts over by itself', async ({ page }) => {
		const setup = await CredentialSetupDriver.open(page, 'reference', { script: 'demo' });
		// The driver let about a second pass, which is before the first step.
		await setup.advance(1400);
		await expect(setup.scope.getByText(notes.tokenMoved)).toBeVisible();
		await setup.advance(4700);
		await expect(setup.heading).toHaveText(connected.heading);
		await setup.advance(4000);
		await expect(setup.heading).toHaveText(start.heading);
	});

	test('R10, R11 · each value is in an attribute, and both stay in the folded form after a success', async ({ page }) => {
		const setup = await CredentialSetupDriver.open(page, 'reference');
		await setup.connectAndFinish();
		await setup.expectShown(connected);
		const read = () => setup.inputs.evaluateAll((inputs) => inputs.map((input) => [input.getAttribute('value'), (input as HTMLInputElement).value]));
		const values = [buildValue('token'), buildValue('secret')].map((value) => [value, value]);
		await expect.poll(async () => JSON.stringify(await read()) === JSON.stringify(values)).toBe(true);
	});

	test('R09 · the draft stays in the folded form after Cancel', async ({ page }) => {
		const setup = await CredentialSetupDriver.open(page, 'reference');
		await setup.connectAndFinish();
		await setup.button('Replace keys').press('Enter');
		await setup.nextFrame();
		await setup.token.fill('draft');
		await setup.button('Cancel').press('Enter');
		await setup.expectShown(connected);
		await expect(setup.inputs.first()).toHaveValue('draft');
	});

	test('R12 · focus falls to the page after a success and after Cancel', async ({ page }) => {
		const setup = await CredentialSetupDriver.open(page, 'reference');
		await setup.connectAndFinish();
		await setup.expectShown(connected);
		await expect(page.locator('body')).toBeFocused();
		await setup.button('Replace keys').press('Enter');
		await setup.nextFrame();
		await setup.button('Cancel').press('Enter');
		await setup.expectShown(connected);
		await expect(page.locator('body')).toBeFocused();
	});

	test('R13 · the ids of the fields are fixed', async ({ page }) => {
		const setup = await CredentialSetupDriver.open(page, 'reference');
		expect(await setup.inputs.evaluateAll((inputs) => inputs.map(({ id }) => id))).toEqual(['p-cred-token', 'p-cred-secret']);
	});
});
