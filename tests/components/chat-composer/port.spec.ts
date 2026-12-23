// What only the port has: the host contract (the attributes, the methods and
// the events), its accessible names, its focus rules, stable nodes, cleanup on
// detaching, theming (THEME-01) and an automated accessibility check. They run
// on the catalog page in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiChatComposer, ChatReply } from '../../../packages/ui/src/components/chat-composer/index.ts';
import { ChatComposerDriver, replyIn } from '../../drivers/chat-composer.ts';
import { animationsDone } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { chat01, chat02, chat11, headerAction, promptSent, resolvingLook, settledLook, tabSelected } from './expected.ts';

const themes = ['light', 'dark'] as const;

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

/** What a listener the page adds sees of each event, read back later. */
interface Seen {
	type: string;
	detail: unknown;
	bubbles: boolean;
	composed: boolean;
	cancelable: boolean;
	/** What the element showed inside the listener: its attributes, its draft and its pressed tabs. */
	shown: { prompt: string | null; activeTab: string | null; draft: string; pressed: string[]; sendDisabled: boolean };
}

/** Records every event of the element that reaches the document, with what the element showed at that moment. */
async function watchEvents(page: Page): Promise<() => Promise<Seen[]>> {
	await page.evaluate(() => {
		const seen: unknown[] = [];
		(window as unknown as { seen: unknown[] }).seen = seen;
		for (const type of ['prompt-sent', 'tab-selected', 'header-action'] as const) {
			document.addEventListener(type, (event) => {
				const element = event.composedPath().find((target) => target instanceof HTMLElement && target.localName === 'bui-chat-composer') as HTMLElement;
				const detail: unknown = event instanceof CustomEvent ? event.detail : undefined;
				const root = element.shadowRoot;
				seen.push({
					type: event.type,
					detail: structuredClone(detail),
					bubbles: event.bubbles,
					composed: event.composed,
					cancelable: event.cancelable,
					shown: {
						prompt: element.getAttribute('prompt'),
						activeTab: element.getAttribute('active-tab'),
						draft: root?.querySelector('input')?.value ?? '',
						pressed: [...root?.querySelectorAll('button[aria-pressed="true"]') ?? []].map((tab) => tab.textContent ?? ''),
						sendDisabled: [...root?.querySelectorAll('button') ?? []].some((button) => button.disabled),
					},
				});
				// A listener that writes to the detail changes nothing in the element.
				if (typeof detail === 'object' && detail !== null) {
					Object.assign(detail, { text: 'changed', index: 99, action: 'changed' });
				}
			});
		}
	});
	return () => page.evaluate(() => (window as unknown as { seen: Seen[] }).seen);
}

type Setter = 'setSuggestions' | 'setReplies' | 'setLabels';

/** The name of the error a setter throws for `argument`, or null. */
async function thrown(element: Locator, setter: Setter, argument: unknown): Promise<string | null> {
	return element.evaluate((host: BuiChatComposer, { setter, argument }) => {
		try {
			(host[setter] as (value: unknown) => void)(argument);
			return null;
		} catch (error) {
			return error instanceof Error ? error.name : String(error);
		}
	}, { setter, argument });
}

