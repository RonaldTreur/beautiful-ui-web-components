// What only the port has: the host contract (the attributes, the methods, the
// handler and the events), values that stay out of attributes, events and
// error reports, masked fields, focus, stable nodes, cleanup on detaching,
// theming (THEME-01) and an automated accessibility check. They run on the
// catalog page in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiCredentialSetup, ConnectResult } from '../../../packages/ui/src/components/credential-setup/index.ts';
import { CredentialSetupDriver, noArtifacts } from '../../drivers/credential-setup.ts';
import { animationsDone } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { type ValueName, buildValue, checkMs, credentialSetupDatasets } from './dataset.ts';
import { checking, connected, emptyField, filled, replacing, start, withError } from './expected.ts';

test.use(noArtifacts);

const themes = ['light', 'dark'] as const;
const generic = 'The connection could not be made. Try again.';

declare global {
	interface Window {
		/** What a test's handler was called with, and how it answers. */
		calls: Array<{
			values: Readonly<Record<string, string>>;
			signal: AbortSignal;
			frozen: boolean;
			state: string;
			resolve: (result: unknown) => void;
			reject: (error: unknown) => void;
		}>;
		/** The messages of `reportError()`, and all that can be read from each error. */
		reported: Array<{ message: string; everything: string }>;
	}
}

function open(page: Page, options = {}): Promise<CredentialSetupDriver> {
	return CredentialSetupDriver.open(page, 'catalog', options);
}

/** Replaces the page's handler with one that waits for `answer()`. */
async function holdAnswers(setup: CredentialSetupDriver): Promise<void> {
	await setup.element.evaluate((element: BuiCredentialSetup) => {
		window.calls = [];
		element.connectHandler = (values, { signal }) => new Promise<ConnectResult>((resolve, reject) => {
			window.calls.push({ values, signal, frozen: Object.isFrozen(values), state: element.state, resolve: resolve as (result: unknown) => void, reject });
		});
	});
}

async function answer(page: Page, result: unknown): Promise<void> {
	await page.evaluate((result) => window.calls.at(-1)?.resolve(result), result);
}

/** Collects what the page reports as uncaught, and keeps it from failing anything else. */
async function collectReports(page: Page): Promise<void> {
	await page.evaluate(() => {
		window.reported = [];
		window.addEventListener('error', (event) => {
			event.preventDefault();
			const error = event.error as Error;
			window.reported.push({
				message: error.message,
				everything: Object.getOwnPropertyNames(error).map((name) => String(Reflect.get(error, name))).join('\n'),
			});
		});
	});
}

/** Fills the fields of a made-up service and presses Connect. */
async function connect(setup: CredentialSetupDriver, values: Record<string, ValueName>): Promise<void> {
	for (const [label, value] of Object.entries(values)) {
		await setup.field(label).fill(buildValue(value));
	}
	await setup.button('Connect').press('Enter');
}

/** Every attribute in the element and its shadow tree, and every text. */
function serialized(element: Locator): Promise<string> {
	return element.evaluate((host) => {
		const texts: string[] = [];
		const visit = (node: Element): void => {
			texts.push(...[...node.attributes].map(({ value }) => value));
			texts.push(...[...node.childNodes].filter((child) => child instanceof Text).map(({ data }) => data));
			[...node.children, ...(node.shadowRoot?.children ?? [])].filter(({ localName }) => localName !== 'style').forEach(visit);
		};
		visit(host);
		return texts.join('\n');
	});
}

const inputValues = (setup: CredentialSetupDriver): Promise<string[]> => setup.inputs.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));

