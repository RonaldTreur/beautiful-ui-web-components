// Shared AutomationSentence scenarios. Each block runs on the React reference
// route and on the catalog page with the same actions, in Chromium, Firefox
// and WebKit. Where the sides differ, each is checked against its own outcome
// (decision 0031). What only one side has is in reference.spec.ts and
// port.spec.ts.

import { expect, test } from '@playwright/test';
import { AutomationSentenceDriver, fixtureUrl, sides } from '../../drivers/automation-sentence.ts';
import { completions, finished, upstreamSentence } from './expected.ts';

for (const side of sides) {
	const port = side === 'catalog';

	test.describe(`AutomationSentence on the ${side}`, () => {
		test('refuses an unknown frame instead of falling back', async ({ page }) => {
			await page.goto(`${fixtureUrl(side).split('?')[0]}?frame=nope`);
			await expect(page.getByRole('alert')).toContainText('nope');
		});

		test('SENTENCE-01 · upstream\'s sentence by keyboard: every phrase, Tab for each tag, the full stop, "Turn on" and the switch', async ({ page }) => {
			const card = await AutomationSentenceDriver.open(page, side);
			await expect(card.scope.getByText('When something happens, do something…')).toBeVisible();
			await card.expectSentence('');
			await card.field.focus();
			for (const { keys, ghost, rows, sentence } of upstreamSentence) {
				await page.keyboard.type(keys);
				await card.expectGhost(ghost);
				await expect(card.completeHint).toBeVisible();
				await expect(card.suggestions).toHaveCount(rows.length);
				for (const [index, row] of rows.entries()) {
					await expect(card.suggestions.nth(index)).toContainText(row);
				}
				await expect(card.field).toHaveAttribute('aria-expanded', String(rows.length > 0));
				await page.keyboard.press('Tab');
				await card.expectSentence(sentence);
				await card.expectDraft('', 0);
				await expect(card.completeHint).toBeHidden();
			}
			await expect(card.scope.getByText('When something happens, do something…')).toBeHidden();
			await page.keyboard.type('.');
			await card.expectSentence(finished.shown);
			await expect(card.tags).toHaveCount(5);

			await expect(card.turnOn).toBeEnabled();
			await card.turnOn.click();
			await expect(card.switch).toBeChecked();
			await expect(card.scope.getByText('On', { exact: true })).toBeVisible();
			await card.switch.click();
			await expect(card.switch).not.toBeChecked();
			await expect(card.scope.getByText('Off', { exact: true })).toBeVisible();
			await card.expectSentence(finished.shown);
			if (port) {
				const events = await card.events();
				const toggles = events.filter(({ type }) => type === 'automation-toggled');
				const { text, parts } = finished;
				expect(toggles).toEqual([true, false].map((on) => ({ type: 'automation-toggled', detail: { on, text, parts } })));
				// One for each character, one for each Tab, and the two presses.
				const typed = upstreamSentence.reduce((count, { keys }) => count + keys.length + 1, 0) + 1;
				expect(events).toHaveLength(typed + 2);
			}
		});

		for (const { name, keys, rows, ...rest } of completions) {
			test(`SENTENCE-02 · "${keys}" completes ${name}`, async ({ page }) => {
				const card = await AutomationSentenceDriver.open(page, side);
				await card.field.focus();
				await page.keyboard.type(keys);
				await card.expectSentence(keys);
				await card.expectGhost('ghost' in rest ? rest.ghost : '');
				await expect(card.suggestions).toHaveCount(rows.length);
				for (const [index, row] of rows.entries()) {
					await expect(card.suggestions.nth(index)).toContainText(row);
				}
			});
		}

		test('SENTENCE-03 · the list by keyboard: around its ends, Enter takes the active phrase, and typing starts at the first again', async ({ page }) => {
			const card = await AutomationSentenceDriver.open(page, side);
			await card.field.focus();
			await page.keyboard.type('When a');
			for (const [key, label, ghost] of [
				['ArrowDown', 'a ticket comes in on Zendesk', ' ticket comes in on Zendesk'],
				['ArrowUp', 'a review lands in Google Reviews', ' review lands in Google Reviews'],
				['ArrowUp', 'a freezer runs warm', ' freezer runs warm'],
				['ArrowDown', 'a review lands in Google Reviews', ' review lands in Google Reviews'],
				['ArrowUp', 'a freezer runs warm', ' freezer runs warm'],
			]) {
				await page.keyboard.press(key);
				await expect(card.activeSuggestion).toContainText(label);
				await card.expectGhost(ghost);
			}
			await page.keyboard.type(' ');
			await expect(card.activeSuggestion).toContainText('a review lands');
			await expect(card.suggestions).toHaveCount(3);
			await page.keyboard.press('ArrowDown');
			await page.keyboard.press('Enter');
			await card.expectSentence('When [a ticket comes in on Zendesk] ');
			await expect(card.list).toHaveCount(0);
			await card.expectDraft('', 0);
		});

		test('SENTENCE-04 · the list by pointer: a row becomes active under it, and a press takes it and leaves focus in the field', async ({ page }) => {
			const card = await AutomationSentenceDriver.open(page, side);
			await card.field.focus();
			await page.keyboard.type('every');
			await card.suggestion('every Monday').hover();
			await expect(card.activeSuggestion).toContainText('every Monday');
			await card.expectGhost(' Monday at 9 am');
			await card.suggestion('every Friday').click();
			await card.expectSentence('[every Friday at 4 pm] ');
			await card.expectDraft('', 0);
		});

		test('SENTENCE-05 · Escape puts the completion away until the next typed change, and Tab then leaves the field', async ({ page }) => {
			const card = await AutomationSentenceDriver.open(page, side);
			await card.field.focus();
			await page.keyboard.type('every');
			await page.keyboard.press('Escape');
			await expect(card.list).toHaveCount(0);
			await card.expectGhost('');
			await card.expectDraft('every', 5);
			await page.keyboard.type(' ');
			await expect(card.suggestions).toHaveCount(4);
			await page.keyboard.press('Escape');
			// Nothing in the card can take focus: "Turn on" is disabled.
			await page.keyboard.press('Tab');
			await expect(card.field).not.toBeFocused();
			await card.expectSentence('every ');
		});

		test('SENTENCE-06 · Enter turns the automation on once it has a trigger and an action, and again after it was turned off', async ({ page }) => {
			const card = await AutomationSentenceDriver.open(page, side);
			await card.field.focus();
			await card.complete('When a f');
			await expect(card.turnOn).toBeDisabled();
			await page.keyboard.press('Enter');
			await expect(card.turnOn).toBeVisible();
			await card.complete(', op');
			await expect(card.turnOn).toBeEnabled();
			await page.keyboard.press('Enter');
			await expect(card.switch).toBeChecked();
			await expect(card.field).toBeFocused();
			await page.keyboard.press('Enter');
			await expect(card.switch).toBeChecked();
			await card.switch.click();
			await expect(card.switch).not.toBeChecked();
			await card.field.focus();
			await page.keyboard.press('Enter');
			await expect(card.switch).toBeChecked();

			// It stays on without its trigger, and says nothing about Tab.
			await card.openMenu('a freezer runs warm');
			await card.remove.click();
			await card.expectSentence('When , [open a Linear issue] ');
			await expect(card.switch).toBeChecked();
			await page.keyboard.type('every');
			await card.expectGhost(' weekday at 9 am');
			await expect(card.completeHint).toHaveCount(0);
			if (port) {
				expect((await card.events()).filter(({ type }) => type === 'automation-toggled').map(({ detail }) => detail.on)).toEqual([true, false, true]);
			}
		});

		test('CARET-01 · Backspace at the start of the field takes a tag, and pulls the last word back without its last character', async ({ page }) => {
			const card = await AutomationSentenceDriver.open(page, side);
			await card.field.focus();
			await card.complete('When a f');
			// The space after the tag goes first, then the tag.
			await page.keyboard.press('Backspace');
			await card.expectSentence('When [a freezer runs warm]');
			await page.keyboard.press('Backspace');
			await card.expectSentence('When ');
			await card.expectDraft('', 0);
			await page.keyboard.press('Backspace');
			await card.expectDraft('When', 4);
			await page.keyboard.type(' something else ');
			await card.expectDraft('', 0);
			await page.keyboard.press('Backspace');
			await card.expectDraft('else', 4);
			await card.expectSentence('When something else');

			// With text in the field, the caret ends between the word and that text.
			await page.keyboard.type(' x');
			await page.keyboard.press('ArrowLeft');
			await page.keyboard.press('Backspace');
			await card.expectDraft('elsex', 4);
			await card.expectSentence('When something elsex');
			if (port) {
				// Each character, each Tab and each Backspace once, and nothing for an arrow key.
				expect(await card.events()).toHaveLength('When a f'.length + 1 + 3 + ' something else '.length + 1 + 2 + 1);
			}
		});

		test('CARET-02 · typing in the middle of the draft settles nothing and hides the faint text; the end brings it back', async ({ page }) => {
			const card = await AutomationSentenceDriver.open(page, side);
			await card.field.focus();
			await page.keyboard.type('everday');
			await card.move('ArrowLeft', 3);
			await page.keyboard.type('y ');
			await card.expectDraft('every day', 6);
			await card.expectGhost('');
			await card.move('ArrowRight', 3);
			await card.expectGhost(' at 8 am');
			await expect(card.suggestions).toHaveCount(0);
			await card.move('ArrowLeft', 1);
			await card.expectGhost('');
			// Right moves the caret first, and takes the faint text at the end.
			await page.keyboard.press('ArrowRight');
			await card.expectDraft('every day', 9);
			await card.expectGhost(' at 8 am');
			await page.keyboard.press('ArrowRight');
			await card.expectSentence('[every day at 8 am] ');
			await card.expectDraft('', 0);
		});

		test('CARET-03 · punctuation right after a tag takes the place of its space, and a press on the empty line puts the caret at the end', async ({ page }) => {
			const card = await AutomationSentenceDriver.open(page, side);
			await card.field.focus();
			await card.complete('When a f');
			await page.keyboard.type('!');
			await card.expectSentence('When [a freezer runs warm]!');
			await page.keyboard.type(' tell');
			await card.move('ArrowLeft', 4);
			await card.expectDraft('tell', 0);
			const [field, title] = [await card.field.boundingBox(), await card.scope.getByText('New automation').boundingBox()];
			if (!field || !title) {
				throw new Error('The field or the title has no box.');
			}
			await page.mouse.click(title.x + title.width - 20, field.y + 16);
			await card.expectDraft('tell', 4);
			await card.field.blur();
			await page.mouse.click(title.x + title.width - 20, field.y + 16);
			await card.expectDraft('tell', 4);
		});

		test('MENU-01 · a tag\'s menu by pointer: another tag moves it, a pick changes the tag in place, a press outside closes it', async ({ page }) => {
			const card = await AutomationSentenceDriver.open(page, side);
			await card.writeReady();
			await card.openMenu('a freezer runs warm');
			await expect(card.tag('a freezer')).toHaveAttribute('aria-expanded', 'true');
			await expect(card.menu.getByRole('menuitemradio')).toHaveText([
				'a review lands in Google Reviews', 'a ticket comes in on Zendesk', 'an order ships on Stripe', 'a freezer runs warm',
			]);
			await expect(card.choice('a freezer runs warm')).toBeChecked();
			await card.openMenu('open a Linear issue');
			await expect(card.menu).toHaveAccessibleName('Change action');
			await expect(card.tag('a freezer')).toHaveAttribute('aria-expanded', 'false');
			await card.choice('draft a reply').click();
			await expect(card.menu).toHaveCount(0);
			await card.expectSentence('When [a freezer runs warm], [draft a reply] ');
			await card.expectDraft('', 0);

			await card.openMenu('draft a reply');
			await card.scope.getByText('New automation').click();
			await expect(card.menu).toHaveCount(0);
			await card.openMenu('draft a reply');
			await card.tag('draft a reply').click();
			await expect(card.menu).toHaveCount(0);
			await card.expectSentence('When [a freezer runs warm], [draft a reply] ');
		});

		test('MENU-02 · a tag\'s menu by keyboard: opens on the tag\'s phrase, goes around its ends, picks, and Escape and Tab go back to the tag', async ({ page }) => {
			const card = await AutomationSentenceDriver.open(page, side);
			await card.writeReady();
			await card.tag('a freezer').focus();
			await page.keyboard.press('Enter');
			await expect(card.menu).toBeFocused();
			// From the last phrase over "Remove" to the first.
			await page.keyboard.press('ArrowDown');
			await page.keyboard.press('ArrowDown');
			await page.keyboard.press('Enter');
			await card.expectSentence('When [a review lands in Google Reviews], [open a Linear issue] ');
			await card.expectDraft('', 0);

			for (const key of ['Escape', 'Tab']) {
				await card.tag('a review').press('Space');
				await expect(card.menu).toBeFocused();
				await page.keyboard.press(key);
				await expect(card.menu).toHaveCount(0);
				await expect(card.tag('a review')).toBeFocused();
			}
			// Up from the first phrase is "Remove".
			await page.keyboard.press('Enter');
			await expect(card.menu).toBeFocused();
			await page.keyboard.press('ArrowUp');
			await page.keyboard.press('Space');
			await card.expectSentence('When , [open a Linear issue] ');
			await card.expectDraft('', 0);
			await expect(card.turnOn).toBeDisabled();
		});

		test('MENU-03 · "Remove" joins the text around a tag without a doubled space', async ({ page }) => {
			const card = await AutomationSentenceDriver.open(page, side);
			await card.field.focus();
			await card.complete('post to #sh', 'and #su', 'right');
			await card.expectSentence('post to [#shop-ops] and [#support-team] [right away] ');
			for (const [label, sentence] of [
				['#shop-ops', 'post to and [#support-team] [right away] '],
				['#support-team', 'post to and [right away] '],
				['right away', 'post to and '],
			]) {
				await card.openMenu(label);
				await card.remove.click();
				await card.expectSentence(sentence);
				await expect(card.field).toBeFocused();
			}
			await expect(card.tags).toHaveCount(0);
		});

		test('FOCUS-01 · after "Turn on", focus is on the switch in the port and falls to the page in the reference', async ({ page }) => {
			const card = await AutomationSentenceDriver.open(page, side);
			await card.writeReady();
			await card.turnOn.focus();
			await page.keyboard.press('Enter');
			await expect(card.switch).toBeChecked();
			await expect(port ? card.switch : page.locator('body')).toBeFocused();
		});

		test('KEYS-01 · while an input method composes, its keys are left to it', async ({ page }) => {
			const card = await AutomationSentenceDriver.open(page, side);
			await card.writeReady();
			await page.keyboard.type('every');
			await expect(card.suggestions).toHaveCount(4);
			const taken = await card.field.evaluate((field: HTMLInputElement) => {
				const press = (key: string): boolean => !field.dispatchEvent(new KeyboardEvent('keydown', { key, isComposing: true, bubbles: true, composed: true, cancelable: true }));
				const taken = ['Tab', 'Enter', 'Escape', 'ArrowDown', 'ArrowUp', 'ArrowRight'].filter(press);
				field.setSelectionRange(0, 0);
				return [...taken, ...['Backspace'].filter(press)];
			});
			expect(taken).toEqual([]);
			await card.expectSentence('When [a freezer runs warm], [open a Linear issue] every');
			await expect(card.activeSuggestion).toContainText('every weekday');
			await expect(card.turnOn).toBeVisible();
		});

		test('KEYS-02 · composed text with a space in it: the port keeps it whole, the reference repeats its start', async ({ page, browserName }) => {
			test.skip(browserName !== 'chromium', 'Only Chromium lets a test compose text.');
			const card = await AutomationSentenceDriver.open(page, side);
			await card.field.focus();
			const session = await page.context().newCDPSession(page);
			for (const text of ['ni', 'ni h', 'ni ha', 'ni hao']) {
				await session.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
			}
			await session.send('Input.insertText', { text: '你好' });
			await page.keyboard.type(' ');
			await card.expectSentence(port ? '你好 ' : 'ni hni hani hao你好 ');
		});

		test('WIDTH-01 · the field is as wide as its text in the web font; a word longer than the line stays in it in the port only', async ({ page }) => {
			const card = await AutomationSentenceDriver.open(page, side);
			const measure = (): Promise<{ field: number; text: number; line: number }> => card.field.evaluate((field: HTMLInputElement) => {
				let line = field.parentElement;
				while (line && getComputedStyle(line).display !== 'block') {
					line = line.parentElement;
				}
				if (!line) {
					throw new Error('The field is in no line.');
				}
				const text = document.createElement('span');
				text.textContent = field.value;
				text.style.cssText = 'position: absolute; visibility: hidden; white-space: pre';
				line.append(text);
				const { width } = text.getBoundingClientRect();
				text.remove();
				const { paddingLeft, paddingRight } = getComputedStyle(line);
				return {
					field: field.getBoundingClientRect().width,
					text: width,
					line: line.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight),
				};
			});
			await card.field.focus();
			await page.keyboard.type('Wherever');
			await expect.poll(async () => {
				const { field, text } = await measure();
				// One pixel for the caret, and upstream rounds up to a whole one.
				return field - text >= 0.9 && field - text <= 2.1;
			}).toBe(true);
			await page.keyboard.type('x'.repeat(120));
			await expect.poll(async () => {
				const { field, line } = await measure();
				return field - line > 0.1;
			}).toBe(!port);
		});
	});
}
