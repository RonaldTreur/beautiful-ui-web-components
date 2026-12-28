// What only the port has: the host contract (the attribute, the methods and
// the events), replacing data while the person writes, the menu in the top
// layer, focus, stable nodes, cleanup on detaching, theming (THEME-01) and an
// automated accessibility check. They run on the catalog page in Chromium,
// Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { AutomationSentenceLabels, BuiAutomationSentence } from '../../../packages/ui/src/components/automation-sentence/index.ts';
import { AutomationSentenceDriver } from '../../drivers/automation-sentence.ts';
import { animationsDone } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { box, installProbe, liveListeners } from '../records-table/support.ts';
import { type Option, type Rule, options, ready, rules } from './dataset.ts';
import { finished } from './expected.ts';

const themes = ['light', 'dark'] as const;
const readyShown = 'When [a freezer runs warm], [open a Linear issue] [right away].';

const open = (page: Page): Promise<AutomationSentenceDriver> => AutomationSentenceDriver.open(page, 'catalog');

async function setOptions(card: AutomationSentenceDriver, options: readonly Option[]): Promise<void> {
	await card.element.evaluate((element: BuiAutomationSentence, options) => element.setOptions(options), options);
}

async function setRules(card: AutomationSentenceDriver, rules: readonly Rule[]): Promise<void> {
	const sources = rules.map(({ after, ...rule }) => ({ ...rule, source: after.source, flags: after.flags }));
	await card.element.evaluate((element: BuiAutomationSentence, rules) => {
		element.setRules(rules.map(({ source, flags, ...rule }) => ({ ...rule, after: new RegExp(source, flags) })));
	}, sources);
}

async function setLabels(card: AutomationSentenceDriver, labels: Partial<AutomationSentenceLabels>): Promise<void> {
	await card.element.evaluate((element: BuiAutomationSentence, labels) => element.setLabels(labels), labels);
}

async function setActivation(card: AutomationSentenceDriver, activation: string): Promise<void> {
	await card.element.evaluate((element: BuiAutomationSentence, activation) => {
		element.activation = activation;
	}, activation);
}

/** The name of the row the open menu says is active. */
async function activeChoice(card: AutomationSentenceDriver): Promise<string | undefined> {
	return card.menu.evaluate((menu) => {
		const id = menu.getAttribute('aria-activedescendant');
		return id === null ? undefined : (menu.getRootNode() as ShadowRoot).getElementById(id)?.textContent.trim();
	});
}