test.describe('bui-credential-setup: the handler', () => {
	const cases = {
		one: { 'Access key': 'key' },
		two: { 'Access key': 'key', 'Pass phrase': 'phrase' },
		three: { 'Site': 'site', 'Access key': 'key', 'Pass phrase': 'phrase' },
	} as const satisfies Record<string, Record<string, ValueName>>;

	for (const [dataset, values] of Object.entries(cases)) {
		test(`with the fields of "${dataset}", one press calls it once with the trimmed values in a frozen object`, async ({ page }) => {
			const setup = await open(page, { dataset });
			await holdAnswers(setup);
			// A local check fails first.
			await setup.button('Connect').press('Enter');
			expect(await page.evaluate(() => window.calls.length)).toBe(0);

			for (const [label, value] of Object.entries(values)) {
				await setup.field(label).fill(`  ${buildValue(value)} `);
			}
			await setup.button('Connect').press('Enter');
			await setup.button('Connect').press('Enter');
			const calls = await page.evaluate(() => window.calls.map(({ values, frozen, state, signal }) => ({ values, frozen, state, aborted: signal.aborted })));
			const { fields, hints } = credentialSetupDatasets[dataset as keyof typeof cases];
			const expected = Object.fromEntries(fields.map(({ name }) => [name, buildValue(name as ValueName)]));
			expect(calls).toEqual([{ values: expected, frozen: true, state: 'checking', aborted: false }]);

			await answer(page, { status: 'connected', hints });
			await setup.expectShown({
				heading: 'Harborlight connected',
				controls: ['Replace keys'],
				fields: null,
				status: '',
				saved: fields.map(({ name, label }) => [label, Object.entries(hints).find(([key]) => key === name)?.[1] ?? '']),
			});
			await setup.expectLog(['credentials-connected null']);
		});
	}

	test('the page\'s own handler logs names and lengths, never a value', async ({ page }) => {
		const setup = await open(page);
		await setup.connectAndFinish();
		await setup.expectLog([`connectHandler token:${buildValue('token').length} secret:32`, 'credentials-connected null']);
	});

	test('a field without a check only has to be filled', async ({ page }) => {
		const setup = await open(page, { dataset: 'three' });
		await holdAnswers(setup);
		await setup.field('Site').fill('   ');
		await setup.button('Connect').press('Enter');
		await expect(setup.scope.getByText('Enter a value.')).toHaveCount(2);
		await expect(setup.field('Site')).toBeFocused();
	});

	test('each rejection shows what the host said, and keeps the values and the focus', async ({ page }) => {
		const setup = await open(page);
		await holdAnswers(setup);
		const [first, second] = filled.fields ?? [];
		const cases: Array<[answer: ConnectResult, fields: typeof filled.fields, alert: string]> = [
			[{ status: 'rejected', fieldErrors: { token: 'No such token.', secret: 'Too old.' } }, [withError('token', 'No such token.'), withError('secret', 'Too old.')], ''],
			[{ status: 'rejected', message: 'Down for <b>maintenance</b>.' }, [first, second], 'Down for <b>maintenance</b>.'],
			[{ status: 'rejected', fieldErrors: { secret: 'Too old.' }, message: 'Both failed.' }, [first, withError('secret', 'Too old.')], 'Both failed.'],
			// Nothing that can show.
			[{ status: 'rejected' }, [first, second], generic],
			[{ status: 'rejected', fieldErrors: { other: 'Unknown', toString: 'Unknown', token: '' }, message: '' }, [first, second], generic],
		];
		for (const [result, fields, alert] of cases) {
			await setup.connect();
			await setup.expectShown(checking);
			await expect(setup.scope.getByRole('alert')).toHaveCount(0);
			await answer(page, result);
			await setup.expectShown({ ...start, fields });
			await expect(setup.scope.getByRole('alert')).toHaveText(alert === '' ? [] : [alert]);
			await expect(setup.button('Connect')).toBeFocused();
			// Only an edit clears the message before the next attempt.
			await setup.token.press('End');
			await setup.token.press('Space');
			await expect(setup.scope.getByRole('alert')).toHaveCount(0);
		}
		await setup.expectLog([]);
	});

	test('a missing hint shows an empty value, and one for another name is ignored', async ({ page }) => {
		const setup = await open(page);
		await setup.element.evaluate((element: BuiCredentialSetup) => element.showConnected({ secret: '<i>••</i>', other: 'x', constructor: 'y' }));
		await setup.expectShown({ ...connected, saved: [['Bot token', ''], ['Signing secret', '<i>••</i>']] });
	});

	test('without a handler Connect runs the checks, stays in the form and logs one error', async ({ page }) => {
		const setup = await open(page);
		const errors: string[] = [];
		page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
		await setup.element.evaluate((element: BuiCredentialSetup) => {
			element.connectHandler = null;
		});
		await setup.button('Connect').press('Enter');
		expect(errors).toEqual([]);
		await setup.connect();
		await setup.expectShown(filled);
		expect(errors).toEqual(['<bui-credential-setup> has no connectHandler, so Connect cannot submit the values.']);
	});

	test('without fields Connect does nothing', async ({ page }) => {
		const setup = await open(page);
		await holdAnswers(setup);
		await setup.element.evaluate((element: BuiCredentialSetup) => element.setFields([]));
		await setup.button('Connect').press('Enter');
		await setup.expectShown({ ...start, fields: [] });
		expect(await page.evaluate(() => window.calls.length)).toBe(0);
	});
});

