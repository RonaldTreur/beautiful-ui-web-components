// Shared CredentialSetup scenarios. Each block runs on the React reference
// route and on the catalog page with the same typing, pasting and presses, in
// Chromium, Firefox and WebKit. The numbers are those of the behaviors in
// decision 0028. What only one side has is in reference.spec.ts and port.spec.ts.

import { expect, test } from '@playwright/test';
import { CredentialSetupDriver, fixtureUrl, noArtifacts, sides } from '../../drivers/credential-setup.ts';
import { buildValue, checkMs } from './dataset.ts';
import { checking, connected, emptyField, filled, notes, replacing, start, withError, withNote } from './expected.ts';

test.use(noArtifacts);

for (const side of sides) {
	test.describe(`CredentialSetup on the ${side}`, () => {
		test('refuses an unknown theme or frame instead of falling back', async ({ page }) => {
			for (const search of ['theme=nope', 'frame=nope']) {
				await page.goto(`${fixtureUrl(side).split('?')[0]}?${search}`);
				await expect(page.getByRole('alert')).toContainText('nope');
			}
		});

		test('R01 · a recognised value pasted into another field moves there trimmed, with a note and the focus', async ({ page }) => {
			const setup = await CredentialSetupDriver.open(page, side);
			await setup.expectShown(start);
			await setup.token.fill('old text');
			await setup.secret.fill('kept');
			await setup.paste(setup.secret, `  ${buildValue('token')}\t`);
			await setup.expectShown({ ...start, fields: [withNote('token', notes.tokenMoved), { ...emptyField, value: { text: 'kept' } }] });
			await expect(setup.token).toBeFocused();
			// The caret is at the end.
			expect(await setup.token.evaluate((input: HTMLInputElement) => [input.selectionStart, input.selectionEnd].map((at) => at === input.value.length))).toEqual([true, true]);

			// The other way round. The note goes along.
			await setup.paste(setup.token, buildValue('secret'));
			await setup.expectShown({ ...start, fields: [{ ...emptyField, value: 'token' }, withNote('secret', notes.secretMoved)] });
			await expect(setup.secret).toBeFocused();
		});

		test('R01 · a moved value clears the error of the field it lands in, and only that one', async ({ page }) => {
			const setup = await CredentialSetupDriver.open(page, side);
			await setup.button('Connect').press('Enter');
			await setup.paste(setup.token, buildValue('secret'));
			await setup.expectShown({ ...start, fields: [withError('', notes.tokenEmpty), withNote('secret', notes.secretMoved)] });
		});

		test('R02 · any other paste is native: not trimmed, and at the caret', async ({ page }) => {
			const setup = await CredentialSetupDriver.open(page, side);
			// The field's own kind.
			await setup.paste(setup.token, ` ${buildValue('token')} `);
			await setup.expectShown({ ...start, fields: [{ ...emptyField, value: { text: ` ${buildValue('token')} ` } }, emptyField] });
			// Of no known kind, between two letters.
			await setup.secret.fill('ab');
			await setup.secret.press('ArrowLeft');
			await setup.paste(setup.secret, ' x ');
			await expect(setup.secret).toHaveValue('a x b');
			await expect(setup.secret).toBeFocused();
		});

		test('R03 · typing clears the note and the error of its field, and Connect clears the note', async ({ page }) => {
			const setup = await CredentialSetupDriver.open(page, side);
			await setup.button('Connect').press('Enter');
			await setup.expectShown({ ...start, fields: [withError('', notes.tokenEmpty), withError('', notes.secretEmpty)] });
			await setup.secret.pressSequentially('5');
			await setup.expectShown({ ...start, fields: [withError('', notes.tokenEmpty), { ...emptyField, value: { text: '5' } }] });

			await setup.paste(setup.secret, buildValue('token'));
			await setup.expectShown({ ...start, fields: [withNote('token', notes.tokenMoved), { ...emptyField, value: { text: '5' } }] });
			// Typing in the other field leaves the note.
			await setup.secret.fill('');
			await setup.expectShown({ ...start, fields: [withNote('token', notes.tokenMoved), emptyField] });
			// `press()` puts the caret at the start of a field that it focuses.
			await setup.token.press('Delete');
			await setup.expectShown({ ...start, fields: [{ ...emptyField, value: { text: buildValue('token').slice(1) } }, emptyField] });

			await setup.paste(setup.secret, buildValue('token'));
			await setup.button('Connect').press('Enter');
			await setup.expectShown({ ...start, fields: [{ ...emptyField, value: 'token' }, withError('', notes.secretEmpty)] });
		});

		test('R04 · Connect shows every error and focuses the first invalid field without scrolling', async ({ page }) => {
			await page.setViewportSize({ width: 800, height: 320 });
			const setup = await CredentialSetupDriver.open(page, side);
			await setup.token.fill(buildValue('shortToken'));
			await setup.button('Connect').focus();
			// The first field is above the window.
			await page.evaluate(() => {
				document.body.style.paddingBottom = '2000px';
				window.scrollTo(0, 600);
			});
			await page.keyboard.press('Enter');
			await expect(setup.token).toBeFocused();
			expect(await page.evaluate(() => window.scrollY)).toBe(600);
			await setup.expectShown({ ...start, fields: [withError('shortToken', notes.tokenShort), withError('', notes.secretEmpty)] });

			await setup.token.fill(`  ${buildValue('token')}  `);
			await setup.button('Connect').press('Enter');
			await expect(setup.secret).toBeFocused();
			await setup.expectShown({ ...start, fields: [{ ...emptyField, value: { text: `  ${buildValue('token')}  ` } }, withError('', notes.secretEmpty)] });
		});

		test('R05 · while checking the fields are read-only, and Connect is half as opaque and ignores presses', async ({ page }) => {
			const setup = await CredentialSetupDriver.open(page, side);
			await setup.connect();
			await setup.expectShown(checking);
			const connect = setup.button('Connect');
			await expect(connect).toHaveAttribute('aria-disabled', 'true');
			await expect(connect).toHaveCSS('opacity', '0.5');
			await expect(connect).toBeFocused();
			// The look under the pointer wins.
			await connect.hover();
			await expect(connect).toHaveCSS('opacity', '0.9');
			await expect(setup.scope.getByRole('status')).toHaveText('Checking with Slack…');

			await setup.advance(checkMs - 100);
			await connect.press('Enter');
			await setup.token.press('Enter');
			// Nothing moves or changes meanwhile.
			await setup.paste(setup.token, buildValue('secret'));
			await setup.secret.press('5');
			await setup.expectShown(checking);
			// The later presses did not start the check again.
			await setup.advance(100);
			await setup.expectShown(connected);
		});

		test('R06 · a rejected check shows the field\'s error, keeps the values and leaves the focus', async ({ page }) => {
			const setup = await CredentialSetupDriver.open(page, side);
			await setup.connectAndFinish('unknownToken');
			await setup.expectShown({ ...start, fields: [withError('unknownToken', notes.tokenUnknown), { ...emptyField, value: 'secret' }] });
			await expect(setup.button('Connect')).toBeFocused();
			await expect(setup.button('Connect')).not.toHaveAttribute('aria-disabled');
			// Corrected, it connects.
			await setup.token.fill(buildValue('token'));
			await setup.expectShown(filled);
			await setup.token.press('Enter');
			await setup.advance(checkMs);
			await setup.expectShown(connected);
		});

		test('R07, R08, R09 · a success shows the summary, Replace keys an empty form, and Cancel the summary again', async ({ page }) => {
			const setup = await CredentialSetupDriver.open(page, side);
			await expect(setup.heading).toHaveAttribute('aria-live', 'polite');
			await setup.connectAndFinish();
			await setup.expectShown(connected);

			await setup.button('Replace keys').press('Enter');
			await setup.nextFrame();
			await setup.expectShown(replacing);
			await expect(setup.token).toBeFocused();

			await setup.token.fill('draft');
			await setup.button('Cancel').press('Enter');
			await setup.expectShown(connected);

			// The draft did not stay.
			await setup.button('Replace keys').press('Enter');
			await setup.nextFrame();
			await setup.expectShown(replacing);
			// Cancel is not there during a check.
			await setup.connect();
			await setup.expectShown(checking);
			await setup.advance(checkMs);
			await setup.expectShown(connected);
		});

		test('R16 · Enter in a field connects, and the browser\'s own validation stays off', async ({ page }) => {
			const setup = await CredentialSetupDriver.open(page, side);
			await setup.secret.press('Enter');
			await setup.expectShown({ ...start, fields: [withError('', notes.tokenEmpty), withError('', notes.secretEmpty)] });
			await setup.token.fill(buildValue('token'));
			await setup.secret.fill(buildValue('secret'));
			const { href } = new URL(page.url());
			await setup.secret.press('Enter');
			await setup.expectShown(checking);
			await setup.advance(checkMs);
			await setup.expectShown(connected);
			// The form was never sent.
			expect(page.url()).toBe(href);
		});

		test('with reduced motion each step ends at once', async ({ browser }) => {
			const context = await browser.newContext({ reducedMotion: 'reduce' });
			const setup = await CredentialSetupDriver.open(await context.newPage(), side);
			const steps = [
				() => setup.button('Connect').press('Enter'),
				() => setup.connect(),
				() => setup.advance(checkMs),
				() => setup.button('Replace keys').press('Enter'),
			];
			for (const step of steps) {
				await step();
				await setup.expectNoMotion();
			}
			await context.close();
		});
	});
}
