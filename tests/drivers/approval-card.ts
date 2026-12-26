// One driver for both ApprovalCard fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
// Locators use roles and accessible names only. The few places where the two
// sides differ, such as how a host replaces the questions, live here.
//
// Inactive questions are hidden from assistive technology on both sides, so a
// role locator finds only the options and field of the question shown.

import { type Locator, type Page, expect } from '@playwright/test';
import {
	type ApprovalCardDatasetName,
	type ApprovalQuestion,
	approvalCardDatasets,
} from '../components/approval-card/dataset.ts';
import { type FocusPlace, type LoggedEvent, fixedNames } from '../components/approval-card/expected.ts';
import { framesDrawn } from '../support/animations.ts';
import type { BuiApprovalCard } from '../../packages/ui/src/components/approval-card/index.ts';

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/approval-card/main.tsx).
		approvalCardFixture?: { setQuestions: (questions: readonly ApprovalQuestion[]) => void };
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';
export type Frame = 'default' | 'constrained';

export interface FixtureOptions {
	theme?: Theme;
	frame?: Frame;
	dataset?: ApprovalCardDatasetName;
	/** Reference only: upstream's `resettable` prop. */
	resettable?: boolean;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'three', resettable }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset });
	if (resettable !== undefined) {
		params.set('resettable', String(resettable));
	}
	return side === 'reference' ? `/reference/approval-card/?${params}` : `/catalog/approval-card.html?${params}`;
}

function isAnswer(value: unknown): value is number[] {
	return Array.isArray(value) && value.every((item) => typeof item === 'number');
}

function isRecordOf<T>(value: unknown, check: (item: unknown) => item is T): value is Record<string, T> {
	return typeof value === 'object' && value !== null && Object.values(value).every(check);
}

const isString = (value: unknown): value is string => typeof value === 'string';

/** Reads one line of either fixture's event log: the event type, a space and the detail as JSON. */
export function parseLoggedEvent(entry: string): LoggedEvent {
	const space = entry.indexOf(' ');
	const type = entry.slice(0, space);
	const detail: unknown = JSON.parse(entry.slice(space + 1));
	if (type === 'dismissed' && detail === null) {
		return { type, detail };
	}
	if (typeof detail === 'object' && detail !== null) {
		if (type === 'answer-change' && 'questionIndex' in detail && typeof detail.questionIndex === 'number'
			&& 'answer' in detail && isAnswer(detail.answer)) {
			return { type, detail: { questionIndex: detail.questionIndex, answer: detail.answer } };
		}
		if (type === 'submitted' && 'answers' in detail && isRecordOf(detail.answers, isAnswer)) {
			if (!('customAnswers' in detail)) {
				return { type, detail: { answers: detail.answers } };
			}
			if (isRecordOf(detail.customAnswers, isString)) {
				return { type, detail: { answers: detail.answers, customAnswers: detail.customAnswers } };
			}
		}
	}
	throw new Error(`Unexpected event log entry: ${entry}`);
}

export class ApprovalCardDriver {
	readonly labels;
	readonly questions: readonly ApprovalQuestion[];

	private constructor(readonly page: Page, readonly side: Side, dataset: ApprovalCardDatasetName) {
		this.labels = approvalCardDatasets[dataset].labels;
		this.questions = approvalCardDatasets[dataset].questions;
	}

	/** Opens the fixture and waits until it shows its first question with its fonts loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<ApprovalCardDriver> {
		const driver = new ApprovalCardDriver(page, side, options.dataset ?? 'three');
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		}
		await expect(driver.customField).toBeVisible();
		await driver.fontsReady();
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'ApprovalCard fixture' })
			: this.page.getByRole('region', { name: 'ApprovalCard fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	/** An option of the question shown. */
	option(name: string): Locator {
		return this.scope.getByRole('button', { name, exact: true });
	}

	get customField(): Locator {
		return this.scope.getByRole('textbox', { name: fixedNames.customField, exact: true });
	}

	get dismissButton(): Locator {
		return this.scope.getByRole('button', { name: fixedNames.dismiss, exact: true });
	}

	get previousButton(): Locator {
		return this.scope.getByRole('button', { name: fixedNames.previous, exact: true });
	}

	get nextButton(): Locator {
		return this.scope.getByRole('button', { name: fixedNames.next, exact: true });
	}

	get skipButton(): Locator {
		return this.scope.getByRole('button', { name: this.labels.skip, exact: true });
	}

	get continueButton(): Locator {
		return this.scope.getByRole('button', { name: this.labels.continue, exact: true });
	}

	get sendButton(): Locator {
		return this.scope.getByRole('button', { name: this.labels.send, exact: true });
	}

	get sentMessage(): Locator {
		return this.scope.getByText(this.labels.sentMessage, { exact: true });
	}