test.describe('bui-credential-setup: host code that fails', () => {
	/** A handler that fails in each way there is, with the values in what it throws or answers. */
	const failures = ['throws', 'rejects', 'answers nothing', 'answers without a promise', 'an unknown status', 'hints that are no strings', 'no hints', 'errors that are no strings', 'a message that is no string'] as const;

	for (const failure of failures) {
		test(`a handler that fails (${failure}) shows the general error, keeps the values and is reported without them`, async ({ page }) => {
			const setup = await open(page);
			await collectReports(page);
			await setup.element.evaluate((element: BuiCredentialSetup, failure) => {
				const answers: Record<string, (values: object) => unknown> = {
					'throws': (values) => {
						throw new Error(`leaked ${JSON.stringify(values)}`);
					},
					'rejects': (values) => Promise.reject(new Error(`leaked ${JSON.stringify(values)}`)),
					'answers nothing': () => undefined,
					'answers without a promise': () => ({ status: 'connected', hints: {} }),
					'an unknown status': (values) => Promise.resolve({ status: 'leaked', values }),
					'hints that are no strings': (values) => Promise.resolve({ status: 'connected', hints: { token: values } }),
					'no hints': () => Promise.resolve({ status: 'connected' }),
					'errors that are no strings': (values) => Promise.resolve({ status: 'rejected', fieldErrors: { token: values } }),
					'a message that is no string': (values) => Promise.resolve({ status: 'rejected', message: values }),
				};
				element.connectHandler = answers[failure] as typeof element.connectHandler;
			}, failure);
			await setup.connect();
			await setup.expectShown(filled);
			await expect(setup.scope.getByRole('alert')).toHaveText(generic);
			await expectOneReport(setup, 'connectHandler()');
		});
	}

	test('a check that throws marks its field, and a recognize that throws is no match', async ({ page }) => {
		const setup = await open(page);
		await collectReports(page);
		await setup.element.evaluate((element: BuiCredentialSetup) => {
			const leak = (value: string): never => {
				throw new Error(`leaked ${value}`);
			};
			element.setFields([
				{ name: 'token', label: 'Bot token', recognize: leak, check: leak },
				{ name: 'secret', label: 'Signing secret', recognize: (value) => value.startsWith('xoxb-') },
			]);
		});
		// The next field is still asked.
		await setup.paste(setup.token, buildValue('token'));
		await expect(setup.secret).toBeFocused();
		await setup.expectShown({ ...start, fields: [emptyField, { ...emptyField, value: 'token', note: 'That was your Signing secret, so it\'s been moved here.' }] });
		await expectOneReport(setup, 'recognize()');

		await setup.token.fill(buildValue('token'));
		await setup.button('Connect').press('Enter');
		await setup.expectShown({ ...start, fields: [withError('token', 'This value could not be checked.'), { ...emptyField, value: 'token' }] });
		await expect(setup.token).toBeFocused();
		await expectOneReport(setup, 'check()');
	});

	/** Checks that one error was reported since the last call, which names `what` and holds nothing of the host's. */
	async function expectOneReport({ page, element }: CredentialSetupDriver, what: string): Promise<void> {
		const reports = await page.evaluate(() => window.reported.splice(0));
		expect(reports.map(({ message }) => message.startsWith(`<bui-credential-setup>: ${what} `))).toEqual([true]);
		for (const text of [reports[0].everything, await serialized(element)]) {
			expect(['leaked', buildValue('token'), buildValue('secret')].filter((secret) => text.includes(secret))).toEqual([]);
		}
	}
});

test.describe('bui-credential-setup: a check that ends early', () => {
	const formOnly = { ...start, fields: [emptyField, emptyField] };
	const causes: Record<string, { act: (element: BuiCredentialSetup) => void; shown: typeof start; state: string }> = {
		'the element disconnects': {
			act: (element) => {
				const parent = element.parentElement;
				element.remove();
				parent?.append(element);
			},
			shown: formOnly,
			state: 'form',
		},
		'setFields()': {
			act: (element) => element.setFields([{ name: 'secret', label: 'Signing secret' }, { name: 'extra', label: 'Extra' }]),
			shown: { ...start, fields: [{ ...emptyField, value: 'secret' }, emptyField] },
			state: 'form',
		},
		'showConnected()': {
			act: (element) => element.showConnected({ token: 'new' }),
			shown: { ...connected, saved: [['Bot token', 'new'], ['Signing secret', '']] },
			state: 'connected',
		},
		'showDisconnected()': { act: (element) => element.showDisconnected(), shown: formOnly, state: 'form' },
	};

	for (const [cause, { act, shown, state }] of Object.entries(causes)) {
		for (const late of ['answer', 'failure']) {
			test(`${cause}: the signal aborts, and a late ${late} changes nothing`, async ({ page }) => {
				const setup = await open(page);
				await collectReports(page);
				await holdAnswers(setup);
				await setup.connect();
				await setup.expectShown(checking);
				await setup.element.evaluate(act);
				expect(await page.evaluate(() => window.calls[0].signal.aborted)).toBe(true);
				await setup.expectShown(shown);
				await page.evaluate((late) => late === 'answer'
					? window.calls[0].resolve({ status: 'connected', hints: { token: 'late' } })
					: window.calls[0].reject(new Error('late')), late);
				await setup.expectShown(shown);
				await expect(setup.scope.getByRole('alert', { includeHidden: true })).toHaveText('');
				expect(await setup.element.evaluate((element: BuiCredentialSetup) => element.state)).toBe(state);
				expect(await page.evaluate(() => window.reported)).toEqual([]);
				await setup.expectLog([]);
			});
		}
	}

	test('a new service name or handler does not end the check', async ({ page }) => {
		const setup = await open(page);
		await holdAnswers(setup);
		await setup.connect();
		await setup.element.evaluate((element: BuiCredentialSetup) => {
			element.service = 'Other';
			element.connectHandler = null;
		});
		await setup.expectShown({ ...checking, heading: 'Connect Other', controls: ['Open Other', 'Connect'], status: 'Checking with Other…' });
		await answer(page, { status: 'connected', hints: connectedHints });
		await setup.expectShown({ ...connected, heading: 'Other connected' });
	});
});