test.describe('bui-automation-sentence on the catalog page', () => {
	for (const theme of themes) {
		test(`an automated accessibility check passes in the ${theme} theme: at rest, with the list, with a menu and turned on`, async ({ page }) => {
			const card = await AutomationSentenceDriver.open(page, 'catalog', { theme });
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
			await card.setSentence(ready);
			await card.field.focus();
			await page.keyboard.type(' every');
			await expect(card.suggestions).toHaveCount(4);
			await page.getByRole('button', { name: 'Clear the log' }).evaluate((button: HTMLButtonElement) => button.click());
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
			await card.openMenu('a freezer runs warm');
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
			await page.keyboard.press('Escape');
			await setActivation(card, 'on');
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
			// The lists on the overridden surfaces.
			for (const name of ['Container override', 'Instance override']) {
				await page.getByRole('region', { name, exact: true }).getByRole('combobox').pressSequentially(' every');
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
			}
		});
	}

	test('every control has a role, a name and a state', async ({ page }) => {
		const card = await open(page);
		await card.setSentence(ready);
		await card.field.focus();
		await page.keyboard.type(' #s');
		await expect(card.scope).toMatchAriaSnapshot(`
			- text: New automation When
			- 'button "Trigger: a freezer runs warm. Change or remove"': a freezer runs warm
			- text: ","
			- 'button "Action: open a Linear issue. Change or remove"': open a Linear issue
			- 'button "Schedule: right away. Change or remove"': right away
			- text: .
			- combobox "Automation sentence" [expanded]: "#s"
			- listbox "Suggestions":
			  - option "#shop-ops Slack · 42 people" [selected]
			  - option "#support-team Slack · 18 people"
			- paragraph: Tab to complete
			- button "Turn on"
		`);
		await card.openMenu('a freezer');
		await expect(card.menu).toMatchAriaSnapshot(`
			- menu "Change trigger":
			  - text: Trigger
			  - menuitemradio "a review lands in Google Reviews"
			  - menuitemradio "a ticket comes in on Zendesk"
			  - menuitemradio "an order ships on Stripe"
			  - menuitemradio "a freezer runs warm" [checked]
			  - menuitem "Remove"
		`);
		for (const [key, name] of [['ArrowDown', 'Remove'], ['ArrowDown', 'a review lands in Google Reviews'], ['ArrowUp', 'Remove'], ['ArrowUp', 'a freezer runs warm']]) {
			await page.keyboard.press(key);
			await expect.poll(() => activeChoice(card)).toBe(name);
		}
		await card.choice('an order ships on Stripe').hover();
		await expect.poll(() => activeChoice(card)).toBe('an order ships on Stripe');
	});

	test('the catalog page starts with the sentence its URL names, and refuses an unknown one', async ({ page }) => {
		await page.goto('/catalog/automation-sentence.html?dataset=ready');
		await expect(page.getByRole('region', { name: 'AutomationSentence fixture' }).getByRole('button', { name: 'Turn on' })).toBeEnabled();
		await page.goto('/catalog/automation-sentence.html?dataset=nope');
		await expect(page.getByRole('alert')).toContainText('nope');
	});

	test('getSentence() reports the draft too, and passed to setSentence() shows the same sentence', async ({ page }) => {
		const card = await open(page);
		expect(await card.getSentence()).toEqual({ text: '', parts: [] });
		await card.setSentence(finished.parts);
		expect(await card.getSentence()).toEqual({ text: finished.text, parts: finished.parts });
		await card.expectSentence(finished.shown);

		await card.field.focus();
		await page.keyboard.type(' Then #sh');
		const draft = await card.getSentence();
		expect(draft.text).toBe(`${finished.text} Then #sh`);
		expect(draft.parts.at(-1)).toEqual({ type: 'text', text: '. Then #sh' });
		for (const parts of [true, false]) {
			await card.element.evaluate((element: BuiAutomationSentence, parts) => {
				const sentence = element.getSentence();
				element.setSentence(parts ? sentence.parts : sentence);
			}, parts);
			expect(await card.getSentence()).toEqual(draft);
			await card.expectSentence(`${finished.shown} Then #sh`);
			await expect(card.field).toHaveValue('');
		}
		// Texts next to each other become one, and an empty one is left out.
		await card.setSentence([{ type: 'text', text: 'a' }, { type: 'text', text: '' }, { type: 'text', text: 'b' }]);
		expect((await card.getSentence()).parts).toEqual([{ type: 'text', text: 'ab' }]);
	});

	test('sentence-changed fires once for each edit with the sentence after it, and nothing for a host\'s update', async ({ page }) => {
		const card = await open(page);
		await card.setSentence([{ type: 'text', text: 'When ' }]);
		await setActivation(card, 'on');
		await setActivation(card, '');
		await card.field.focus();
		await page.keyboard.type('a f');
		await page.keyboard.press('Tab');
		await page.keyboard.press('Backspace');
		await card.openMenu('a freezer');
		await card.choice('an order ships on Stripe').click();
		// The phrase the tag has changes nothing.
		await card.openMenu('an order');
		await card.choice('an order ships on Stripe').click();
		await expect(card.field).toBeFocused();
		await card.openMenu('an order');
		await card.remove.click();
		const events = await card.events();
		expect(events.every(({ type }) => type === 'sentence-changed')).toBe(true);
		expect(events.map(({ detail }) => detail.text)).toEqual([
			'When a', 'When a ', 'When a f', 'When a freezer runs warm ', 'When a freezer runs warm', 'When an order ships on Stripe', 'When ',
		]);
		expect(events[5].detail.parts).toEqual([
			{ type: 'text', text: 'When ' },
			{ type: 'token', optionId: 'order', kind: 'trigger', label: 'an order ships on Stripe' },
		]);
	});

	test('the events bubble, cross the shadow root, come after the card shows the change and give each listener a snapshot', async ({ page }) => {
		const card = await open(page);
		await card.setSentence(ready);
		const seen = await card.element.evaluate((element: BuiAutomationSentence) => {
			const seen: unknown[] = [];
			for (const type of ['sentence-changed', 'automation-toggled'] as const) {
				document.addEventListener(type, (event) => {
					const { detail, bubbles, composed, cancelable, target } = event as CustomEvent<{ text: string; on?: boolean; parts: Array<{ text?: string }> }>;
					const checked = element.shadowRoot?.querySelector('[role="switch"]')?.getAttribute('aria-checked');
					seen.push({ type, text: detail.text, on: detail.on, bubbles, composed, cancelable, own: target === element, activation: element.activation, checked });
					detail.text = 'other';
					detail.parts[0].text = 'other';
					detail.parts.length = 1;
				});
			}
			const buttons = [...element.shadowRoot?.querySelectorAll('button') ?? []];
			buttons.find(({ textContent }) => textContent === 'Turn on')?.click();
			buttons.find((button) => button.role === 'switch' || button.getAttribute('role') === 'switch')?.click();
			return seen;
		});
		const shared = { type: 'automation-toggled', text: 'When a freezer runs warm, open a Linear issue right away.', bubbles: true, composed: true, cancelable: false, own: true };
		expect(seen).toEqual([
			{ ...shared, on: true, activation: 'on', checked: 'true' },
			{ ...shared, on: false, activation: 'off', checked: 'false' },
		]);
		await card.expectSentence(readyShown);
		expect((await card.getSentence()).text).toBe(shared.text);
	});

	test('activation shows the switch or "Turn on", and focus on the one that goes moves to the other', async ({ page }) => {
		const card = await open(page);
		await setActivation(card, 'on');
		await expect(card.switch).toBeChecked();
		await expect(card.turnOn).toBeHidden();
		await card.switch.focus();
		await setActivation(card, 'off');
		await expect(card.switch).not.toBeChecked();
		await expect(card.switch).toBeFocused();
		// "Turn on" is disabled, so it cannot take focus.
		await setActivation(card, 'sideways');
		await expect(card.turnOn).toBeDisabled();
		await expect(card.field).toBeFocused();

		await card.setSentence(ready);
		await card.turnOn.focus();
		await setActivation(card, 'on');
		await expect(card.switch).toBeFocused();
		await card.element.evaluate((element) => element.removeAttribute('activation'));
		await expect(card.turnOn).toBeFocused();
		await card.setSentence([]);
		await expect(card.turnOn).toBeDisabled();
		await expect(card.field).toBeFocused();
		expect(await card.events()).toEqual([]);

		// By pointer, which does not focus a button in every engine.
		await card.setSentence(ready);
		await card.turnOn.click();
		await expect(card.switch).toBeFocused();
		await expect(card.element).toHaveAttribute('activation', 'on');
		await page.keyboard.press('Space');
		await expect(card.element).toHaveAttribute('activation', 'off');
	});

	test('every method refuses what it does not take with a TypeError and keeps its state', async ({ page }) => {
		const card = await open(page);
		await card.setSentence(ready);
		await card.field.focus();
		await page.keyboard.type(' #sh');
		const accepted = await card.element.evaluate((element: BuiAutomationSentence) => {
			const option = { id: 'a', kind: 'trigger', label: 'A' };
			const rule = { kind: 'trigger', after: /x$/ };
			const inputs: Array<['setOptions' | 'setRules' | 'setSentence' | 'setLabels', unknown[]]> = [
				['setOptions', [
					undefined, null, {}, 'a', [null], ['a'], [[]], new Array(1),
					...[{ id: '' }, { id: 1 }, { kind: 'person' }, { kind: undefined }, { label: '' }, { label: ' \u200b' }, { label: 1 }, { hint: 1 }].map((wrong) => [{ ...option, ...wrong }]),
					[option, { ...option, label: 'B' }],
				]],
				['setRules', [
					undefined, null, {}, [null],
					...[{ kind: 'person' }, { after: 'x$' }, { after: undefined }, { after: /x/g }, { after: /x/y }, { min: 0 }, { min: 1.5 }, { min: NaN }, { min: '3' }].map((wrong) => [{ ...rule, ...wrong }]),
				]],
				['setSentence', [
					undefined, null, 'a', {}, { parts: [] }, { text: 1, parts: [] }, { text: '', parts: 'a' }, [null], ['a'], [{ type: 'text' }], [{ type: 'text', text: 1 }], [{ type: 'word', text: 'a' }],
					[{ type: 'token' }], [{ type: 'token', optionId: 'nope' }], [{ type: 'text', text: 'a' }, { type: 'token', optionId: 'nope' }],
				]],
				['setLabels', [undefined, null, [], 'a', { nope: 'A' }, { title: ' ' }, { title: 1 }, { title: 'A', token: '' }]],
			];
			return inputs.flatMap(([method, list]) => list.flatMap((input, index) => {
				try {
					(element[method] as (input: unknown) => void)(input);
					return [`${method} ${index}`];
				} catch (error) {
					return error instanceof TypeError ? [] : [`${method} ${index}: ${String(error)}`];
				}
			}));
		});
		expect(accepted).toEqual([]);
		await card.expectSentence(`${readyShown} #sh`);
		await card.expectGhost('op-ops');
		await expect(card.scope.getByText('New automation')).toBeVisible();
		await card.openMenu('open a Linear');
		await expect(card.menu.getByRole('menuitemradio')).toHaveCount(4);
	});

	test('the methods work before the element connects, it keeps copies, and shows text as text', async ({ page }) => {
		await open(page);
		await page.getByRole('main').evaluate((main) => {
			const element = document.createElement('bui-automation-sentence');
			const options = [{ id: 'x', kind: 'trigger' as const, label: '<b>it</b> $& rains' }];
			const rules = [{ kind: 'trigger' as const, after: /^$/ }];
			const parts = [{ type: 'text' as const, text: 'If  ' }, { type: 'token' as const, optionId: 'x' }];
			element.setOptions(options);
			element.setRules(rules);
			element.setLabels({ field: 'Early', token: '{label} · {kind} · {kind}', trigger: '$1 Cause {label}' });
			element.setSentence(parts);
			options[0].label = 'Changed';
			rules.length = 0;
			parts[0].text = 'Changed';
			main.append(element);
		});
		await expect(page.getByRole('button', { name: '<b>it</b> $& rains · $1 Cause {label} · $1 Cause {label}', exact: true })).toBeVisible();
		const element = page.locator('bui-automation-sentence').last();
		expect(await element.evaluate((element: BuiAutomationSentence) => element.getSentence().text)).toBe('If  <b>it</b> $& rains');
		await element.evaluate((element: BuiAutomationSentence) => element.setSentence([]));
		await page.getByRole('combobox', { name: 'Early' }).pressSequentially('<');
		await page.keyboard.press('Tab');
		expect(await element.evaluate((element: BuiAutomationSentence) => element.getSentence().text)).toBe('<b>it</b> $& rains ');
	});

	test('the draft, the caret and focus survive the setters, and the completion is worked out again', async ({ page }) => {
		const card = await open(page);
		await card.setSentence([{ type: 'text', text: 'When ' }]);
		await card.field.focus();
		await page.keyboard.type('a');
		await page.keyboard.press('ArrowDown');
		await expect(card.activeSuggestion).toContainText('a ticket');
		await mark(card.activeSuggestion, 'ticket');

		// The active phrase stays active and keeps its node, wherever it moves.
		const [review, ticket, order, ...others] = options;
		await setOptions(card, [order, ticket, { id: 'new', kind: 'trigger', label: 'a new one' }, ...others.slice(1)]);
		await expect(card.suggestions).toHaveCount(3);
		await expect(card.activeSuggestion).toHaveAttribute('data-test-mark', 'ticket');
		await setLabels(card, { completeHint: 'Tab takes it' });
		await expect(card.scope.getByText('Tab takes it')).toBeVisible();
		await setActivation(card, 'off');
		await expect(card.scope.getByText('Tab takes it')).toHaveCount(0);
		await card.expectGhost(' ticket comes in on Zendesk');
		await card.expectDraft('a', 1);

		await setOptions(card, [review]);
		await card.expectGhost(' review lands in Google Reviews');
		await expect(card.list).toHaveCount(0);
		await setRules(card, []);
		await card.expectGhost('');
		await setRules(card, rules);
		await card.expectGhost(' review lands in Google Reviews');

		await page.keyboard.type('bcdef');
		await card.move('ArrowLeft', 2);
		await setOptions(card, options);
		await setRules(card, rules);
		await setLabels(card, {});
		await setActivation(card, 'on');
		await card.expectDraft('abcdef', 4);
		await card.expectSentence('When abcdef');
	});

	test('an open menu survives the setters; a tag takes its option\'s new label, and stays without it', async ({ page }) => {
		const card = await open(page);
		await card.setSentence(ready);
		await card.openMenu('a freezer');
		await page.keyboard.press('ArrowUp');
		await expect.poll(() => activeChoice(card)).toBe('an order ships on Stripe');
		await mark(card.choice('an order ships on Stripe'), 'order');
		await mark(card.tag('a freezer'), 'freezer');
		const relabelled = options.map((option) => option.id === 'freezer' ? { ...option, label: 'the freezer warms' } : option).reverse();
		await setOptions(card, relabelled);
		await setLabels(card, { trigger: 'Start' });
		await setRules(card, []);
		await setActivation(card, 'on');
		await expect(card.scope.getByRole('menu', { name: 'Change start' })).toBeFocused();
		const menu = card.scope.getByRole('menu');
		await expect(menu.getByRole('menuitemradio')).toHaveText(['the freezer warms', 'an order ships on Stripe', 'a ticket comes in on Zendesk', 'a review lands in Google Reviews']);
		await expect(menu.getByRole('menuitemradio', { name: 'an order ships on Stripe' })).toHaveAttribute('data-test-mark', 'order');
		await expect(menu).toHaveAttribute('aria-activedescendant', await menu.getByRole('menuitemradio', { name: 'an order' }).getAttribute('id') ?? '');
		await card.expectSentence('When [the freezer warms], [open a Linear issue] [right away].');
		await expect(card.scope.getByRole('button', { name: 'Start: the freezer warms. Change or remove' })).toHaveAttribute('data-test-mark', 'freezer');

		// Without its option the tag stays, and its menu offers the others.
		await setOptions(card, options.filter(({ id }) => id !== 'freezer' && id !== 'order'));
		await card.expectSentence('When [the freezer warms], [open a Linear issue] [right away].');
		await expect(menu.getByRole('menuitemradio')).toHaveCount(2);
		await expect(menu.getByRole('menuitemradio', { checked: true })).toHaveCount(0);
		await setOptions(card, []);
		await expect(menu.getByRole('menuitemradio')).toHaveCount(0);
		await expect(menu).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Enter');
		await card.expectSentence('When , [open a Linear issue] [right away].');
		expect(await card.events()).toHaveLength(1);
	});

	test('setSentence() empties the field and closes the menu, and focus on a tag or in the menu goes to the field', async ({ page }) => {
		const card = await open(page);
		await card.field.focus();
		await page.keyboard.type('some words');
		await card.setSentence(ready);
		await card.expectDraft('', 0);
		await card.expectSentence(readyShown);
		await mark(card.tag('a freezer'), 'old');
		await card.openMenu('a freezer');
		await card.setSentence(ready);
		await expect(card.menu).toHaveCount(0);
		await expect(card.field).toBeFocused();
		await expect(card.tag('a freezer')).not.toHaveAttribute('data-test-mark');
		await card.tag('right away').focus();
		await card.setSentence([]);
		await expect(card.field).toBeFocused();
		// Focus elsewhere stays there.
		await page.getByRole('button', { name: 'Clear the log' }).focus();
		await card.setSentence(ready);
		await expect(page.getByRole('button', { name: 'Clear the log' })).toBeFocused();
	});

	test('tags, rows and the field keep their nodes through edits, and focus stays', async ({ page }) => {
		const card = await open(page);
		await card.setSentence(ready);
		const kept: Array<[Locator, string]> = [[card.tag('a freezer'), 'trigger'], [card.tag('right away'), 'schedule'], [card.field, 'field']];
		for (const [locator, name] of kept) {
			await mark(locator, name);
		}
		await mark(card.tag('open a Linear'), 'action');
		await card.field.focus();
		await page.keyboard.type(' every');
		await mark(card.suggestion('every Monday'), 'row');
		await page.keyboard.type(' m');
		await expect(card.suggestions).toHaveCount(0);
		await card.expectGhost('onday at 9 am');
		await page.keyboard.press('Tab');
		await card.openMenu('open a Linear');
		await card.choice('draft a reply').click();
		await expect(card.tag('draft a reply')).toHaveAttribute('data-test-mark', 'action');
		// The first tag goes, and the nodes after it stay.
		await card.openMenu('a freezer');
		await card.remove.click();
		await expect(card.tag('draft a reply')).toHaveAttribute('data-test-mark', 'action');
		for (const [locator, name] of kept.slice(1)) {
			await expect(locator).toHaveAttribute('data-test-mark', name);
		}
		await expect(card.field).toBeFocused();
	});

	test('Backspace at the start of the field takes an emoji whole', async ({ page }) => {
		const card = await open(page);
		for (const emoji of ['😀', '👩‍👩‍👧']) {
			await card.setSentence([{ type: 'text', text: `Hi a${emoji}` }]);
			await card.field.focus();
			await page.keyboard.press('Backspace');
			await card.expectDraft('a', 1);
			expect((await card.events()).at(-1)?.detail).toEqual({ text: 'Hi a', parts: [{ type: 'text', text: 'Hi a' }] });
		}
	});

	test('what an input method composes stays in the field until it is done', async ({ page }) => {
		const card = await open(page);
		await card.field.focus();
		const compose = (value: string, isComposing: boolean): Promise<void> => card.field.evaluate((field: HTMLInputElement, { value, isComposing }) => {
			field.value = value;
			field.dispatchEvent(new InputEvent('input', { isComposing, bubbles: true, composed: true }));
		}, { value, isComposing });
		await compose('ni hao', true);
		await card.expectDraft('ni hao', 6);
		expect((await card.getSentence()).text).toBe('ni hao');
		await compose('ni hao ', false);
		await card.expectDraft('', 0);
		await card.expectSentence('ni hao ');
	});

	test('a press on a tag closes its menu with focus on the tag, a held Enter counts once, and Escape is used up only when it closes something', async ({ page }) => {
		const card = await open(page);
		await page.evaluate(() => {
			document.addEventListener('keydown', (event) => {
				if (event.key === 'Escape') {
					document.title = `Escape ${event.defaultPrevented}`;
				}
			});
		});
		await card.writeReady();
		await card.openMenu('a freezer');
		await card.tag('a freezer').click();
		await expect(card.menu).toHaveCount(0);
		await expect(card.tag('a freezer')).toBeFocused();

		await card.field.focus();
		await page.keyboard.type('every');
		await page.keyboard.press('Escape');
		await expect(page).toHaveTitle('Escape true');
		await page.keyboard.press('Escape');
		await expect(page).toHaveTitle('Escape false');

		await page.keyboard.type(' ');
		await page.keyboard.down('Enter');
		await page.keyboard.down('Enter');
		await page.keyboard.up('Enter');
		await card.expectSentence('When [a freezer runs warm], [open a Linear issue] [every weekday at 9 am] ');
		await expect(card.turnOn).toBeVisible();
		await card.turnOn.focus();
		await page.keyboard.down('Enter');
		await page.keyboard.down('Enter');
		await page.keyboard.up('Enter');
		await expect(card.switch).toBeChecked();
		expect((await card.events()).filter(({ type }) => type === 'automation-toggled')).toHaveLength(1);
	});

	test('in a scrolling box inside a transformed one, the menu is in the top layer: by its tag, unclipped, and it follows the tag', async ({ page }) => {
		const card = await open(page);
		await card.setSentence(ready);
		await card.element.evaluate((element) => {
			const outer = document.createElement('div');
			outer.style.cssText = 'transform: translate(10px, 5px); overflow: hidden; height: 110px';
			const inner = document.createElement('div');
			inner.style.cssText = 'height: 110px; overflow: auto';
			inner.dataset.testid = 'scroller';
			const space = document.createElement('div');
			space.style.height = '300px';
			element.replaceWith(outer);
			outer.append(inner);
			inner.append(element, space);
		});
		const scroller = page.getByTestId('scroller');
		await animationsDone(page);
		await scroller.evaluate((element) => element.scrollIntoView({ block: 'center' }));
		await card.openMenu('a freezer');
		await animationsDone(page);
		const placed = async (): Promise<void> => {
			await expect.poll(async () => {
				const [menu, tag] = [await box(card.menu), await box(card.tag('a freezer'))];
				return [Math.abs(menu.x - tag.x) <= 0.51, Math.abs(menu.y - tag.y - tag.height - 6) <= 0.1, menu.width];
			}).toEqual([true, true, 232]);
		};
		await placed();
		const [menu, clip] = [await box(card.menu), await box(scroller)];
		expect(menu.y + menu.height).toBeGreaterThan(clip.y + clip.height);
		await scroller.evaluate((element) => element.scrollBy(0, 12));
		await placed();
		await page.evaluate(() => window.scrollBy(0, -30));
		await placed();
		// The last row lies outside the box and takes a press.
		await card.remove.click();
		await card.expectSentence('When , [open a Linear issue] [right away].');
	});

	test.describe('at 375px', () => {
		test.use({ viewport: { width: 375, height: 460 } });

		test('the menu stays inside the viewport, and goes above its tag when there is no room below', async ({ page }) => {
			const card = await open(page);
			await card.setSentence(ready);
			await animationsDone(page);
			await card.tag('right away').evaluate((tag) => window.scrollBy(0, tag.getBoundingClientRect().top - 320));
			await card.openMenu('right away');
			await animationsDone(page);
			const [menu, tag] = [await box(card.menu), await box(card.tag('right away'))];
			expect(menu.x).toBeGreaterThanOrEqual(8);
			expect(menu.x + menu.width).toBeLessThanOrEqual(375 - 8);
			expect(menu.y).toBeGreaterThanOrEqual(8);
			expect(Math.abs(menu.y + menu.height + 6 - tag.y)).toBeLessThanOrEqual(1);
		});
	});

	test('a font that loads late gives the field its new width, and the faint text follows', async ({ page }) => {
		let release = (): void => undefined;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		await page.route(/\.woff2$/, async (route) => {
			await held;
			await route.continue();
		});
		await page.goto('/catalog/automation-sentence.html', { waitUntil: 'commit' });
		await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		const field = page.getByRole('region', { name: 'AutomationSentence fixture' }).getByRole('combobox');
		await field.focus();
		await page.keyboard.type('every');
		/** How far the text and the field's box differ. */
		const slack = (): Promise<number> => field.evaluate((field: HTMLInputElement) => {
			const text = document.createElement('span');
			text.textContent = field.value;
			text.style.cssText = 'position: absolute; visibility: hidden; white-space: pre';
			field.parentElement?.parentElement?.append(text);
			const { width } = text.getBoundingClientRect();
			text.remove();
			return Math.abs(field.getBoundingClientRect().width - width - 1);
		});
		const before = (await box(field)).width;
		expect(await slack()).toBeLessThan(0.1);
		release();
		await page.evaluate(() => document.fonts.ready.then(() => undefined));
		await expect.poll(async () => (await box(field)).width).not.toBe(before);
		expect(await slack()).toBeLessThan(0.1);
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await AutomationSentenceDriver.open(page, 'catalog', { theme });
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), title: themeValue('--theme-bui-text-muted', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', title: 'var(--global-bui-color-gray-731)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', title: 'var(--global-bui-color-gray-506)' },
			};
			const controls: string[] = [];
			for (const [name, { text, title }] of Object.entries(instances)) {
				const container = page.getByRole('region', { name, exact: true });
				const [color, muted, background] = await computeIn(page, [
					{ property: 'color', value: text }, { property: 'color', value: title }, { property: 'background-color', value: text },
				]);
				const tag = container.getByRole('button', { name: /^Trigger: / });
				await expect(tag, `${name}: text`).toHaveCSS('color', color);
				await expect(container.getByText('New automation'), `${name}: title`).toHaveCSS('color', muted);
				await expect(container.getByRole('button', { name: 'Turn on' }), `${name}: button`).toHaveCSS('background-color', background);
				// The styled host's own font does not reach inside.
				await expect(tag).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(tag).toHaveCSS('font-size', '13.5px');
				controls.push(await container.getByRole('button', { name: 'Surrounding control' }).evaluate((element) => {
					const style = getComputedStyle(element);
					return [style.backgroundColor, style.color, style.fontFamily, style.fontStyle].join(' | ');
				}));
			}
			expect(new Set(controls).size).toBe(1);
		});
	}

	test('detaching with the menu open leaves no timer, frame, observer or listener, and reconnecting gives one event per action', async ({ page }) => {
		await trackPending(page);
		await installProbe(page);
		const card = await open(page);
		await animationsDone(page);
		const documentListeners = await liveListeners(page);
		const before = await pending(page);
		await card.writeReady();
		await page.keyboard.type('every');
		await card.openMenu('a freezer');
		expect(await liveListeners(page)).not.toEqual(documentListeners);
		await page.evaluate(() => {
			const element = document.querySelector('bui-automation-sentence[data-example="fixture"]');
			const home = element?.parentElement;
			element?.remove();
			Object.assign(window, { putBack: () => element && home?.append(element) });
		});
		const after = await pending(page);
		expect({ ...after, listeners: 0 }).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });
		expect(before.listeners - after.listeners).toBe(17);
		expect(await liveListeners(page)).toEqual(documentListeners);

		await page.evaluate(() => (window as unknown as { putBack: () => void }).putBack());
		expect((await pending(page)).listeners).toBe(before.listeners);
		await card.expectSentence('When [a freezer runs warm], [open a Linear issue] every');
		await expect(card.menu).toHaveCount(0);
		await expect(card.list).toHaveCount(0);
		await page.getByRole('button', { name: 'Clear the log' }).click();
		await card.field.focus();
		await card.field.evaluate((field: HTMLInputElement) => field.setSelectionRange(5, 5));
		await page.keyboard.press('Tab');
		await card.openMenu('open a Linear');
		await card.choice('draft a reply').click();
		await card.turnOn.click();
		await card.switch.click();
		expect((await card.events()).map(({ type }) => type)).toEqual(['sentence-changed', 'sentence-changed', 'automation-toggled', 'automation-toggled']);
	});
});
