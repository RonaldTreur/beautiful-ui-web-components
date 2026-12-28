// One driver for both AutomationSentence fixtures: the React reference route
// and the catalog page. A scenario written against it runs unchanged on
// either side.

import { type Locator, type Page, expect } from '@playwright/test';
import type { Part } from '../components/automation-sentence/dataset.ts';
import { assetsReady } from '../support/fixture.ts';
import type { AutomationSentenceValue, BuiAutomationSentence } from '../../packages/ui/src/components/automation-sentence/index.ts';

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';

export interface FixtureOptions {
	theme?: Theme;
	frame?: 'default' | 'constrained';
}

export interface LoggedEvent {
	type: string;
	detail: AutomationSentenceValue & { on?: boolean };
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame });
	return side === 'reference' ? `/reference/automation-sentence/?${params}` : `/catalog/automation-sentence.html?${params}`;
}

export class AutomationSentenceDriver {
	private constructor(readonly page: Page, readonly side: Side) {}

	/** Opens the fixture, with an empty sentence, and waits for the fonts. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<AutomationSentenceDriver> {
		const driver = new AutomationSentenceDriver(page, side);
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		}
		await expect(driver.turnOn).toBeVisible();
		await assetsReady(page, driver.scope);
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'AutomationSentence fixture' })
			: this.page.getByRole('region', { name: 'AutomationSentence fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	get field(): Locator {
		return this.scope.getByRole('combobox', { name: 'Automation sentence', exact: true });
	}

	get turnOn(): Locator {
		return this.scope.getByRole('button', { name: 'Turn on', exact: true });
	}

	get switch(): Locator {
		return this.scope.getByRole('switch', { name: 'Automation on', exact: true });
	}

	get list(): Locator {
		return this.scope.getByRole('listbox', { name: 'Suggestions', exact: true });
	}

	get suggestions(): Locator {
		return this.list.getByRole('option');
	}

	/** The suggestion whose phrase is `label`. Its hint is part of its name. */
	suggestion(label: string): Locator {
		return this.suggestions.filter({ hasText: label });
	}

	get activeSuggestion(): Locator {
		return this.list.getByRole('option', { selected: true });
	}

	get completeHint(): Locator {
		return this.scope.getByText('Tab to complete', { exact: true });
	}

	/** The tag whose phrase is `label`. */
	tag(label: string): Locator {
		return this.tags.filter({ hasText: label });
	}

	get tags(): Locator {
		return this.scope.getByRole('button', { name: /^(Trigger|Filter|Action|Channel|Schedule): .+\. Change or remove$/ });
	}

	get menu(): Locator {
		return this.scope.getByRole('menu', { name: /^Change (trigger|filter|action|channel|schedule)$/ });
	}

	choice(label: string): Locator {
		return this.menu.getByRole('menuitemradio', { name: label, exact: true });
	}

	get remove(): Locator {
		return this.menu.getByRole('menuitem', { name: 'Remove', exact: true });
	}

	/** Types `keys` one by one, and takes the completion with Tab. */
	async complete(...phrases: string[]): Promise<void> {
		for (const keys of phrases) {
			await this.page.keyboard.type(keys);
			await this.page.keyboard.press('Tab');
		}
	}

	/** Writes "When [a freezer runs warm], [open a Linear issue] ", which can be turned on. */
	async writeReady(): Promise<void> {
		await this.field.focus();
		await this.complete('When a f', ', op');
		await this.expectSentence('When [a freezer runs warm], [open a Linear issue] ');
	}

	async openMenu(label: string): Promise<void> {
		await this.tag(label).click();
		await expect(this.menu).toBeFocused();
	}

	/**
	 * The sentence as shown: the visible texts of the line in order, each tag
	 * in brackets, and what the field holds. What is hidden from assistive
	 * technology, such as the faint text, is not part of it.
	 */
	async sentence(): Promise<string> {
		return this.field.evaluate((field) => {
			const read = (node: Node): string => {
				if (node instanceof Text) {
					return node.data;
				}
				if (node === field) {
					return (field as HTMLInputElement).value;
				}
				if (!(node instanceof Element) || node.getAttribute('aria-hidden') === 'true' || node.getAttribute('role') === 'menu') {
					return '';
				}
				const text = [...node.childNodes].map(read).join('');
				return node.getAttribute('aria-haspopup') === 'menu' ? `[${text}]` : text;
			};
			// The line is the block the field is in.
			let line = field.parentElement;
			while (line && getComputedStyle(line).display !== 'block') {
				line = line.parentElement;
			}
			return line ? read(line) : '';
		});
	}

	async expectSentence(sentence: string): Promise<void> {
		await expect.poll(() => this.sentence()).toBe(sentence);
	}

	/** The faint text after the field, or '' when there is none. */
	async ghost(): Promise<string> {
		return this.field.evaluate((field) => {
			for (let node: Element | null = field; node; node = node.parentElement) {
				const next = node.nextElementSibling;
				if (next) {
					return next.getAttribute('aria-hidden') === 'true' && getComputedStyle(next).position === 'static' && getComputedStyle(next).visibility === 'visible' ? next.textContent : '';
				}
			}
			return '';
		});
	}

	async expectGhost(text: string): Promise<void> {
		await expect.poll(() => this.ghost()).toBe(text);
	}

	/** Checks the field's text and where the caret is in it. */
	async expectDraft(value: string, caret: number): Promise<void> {
		await expect(this.field).toBeFocused();
		await expect(this.field).toHaveValue(value);
		await expect.poll(() => this.field.evaluate((field: HTMLInputElement) => [field.selectionStart, field.selectionEnd])).toEqual([caret, caret]);
	}

	/** Presses an arrow key `count` times. */
	async move(key: 'ArrowLeft' | 'ArrowRight', count: number): Promise<void> {
		for (let step = 0; step < count; step++) {
			await this.page.keyboard.press(key);
		}
	}

	/** The events in the catalog's log, oldest first. */
	async events(): Promise<LoggedEvent[]> {
		const lines = await this.page.getByRole('log', { name: 'Events' }).getByRole('listitem').allTextContents();
		return lines.map((line) => {
			const at = line.indexOf(' ');
			return { type: line.slice(0, at), detail: JSON.parse(line.slice(at + 1)) as LoggedEvent['detail'] };
		});
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-automation-sentence');
	}

	async setSentence(parts: readonly Part[]): Promise<void> {
		await this.element.evaluate((element: BuiAutomationSentence, parts) => element.setSentence(parts), parts);
	}

	async getSentence(): Promise<AutomationSentenceValue> {
		return this.element.evaluate((element: BuiAutomationSentence) => element.getSentence());
	}
}