const connectedHints = credentialSetupDatasets.demo.hints;

test.describe('bui-credential-setup: state', () => {
	test('no attribute, text or event holds a value: after typing, a paste, during a check and after it', async ({ page }) => {
		const setup = await open(page, { dataset: 'three' });
		await page.evaluate(() => {
			window.calls = [];
			const details: unknown[] = [];
			Reflect.set(window, 'details', details);
			for (const type of ['credentials-connected', 'credentials-replace-started', 'credentials-replace-cancelled']) {
				document.addEventListener(type, (event) => {
					const { bubbles, composed, cancelable, detail } = event as CustomEvent<unknown>;
					details.push({ type, bubbles, composed, cancelable, detail });
				});
			}
		});
		const names: ValueName[] = ['key', 'phrase'];
		const expectNothing = async (): Promise<void> => {
			const text = await serialized(setup.element);
			// No part either: each value has a word of its own in the middle.
			expect([...names.map(buildValue), 'synthetic'].filter((value) => text.includes(value))).toEqual([]);
		};
		await setup.field('Site').fill('north-east');
		await setup.field('Access key').pressSequentially(buildValue('key'));
		await setup.paste(setup.field('Site'), buildValue('phrase'));
		await expectNothing();
		await setup.scope.getByRole('button', { name: 'Show Access key' }).press('Enter');
		await expectNothing();
		await setup.button('Connect').press('Enter');
		await expect(setup.scope.getByRole('status')).toHaveText('Checking with Harborlight…');
		await expectNothing();
		await setup.advance(checkMs);
		await expect(setup.heading).toHaveText('Harborlight connected');
		await expectNothing();
		await setup.button('Replace keys').press('Enter');
		await setup.nextFrame();
		await setup.button('Cancel').press('Enter');
		const flags = { bubbles: true, composed: true, cancelable: false, detail: null };
		expect(await page.evaluate((): unknown => Reflect.get(window, 'details'))).toEqual([
			{ type: 'credentials-connected', ...flags },
			{ type: 'credentials-replace-started', ...flags },
			{ type: 'credentials-replace-cancelled', ...flags },
		]);
	});

	test('every input is empty after a success, Replace keys, Cancel, both methods and a disconnect', async ({ page }) => {
		const setup = await open(page);
		const fill = async (): Promise<void> => {
			await setup.token.fill(buildValue('unknownToken'));
			await setup.secret.fill('draft');
		};
		const call = (act: (element: BuiCredentialSetup) => void) => (): Promise<void> => setup.element.evaluate(act);
		await setup.connectAndFinish();
		expect(await inputValues(setup)).toEqual(['', '']);
		await setup.button('Replace keys').press('Enter');
		await setup.nextFrame();
		expect(await inputValues(setup)).toEqual(['', '']);
		const steps: Array<() => Promise<void>> = [
			() => setup.button('Cancel').press('Enter'),
			call((element) => element.showConnected({})),
			call((element) => element.showDisconnected()),
		];
		for (const step of steps) {
			await setup.element.evaluate((element: BuiCredentialSetup) => element.showConnected({}));
			await setup.button('Replace keys').press('Enter');
			await setup.nextFrame();
			await fill();
			await step();
			expect(await inputValues(setup)).toEqual(['', '']);
		}
		await fill();
		await setup.button('Connect').press('Enter');
		const detached = await setup.element.evaluate((element: BuiCredentialSetup) => {
			const parent = element.parentElement;
			element.remove();
			const values = [...element.shadowRoot?.querySelectorAll('input') ?? []].map(({ value }) => value);
			parent?.append(element);
			return values;
		});
		expect(detached).toEqual(['', '']);
		// Nor is an error left for a value that is gone.
		await setup.expectShown(start);
	});

	test('the host opens it connected and disconnects it, without an event', async ({ page }) => {
		const setup = await open(page);
		const read = () => setup.element.evaluate((element: BuiCredentialSetup) => [element.state, element.hasSavedCredentials]);
		expect(await read()).toEqual(['form', false]);
		await setup.button('Connect').press('Enter');
		await setup.element.evaluate((element: BuiCredentialSetup, hints) => element.showConnected(hints), connectedHints);
		await setup.expectShown(connected);
		expect(await read()).toEqual(['connected', true]);
		await setup.button('Replace keys').press('Enter');
		await setup.nextFrame();
		await setup.expectShown(replacing);
		expect(await read()).toEqual(['form', true]);
		await setup.element.evaluate((element: BuiCredentialSetup) => element.showDisconnected());
		await setup.expectShown(start);
		expect(await read()).toEqual(['form', false]);
		await setup.expectLog(['credentials-replace-started null']);
		// It cannot be set from outside.
		expect(await setup.element.evaluate((element) => ['state', 'hasSavedCredentials'].map((name) => Reflect.set(element, name, 'connected')))).toEqual([false, false]);
	});

	test('setFields() while someone types keeps the node, the value, the caret, the focus and the error of a field that stays', async ({ page }) => {
		const setup = await open(page);
		await setup.button('Connect').press('Enter');
		await setup.token.fill('typed text');
		await setup.token.evaluate((input: HTMLInputElement) => input.setSelectionRange(2, 5));
		await mark(setup.token, 'kept');
		await mark(setup.secret, 'kept too');
		await setup.element.evaluate((element: BuiCredentialSetup) => element.setFields([
			{ name: 'new', label: 'New' },
			{ name: 'secret', label: 'Signing secret' },
			{ name: 'token', label: 'Bot token', where: 'Elsewhere', placeholder: 'Other' },
		]));
		const token = setup.field('Bot token');
		await expect(token).toBeFocused();
		await expect(token).toHaveAttribute('data-test-mark', 'kept');
		await expect(token).toHaveAttribute('placeholder', 'Other');
		expect(await token.evaluate((input: HTMLInputElement) => [input.selectionStart, input.selectionEnd])).toEqual([2, 5]);
		await expect(setup.secret).toHaveAttribute('data-test-mark', 'kept too');
		await setup.expectShown({ ...start, fields: [emptyField, withError('', 'Paste the signing secret from Basic Information.'), { ...emptyField, value: { text: 'typed text' } }] });
		// The summary has the same order.
		await setup.element.evaluate((element: BuiCredentialSetup) => element.showConnected({ token: 't', secret: 's', new: 'n' }));
		await setup.expectShown({ ...connected, saved: [['New', 'n'], ['Signing secret', 's'], ['Bot token', 't']] });
	});

	test('the methods refuse input of the wrong shape and keep their state', async ({ page }) => {
		const setup = await open(page);
		await setup.token.fill('draft');
		const results = await setup.element.evaluate((element: BuiCredentialSetup) => {
			const field = { name: 'a', label: 'A' };
			const fields: unknown[] = [
				null, { 0: field, length: 1 }, [null], ['a'], new Array(1), [field, field],
				...['', 1, undefined].map((name) => [{ ...field, name }]),
				...['', ' ', '\u200b', 1, undefined].map((label) => [{ ...field, label }]),
				...['where', 'placeholder', 'movedMessage', 'masked', 'recognize', 'check'].map((key) => [{ ...field, [key]: 1 }]),
				[{ ...field, masked: 'true' }],
			];
			const labels: unknown[] = [null, 'a', [], { title: 'a' }, { connect: 1 }, { connect: undefined }, { cancel: '' }, { replace: ' ' }];
			const hints: unknown[] = [undefined, null, 'a', ['a'], { token: 1 }, { token: null }];
			const attempt = (call: () => void): string => {
				try {
					call();
					return 'no error';
				} catch (error) {
					return error instanceof TypeError ? 'TypeError' : String(error);
				}
			};
			return [
				...fields.map((value) => [JSON.stringify(value), attempt(() => element.setFields(value as never))]),
				...labels.map((value) => [JSON.stringify(value), attempt(() => element.setLabels(value as never))]),
				...hints.map((value) => [String(JSON.stringify(value)), attempt(() => element.showConnected(value as never))]),
			];
		});
		expect(results.filter(([, result]) => result !== 'TypeError')).toEqual([]);
		await setup.expectShown({ ...start, fields: [{ ...emptyField, value: { text: 'draft' } }, emptyField] });
	});

	test('it works before it connects', async ({ page }) => {
		const setup = await open(page);
		await setup.element.evaluate((fixture: BuiCredentialSetup) => {
			const element = document.createElement('bui-credential-setup');
			element.setFields([{ name: 'a', label: 'First' }]);
			element.setLabels({ replace: 'Again' });
			element.showConnected({ a: 'hint' });
			fixture.replaceWith(element);
		});
		await setup.expectShown({ heading: 'Connected', controls: ['Again'], fields: null, status: '', saved: [['First', 'hint']] });
	});
});