test.describe('bui-chat-composer on the catalog page', () => {
	for (const theme of themes) {
		test(`an automated accessibility check passes in the ${theme} theme, at rest and with a draft and a tab under the pointer`, async ({ page }) => {
			// The page's clock is real here: axe waits on timers of its own.
			const chat = await ChatComposerDriver.open(page, 'catalog', { theme });
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);

			await chat.type('Which flavor sold best?');
			await expect(chat.sendButton).toBeEnabled();
			await chat.tab('Suppliers').hover();
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
		});
	}

	test('the check passes with a conversation that scrolls, which the keyboard can reach and scroll', async ({ page }) => {
		const chat = await ChatComposerDriver.open(page, 'catalog', { dataset: 'long', frame: 'constrained' });
		await animationsDone(page);
		const scroll = await chat.conversationScroll();
		expect(scroll.content).toBeGreaterThan(scroll.height);
		expect(await axeViolations(page)).toEqual([]);

		const conversation = chat.scope.getByRole('group', { name: 'Conversation', exact: true });
		await chat.headerButton(2).focus();
		await page.keyboard.press('Tab');
		await expect(conversation).toBeFocused();
		await page.keyboard.press('End');
		await expect.poll(async () => (await chat.conversationScroll()).top).toBeGreaterThan(0);
		await page.keyboard.press('Tab');
		expect(await chat.focusPlace()).toBe('field');
	});

	test('every control has an accessible name, and Tab goes through them in order', async ({ page }) => {
		const chat = await ChatComposerDriver.openPaused(page, 'catalog');
		for (const control of await page.getByRole('main').getByRole('button').all()) {
			await expect(control).toHaveAccessibleName(/\S/);
		}
		for (const field of await page.getByRole('main').getByRole('textbox').all()) {
			await expect(field).toHaveAccessibleName(/\S/);
		}
		await chat.type('x');
		await chat.tab('Flavors').focus();
		for (const place of ['button Suppliers', 'button New chat', 'button History', 'button More actions']) {
			await page.keyboard.press('Tab');
			expect(await chat.focusPlace()).toBe(place);
		}
		await page.keyboard.press('Tab');
		await expect(chat.scope.getByRole('group', { name: 'Conversation', exact: true })).toBeFocused();
		for (const place of ['field', 'button Send']) {
			await page.keyboard.press('Tab');
			expect(await chat.focusPlace()).toBe(place);
		}
	});

	test('setLabels() names every part, starts from the defaults each time and refuses what it does not know', async ({ page }) => {
		await ChatComposerDriver.openPaused(page, 'catalog');
		const custom = region(page, 'Custom labels');
		const element = custom.locator('bui-chat-composer');
		const field = custom.getByRole('textbox', { name: 'Question', exact: true });
		await expect(field).toHaveAttribute('placeholder', 'Ask about a flavor');
		for (const name of ['Start over', 'Earlier questions', 'Options', 'Ask']) {
			await expect(custom.getByRole('button', { name, exact: true })).toBeVisible();
		}
		await expect(custom.getByRole('group', { name: 'Question and answers', exact: true })).toBeVisible();
		await expect(custom.getByText('took 4s', { exact: true })).toBeVisible();
		await expect(custom.getByText('took 2s', { exact: true })).toBeVisible();

		// Refused input keeps the labels it had.
		expect(await thrown(element, 'setLabels', { title: 'Chat' })).toBe('TypeError');
		expect(await thrown(element, 'setLabels', { send: ' ' })).toBe('TypeError');
		expect(await thrown(element, 'setLabels', { send: 4 })).toBe('TypeError');
		expect(await thrown(element, 'setLabels', null)).toBe('TypeError');
		await expect(custom.getByRole('button', { name: 'Ask', exact: true })).toBeVisible();

		// A pattern without the placeholder shows as it is.
		await mark(field, 'field');
		await element.evaluate((host: BuiChatComposer) => host.setLabels({ replyTime: 'done' }));
		await expect(custom.getByText('done', { exact: true })).toHaveCount(2);
		// The labels left out are the defaults again, in the nodes that were there.
		const defaults = custom.getByRole('textbox', { name: 'Chat prompt', exact: true });
		await expect(defaults).toHaveAttribute('placeholder', 'Write a prompt');
		await expect(defaults).toHaveAttribute('data-test-mark', 'field');
		for (const name of ['New chat', 'History', 'More actions', 'Send']) {
			await expect(custom.getByRole('button', { name, exact: true })).toBeVisible();
		}
	});

	test('without data the element shows its controls with the default labels, and a sent prompt in the bubble', async ({ page }) => {
		await ChatComposerDriver.openPaused(page, 'catalog');
		const empty = region(page, 'Without data');
		const field = empty.getByRole('textbox', { name: 'Chat prompt', exact: true });
		await expect(field).toHaveAttribute('placeholder', 'Write a prompt');
		await expect(empty.getByRole('button')).toHaveCount(4);
		await expect(empty.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
		await expect(empty.locator('bui-chat-composer')).not.toHaveAttribute('prompt');

		await field.fill('  First prompt ');
		await field.press('Enter');
		await expect(empty.locator('bui-chat-composer')).toHaveAttribute('prompt', 'First prompt');
		const bubble = empty.getByText('First prompt', { exact: true });
		await expect(bubble).toBeVisible();
		await expect(bubble).toHaveCSS('opacity', '1');
	});

	test('a reply whose label shows nothing takes the fallback name, and its other texts stay as given', async ({ page }) => {
		await ChatComposerDriver.openPaused(page, 'catalog');
		const blank = region(page, 'A reply without texts');
		await expect(blank.getByText('Untitled reply', { exact: true })).toBeVisible();
		await expect(blank.getByText(chat02.second, { exact: true })).toBeVisible();
	});

	test('the element shows every reply it is given, the resolving one in upstream\'s resolving state', async ({ page }) => {
		await ChatComposerDriver.openPaused(page, 'catalog');
		const example = region(page, 'Four replies, the last resolving');
		const bodies = [
			chat02.first,
			chat02.second,
			'Next summer needs 8% more mint chip on weekends.',
			'Checking the dairy order against that forecast.',
		];
		const looks = [];
		for (const body of bodies) {
			const reply = replyIn(example, body);
			await expect(reply).toBeAttached();
			looks.push(await reply.evaluate(async (node) => {
				await Promise.all(node.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
				const { opacity, filter } = getComputedStyle(node);
				return { opacity, filter };
			}));
		}
		expect(looks).toEqual([settledLook, settledLook, settledLook, resolvingLook]);
	});

	test('the setters refuse input of the wrong shape with a TypeError and keep what they had', async ({ page }) => {
		const chat = await ChatComposerDriver.openPaused(page, 'catalog');
		const reply = chat11.replies[0];
		const badSuggestions: unknown[] = ['Flavors', null, [4], [''], [' \n'], ['Flavors', 'Flavors'], [undefined]];
		for (const value of badSuggestions) {
			expect(await thrown(chat.element, 'setSuggestions', value), JSON.stringify(value)).toBe('TypeError');
		}
		const badReplies: unknown[] = [
			null,
			reply,
			[null],
			['text'],
			[{ ...reply, body: undefined }],
			[{ ...reply, label: 4 }],
			[{ ...reply, resolving: 'yes' }],
		];
		for (const value of badReplies) {
			expect(await thrown(chat.element, 'setReplies', value), JSON.stringify(value)).toBe('TypeError');
		}
		await chat.expectTabs(chat01.tabs);
		await chat.expectConversation(chat01.texts);
		await chat.expectEvents([]);
	});

	test('the element keeps copies: changing a list after supplying it changes nothing', async ({ page }) => {
		const chat = await ChatComposerDriver.openPaused(page, 'catalog');
		await chat.element.evaluate((host: BuiChatComposer, [one, two]) => {
			const suggestions = ['Orders', 'Stock'];
			const replies: ChatReply[] = [{ ...one }];
			const labels = { placeholder: 'Ask about an order' };
			host.setSuggestions(suggestions);
			host.setReplies(replies);
			host.setLabels(labels);
			suggestions.push('Later');
			suggestions[0] = 'Changed';
			replies[0].body = 'Changed';
			replies.push({ ...two });
			labels.placeholder = 'Changed';
			// A later update draws from the element's copies, not from the lists it was given.
			host.setAttribute('prompt', 'Where is the order?');
			host.setAttribute('active-tab', 'Stock');
		}, chat11.replies);
		await chat.expectTabs([['Orders', 'false'], ['Stock', 'true']]);
		await chat.expectConversation(['Where is the order?', ...chat11.one]);
		await expect(chat.field).toHaveAttribute('placeholder', 'Ask about an order');
	});

	test('texts are shown as text, never as markup', async ({ page }) => {
		const chat = await ChatComposerDriver.openPaused(page, 'catalog');
		const markup = '<img src="x" alt="drawn"><b>bold</b>';
		await chat.element.evaluate((host: BuiChatComposer, text) => {
			host.setSuggestions([text]);
			host.setReplies([{ label: text, sub: text, time: text, body: text }]);
			host.setLabels({ replyTime: `${text} {time}` });
			host.prompt = text;
		}, markup);
		await expect(chat.tab(markup)).toBeVisible();
		await chat.expectConversation([markup, markup, markup, `${markup} ${markup}`, markup]);
		await expect(chat.scope.getByRole('img')).toHaveCount(0);
	});

	test('data and attributes given before the element connects show when it does', async ({ page }) => {
		await ChatComposerDriver.openPaused(page, 'catalog');
		const created = region(page, 'Without data');
		await created.evaluate((section, replies) => {
			const element = document.createElement('bui-chat-composer');
			element.setSuggestions(['Orders', 'Stock', 'Staff']);
			element.setReplies(replies);
			element.setLabels({ send: 'Ask' });
			element.activeTab = 'Stock';
			element.prompt = 'How many tubs are left?';
			section.querySelector('bui-chat-composer')?.replaceWith(element);
		}, chat11.replies.slice(0, 2));
		await expect(created.getByRole('button', { name: 'Stock', exact: true })).toHaveAttribute('aria-pressed', 'true');
		await expect(created.getByRole('button', { name: 'Orders', exact: true })).toHaveAttribute('aria-pressed', 'false');
		await expect(created.getByRole('button', { name: 'Ask', exact: true })).toBeDisabled();
		for (const text of ['How many tubs are left?', chat11.replies[0].body, chat11.replies[1].body, 'for 3s']) {
			await expect(created.getByText(text, { exact: true })).toBeVisible();
		}
	});

	test('each event fires once per action, after the element shows the change, and its detail is a snapshot', async ({ page }) => {
		const chat = await ChatComposerDriver.openPaused(page, 'catalog');
		const seen = await watchEvents(page);

		await chat.tab('Suppliers').click();
		await chat.headerButton(0).click();
		await chat.type('  Which flavor sold best? ');
		await chat.sendWithEnter();
		await chat.type('And worst?');
		await chat.sendWithButton();

		const common = { bubbles: true, composed: true, cancelable: false };
		const shown = { activeTab: 'Suppliers', pressed: ['Suppliers'], draft: '', sendDisabled: true };
		expect(await seen()).toEqual([
			{ type: 'tab-selected', detail: { text: 'Suppliers', index: 1 }, ...common, shown: { ...shown, prompt: 'Compare mint chip to last summer' } },
			{ type: 'header-action', detail: { action: 'new' }, ...common, shown: { ...shown, prompt: 'Compare mint chip to last summer' } },
			{ type: 'prompt-sent', detail: { text: 'Which flavor sold best?' }, ...common, shown: { ...shown, prompt: 'Which flavor sold best?' } },
			{ type: 'prompt-sent', detail: { text: 'And worst?' }, ...common, shown: { ...shown, prompt: 'And worst?' } },
		]);
		// The catalog's own listener ran after one that wrote to the detail, and logged what the element sent.
		await chat.expectEvents([tabSelected('Suppliers', 1), headerAction('new'), promptSent('Which flavor sold best?'), promptSent('And worst?')]);
		await chat.expectTabs([['Flavors', 'false'], ['Suppliers', 'true']]);
	});

	test('the host sets the selected tab and the prompt through attributes, and neither fires an event', async ({ page }) => {
		const chat = await ChatComposerDriver.openPaused(page, 'catalog');
		await expect(chat.element).not.toHaveAttribute('active-tab');
		await mark(chat.tab('Suppliers'), 'suppliers');

		await chat.element.evaluate((host: BuiChatComposer) => { host.activeTab = 'Suppliers'; });
		await expect(chat.element).toHaveAttribute('active-tab', 'Suppliers');
		await chat.expectTabs([['Flavors', 'false'], ['Suppliers', 'true']]);
		await expect(chat.tab('Suppliers')).toHaveAttribute('data-test-mark', 'suppliers');

		// A text no tab has selects none. Without the attribute the first tab is selected.
		await chat.element.evaluate((host) => host.setAttribute('active-tab', 'Orders'));
		await chat.expectTabs([['Flavors', 'false'], ['Suppliers', 'false']]);
		await chat.element.evaluate((host) => host.removeAttribute('active-tab'));
		await chat.expectTabs(chat01.tabs);

		await chat.element.evaluate((host) => host.setAttribute('prompt', 'A prompt from the host'));
		expect(await chat.element.evaluate((host: BuiChatComposer) => host.prompt)).toBe('A prompt from the host');
		await chat.expectConversation(['A prompt from the host', ...chat01.texts.slice(1)]);
		const bubble = chat.scope.getByText('A prompt from the host', { exact: true });
		await expect(bubble).toHaveCSS('opacity', '1');

		// White space alone shows no bubble, and the replies stay.
		await mark(chat.reply(chat02.first), 'first');
		await chat.element.evaluate((host) => host.setAttribute('prompt', '  '));
		await chat.expectConversation(chat01.texts.slice(1));
		await chat.element.evaluate((host) => host.removeAttribute('prompt'));
		await chat.expectConversation(chat01.texts.slice(1));
		await expect(chat.reply(chat02.first)).toHaveAttribute('data-test-mark', 'first');
		await chat.expectEvents([]);
	});

	test('a send leaves the replies to the host: the element never removes one itself', async ({ page }) => {
		await ChatComposerDriver.openPaused(page, 'catalog');
		// An instance without the fixture's host behind it.
		const example = region(page, 'Unthemed');
		const field = example.getByRole('textbox', { name: 'Chat prompt', exact: true });
		await field.fill('Which flavor sold best?');
		await field.press('Enter');
		await expect(example.getByText('Which flavor sold best?', { exact: true })).toBeVisible();
		await expect(example.getByText(chat02.first, { exact: true })).toBeVisible();
		await expect(example.getByText(chat02.second, { exact: true })).toBeVisible();
	});

	test('tabs keep their nodes and focus through new lists; when the focused tab goes, focus moves to the field', async ({ page }) => {
		const chat = await ChatComposerDriver.openPaused(page, 'catalog');
		await mark(chat.tab('Flavors'), 'first');
		await mark(chat.tab('Suppliers'), 'second');
		await chat.tab('Suppliers').focus();

		await chat.setSuggestions(['Flavors', 'Suppliers', 'Orders']);
		await expect(chat.tab('Suppliers')).toHaveAttribute('data-test-mark', 'second');
		expect(await chat.focusPlace()).toBe('button Suppliers');

		// The node at an index takes the new text at that index, and keeps focus.
		await chat.setSuggestions(['Stock', 'Staff', 'Orders']);
		await expect(chat.tab('Stock')).toHaveAttribute('data-test-mark', 'first');
		await expect(chat.tab('Staff')).toHaveAttribute('data-test-mark', 'second');
		expect(await chat.focusPlace()).toBe('button Staff');

		await chat.setSuggestions(['Stock']);
		await chat.expectTabs([['Stock', 'true']]);
		expect(await chat.focusPlace()).toBe('field');
		await chat.setSuggestions([]);
		await expect(chat.tabs).toHaveCount(0);
		expect(await chat.focusPlace()).toBe('field');
		await chat.expectEvents([]);
	});

	test('a reply keeps its node from resolving to settled and through new texts, and only a new reply rises in', async ({ page }) => {
		const chat = await ChatComposerDriver.openPaused(page, 'catalog');
		const [one, two] = chat11.replies;
		await chat.setReplies([one, { ...two, resolving: true }]);
		await animationsDone(page, { frames: false });
		await mark(chat.reply(one.body), 'one');
		await mark(chat.reply(two.body), 'two');
		expect(await chat.replyLook(two.body)).toEqual(resolvingLook);

		await chat.setReplies([{ ...one, sub: 'Recount' }, two]);
		const entrances = await chat.element.evaluate((host) => host.shadowRoot?.getAnimations()
			.filter((animation) => animation instanceof CSSAnimation && animation.playState !== 'finished').length);
		expect(entrances).toBe(0);
		await expect(chat.reply(one.body)).toHaveAttribute('data-test-mark', 'one');
		await expect(chat.reply(two.body)).toHaveAttribute('data-test-mark', 'two');
		await expect(chat.scope.getByText('Recount', { exact: true })).toBeVisible();
		await expect.poll(() => chat.replyLook(two.body)).toEqual(settledLook);

		// Settled to resolving again, in the same node.
		await chat.setReplies([one, { ...two, resolving: true }]);
		await expect.poll(() => chat.replyLook(two.body)).toEqual(resolvingLook);
		await expect(chat.reply(two.body)).toHaveAttribute('data-test-mark', 'two');
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await ChatComposerDriver.openPaused(page, 'catalog', { theme });
			await page.mouse.move(0, 0);
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), surface: themeValue('--theme-bui-surface-card', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', surface: 'var(--global-bui-color-gray-209)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', surface: 'var(--global-bui-color-green-958)' },
			};
			const controls: string[] = [];
			for (const [name, { text, surface }] of Object.entries(instances)) {
				const container = region(page, name);
				const [color, background] = await computeIn(page, [{ property: 'color', value: text }, { property: 'background-color', value: surface }]);
				const body = container.getByText(chat02.first, { exact: true });
				await expect(body, `${name}: text`).toHaveCSS('color', color);
				// The styled host's own font family and size do not reach inside.
				await expect(body).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(body).toHaveCSS('font-size', '13px');
				const field = container.getByRole('textbox', { name: 'Chat prompt', exact: true });
				await expect(field).toHaveCSS('color', color);
				await expect(field).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				// With a draft the send button is drawn in the text color, with the card surface's color as its ink.
				await field.fill('x');
				const send = container.getByRole('button', { name: 'Send', exact: true });
				await expect(send, `${name}: surface`).toHaveCSS('color', background);
				await expect(send).toHaveCSS('background-color', color);

				const control = container.getByRole('button', { name: 'Surrounding control' });
				controls.push(await control.evaluate((element) => {
					const style = getComputedStyle(element);
					return [style.backgroundColor, style.color, style.fontFamily, style.fontStyle].join(' | ');
				}));
			}
			expect(new Set(controls).size).toBe(1);
		});
	}
});

