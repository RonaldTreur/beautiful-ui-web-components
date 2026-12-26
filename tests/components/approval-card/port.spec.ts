// What only the port has: the host contract (setQuestions, setLabels and the
// events), its focus rules, stable nodes, cleanup on detaching, keyboard use,
// theming (THEME-01) and an automated accessibility check. They run on the
// catalog page in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiApprovalCard } from '../../../packages/ui/src/components/approval-card/index.ts';
import { ApprovalCardDriver } from '../../drivers/approval-card.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { replacementQuestions, threeQuestions, unusualQuestions } from './dataset.ts';
import { answerChange, dismissed, fixedNames, submitted, threeQuestionsExpected } from './expected.ts';

const themes = ['light', 'dark'] as const;
const [q1, q2, q3] = threeQuestionsExpected.questions;

/** The labels the catalog's "Custom labels" example sets. */
const customLabels = {
	skip: 'Later',
	continue: 'Next',
	send: 'Approve',
	customPlaceholder: 'Or write your own…',
	sentMessage: 'Plan approved',
	dismissLabel: 'Close the review',
	previousLabel: 'Back one question',
	nextLabel: 'Forward one question',
	customLabel: 'Your own answer',
};

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

/**
 * Resolves once no animation in the element's shadow tree is running, so
 * colours and positions are final. A canceled animation counts as done: the
 * counter's roll removes its columns when it settles. Looks again after each
 * wait, because a settling roll can start nothing new but may replace nodes.
 */
async function animationsFinished(locator: Locator): Promise<void> {
	await locator.evaluate(async (element) => {
		for (let round = 0; round < 10; round++) {
			const running = (element.shadowRoot?.getAnimations() ?? []).filter((animation) => animation.playState === 'running');
			if (running.length === 0) {
				return;
			}
			await Promise.all(running.map((animation) => animation.finished.catch(() => undefined)));
		}
	});
}

/** Marks a node, so a later check can tell whether it is still the same node. */
async function mark(locator: Locator, value: string): Promise<void> {
	await locator.evaluate((element, value) => {
		element.setAttribute('data-test-mark', value);
	}, value);
}