test.describe('bui-credential-setup: masked fields', () => {
	test('the button shows and hides the value, keeps it, and has a name in both states', async ({ page }) => {
		const setup = await open(page, { dataset: 'three' });
		const key = setup.field('Access key');
		const [show, hide] = ['Show Access key', 'Hide Access key'].map((name) => setup.button(name));
		// Only the masked field has one.
		await expect(setup.scope.getByRole('button', { name: /^(Show|Hide)/ })).toHaveCount(1);
		await expect(key).toHaveAttribute('type', 'password');
		await expect(show).toHaveAttribute('aria-pressed', 'false');
		await key.fill(buildValue('key'));
		await show.press('Enter');
		await expect(key).toHaveAttribute('type', 'text');
		await expect(hide).toHaveAttribute('aria-pressed', 'true');
		await expect(hide).toBeFocused();
		await expect(key).toHaveValue(buildValue('key'));
		await hide.click();
		await expect(key).toHaveAttribute('type', 'password');
		await expect(key).toHaveValue(buildValue('key'));
		// The button does not connect.
		await expect(setup.scope.getByText('Enter a value.')).toHaveCount(0);
	});

	test('a moved value arrives hidden, and the field is hidden again once the inputs are emptied', async ({ page }) => {
		const setup = await open(page, { dataset: 'three' });
		const key = setup.field('Access key');
		// Also when the field showed what it held before.
		await setup.button('Show Access key').press('Enter');
		await setup.paste(setup.field('Pass phrase'), buildValue('key'));
		await expect(key).toBeFocused();
		await expect(key).toHaveValue(buildValue('key'));
		await expect(key).toHaveAttribute('type', 'password');
		await expect(setup.button('Show Access key')).toHaveAttribute('aria-pressed', 'false');
		expect(await key.evaluate((input: HTMLInputElement) => input.selectionStart === input.value.length)).toBe(true);
		await setup.button('Show Access key').press('Enter');
		await connect(setup, { 'Site': 'site', 'Pass phrase': 'phrase' });
		await setup.advance(checkMs);
		await setup.button('Replace keys').press('Enter');
		await setup.nextFrame();
		await expect(key).toHaveAttribute('type', 'password');
		await expect(setup.button('Show Access key')).toHaveAttribute('aria-pressed', 'false');
	});
});