	/**
	 * Chooses an option of the question shown, once the slide that brings it
	 * into view has ended. For a moment at the end of a slide WebKit places the
	 * options where they were partway through it, and a press then lands beside
	 * the option (decision 0021).
	 */
	async choose(name: string): Promise<void> {
		const option = this.option(name);
		const moved = await option.evaluate(async (button) => {
			// Only what moves the option, so a change of color does not hold up a second choice. A transition
			// that has just ended still counts. The card's entrance is listed for good, so it counts while it runs.
			const motion: Animation[] = [];
			for (let box = button.parentElement; box; box = box.parentElement) {
				motion.push(...box.getAnimations().filter((animation) => animation instanceof CSSTransition || animation.playState === 'running'));
			}
			await Promise.all(motion.map((animation) => animation.finished.catch(() => undefined)));
			return motion.length > 0;
		});
		if (moved) {
			await framesDrawn(this.page);
		}
		await option.click();
	}

	/**
	 * The text of the question shown: the one of `questions` whose text is in the
	 * accessibility tree. Inactive questions are hidden from it on both sides.
	 */
	async activeQuestion(questions: readonly ApprovalQuestion[] = this.questions): Promise<string | null> {
		const snapshot = await this.scope.ariaSnapshot();
		const shown = questions.map(({ q }) => q).filter((q) => snapshot.includes(q));
		return shown.length === 1 ? shown[0] : null;
	}

	async expectQuestion(text: string, questions: readonly ApprovalQuestion[] = this.questions): Promise<void> {
		await expect.poll(() => this.activeQuestion(questions)).toBe(text);
	}

	/** The names of the selected options of the question shown, in order. */
	async pressedOptions(): Promise<string[]> {
		const snapshot = await this.scope.ariaSnapshot();
		return [...snapshot.matchAll(/^\s*- button "(.*)" \[pressed\]/gm)].map(([, name]) => name);
	}

	async expectPressed(names: readonly string[]): Promise<void> {
		await expect.poll(() => this.pressedOptions()).toEqual(names);
	}

	/** The step counter as its accessible text reads, such as "2 / 3", once it has stopped rolling. */
	async step(): Promise<string | null> {
		const snapshot = await this.scope.ariaSnapshot();
		return snapshot.match(/^\s*- text: (\d+ \/ \d+)$/m)?.[1] ?? null;
	}

	async expectStep(step: string): Promise<void> {
		await expect.poll(() => this.step()).toBe(step);
	}

	/** Replaces the questions as a host would: no user action, no change of focus. */
	async replaceQuestions(questions: readonly ApprovalQuestion[]): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate((next) => {
				if (!window.approvalCardFixture) {
					throw new Error('The reference fixture has no host controller.');
				}
				window.approvalCardFixture.setQuestions(next);
			}, questions);
		} else {
			await this.element.evaluate((element: BuiApprovalCard, next) => element.setQuestions(next), questions);
		}
	}

	/**
	 * Where focus is, read in one step, following focus into shadow roots: the
	 * page, the field, the sent message, a question by its text, a button by its
	 * name, or anything else. Focus on a control inside an aria-hidden question
	 * reads as `hidden` and its name.
	 */
	async focusPlace(): Promise<FocusPlace> {
		return this.scope.evaluate((scope, { fieldName, sentMessage }): FocusPlace => {
			let active: Element | null = document.activeElement;
			while (active?.shadowRoot?.activeElement) {
				active = active.shadowRoot.activeElement;
			}
			if (active === null || active === document.body) {
				return 'page';
			}
			let hidden = false;
			for (let node: Node | null = active; node; node = node.parentNode instanceof ShadowRoot ? node.parentNode.host : node.parentNode) {
				if (node instanceof Element && node.getAttribute('aria-hidden') === 'true') {
					hidden = true;
				}
			}
			let host: Node = active;
			while (host.getRootNode() instanceof ShadowRoot) {
				host = (host.getRootNode() as ShadowRoot).host;
			}
			if (!scope.contains(host)) {
				return 'elsewhere';
			}
			const name = active.getAttribute('aria-label') ?? active.textContent?.trim() ?? '';
			if (hidden) {
				return `hidden ${name}`;
			}
			if (active instanceof HTMLInputElement && name === fieldName) {
				return 'field';
			}
			if (active instanceof HTMLButtonElement) {
				return `button ${name}`;
			}
			if (active.getAttribute('role') === 'group') {
				const labelledBy = active.getAttribute('aria-labelledby');
				const root = active.getRootNode();
				const label = labelledBy && (root instanceof ShadowRoot || root instanceof Document) ? root.getElementById(labelledBy) : null;
				return `question ${label?.textContent ?? ''}`;
			}
			if (active.textContent?.trim() === sentMessage) {
				return 'sent message';
			}
			return 'elsewhere';
		}, { fieldName: fixedNames.customField, sentMessage: this.labels.sentMessage });
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-approval-card');
	}

	/** The events the fixture logged, oldest first. */
	async events(): Promise<LoggedEvent[]> {
		const entries = await this.page.getByRole('log', { name: 'Events' }).getByRole('listitem').allTextContents();
		return entries.map(parseLoggedEvent);
	}

	async expectEvents(events: readonly LoggedEvent[]): Promise<void> {
		await expect.poll(() => this.events()).toEqual(events);
	}

	async fontsReady(): Promise<void> {
		await this.page.evaluate(() => document.fonts.ready.then(() => undefined));
	}
}