test.describe('bui-chat-composer on detaching', () => {
	test.beforeEach(async ({ page }) => {
		await trackPending(page);
	});

	test('detaching leaves no timer, frame, observer or listener; reconnecting keeps the draft, with one event per action', async ({ page }) => {
		const chat = await ChatComposerDriver.open(page, 'catalog');
		// Only the fixture: the page's other instances go, so what is left is this one's.
		await page.evaluate(() => {
			for (const other of document.querySelectorAll('bui-chat-composer:not([data-example="fixture"])')) {
				other.remove();
			}
		});
		await chat.type('Which flavor');
		await animationsDone(page);
		const connected = await pending(page);
		expect(connected).toMatchObject({ timeouts: 0, intervals: 0, observed: 0 });
		expect(connected.listeners).toBeGreaterThan(0);

		const detached = await chat.element.evaluate((element) => {
			const parent = element.parentElement;
			element.remove();
			(window as unknown as { detached: { parent: HTMLElement | null; element: Element } }).detached = { parent, element };
			return window.pendingWork?.();
		});
		expect(detached).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });

		// Data given while detached shows on reconnecting. Reconnected twice: the same listeners, once each.
		await page.evaluate(() => {
			const { parent, element } = (window as unknown as { detached: { parent: HTMLElement; element: BuiChatComposer } }).detached;
			element.setSuggestions(['Flavors', 'Suppliers', 'Orders']);
			parent.append(element);
			element.remove();
			parent.append(element);
		});
		expect(await pending(page)).toMatchObject({ timeouts: 0, intervals: 0, observed: 0, listeners: connected.listeners });
		await chat.expectTabs([['Flavors', 'true'], ['Suppliers', 'false'], ['Orders', 'false']]);
		await chat.expectConversation(chat01.texts);
		await expect(chat.field).toHaveValue('Which flavor');
		await expect(chat.sendButton).toBeEnabled();

		await chat.tab('Orders').click();
		await chat.headerButton(2).click();
		await chat.type(' sold best?');
		await chat.sendWithEnter();
		await chat.expectEvents([tabSelected('Orders', 2), headerAction('more'), promptSent('Which flavor sold best?')]);
		await expect(chat.field).toHaveValue('');
	});
});