test.describe('bui-credential-setup: focus', () => {
	test('it is on Replace keys after a success and after Cancel, and on the first field after Replace keys', async ({ page }) => {
		const setup = await open(page);
		await setup.token.fill(buildValue('token'));
		await setup.secret.fill(buildValue('secret'));
		await setup.secret.press('Enter');
		await setup.advance(checkMs);
		await expect(setup.button('Replace keys')).toBeFocused();
		await page.keyboard.press('Enter');
		await setup.nextFrame();
		await expect(setup.token).toBeFocused();
		await setup.button('Cancel').press('Enter');
		await expect(setup.button('Replace keys')).toBeFocused();
		await setup.expectShown(connected);
	});

	test('it stays outside the element when it was there', async ({ page }) => {
		const setup = await open(page);
		await setup.connect();
		const outside = page.getByRole('button', { name: 'Clear the log' });
		await outside.focus();
		await setup.advance(checkMs);
		await setup.expectShown(connected);
		await expect(outside).toBeFocused();
		await setup.element.evaluate((element: BuiCredentialSetup) => element.showDisconnected());
		await setup.nextFrame();
		await expect(outside).toBeFocused();
	});

	test('it is not lost when the host takes away the button of a masked field or the setup link', async ({ page }) => {
		const setup = await open(page, { dataset: 'one' });
		const key = setup.field('Access key');
		await setup.button('Show Access key').focus();
		await setup.element.evaluate((element: BuiCredentialSetup) => element.setFields([{ name: 'key', label: 'Access key' }]));
		await expect(key).toBeFocused();
		await setup.scope.getByRole('link').focus();
		await setup.element.evaluate((element) => element.removeAttribute('setup-href'));
		await setup.nextFrame();
		await expect(key).toBeFocused();
	});

	test('it is not lost when the host changes the view or the fields', async ({ page }) => {
		const setup = await open(page);
		await setup.secret.focus();
		await setup.element.evaluate((element: BuiCredentialSetup) => element.showConnected({}));
		await expect(setup.button('Replace keys')).toBeFocused();
		await setup.element.evaluate((element: BuiCredentialSetup) => element.showDisconnected());
		await setup.nextFrame();
		await expect(setup.token).toBeFocused();
		const cases: Array<[names: string[], focused: Locator]> = [
			// The one that takes its place, which may be new.
			[['added', 'secret'], setup.field('added')],
			[['secret'], setup.field('secret')],
			[[], setup.button('Connect')],
		];
		for (const [names, focused] of cases) {
			await setup.element.evaluate((element: BuiCredentialSetup, names) => element.setFields(names.map((name) => ({ name, label: name }))), names);
			await expect(focused).toBeFocused();
			await expect(setup.inputs).toHaveCount(names.length);
		}
	});
});

