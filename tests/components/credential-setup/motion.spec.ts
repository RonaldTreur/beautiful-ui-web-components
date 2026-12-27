// Paired CredentialSetup motion. Each test reads the animations and
// transitions that one step starts on the React reference and on the catalog
// page, and checks that the port's are the reference's: the same durations,
// delays and timing functions. Runs in Chromium, Firefox and WebKit.

import { type Browser, expect, test } from '@playwright/test';
import { CredentialSetupDriver, noArtifacts, sides } from '../../drivers/credential-setup.ts';
import { type RunningMotion, animationsDone, holdNewMotion, runningMotion } from '../../support/animations.ts';
import { buildValue, checkMs } from './dataset.ts';

test.use(noArtifacts);

const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';

/** What a fold starts when it opens or closes. */
const fold = (rows: number, opacity: number): Array<Pick<RunningMotion, 'kind' | 'duration' | 'delay' | 'easing'>> => [
	{ kind: 'transition grid-template-rows', duration: rows, delay: 0, easing: strong },
	{ kind: 'transition opacity', duration: opacity, delay: 0, easing: 'ease-out' },
];

const sorted = <T>(motions: T[]): T[] => motions.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

/**
 * What `act` starts on each side, without the ring of a field, which follows
 * the focus. The port moves that on purpose where upstream loses it.
 */
async function read(browser: Browser, prepare: (setup: CredentialSetupDriver) => Promise<void>, act: (setup: CredentialSetupDriver) => Promise<void>) {
	const result = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const setup = await CredentialSetupDriver.open(page, side);
		await prepare(setup);
		await animationsDone(page, { frames: false });
		await holdNewMotion(setup.scope);
		await act(setup);
		const motions = await runningMotion(setup.scope);
		result.push(sorted(motions.filter(({ kind, target }) => target === 'other' && kind !== 'transition box-shadow').map(({ kind, duration, delay, easing }) => ({ kind, duration, delay, easing }))));
		await page.close();
	}
	return result;
}

const shimmer = { kind: 'animation', duration: 1800, delay: 0, easing: 'linear' };
const nothing = (): Promise<void> => Promise.resolve();

test.describe('CredentialSetup motion', () => {
	test('a note opens over 180ms, and folds away over 180ms while it fades over 120ms', async ({ browser }) => {
		const paste = (setup: CredentialSetupDriver): Promise<void> => setup.paste(setup.secret, buildValue('token'));
		const [reference, port] = await read(browser, nothing, paste);
		expect(port).toEqual(reference);
		expect(port).toEqual(sorted(fold(180, 180)));
		const [referenceClosing, portClosing] = await read(browser, paste, (setup) => setup.token.press('Backspace'));
		expect(portClosing).toEqual(referenceClosing);
		expect(portClosing).toEqual(sorted(fold(180, 120)));
	});

	test('the ring of a field changes over 120ms', async ({ browser }) => {
		for (const side of sides) {
			const page = await browser.newPage();
			const setup = await CredentialSetupDriver.open(page, side);
			await holdNewMotion(setup.scope);
			await setup.button('Connect').press('Enter');
			const rings = (await runningMotion(setup.scope)).filter(({ kind }) => kind === 'transition box-shadow');
			expect(rings.length, side).toBeGreaterThan(0);
			expect(new Set(rings.map(({ duration, delay, easing }) => `${duration} ${delay} ${easing}`)), side).toEqual(new Set(['120 0 cubic-bezier(0.4, 0, 0.2, 1)']));
			await page.close();
		}
	});

	test('the checking label shimmers over 1800ms', async ({ browser }) => {
		const [reference, port] = await read(browser, nothing, (setup) => setup.connect());
		expect(port).toEqual(reference);
		expect(port).toEqual([shimmer]);
	});

	test('a success folds the form away and opens the summary, and Replace keys and Cancel fold them back', async ({ browser }) => {
		const steps: Array<[prepare: (setup: CredentialSetupDriver) => Promise<void>, act: (setup: CredentialSetupDriver) => Promise<void>]> = [
			[(setup) => setup.connect(), (setup) => setup.advance(checkMs)],
			[(setup) => setup.connectAndFinish(), (setup) => setup.button('Replace keys').press('Enter')],
			[
				async (setup) => {
					await setup.connectAndFinish();
					await setup.button('Replace keys').press('Enter');
				},
				(setup) => setup.button('Cancel').press('Enter'),
			],
		];
		for (const [prepare, act] of steps) {
			const [reference, port] = await read(browser, prepare, act);
			expect(port).toEqual(reference);
			expect(port).toEqual(sorted([...fold(260, 260), ...fold(260, 120)]));
		}
	});
});