test.describe('bui-approval-card on the catalog page', () => {
	for (const theme of themes) {
		test(`an automated accessibility check passes in the ${theme} theme, asking and sent`, async ({ page }) => {
			const card = await ApprovalCardDriver.open(page, 'catalog', { theme });
			await card.choose('Three (core line)');
			await card.expectQuestion(q2);
			await card.choose('Waffle bits');
			await animationsFinished(card.element);
			expect(await axeViolations(page)).toEqual([]);

			await card.nextButton.click();
			await card.customField.fill('Kiosks');
			await card.customField.press('Enter');
			await expect(card.sentMessage).toBeVisible();
			await animationsFinished(card.element);
			expect(await axeViolations(page)).toEqual([]);
		});
	}

	test('every control has an accessible name, and each question is a group named by its text', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await expect(card.scope.getByRole('group', { name: q1, exact: true })).toBeVisible();
		await expect(card.dismissButton).toBeVisible();
		await expect(card.previousButton).toBeVisible();
		await expect(card.nextButton).toBeVisible();
		await expect(card.customField).toBeVisible();
		for (const name of threeQuestionsExpected.options[0]) {
			await expect(card.option(name)).toBeVisible();
		}
		// Only the question shown is in the accessibility tree.
		await expect(card.scope.getByRole('group')).toHaveCount(1);
		await expect(card.scope.getByRole('textbox')).toHaveCount(1);
	});

	test('setLabels overrides every visible string and accessible name, and a later call starts from the defaults', async ({ page }) => {
		await ApprovalCardDriver.open(page, 'catalog');
		const example = region(page, 'Custom labels');
		for (const name of [customLabels.dismissLabel, customLabels.previousLabel, customLabels.nextLabel, customLabels.skip, customLabels.continue]) {
			await expect(example.getByRole('button', { name, exact: true })).toBeVisible();
		}
		const field = example.getByRole('textbox', { name: customLabels.customLabel, exact: true });
		await expect(field).toHaveAttribute('placeholder', customLabels.customPlaceholder);
		await expect(example.getByText('1 of 3', { exact: true })).toBeVisible();
		await example.getByRole('button', { name: customLabels.nextLabel }).click();
		await example.getByRole('button', { name: customLabels.nextLabel }).click();
		await expect(example.getByRole('button', { name: customLabels.send, exact: true })).toBeVisible();

		// Focus and typed text stay through a label change, and no event fires.
		await field.fill('Kiosks');
		await field.focus();
		const element = example.locator('bui-approval-card');
		const events = await element.evaluate((element: BuiApprovalCard) => {
			const seen: string[] = [];
			for (const type of ['answer-change', 'submitted', 'dismissed'] as const) {
				element.addEventListener(type, () => seen.push(type));
			}
			element.setLabels({ send: 'Ship it' });
			return seen;
		});
		expect(events).toEqual([]);
		const defaultField = example.getByRole('textbox', { name: fixedNames.customField, exact: true });
		await expect(defaultField).toHaveValue('Kiosks');
		await expect(defaultField).toBeFocused();
		await expect(defaultField).toHaveAttribute('placeholder', threeQuestions.labels.customPlaceholder);
		await expect(example.getByRole('button', { name: 'Ship it', exact: true })).toBeEnabled();
		await expect(example.getByRole('button', { name: fixedNames.dismiss, exact: true })).toBeVisible();
		await expect(example.getByRole('button', { name: threeQuestions.labels.skip, exact: true })).toBeVisible();
		await expect.poll(async () => (await element.ariaSnapshot()).includes('text: 3 / 3')).toBe(true);
	});

	test('setQuestions and setLabels refuse input of the wrong shape and keep their state', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await card.choose('Five (full case)');
		await card.expectQuestion(q2);
		await card.choose('Sprinkles');
		const errors = await card.element.evaluate((element: BuiApprovalCard) => {
			const attempts: Array<() => void> = [
				() => element.setQuestions([]),
				() => element.setQuestions('Which?' as unknown as []),
				() => element.setQuestions([{ q: 'Which?', type: 'select', options: [] }] as unknown as []),
				() => element.setQuestions([{ q: 1, type: 'radio', options: [] }] as unknown as []),
				() => element.setQuestions([{ q: 'Which?', type: 'radio' }] as unknown as []),
				() => element.setQuestions([{ q: 'Which?', type: 'radio', options: ['A', 2] }] as unknown as []),
				() => element.setQuestions([{ q: 'Which?', type: 'radio', options: new Array<string>(2) }]),
				// A label that shows nothing would make an unnamed button.
				() => element.setQuestions([{ q: 'Which?', type: 'check', options: ['Dock', ' '] }]),
				() => element.setQuestions([{ q: 'Which?', type: 'check', options: ['Dock', '\u200b'] }]),
				() => element.setQuestions([null] as unknown as []),
				() => element.setLabels(null as unknown as object),
				() => element.setLabels({ sned: 'Typo' } as unknown as object),
				() => element.setLabels({ send: 3 } as unknown as object),
			];
			return attempts.map((attempt) => {
				try {
					attempt();
					return 'no error';
				} catch (error) {
					return error instanceof TypeError ? 'TypeError' : String(error);
				}
			});
		});
		expect(errors).toEqual(Array(13).fill('TypeError'));
		await card.expectQuestion(q2);
		await card.expectPressed(['Sprinkles']);
		await card.expectStep('2 / 3');
		await expect(card.continueButton).toBeEnabled();
	});

	test('setQuestions keeps a copy, so later changes to the host\'s array do not show', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await card.element.evaluate((element: BuiApprovalCard, given) => {
			const questions = given.map((question) => ({ ...question, options: [...question.options] }));
			element.setQuestions(questions);
			const first: { q: string; options: string[] } = questions[0];
			first.q = 'Changed later';
			first.options.push('Added later');
			questions.pop();
		}, replacementQuestions.twoQuestions);
		await card.expectQuestion(replacementQuestions.twoQuestions[0].q, replacementQuestions.twoQuestions);
		await card.expectStep('1 / 2');
		await expect(card.scope.getByRole('button', { name: 'Added later' })).toHaveCount(0);
	});

	test('before setQuestions the element shows nothing; questions and labels set before connection render', async ({ page }) => {
		await ApprovalCardDriver.open(page, 'catalog');
		await page.evaluate((questions) => {
			const empty = document.createElement('section');
			empty.setAttribute('aria-label', 'No questions');
			empty.append(document.createElement('bui-approval-card'));
			const early = document.createElement('section');
			early.setAttribute('aria-label', 'Early data');
			const element = document.createElement('bui-approval-card');
			element.setQuestions(questions);
			element.setLabels({ skip: 'Not now' });
			early.append(element);
			document.querySelector('main')?.append(empty, early);
		}, replacementQuestions.twoQuestions);
		const empty = region(page, 'No questions');
		await expect(empty.locator('bui-approval-card')).toBeAttached();
		await expect(empty.getByRole('button')).toHaveCount(0);
		await expect(empty.getByRole('textbox')).toHaveCount(0);
		const early = region(page, 'Early data');
		await expect(early.getByRole('group', { name: replacementQuestions.twoQuestions[0].q })).toBeVisible();
		await expect(early.getByRole('button', { name: 'Not now', exact: true })).toBeVisible();
	});

	test('answer-change fires only when the selection changes, and typing replaces a radio choice and its pending move', async ({ page }) => {
		await page.clock.install();
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		// The same option twice: one event. Upstream reports both.
		await card.choose('Five (full case)');
		await card.choose('Five (full case)');
		await page.clock.runFor(300);
		await card.customField.fill('Seven');
		await card.expectPressed([]);
		// The radio choice's move is canceled: typing keeps the question.
		await page.clock.runFor(1000);
		await card.expectQuestion(q1);
		await expect(card.customField).toHaveValue('Seven');
		await expect(card.continueButton).toBeEnabled();
		await card.expectEvents([answerChange(0, [1]), answerChange(0, [])]);

		// Choosing a radio option clears the typed answer, as upstream's does.
		await card.choose('Just one hero');
		await expect(card.customField).toHaveValue('');
		await page.clock.runFor(500);
		await card.expectQuestion(q2);
		await card.expectEvents([answerChange(0, [1]), answerChange(0, []), answerChange(0, [2])]);
	});

	test('the payload has every question and the typed text as typed; details are copies', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		// A listener that changes a detail changes nothing in the element: the next
		// detail would show it. The page's log listener runs first, so it logs each
		// detail as dispatched.
		await card.element.evaluate((element: BuiApprovalCard) => {
			element.addEventListener('answer-change', (event) => {
				event.detail.answer.push(99);
			});
		});
		await card.nextButton.click();
		await card.choose('Waffle bits');
		await card.choose('Chocolate chips');
		await card.customField.fill('  Mint leaves ');
		await card.continueButton.click();
		await card.customField.fill('   ');
		await expect(card.sendButton).toBeDisabled();
		await card.previousButton.click();
		await card.expectPressed(['Chocolate chips', 'Waffle bits']);
		await card.nextButton.click();
		await card.choose('Grocery freezers');
		await expect(card.sentMessage).toBeVisible();
		await card.expectEvents([
			answerChange(1, [1]),
			answerChange(1, [1, 0]),
			answerChange(2, [1]),
			submitted({ 0: [], 1: [1, 0], 2: [1] }, { 1: '  Mint leaves ' }),
		]);
	});

	test('submitted fires once, however often the user sends', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await card.nextButton.click();
		await card.nextButton.click();
		await card.customField.fill('Kiosks');
		// Three Enters in one task, before the card can hide.
		await card.customField.evaluate((field) => {
			for (let press = 0; press < 3; press++) {
				field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
			}
		});
		await expect(card.sentMessage).toBeVisible();
		await page.waitForTimeout(600);
		await card.expectEvents([submitted({ 0: [], 1: [], 2: [] }, { 2: 'Kiosks' })]);
	});

	test('dismissing with the close button or Skip on the last question fires dismissed, shows nothing, and setQuestions shows the card again', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await card.dismissButton.focus();
		await card.dismissButton.press('Enter');
		await expect(card.scope.getByRole('button')).toHaveCount(0);
		expect(await card.focusPlace()).toBe('page');
		await card.expectEvents([dismissed]);

		await page.getByRole('button', { name: 'Start over' }).click();
		await card.expectQuestion(q1);
		await card.nextButton.click();
		await card.nextButton.click();
		await card.skipButton.click();
		await expect(card.scope.getByRole('button')).toHaveCount(0);
		await card.expectEvents([dismissed, dismissed]);
	});

	test('focus moves to the new question when the old one slides away, and never reaches an inactive question', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		// From an option of the old question.
		await card.option('Three (core line)').press('Enter');
		await card.expectQuestion(q2);
		expect(await card.focusPlace()).toBe(`question ${q2}`);

		// From Next, which becomes disabled on the last question.
		await card.nextButton.press('Enter');
		await card.expectQuestion(q3);
		expect(await card.focusPlace()).toBe(`question ${q3}`);

		// Previous stays enabled, so it keeps focus.
		await card.previousButton.press('Enter');
		await card.expectQuestion(q2);
		expect(await card.focusPlace()).toBe(`button ${fixedNames.previous}`);

		// Tab from the question reaches only its own options and field, then the footer.
		await card.scope.getByRole('group', { name: q2 }).focus();
		const order: string[] = [];
		for (let tab = 0; tab < 7; tab++) {
			await page.keyboard.press('Tab');
			order.push(await card.focusPlace());
		}
		expect(order).toEqual([
			'button Chocolate chips',
			'button Waffle bits',
			'button Sprinkles',
			'field',
			`button ${fixedNames.previous}`,
			`button ${fixedNames.next}`,
			'button Skip',
		]);
	});

	test('focus inside the card never scrolls its questions out of place', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await card.nextButton.click();
		await card.nextButton.click();
		await card.expectQuestion(q3);
		await animationsFinished(card.element);
		const question = card.scope.getByRole('group', { name: q3 });
		// Relative to the fixture frame, so scrolling the page does not count.
		const place = async (): Promise<number[]> => {
			const [box, frame] = await Promise.all([question.boundingBox(), card.frame.boundingBox()]);
			if (!box || !frame) {
				throw new Error('No box.');
			}
			return [box.x - frame.x, box.y - frame.y];
		};
		const before = await place();
		// From the keyboard, which scrolls upstream's viewport in Firefox, and with
		// fill(), which scrolls the field into view in every engine.
		await card.option('Scoop shops').focus();
		await page.keyboard.press('Tab');
		await card.customField.fill('Kiosks');
		expect(await place()).toEqual(before);
	});

	test('the typed-answer field keeps a visible focus indicator after the pointer leaves the menu', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog', { theme: 'light' });
		await card.option('Just one hero').focus();
		await page.keyboard.press('Tab');
		await expect(card.customField).toBeFocused();
		await card.customField.hover();
		await page.mouse.move(0, 0);
		await animationsFinished(card.element);
		const [hover] = await computeIn(page, [{ property: 'background-color', value: themeValue('--theme-bui-surface-hover', 'light') }]);
		expect(await paintedBackground(card.customField)).toBe(hover);
		// Without focus, the row is the card again.
		await card.customField.blur();
		await animationsFinished(card.element);
		expect(await paintedBackground(card.customField)).not.toBe(hover);
	});

	test('Enter while an input method composes text does not move on', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await card.nextButton.click();
		await card.choose('Sprinkles');
		// Without an answer Enter would do nothing, whether or not text is composed.
		await card.expectPressed(['Sprinkles']);
		await card.customField.evaluate((field) => {
			field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, composed: true }));
		});
		await page.waitForTimeout(100);
		await card.expectQuestion(q2);
		await card.customField.press('Enter');
		await card.expectQuestion(q3);
	});

	test('the card follows the question\'s height when the host narrows it', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await page.waitForTimeout(500);
		const question = card.scope.getByRole('group', { name: threeQuestionsExpected.questions[0] });
		const before = await card.skipButton.boundingBox();
		await card.element.evaluate((element: HTMLElement) => {
			element.style.maxWidth = '12rem';
		});
		// The question wraps and grows; the footer moves down below all of it.
		await expect.poll(async () => (await card.skipButton.boundingBox())?.y ?? 0).toBeGreaterThan(before?.y ?? 0);
		await page.waitForTimeout(500);
		const group = await question.boundingBox();
		const skip = await card.skipButton.boundingBox();
		expect((group?.y ?? 0) + (group?.height ?? 0)).toBeLessThanOrEqual(skip?.y ?? 0);
	});

	test('Space selects a checkbox option and Enter in the field moves on once there is an answer', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await card.nextButton.click();
		await card.option('Sprinkles').focus();
		await page.keyboard.press('Space');
		await card.expectPressed(['Sprinkles']);
		await card.customField.focus();
		await page.keyboard.press('Enter');
		await card.expectQuestion(q3);
		await card.customField.focus();
		await page.keyboard.press('Enter');
		await card.expectQuestion(q3);
		await card.expectEvents([answerChange(1, [2])]);
	});

	test('replacing the questions with focus inside moves focus to the first question and starts over', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await card.nextButton.click();
		await card.customField.fill('Mint');
		await card.customField.focus();
		await card.replaceQuestions(threeQuestions.questions);
		await card.expectQuestion(q1);
		await card.expectStep('1 / 3');
		expect(await card.focusPlace()).toBe(`question ${q1}`);
		await card.nextButton.click();
		await expect(card.customField).toHaveValue('');
		await card.expectPressed([]);

		// After sending, the same call shows the card again.
		await card.nextButton.click();
		await card.customField.fill('Kiosks');
		await card.customField.press('Enter');
		await expect(card.sentMessage).toBeVisible();
		expect(await card.focusPlace()).toBe('sent message');
		await card.replaceQuestions(threeQuestions.questions);
		await card.expectQuestion(q1);
		expect(await card.focusPlace()).toBe(`question ${q1}`);
	});

	test('the catalog\'s demo, which replaces the questions from an answer-change listener, cancels the answer\'s move', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await page.getByRole('button', { name: 'Replace the questions at the next answer' }).click();
		await card.choose('Five (full case)');
		const replacement = replacementQuestions.twoQuestions;
		await card.expectQuestion(replacement[0].q, replacement);
		await page.waitForTimeout(800);
		await card.expectQuestion(replacement[0].q, replacement);
		await card.expectPressed([]);
		await card.expectEvents([answerChange(0, [1])]);
		await expect(page.getByRole('status')).toHaveText('Replaced the questions while the answer was waiting to move on.');
	});

	test('options and fields are stable nodes: answers, navigation, labels and a same-sized replacement keep them, with focus and typed text', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await mark(card.option('Five (full case)'), 'five');
		await card.choose('Five (full case)');
		await card.expectQuestion(q2);
		await mark(card.option('Waffle bits'), 'waffle');
		await mark(card.customField, 'field-2');
		await card.choose('Waffle bits');
		await card.customField.fill('Mint');
		await card.customField.focus();
		await card.element.evaluate((element: BuiApprovalCard) => element.setLabels({ customPlaceholder: 'Anything else?' }));
		await expect(card.customField).toHaveAttribute('data-test-mark', 'field-2');
		await expect(card.customField).toBeFocused();
		await expect(card.customField).toHaveValue('Mint');

		await card.previousButton.click();
		await expect(card.option('Five (full case)')).toHaveAttribute('data-test-mark', 'five');
		await card.nextButton.click();
		await expect(card.option('Waffle bits')).toHaveAttribute('data-test-mark', 'waffle');
		await expect(card.customField).toHaveValue('Mint');

		// A replacement with an option at the same index keeps the node, with its new label.
		await card.replaceQuestions([threeQuestions.questions[0], { q: 'Which syrups?', type: 'check', options: ['Maple', 'Caramel', 'Agave'] }]);
		await card.nextButton.click();
		await expect(card.option('Caramel')).toHaveAttribute('data-test-mark', 'waffle');
		await expect(card.customField).toHaveAttribute('data-test-mark', 'field-2');
		await expect(card.customField).toHaveValue('');
	});

	test('repeated option labels are separate options, reported by index', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await card.replaceQuestions(unusualQuestions.repeated);
		await card.scope.getByRole('button', { name: 'Waffle cone', exact: true }).nth(1).click();
		await card.expectPressed(['Waffle cone']);
		await card.sendButton.click();
		await card.expectEvents([answerChange(0, [2]), submitted({ 0: [2] }, {})]);
	});

	test('a question that wraps and a question with only the typed answer each size the card', async ({ page }) => {
		await ApprovalCardDriver.open(page, 'catalog');
		const example = region(page, 'Long question, no options');
		const [first, second] = unusualQuestions.wrapping;
		const group = example.getByRole('group', { name: first.q });
		await expect(group).toBeVisible();
		const heights = [(await group.boundingBox())?.height ?? 0];
		await example.getByRole('button', { name: fixedNames.next }).click();
		const next = example.getByRole('group', { name: second.q });
		await expect(next).toBeVisible();
		heights.push((await next.boundingBox())?.height ?? 0);
		expect(heights[0]).toBeGreaterThan(heights[1]);
		const send = example.getByRole('button', { name: threeQuestions.labels.send, exact: true });
		await expect(send).toBeDisabled();
		await example.getByRole('textbox', { name: fixedNames.customField }).fill('Pistachio');
		await expect(send).toBeEnabled();
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await ApprovalCardDriver.open(page, 'catalog', { theme });
			const instances = {
				'Unthemed': {
					surface: themeValue('--theme-bui-surface-card', theme),
					text: themeValue('--theme-bui-text-default', theme),
				},
				'Container override': {
					surface: 'var(--global-bui-color-gray-209)',
					text: 'var(--global-bui-color-blue-788)',
				},
				'Instance override': {
					surface: 'var(--global-bui-color-green-958)',
					text: 'var(--global-bui-color-gray-247)',
				},
			};
			const controls: string[] = [];
			for (const [name, tokens] of Object.entries(instances)) {
				const container = region(page, name);
				const element = container.locator('bui-approval-card');
				await animationsFinished(element);
				const question = container.getByRole('group', { name: q1 });
				const [surface, text] = await computeIn(page, [
					{ property: 'background-color', value: tokens.surface },
					{ property: 'color', value: tokens.text },
				]);
				expect(await paintedBackground(question), `${name}: card surface`).toBe(surface);
				await expect(container.getByText(q1, { exact: true }), `${name}: question text`).toHaveCSS('color', text);
				// The styled host's own font family and size do not reach inside. Text
				// styles the element does not set, such as font-style, inherit, as
				// upstream's do (decision 0005).
				const option = container.getByRole('button', { name: 'Five (full case)' });
				await expect(option).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(container.getByText('Five (full case)', { exact: true })).toHaveCSS('font-size', '13px');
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

/**
 * The background a located element is painted on: its own, or that of the
 * nearest ancestor with one, crossing shadow roots.
 */
async function paintedBackground(locator: Locator): Promise<string> {
	return locator.evaluate((element) => {
		for (let node: Element | null = element; node; node = node.parentElement ?? ((node.getRootNode() as ShadowRoot).host ?? null)) {
			const background = getComputedStyle(node).backgroundColor;
			if (background !== 'rgba(0, 0, 0, 0)' && background !== 'transparent') {
				return background;
			}
		}
		return 'transparent';
	});
}

test.describe('bui-approval-card on detaching', () => {
	// Counts what the page has pending: timeouts, animation frames, resize
	// observations and listeners on nodes inside shadow roots. Installed
	// before the page's own scripts run.
	test.beforeEach(async ({ page }) => {
		await page.addInitScript(() => {
			const timeouts = new Set<number>();
			const frames = new Set<number>();
			const observed = new Map<ResizeObserver, Set<Element>>();
			const listeners = new Set<string>();
			const ids = new WeakMap<object, number>();
			let next = 0;
			const id = (value: object): number => {
				if (!ids.has(value)) {
					ids.set(value, next++);
				}
				return ids.get(value) ?? -1;
			};
			const { setTimeout: set, clearTimeout: clear, requestAnimationFrame: request, cancelAnimationFrame: cancel } = window;
			window.setTimeout = ((handler: TimerHandler, delay?: number, ...rest: unknown[]) => {
				const timer = set(() => {
					timeouts.delete(timer);
					if (typeof handler === 'function') {
						handler(...rest);
					}
				}, delay);
				timeouts.add(timer);
				return timer;
			}) as typeof window.setTimeout;
			window.clearTimeout = ((timer?: number) => {
				if (timer !== undefined) {
					timeouts.delete(timer);
				}
				clear(timer);
			}) as typeof window.clearTimeout;
			window.requestAnimationFrame = (callback: FrameRequestCallback) => {
				const frame = request((time) => {
					frames.delete(frame);
					callback(time);
				});
				frames.add(frame);
				return frame;
			};
			window.cancelAnimationFrame = (frame: number) => {
				frames.delete(frame);
				cancel(frame);
			};
			const { observe, unobserve, disconnect } = ResizeObserver.prototype;
			ResizeObserver.prototype.observe = function (target: Element, options?: ResizeObserverOptions) {
				observed.set(this, (observed.get(this) ?? new Set()).add(target));
				observe.call(this, target, options);
			};
			ResizeObserver.prototype.unobserve = function (target: Element) {
				observed.get(this)?.delete(target);
				unobserve.call(this, target);
			};
			ResizeObserver.prototype.disconnect = function () {
				observed.delete(this);
				disconnect.call(this);
			};
			const { addEventListener: add, removeEventListener: remove } = EventTarget.prototype;
			const key = (target: EventTarget, type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions) =>
				`${id(target)} ${type} ${listener ? id(listener) : 'null'} ${typeof options === 'boolean' ? options : Boolean(options?.capture)}`;
			EventTarget.prototype.addEventListener = function (type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions) {
				if (this instanceof Node && this.getRootNode() instanceof ShadowRoot) {
					listeners.add(key(this, type, listener, options));
				}
				add.call(this, type, listener, options);
			};
			EventTarget.prototype.removeEventListener = function (type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions) {
				listeners.delete(key(this, type, listener, options));
				remove.call(this, type, listener, options);
			};
			Object.assign(window, {
				pending: () => ({
					timeouts: timeouts.size,
					frames: frames.size,
					observed: [...observed.values()].reduce((sum, targets) => sum + targets.size, 0),
					listeners: listeners.size,
				}),
			});
		});
	});

	async function pending(page: Page): Promise<{ timeouts: number; frames: number; observed: number; listeners: number }> {
		return page.evaluate(() => (window as unknown as { pending: () => { timeouts: number; frames: number; observed: number; listeners: number } }).pending());
	}

	test('back navigation and repeated clicks leave no timer or frame behind, and add no listener', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await expect.poll(() => pending(page)).toMatchObject({ timeouts: 0, frames: 0 });
		const before = await pending(page);
		for (let round = 0; round < 3; round++) {
			await card.nextButton.click();
			await card.previousButton.click();
		}
		await card.choose('Three (core line)');
		await card.choose('Five (full case)');
		await card.choose('Five (full case)');
		await card.expectQuestion(q2);
		await card.previousButton.click();
		await card.expectQuestion(q1);
		await expect.poll(() => pending(page)).toEqual(before);
		await card.expectEvents([answerChange(0, [0]), answerChange(0, [1])]);
	});

	test('detaching mid-slide with a radio answer waiting leaves no timer, frame, observer or listener; reconnecting gives one event per action', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await page.waitForTimeout(500);
		// Only the fixture: the page's other instances go, so what is left is this one's.
		await page.evaluate(() => {
			for (const other of document.querySelectorAll('bui-approval-card:not([data-example="fixture"])')) {
				other.remove();
			}
		});
		await expect.poll(() => pending(page)).toMatchObject({ timeouts: 0, frames: 0 });
		const connected = await pending(page);
		expect(connected.observed).toBeGreaterThan(0);
		expect(connected.listeners).toBeGreaterThan(0);

		// Back and forth: a slide and a counter roll run; then a radio answer waits.
		await card.nextButton.click();
		await card.previousButton.click();
		await card.option('Five (full case)').click();
		const detached = await card.element.evaluate((element) => {
			const parent = element.parentElement;
			element.remove();
			(window as unknown as { detached: { parent: HTMLElement | null; element: Element } }).detached = { parent, element };
			return (window as unknown as { pending: () => object }).pending();
		});
		expect(detached).toEqual({ timeouts: 0, frames: 0, observed: 0, listeners: 0 });
		await page.waitForTimeout(700);
		expect(await pending(page)).toEqual({ timeouts: 0, frames: 0, observed: 0, listeners: 0 });

		// Reconnected twice: the waiting answer moves on once, after its full delay, and nothing is doubled.
		await page.evaluate(() => {
			const { parent, element } = (window as unknown as { detached: { parent: HTMLElement; element: Element } }).detached;
			parent.append(element);
			element.remove();
			parent.append(element);
		});
		expect((await pending(page)).listeners).toBe(connected.listeners);
		expect((await pending(page)).observed).toBe(connected.observed);
		await card.expectQuestion(q2);
		await card.choose('Waffle bits');
		await card.expectEvents([answerChange(0, [1]), answerChange(1, [1])]);
	});
});

test.describe('bui-approval-card with reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });

	test('the step counter shows the new step at once, with the page\'s timers stopped', async ({ page }) => {
		await page.clock.install();
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		await card.nextButton.click();
		await card.expectQuestion(q2);
		// The counter's text is the new step alone, without the roll's old digit.
		await expect(card.scope.getByText('2/3', { exact: true })).toBeVisible();
	});

	test('reaches the same usable state without waiting for motion', async ({ page }) => {
		const card = await ApprovalCardDriver.open(page, 'catalog');
		await card.choose('Five (full case)');
		await card.expectQuestion(q2);
		const question = card.scope.getByRole('group', { name: q2 });
		await expect(question).toHaveCSS('opacity', '1');
		await card.choose('Sprinkles');
		await card.continueButton.click();
		await card.expectQuestion(q3);
		await card.choose('Food trucks');
		await expect(card.sentMessage).toBeVisible();
		await card.expectEvents([answerChange(0, [1]), answerChange(1, [2]), answerChange(2, [0]), submitted({ 0: [1], 1: [2], 2: [0] }, {})]);
	});
});