test.describe('bui-credential-setup: header, labels and looks', () => {
	test('setup-href becomes a link only for an https: or http: address, with one warning for any other', async ({ page }) => {
		const setup = await open(page);
		const warnings: string[] = [];
		page.on('console', (message) => message.type() === 'warning' && warnings.push(message.text()));
		const link = setup.scope.getByRole('link');
		await expect(link).toHaveAccessibleName('Open Slack');
		await expect(link).toHaveAttribute('href', 'https://api.slack.com/apps');
		await expect(link).toHaveAttribute('target', '_blank');
		await expect(link).toHaveAttribute('rel', 'noreferrer');
		await setup.element.evaluate((element: BuiCredentialSetup) => {
			element.setAttribute('setup-href', 'javascript:alert(1)');
			element.service = 'Other';
		});
		await expect(link).toHaveCount(0);
		expect(await serializedLink(setup)).toBeNull();
		expect(warnings).toHaveLength(1);
		await setup.element.evaluate((element: BuiCredentialSetup) => {
			element.setupHref = 'http://service.example/';
		});
		await expect(link).toHaveAttribute('href', 'http://service.example/');
		await setup.element.evaluate((element) => element.removeAttribute('setup-href'));
		await expect(link).toHaveCount(0);
		expect(warnings).toHaveLength(1);
	});

	const serializedLink = (setup: CredentialSetupDriver): Promise<string | null | undefined> => setup.element.evaluate((element) => element.shadowRoot?.querySelector('a')?.getAttribute('href'));

	test('the labels have defaults without a service, take both names and revert', async ({ page }) => {
		const setup = await open(page, { dataset: 'one' });
		const { element } = setup;
		await holdAnswers(setup);
		await element.evaluate((element) => element.removeAttribute('service'));
		await expect(setup.heading).toHaveText('Connect');
		await expect(setup.scope.getByRole('link')).toHaveText('Open setup page');
		await connect(setup, { 'Access key': 'key' });
		await expect(setup.scope.getByRole('status')).toHaveText('Checking…');
		await answer(page, { status: 'rejected' });
		await expect(setup.scope.getByRole('alert')).toHaveText(generic);
		// A name is inserted once and as it is.
		await element.evaluate((element: BuiCredentialSetup) => {
			element.service = '$& {label}';
			element.setLabels({ connectTitle: 'Link {service} to {service}', showValue: '{label} on {service}', connectFailed: 'No luck with {service}.' });
		});
		await expect(setup.heading).toHaveText('Link $& {label} to $& {label}');
		await expect(setup.button('Access key on $& {label}')).toBeVisible();
		await expect(setup.scope.getByRole('alert')).toHaveText('No luck with $& {label}.');
		await element.evaluate((element: BuiCredentialSetup) => {
			element.service = 'Harborlight';
			element.setLabels({ connect: 'Go' });
		});
		await expect(setup.heading).toHaveText('Connect Harborlight');
		await expect(setup.button('Go')).toBeVisible();
		// A label that is only the service's name shows its default without one.
		await element.evaluate((element: BuiCredentialSetup) => element.setLabels({ connect: '{service}' }));
		await expect(setup.button('Harborlight')).toBeVisible();
		await element.evaluate((element) => element.removeAttribute('service'));
		await expect(setup.button('Connect')).toBeVisible();
		await element.evaluate((element: BuiCredentialSetup) => {
			element.service = 'Harborlight';
			element.setLabels({ connect: 'Go' });
		});
		await expect(setup.button('Show Access key')).toBeVisible();
	});

	test('the mark is 18px, and leaves no room when there is none', async ({ page }) => {
		const setup = await open(page);
		expect(await setup.logo.boundingBox()).toMatchObject({ width: 18, height: 18 });
		const left = async (): Promise<number> => ((await setup.heading.boundingBox())?.x ?? 0) - ((await setup.element.boundingBox())?.x ?? 0);
		expect(await left()).toBe(44);
		await setup.logo.evaluate((logo) => logo.remove());
		await expect.poll(left).toBe(16);
	});

	test('each label points at the input of its own instance', async ({ page }) => {
		const setup = await open(page, { dataset: 'three' });
		const other = page.getByRole('region', { name: 'Three fields', exact: true });
		// The first is the field's label. The other is in the folded summary.
		await setup.scope.getByText('Pass phrase', { exact: true }).first().click();
		await expect(setup.field('Pass phrase')).toBeFocused();
		await other.getByText('Pass phrase', { exact: true }).first().click();
		await expect(other.getByLabel(/^Pass phrase/)).toBeFocused();
	});

	test('in a narrow host long texts stay inside the card', async ({ page }) => {
		const setup = await open(page, { dataset: 'three', frame: 'constrained' });
		await holdAnswers(setup);
		const expectInside = async (): Promise<void> => {
			await animationsDone(page, { frames: false });
			expect(await setup.element.evaluate((element) => {
				const { left, right } = element.getBoundingClientRect();
				return [...element.shadowRoot?.querySelectorAll('h3, a, button, input, p, dd, .status') ?? []]
					.filter((node) => node.closest('[inert]') === null && node.getClientRects().length > 0)
					.filter((node) => node.getBoundingClientRect().left < left || node.getBoundingClientRect().right > right || (node.localName !== 'input' && node.scrollWidth > node.clientWidth + 1))
					.map((node) => node.className);
			})).toEqual([]);
			expect((await setup.element.boundingBox())?.width).toBe(240);
		};
		await connect(setup, { 'Site': 'site', 'Access key': 'key', 'Pass phrase': 'phrase' });
		await expectInside();
		await answer(page, { status: 'rejected', message: 'The service is down for maintenance. Try again in an hour.', fieldErrors: { site: 'x'.repeat(80) } });
		await expectInside();
		await setup.element.evaluate((element: BuiCredentialSetup) => element.showConnected({ site: '•'.repeat(80) }));
		await expectInside();
	});

	for (const theme of themes) {
		test(`an automated accessibility check passes in the ${theme} theme in every state`, async ({ page }) => {
			const setup = await open(page, { theme, dataset: 'three' });
			await holdAnswers(setup);
			const check = async (): Promise<void> => {
				await animationsDone(page, { frames: false });
				// axe needs the page's clock to run.
				await page.clock.resume();
				expect(await axeViolations(page)).toEqual([]);
			};
			await check();
			await setup.button('Connect').press('Enter');
			await check();
			await setup.paste(setup.field('Site'), buildValue('key'));
			await connect(setup, { 'Site': 'site', 'Pass phrase': 'phrase' });
			await check();
			await answer(page, { status: 'rejected', message: 'The service is down.', fieldErrors: { key: 'Unknown key.' } });
			await setup.button('Show Access key').hover();
			await check();
			await setup.button('Connect').press('Enter');
			await answer(page, { status: 'connected', hints: credentialSetupDatasets.three.hints });
			await setup.button('Replace keys').hover();
			await check();
			await page.keyboard.press('Enter');
			await setup.button('Cancel').hover();
			await check();
		});

		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await open(page, { theme });
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), surface: themeValue('--theme-bui-surface-card', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', surface: 'var(--global-bui-color-gray-209)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', surface: 'var(--global-bui-color-blue-960)' },
			};
			const controls: string[] = [];
			for (const [name, { text, surface }] of Object.entries(instances)) {
				const container = page.getByRole('region', { name, exact: true });
				// The field's label. The summary, folded away, has the same text.
				const label = container.getByText('Access key', { exact: true }).first();
				const [color, background] = await computeIn(page, [{ property: 'color', value: text }, { property: 'background-color', value: surface }]);
				await expect(label, `${name}: text`).toHaveCSS('color', color);
				expect(await label.evaluate((element) => {
					let box: Element | null = element;
					while (box && getComputedStyle(box).backgroundColor === 'rgba(0, 0, 0, 0)') {
						box = box.parentElement;
					}
					return box && getComputedStyle(box).backgroundColor;
				}), `${name}: surface`).toBe(background);
				// The styled host's own font does not reach inside.
				await expect(label).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(label).toHaveCSS('font-size', '12px');
				controls.push(await container.getByRole('button', { name: 'Surrounding control' }).evaluate((element) => {
					const style = getComputedStyle(element);
					return [style.backgroundColor, style.color, style.fontFamily, style.fontStyle].join(' | ');
				}));
			}
			expect(new Set(controls).size).toBe(1);
		});
	}
});

