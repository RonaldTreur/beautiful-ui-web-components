// Paired ChatComposer scenarios. Each test runs the same actions against the
// React reference route and the catalog page, in Chromium, Firefox and WebKit,
// and checks the same visible outcome on both. Where the port's approved
// behavior differs from the reference, the test checks each side against its
// own value in expected.ts, so a change on either side is noticed.
//
// Upstream's reply sequence runs inside its component; the port's runs in the
// catalog page, which is its host. Playwright's clock stands in for the page's
// timers, so each boundary is checked to the millisecond.

import { expect, test } from '@playwright/test';
import { ChatComposerDriver, fixtureUrl, sides } from '../../drivers/chat-composer.ts';
import { mark } from '../../support/fixture.ts';
import { replyDuration, replySchedule } from './dataset.ts';
import {
	chat01,
	chat02,
	chat03,
	chat04,
	chat05,
	chat07,
	chat08,
	chat09,
	chat10,
	chat11,
	chat13,
	chat14,
	chat15,
	resolvingLook,
	settledLook,
} from './expected.ts';

for (const side of sides) {
	const own = side === 'catalog' ? 'port' : 'reference';

	test.describe(`ChatComposer scenarios on the ${side}`, () => {
		test('refuses an unknown dataset or frame instead of falling back', async ({ page }) => {
			for (const [option, value] of [['dataset', 'nine'], ['frame', 'tiny']]) {
				const url = fixtureUrl(side).replace(new RegExp(`${option}=[a-z]+`), `${option}=${value}`);
				await page.goto(url);
				await expect(page.getByRole('alert')).toContainText(`Unknown ${option} "${value}"`);
				await expect(page.getByRole('textbox', { name: 'Chat prompt' })).toHaveCount(0);
			}
		});

		test('CHAT-01 · starts finished: the tabs, the prompt, both replies and an empty field', async ({ page }) => {
			const chat = await ChatComposerDriver.openPaused(page, side);
			await chat.expectTabs(chat01.tabs);
			await chat.expectConversation(chat01.texts);
			await expect(chat.field).toHaveValue('');
			await expect(chat.field).toHaveAttribute('placeholder', chat01.placeholder);
			await expect(chat.sendButton).toBeDisabled();
			expect(await chat.replyLook(chat02.first)).toEqual(settledLook);
			expect(await chat.replyLook(chat02.second)).toEqual(settledLook);
			expect(await chat.panelBox()).toEqual({ width: chat01.width, height: chat01.height });

			// Nothing happens by itself, and nothing was reported.
			await chat.advance(replyDuration + 1000);
			await chat.expectConversation(chat01.texts);
			await chat.expectEvents([]);
		});

		test('CHAT-02 · a prompt sent with Enter, and the reply sequence that follows it', async ({ page }) => {
			const chat = await ChatComposerDriver.openPaused(page, side);
			await chat.type(chat02.typed);
			await expect(chat.sendButton).toBeEnabled();
			await chat.sendWithEnter();

			// The bubble shows the trimmed text, the replies are gone and the field is ready for the next prompt.
			await chat.expectConversation(chat02.texts[0]);
			await expect(chat.field).toHaveValue('');
			await expect(chat.sendButton).toBeDisabled();
			expect(await chat.focusPlace()).toBe('field');
			await chat.expectEvents(chat02.events);

			await chat.advance(replySchedule.first - 1);
			await chat.expectConversation(chat02.texts[0]);
			await chat.advance(1);
			await chat.expectConversation(chat02.texts[1]);
			expect(await chat.replyLook(chat02.first)).toEqual(settledLook);

			await chat.advance(replySchedule.second - 1);
			await chat.expectConversation(chat02.texts[1]);
			await chat.advance(1);
			await chat.expectConversation(chat02.texts[2]);
			// The second reply shows resolving, and the first is as it was.
			expect(await chat.replyLook(chat02.second)).toEqual(resolvingLook);
			expect(await chat.replyLook(chat02.first)).toEqual(settledLook);
			await mark(chat.reply(chat02.second), 'second');

			await chat.advance(replySchedule.settle - 1);
			expect(await chat.replyLook(chat02.second)).toEqual(resolvingLook);
			await chat.advance(1);
			await chat.expectConversation(chat02.texts[3]);
			await expect.poll(() => chat.replyLook(chat02.second)).toEqual(settledLook);
			// It settled in the node it resolved in.
			await expect(chat.reply(chat02.second)).toHaveAttribute('data-test-mark', 'second');

			// The sequence is over, and the send was reported once.
			await chat.advance(5000);
			await chat.expectConversation(chat02.texts[3]);
			await chat.expectEvents(chat02.events);
		});

		test('CHAT-03 · a prompt sent with the button, by pointer and by keyboard, leaves focus in the field', async ({ page }) => {
			const chat = await ChatComposerDriver.openPaused(page, side);
			await chat.type(chat03.byPointer);
			await chat.sendWithButton();
			await chat.expectConversation([chat03.byPointer]);
			await expect(chat.field).toHaveValue('');
			expect(await chat.focusPlace()).toBe('field');
			await chat.advance(replyDuration);
			await chat.expectConversation([chat03.byPointer, ...chat01.texts.slice(1)]);

			// The next prompt needs no pointer: type, Tab to the button, press it.
			await page.keyboard.type(chat03.byKeyboard);
			await page.keyboard.press('Tab');
			expect(await chat.focusPlace()).toBe('button Send');
			await page.keyboard.press('Space');
			await chat.sent();
			await chat.expectConversation([chat03.byKeyboard]);
			expect(await chat.focusPlace()).toBe('field');
			await chat.expectEvents(chat03.events);
			await page.keyboard.type('x');
			await expect(chat.field).toHaveValue('x');
		});

		test('CHAT-04 · an empty draft and one of white space alone send nothing', async ({ page }) => {
			const chat = await ChatComposerDriver.openPaused(page, side);
			for (const draft of chat04.drafts) {
				await chat.field.fill(draft);
				await expect(chat.sendButton).toBeDisabled();
				await chat.field.press('Enter');
				await expect(chat.field).toHaveValue(draft);
				// A press on the disabled button does nothing either.
				await chat.sendButton.click({ force: true });
				await chat.expectConversation(chat01.texts);
			}
			await chat.expectEvents([]);
		});

		test('CHAT-05 · a prompt sent once the first reply shows starts the sequence again', async ({ page }) => {
			const chat = await ChatComposerDriver.openPaused(page, side);
			await chat.type(chat05.first);
			await chat.sendWithEnter();
			await chat.advance(700);
			await chat.expectConversation([chat05.first, ...chat02.texts[1].slice(1)]);

			await chat.type(chat05.second);
			await chat.sendWithEnter();
			await chat.expectConversation([chat05.second]);
			// The first prompt's second reply would be due 1200ms from here. It does not come.
			await chat.advance(replySchedule.first - 1);
			await chat.expectConversation([chat05.second]);
			await chat.advance(1);
			await chat.expectConversation([chat05.second, ...chat02.texts[1].slice(1)]);
			await chat.advance(replySchedule.second + replySchedule.settle);
			await chat.expectConversation([chat05.second, ...chat02.texts[2].slice(1)]);
			await expect.poll(() => chat.replyLook(chat02.second)).toEqual(settledLook);
			await chat.expectEvents(chat05.events);
		});

		test('CHAT-15 · a second prompt sent before the first reply leaves that reply where it was due', async ({ page }) => {
			const chat = await ChatComposerDriver.openPaused(page, side);
			await chat.type(chat15.first);
			await chat.sendWithEnter();
			await chat.advance(chat15.secondAt);
			await chat.expectConversation([chat15.first]);

			await chat.type(chat15.second);
			await chat.sendWithEnter();
			await chat.expectConversation([chat15.second]);
			// 500ms from the first send, not from the second.
			await chat.advance(replySchedule.first - chat15.secondAt - 1);
			await chat.expectConversation([chat15.second]);
			await chat.advance(1);
			await chat.expectConversation([chat15.second, ...chat02.texts[1].slice(1)]);
			await chat.advance(replySchedule.second - 1);
			await chat.expectConversation([chat15.second, ...chat02.texts[1].slice(1)]);
			await chat.advance(1);
			await chat.expectConversation([chat15.second, ...chat02.texts[2].slice(1)]);
			expect(await chat.replyLook(chat02.second)).toEqual(resolvingLook);
			await chat.advance(replySchedule.settle);
			await expect.poll(() => chat.replyLook(chat02.second)).toEqual(settledLook);
			await chat.expectEvents(chat15.events);
		});

		test('CHAT-06 · a press anywhere on the composer box moves focus to the field', async ({ page }) => {
			const chat = await ChatComposerDriver.openPaused(page, side);
			expect(await chat.focusPlace()).toBe('page');
			// Below the field's first characters, in the row of the disabled send button: the box, not the field.
			const field = await chat.field.boundingBox();
			if (!field) {
				throw new Error('The field has no box.');
			}
			await page.mouse.click(field.x + 6, field.y + field.height + 20);
			expect(await chat.focusPlace()).toBe('field');
			await chat.expectEvents([]);
		});

		test('CHAT-07 · a press on another tab selects it, by pointer and by keyboard', async ({ page }) => {
			const chat = await ChatComposerDriver.openPaused(page, side);
			await chat.tab('Suppliers').click();
			await chat.expectTabs(chat07.tabs);
			// The selected tab again: nothing changes.
			await chat.tab('Suppliers').click();
			await chat.expectTabs(chat07.tabs);
			await chat.expectEvents(chat07.events[own]);

			await chat.tab('Flavors').focus();
			await page.keyboard.press('Enter');
			await chat.expectTabs(chat01.tabs);
			await chat.tab('Suppliers').focus();
			await page.keyboard.press('Space');
			await chat.expectTabs(chat07.tabs);
			// The conversation and the field are the same under every tab.
			await chat.expectConversation(chat01.texts);
		});

		test('CHAT-08 · the three header buttons', async ({ page }) => {
			const chat = await ChatComposerDriver.openPaused(page, side);
			for (const index of [0, 1, 2] as const) {
				await expect(chat.headerButton(index)).toHaveAccessibleName(chat08.names[own][index]);
				await chat.headerButton(index).click();
			}
			await chat.expectEvents(chat08.events[own]);
			// Nothing else changes.
			await chat.expectTabs(chat01.tabs);
			await chat.expectConversation(chat01.texts);
		});

		test('CHAT-09 · the draft and the selection in it survive new replies, new tabs and a change of tab', async ({ page }) => {
			const chat = await ChatComposerDriver.openPaused(page, side);
			await chat.type(chat09.draft);
			await chat.field.evaluate((field: HTMLInputElement, [start, end]) => field.setSelectionRange(start, end), chat09.selection);
			await mark(chat.field, 'field');
			const kept = { value: chat09.draft, selection: [...chat09.selection] };

			await chat.setReplies(chat11.replies.slice(0, 1));
			expect(await chat.fieldState()).toEqual(kept);
			expect(await chat.focusPlace()).toBe('field');
			await chat.setSuggestions(chat09.suggestions);
			expect(await chat.fieldState()).toEqual(kept);
			expect(await chat.focusPlace()).toBe('field');
			await chat.setLabels({ placeholder: chat14.placeholder });
			expect(await chat.fieldState()).toEqual(kept);
			expect(await chat.focusPlace()).toBe('field');

			await chat.tab('Orders').click();
			await chat.expectTabs(chat09.tabs);
			expect(await chat.fieldState()).toEqual(kept);
			await expect(chat.field).toHaveAttribute('data-test-mark', 'field');
			// Typing goes on where the selection was.
			await chat.field.focus();
			await page.keyboard.type('scoop');
			await expect(chat.field).toHaveValue('Which scoop sold best?');
		});

		test('CHAT-10 · Enter while an input method composes text', async ({ page }) => {
			const chat = await ChatComposerDriver.openPaused(page, side);
			await chat.field.fill(chat10.draft);
			// The key an input method takes to confirm its text. A real one cannot be driven from a test.
			await chat.field.evaluate((field) => {
				field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, composed: true, isComposing: true }));
			});
			await chat.sent();
			await chat.expectEvents(chat10.events[own]);
			await expect(chat.field).toHaveValue(own === 'port' ? chat10.draft : '');
		});

		test('CHAT-11 · a longer list of replies keeps the replies that were there', async ({ page }) => {
			const chat = await ChatComposerDriver.openPaused(page, side);
			const [one, two] = chat11.replies;
			await chat.setReplies([one]);
			await chat.expectConversation([chat11.prompt, ...chat11.one]);
			await mark(chat.reply(one.body), 'one');

			await chat.setReplies([one, two]);
			await chat.expectConversation([chat11.prompt, ...chat11.one, ...chat11.two]);
			await expect(chat.reply(one.body)).toHaveAttribute('data-test-mark', 'one');
			await mark(chat.reply(two.body), 'two');

			await chat.setReplies(chat11.replies);
			// Upstream shows the first two of any list.
			await chat.expectConversation([chat11.prompt, ...chat11.one, ...chat11.two, ...(own === 'port' ? chat11.three : [])]);
			await expect(chat.reply(one.body)).toHaveAttribute('data-test-mark', 'one');
			await expect(chat.reply(two.body)).toHaveAttribute('data-test-mark', 'two');

			// A shorter list takes the last ones away.
			await chat.setReplies([one]);
			await chat.expectConversation([chat11.prompt, ...chat11.one]);
			await expect(chat.reply(one.body)).toHaveAttribute('data-test-mark', 'one');
			// Supplying replies reports nothing.
			await chat.expectEvents([]);
		});

		test.describe('at 375px', () => {
			test.use({ viewport: { width: 375, height: 800 } });

			test('CHAT-12 · long texts scroll inside the panel, and a new reply does not move them', async ({ page }) => {
				const chat = await ChatComposerDriver.openPaused(page, side, { dataset: 'long' });
				expect((await chat.panelBox()).height).toBe(chat01.height);
				const before = await chat.conversationScroll();
				expect(before.content).toBeGreaterThan(before.height);
				expect(before.top).toBe(0);

				await chat.type(chat02.typed);
				await chat.sendWithEnter();
				await chat.advance(replyDuration);
				const after = await chat.conversationScroll();
				expect(after.content).toBeGreaterThan(after.height);
				expect(after.top).toBe(0);
				expect((await chat.panelBox()).height).toBe(chat01.height);
			});
		});

		test('CHAT-13 · the host replaces the tabs, before and after the person selected one', async ({ page }) => {
			const chat = await ChatComposerDriver.openPaused(page, side);
			await chat.setSuggestions(chat13.untouched.suggestions);
			await chat.expectTabs(chat13.untouched.tabs[own]);

			await chat.tab(chat13.selected).click();
			await chat.clearEvents();
			await chat.setSuggestions(chat13.without.suggestions);
			await chat.expectTabs(chat13.without.tabs);
			await chat.setSuggestions(chat13.again.suggestions);
			await chat.expectTabs(chat13.again.tabs);
			// Supplying tabs reports nothing.
			await chat.expectEvents([]);
		});

		test('CHAT-14 · the field shows the placeholder the host gives', async ({ page }) => {
			const chat = await ChatComposerDriver.openPaused(page, side);
			await mark(chat.field, 'field');
			await chat.setLabels({ placeholder: chat14.placeholder });
			await expect(chat.field).toHaveAttribute('placeholder', chat14.placeholder);
			await expect(chat.field).toHaveAttribute('data-test-mark', 'field');
			await chat.expectEvents([]);
		});
	});
}
