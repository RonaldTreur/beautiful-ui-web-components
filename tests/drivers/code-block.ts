// One driver for both CodeBlock fixtures: the React reference route and the
// catalog page. A scenario written against it runs unchanged on either side.
// Neither side gives a row a role, so a row is found from its `code` element:
// the row is its parent, and the number stands right before it.

import { type Locator, type Page, expect } from '@playwright/test';
import type { CodeBlockDatasetName, CodeBlockVariantName, DiffRow } from '../components/code-block/dataset.ts';
import type { TokenKind } from '../components/code-block/expected.ts';
import { computeIn } from '../support/css.ts';
import { assetsReady } from '../support/fixture.ts';
import type { BuiCodeBlock } from '../../packages/ui/src/components/code-block/index.ts';

declare global {
	interface Window {
		// The reference route's host controller (apps/reference/code-block/main.tsx).
		codeBlockFixture?: {
			setVariant: (variant: CodeBlockVariantName) => void;
			setLines: (lines: readonly string[], copyText?: string) => void;
			setDiff: (rows: readonly DiffRow[]) => void;
		};
		/** What the page wrote through the recorder of `replaceClipboard()`. */
		clipboardWrites?: string[];
	}
}

export const sides = ['reference', 'catalog'] as const;
export type Side = typeof sides[number];

export type Theme = 'light' | 'dark';

export interface FixtureOptions {
	theme?: Theme;
	frame?: 'default' | 'constrained';
	dataset?: CodeBlockDatasetName;
	variant?: CodeBlockVariantName;
}

export function fixtureUrl(side: Side, { theme = 'light', frame = 'default', dataset = 'demo', variant = 'code' }: FixtureOptions = {}): string {
	const params = new URLSearchParams({ theme, frame, dataset, variant });
	return side === 'reference' ? `/reference/code-block/?${params}` : `/catalog/code-block.html?${params}`;
}

/** A row's box, its number's and its code's, as drawn now. */
export interface RowBoxes {
	row: { x: number; y: number; width: number; height: number };
	numberTop: number;
	codeTop: number;
	codeHeight: number;
	lineHeight: number;
}

/**
 * Replaces the clipboard's `writeText` before the page loads. `record` notes
 * each text in `window.clipboardWrites` and succeeds, `refuse` notes it and
 * rejects, and `missing` takes `navigator.clipboard` away.
 */
export async function replaceClipboard(page: Page, how: 'record' | 'refuse' | 'missing'): Promise<void> {
	await page.addInitScript((how) => {
		const writes: string[] = [];
		window.clipboardWrites = writes;
		if (how === 'missing') {
			Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
			return;
		}
		navigator.clipboard.writeText = (text) => {
			writes.push(text);
			return how === 'record' ? Promise.resolve() : Promise.reject(new DOMException('Refused by the test.', 'NotAllowedError'));
		};
	}, how);
}

/** Makes "Copied" stay, by leaving out the timer of 1500ms that ends it. Everything else on the page keeps its time. */
export async function keepCopied(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const { setTimeout: set } = window;
		window.setTimeout = ((handler: TimerHandler, delay?: number, ...rest: unknown[]) =>
			delay === 1500 ? 0 : set(handler, delay, ...rest)) as typeof window.setTimeout;
	});
}

export class CodeBlockDriver {
	private constructor(readonly page: Page, readonly side: Side) {}

	/** Opens the fixture and waits until it shows its first line with the fonts loaded. */
	static async open(page: Page, side: Side, options: FixtureOptions = {}): Promise<CodeBlockDriver> {
		const driver = new CodeBlockDriver(page, side);
		await page.goto(fixtureUrl(side, options));
		if (side === 'catalog') {
			// The catalog page marks itself ready once it has supplied every instance's data.
			await page.locator('body[data-ready]').waitFor({ state: 'attached' });
		} else {
			await page.waitForFunction(() => window.codeBlockFixture !== undefined);
		}
		await expect(driver.codes.first()).toBeVisible();
		await assetsReady(page, driver.scope);
		return driver;
	}

	/** Opens the fixture with the page's clock stopped, so "Copied" ends only as the test moves it. */
	static async openPaused(page: Page, side: Side, options: FixtureOptions = {}): Promise<CodeBlockDriver> {
		await page.clock.install();
		const driver = await CodeBlockDriver.open(page, side, options);
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
		return driver;
	}

	/** The landmark or region that holds the fixture instance. */
	get scope(): Locator {
		return this.side === 'reference'
			? this.page.getByRole('main', { name: 'CodeBlock fixture' })
			: this.page.getByRole('region', { name: 'CodeBlock fixture' });
	}