test('detaching leaves no timer, frame, observer or listener, and reconnecting gives one event per press', async ({ page }) => {
	await trackPending(page);
	const setup = await open(page);
	const results = await setup.element.evaluate((element: BuiCredentialSetup) => {
		// Only the fixture, so what is left is this one's.
		document.querySelectorAll('bui-credential-setup').forEach((other) => other !== element && other.remove());
		const parent = element.parentElement;
		const work = [];
		for (let round = 0; round < 2; round++) {
			element.showConnected({});
			// Asks for the frame that focuses the first field.
			element.shadowRoot?.querySelector<HTMLElement>('.replace')?.click();
			element.remove();
			work.push(window.pendingWork?.());
			parent?.append(element);
		}
		return work;
	});
	const nothing = { timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 };
	expect(results).toEqual([nothing, nothing]);
	expect((await pending(page)).listeners).toBeGreaterThan(0);
	await setup.expectShown(replacing);
	await page.getByRole('button', { name: 'Clear the log' }).click();
	await setup.button('Cancel').press('Enter');
	await setup.button('Replace keys').press('Enter');
	await setup.nextFrame();
	await setup.connectAndFinish();
	await setup.expectLog(['credentials-replace-cancelled null', 'credentials-replace-started null', `connectHandler token:${buildValue('token').length} secret:32`, 'credentials-connected null']);
});