	/** The frame around the fixture, for screenshots. */
	get frame(): Locator {
		return this.page.getByTestId('fixture-frame');
	}

	/** The fixture's only button. */
	get copyButton(): Locator {
		return this.scope.getByRole('button');
	}

	/** The code of each row of the view that shows. */
	get codes(): Locator {
		return this.scope.getByRole('code');
	}

	/** The counts in the header of the diff view, `+N` and `-N`. */
	get counts(): Locator {
		return this.scope.getByText(/^[+-]\d+$/);
	}

	/** The number and the code of each row that shows, in order. */
	async rows(): Promise<Array<[number: string, code: string]>> {
		return this.codes.evaluateAll((codes) => codes.map((code) => [code.previousElementSibling?.textContent ?? '', code.textContent ?? '']));
	}

	async rowBoxes(): Promise<RowBoxes[]> {
		return this.codes.evaluateAll((codes) => codes.map((code) => {
			const { x, y, width, height } = (code.parentElement ?? code).getBoundingClientRect();
			const own = code.getBoundingClientRect();
			return {
				row: { x, y, width, height },
				numberTop: code.previousElementSibling?.getBoundingClientRect().top ?? NaN,
				codeTop: own.top,
				codeHeight: own.height,
				lineHeight: parseFloat(getComputedStyle(code).lineHeight),
			};
		}));
	}

	/**
	 * The stretches of each row's code and the kind of token each is drawn as.
	 * It reads the kinds from the inks, so the page must show the dark theme,
	 * the one in which every kind differs from every other on every surface.
	 */
	async tokens(): Promise<Array<Array<[text: string, kind: TokenKind]>>> {
		const literal = 'var(--theme-bui-text-literal)';
		const values = this.side === 'reference'
			? ['var(--orange)', 'var(--orange)', 'var(--accent-ink)']
			: [literal, `color-mix(in oklab, ${literal} 75%, var(--theme-bui-text-default))`, 'var(--theme-bui-accent-text)'];
		const [plainLiteral, changedLiteral, keyword] = await computeIn(this.page, values.map((value) => ({ property: 'color', value })));
		return this.codes.evaluateAll((codes, { literals, keyword }) => codes.map((code) => {
			const stretches: Array<[string, TokenKind]> = [];
			const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
			while (walker.nextNode()) {
				const { parentElement, nodeValue } = walker.currentNode;
				if (parentElement && nodeValue) {
					const { color, fontWeight } = getComputedStyle(parentElement);
					stretches.push([nodeValue, literals.includes(color) ? 'literal' : color === keyword ? 'keyword' : fontWeight === '500' ? 'call' : 'plain']);
				}
			}
			return stretches;
		}), { literals: [plainLiteral, changedLiteral], keyword });
	}

	/** What the page wrote through `replaceClipboard()`. */
	async clipboardWrites(): Promise<string[]> {
		return this.page.evaluate(() => window.clipboardWrites ?? []);
	}

	/** The lines of the event log, oldest first. */
	async expectCopied(texts: readonly string[]): Promise<void> {
		await expect(this.page.getByRole('log', { name: 'Events' }).getByRole('listitem'))
			.toHaveText(texts.map((text) => `code-copied ${JSON.stringify({ text })}`));
	}

	/** Switches the view as a host does. */
	async setVariant(variant: CodeBlockVariantName): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate((variant) => window.codeBlockFixture?.setVariant(variant), variant);
		} else {
			await this.element.evaluate((element: BuiCodeBlock, variant) => {
				element.variant = variant;
			}, variant);
		}
	}

	/** Replaces the listing and the copy text as a host does. */
	async setLines(lines: readonly string[], copyText?: string): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate(({ lines, copyText }) => window.codeBlockFixture?.setLines(lines, copyText), { lines, copyText });
		} else {
			await this.element.evaluate((element: BuiCodeBlock, { lines, copyText }) => element.setLines(lines, copyText), { lines, copyText });
		}
	}

	/** Replaces the rows of the diff as a host does. */
	async setDiff(rows: readonly DiffRow[]): Promise<void> {
		if (this.side === 'reference') {
			await this.page.evaluate((rows) => window.codeBlockFixture?.setDiff(rows), rows);
		} else {
			await this.element.evaluate((element: BuiCodeBlock, rows) => element.setDiff(rows), rows);
		}
	}

	/** The catalog's instance. Only the catalog has a custom element. */
	get element(): Locator {
		if (this.side !== 'catalog') {
			throw new Error('Only the catalog fixture is a custom element.');
		}
		return this.scope.locator('bui-code-block');
	}
}
