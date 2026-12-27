// What only the port has: the host contract (the attributes, the methods and
// the event), failed copies, names and announcements, stable nodes, cleanup on
// detaching, theming (THEME-01) and an automated accessibility check. They run
// on the catalog page in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiCodeBlock } from '../../../packages/ui/src/components/code-block/index.ts';
import { CodeBlockDriver, keepCopied, replaceClipboard } from '../../drivers/code-block.ts';
import { animationsDone, framesDrawn } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { samplePixels } from '../../support/pixels.ts';
import { demo, unusual } from './dataset.ts';
import { code01 } from './expected.ts';

const themes = ['light', 'dark'] as const;
const joined = demo.lines.join('\n');

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

/** The colour drawn in the element's header, halfway along it and above its text. */
async function drawnSurface(element: Locator): Promise<unknown> {
	const { width } = await element.boundingBox() ?? { width: 0 };
	return (await samplePixels(element.page(), await element.screenshot({ scale: 'css' }), [[width / 2, 6]]))[0];
}

/** How the engine draws `color`, so that it compares with a drawn surface. */
async function drawnColor(page: Page, color: string): Promise<unknown> {
	const swatch = await page.evaluateHandle((color) => {
		const element = document.createElement('div');
		element.style.cssText = `position: fixed; inset: 0 auto auto 0; z-index: 1; width: 8px; height: 8px; background: ${color}`;
		return document.body.appendChild(element);
	}, color);
	const [pixel] = await samplePixels(page, await swatch.screenshot({ scale: 'css' }), [[4, 4]]);
	await swatch.evaluate((element) => element.remove());
	return pixel;
}

/** Collects the errors nothing on the page catches, rejections included. */
function uncaught(page: Page): string[] {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	return errors;
}

test.describe('bui-code-block on the catalog page', () => {
	for (const theme of themes) {
		for (const dataset of ['demo', 'unusual'] as const) {
			test(`an automated accessibility check passes in the ${theme} theme with ${dataset}, in both views and while "Copied" shows`, async ({ page }) => {
				await replaceClipboard(page, 'record');
				await keepCopied(page);
				const block = await CodeBlockDriver.open(page, 'catalog', { theme, dataset });
				expect(await axeViolations(page)).toEqual([]);
				await block.copyButton.hover();
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
				await block.copyButton.click();
				await expect(block.copyButton).toHaveText('Copied');
				for (const name of ['Unthemed', 'Container override', 'Instance override']) {
					await region(page, name).getByRole('button', { name: 'Copy code', exact: true }).click();
					await expect(region(page, name).getByRole('button', { name: 'Copied', exact: true })).toBeVisible();
				}
				await page.mouse.move(0, 0);
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
				await block.setVariant('diff');
				expect(await axeViolations(page)).toEqual([]);
			});
		}
	}

	test('while "Copied" shows it is the button\'s name, and a status announces it', async ({ page }) => {
		await replaceClipboard(page, 'record');
		const block = await CodeBlockDriver.openPaused(page, 'catalog');
		const status = block.scope.getByRole('status');
		await expect(status).toHaveText('');
		await expect(block.copyButton).toHaveAccessibleName('Copy code');
		await block.copyButton.click();
		await expect(block.copyButton).toHaveAccessibleName('Copied');
		await expect(status).toHaveText('Copied');
		await page.clock.runFor(1500);
		await expect(block.copyButton).toHaveAccessibleName('Copy code');
		await expect(status).toHaveText('');
	});

	test('each added and removed row says so in text that is not drawn', async ({ page }) => {
		const block = await CodeBlockDriver.open(page, 'catalog', { variant: 'diff' });
		const rowTexts = block.codes.locator('..');
		await expect(rowTexts.nth(3)).toHaveText(/^Removed4 /);
		await expect(rowTexts.nth(4)).toHaveText(/^Added4 /);
		await expect(rowTexts.nth(5)).toHaveText(/^Added5 /);
		await expect(block.scope.getByText(/^(Added|Removed)$/)).toHaveCount(3);
		for (const text of await block.scope.getByText(/^(Added|Removed)$/).all()) {
			await expect(text).toHaveCSS('clip-path', 'inset(50%)');
		}
	});

	for (const how of ['refuse', 'missing'] as const) {
		test(`a copy changes and reports nothing when the clipboard is ${how === 'refuse' ? 'refused' : 'missing'}`, async ({ page }) => {
			await replaceClipboard(page, how);
			const errors = uncaught(page);
			const block = await CodeBlockDriver.open(page, 'catalog');
			await block.copyButton.click();
			await block.copyButton.click();
			expect(await block.clipboardWrites()).toEqual(how === 'refuse' ? [joined, joined] : []);
			await framesDrawn(page);
			await expect(block.copyButton).toHaveText('Copy');
			await expect(block.copyButton).toHaveAccessibleName('Copy code');
			await block.expectCopied([]);
			expect(errors).toEqual([]);
		});
	}

	test('code-copied fires after the button shows "Copied", with the text that was written, as a snapshot', async ({ page }) => {
		// A write that ends only when the test says so.
		await page.addInitScript(() => {
			navigator.clipboard.writeText = () => new Promise((resolve) => {
				(window as unknown as { finishWrite: () => void }).finishWrite = resolve;
			});
		});
		const block = await CodeBlockDriver.open(page, 'catalog');
		await page.evaluate(() => {
			const seen: unknown[] = [];
			(window as unknown as { seen: unknown[] }).seen = seen;
			document.addEventListener('code-copied', (event) => {
				const { bubbles, composed, cancelable, detail } = event as CustomEvent<{ text: string }>;
				const element = event.composedPath().find((node) => node instanceof HTMLElement && node.localName === 'bui-code-block') as BuiCodeBlock;
				seen.push({ detail: { ...detail }, flags: { bubbles, composed, cancelable }, button: element.shadowRoot?.querySelector('button')?.textContent?.trim() });
				detail.text = 'changed';
			});
		});
		const finish = (): Promise<void> => page.evaluate(() => (window as unknown as { finishWrite: () => void }).finishWrite());
		await block.copyButton.click();
		await expect(block.copyButton).toHaveText('Copy');
		// The host replaces the lines while the write runs.
		await block.setLines(['new']);
		await finish();
		await expect(block.copyButton).toHaveText('Copied');
		await block.copyButton.click();
		await finish();
		const flags = { bubbles: true, composed: true, cancelable: false };
		await expect.poll(() => page.evaluate(() => (window as unknown as { seen: unknown[] }).seen)).toEqual([
			{ detail: { text: joined }, flags, button: 'Copied' },
			{ detail: { text: 'new' }, flags, button: 'Copied' },
		]);
	});

	test('the attributes and properties reflect each other, and an unknown variant shows the code view', async ({ page }) => {
		const block = await CodeBlockDriver.open(page, 'catalog');
		await block.element.evaluate((element: BuiCodeBlock) => {
			element.variant = 'diff';
			element.filename = 'menu.ts';
		});
		await expect(block.element).toHaveAttribute('variant', 'diff');
		await expect(block.element).toHaveAttribute('filename', 'menu.ts');
		await expect(block.scope.getByText('menu.ts', { exact: true })).toBeVisible();
		expect(await block.rows()).toEqual(code01.diff);
		for (const value of ['Diff', '', null]) {
			await block.element.evaluate((element, value) => {
				if (value === null) {
					element.removeAttribute('variant');
				} else {
					element.setAttribute('variant', value);
				}
			}, value);
			expect(await block.rows()).toEqual(code01.code);
			await expect(block.copyButton).toBeVisible();
		}
		expect(await block.element.evaluate((element: BuiCodeBlock) => element.variant)).toBe('code');
		await block.element.evaluate((element) => element.removeAttribute('filename'));
		await expect(block.scope.getByText('menu.ts', { exact: true })).toHaveCount(0);
		expect(await block.element.evaluate((element: BuiCodeBlock) => element.filename)).toBe('');
	});

	test('the methods refuse input of the wrong shape and keep their state', async ({ page }) => {
		await replaceClipboard(page, 'record');
		const block = await CodeBlockDriver.open(page, 'catalog');
		const results = await block.element.evaluate((element: BuiCodeBlock) => {
			const row = { old: 1, cur: 1, type: 'ctx', pieces: [{ text: 'a' }] };
			const lines: unknown[] = [undefined, null, 'lines', { 0: 'a', length: 1 }, ['a', 1], [null], new Array(1)];
			const rows: unknown[] = [
				undefined, null, 'rows', [null], ['row'], new Array(1),
				[{ ...row, old: -1 }], [{ ...row, cur: 1.5 }], [{ ...row, old: '1' }], [{ ...row, cur: undefined }], [{ ...row, cur: NaN }],
				[{ ...row, type: 'mod' }], [{ ...row, type: undefined }],
				[{ ...row, pieces: 'a' }], [{ ...row, pieces: [null] }], [{ ...row, pieces: ['a'] }], [{ ...row, pieces: [{ text: 1 }] }],
				[{ ...row, pieces: [{ text: 'a', change: 'ctx' }] }], [{ ...row, pieces: new Array(1) }],
			];
			const labels: unknown[] = [undefined, null, [], 'Copy', { nope: 'x' }, { copy: 3 }, { copied: ' ' }, { copyName: '' }, { addedLine: '\u200b' }];
			const attempt = (call: () => void): string => {
				try {
					call();
					return 'no error';
				} catch (error) {
					return error instanceof TypeError ? 'TypeError' : String(error);
				}
			};
			return [
				...lines.map((value) => attempt(() => element.setLines(value as never))),
				attempt(() => element.setLines(['a'], 1 as never)),
				...rows.map((value) => attempt(() => element.setDiff(value as never))),
				...labels.map((value) => attempt(() => element.setLabels(value as never))),
			];
		});
		expect(results).toEqual(Array.from({ length: 36 }, () => 'TypeError'));
		expect(await block.rows()).toEqual(code01.code);
		await block.copyButton.click();
		expect(await block.clipboardWrites()).toEqual([joined]);
		await block.setVariant('diff');
		expect(await block.rows()).toEqual(code01.diff);
	});

	test('the element keeps copies', async ({ page }) => {
		await replaceClipboard(page, 'record');
		const block = await CodeBlockDriver.open(page, 'catalog');
		await block.element.evaluate((element: BuiCodeBlock) => {
			const lines = ['kept'];
			const rows = [{ old: null, cur: 3, type: 'add' as const, pieces: [{ text: 'kept' }] }];
			const labels = { addedLine: 'New' };
			element.setLines(lines);
			element.setDiff(rows);
			element.setLabels(labels);
			lines[0] = 'changed';
			rows[0].cur = 4;
			rows[0].pieces[0].text = 'changed';
			labels.addedLine = 'changed';
			// Reconnecting shows again all the element holds.
			const { parentElement } = element;
			element.remove();
			parentElement?.append(element);
		});
		expect(await block.rows()).toEqual([['1', 'kept']]);
		await block.copyButton.click();
		expect(await block.clipboardWrites()).toEqual(['kept']);
		await block.setVariant('diff');
		await expect(block.codes.locator('..')).toHaveText('New3kept');
	});

	test('there is no default data, and labels left out use their defaults', async ({ page }) => {
		await replaceClipboard(page, 'record');
		const block = await CodeBlockDriver.open(page, 'catalog');
		const empty = region(page, 'No data');
		await expect(empty.getByRole('code')).toHaveCount(0);
		await empty.getByRole('button', { name: 'Copy code', exact: true }).click();
		expect(await block.clipboardWrites()).toEqual(['']);
		await empty.locator('bui-code-block').evaluate((element: BuiCodeBlock) => {
			element.variant = 'diff';
		});
		await expect(empty.getByText(/^[+-]\d+$/)).toHaveText(['+0', '-0']);

		const custom = region(page, 'Custom labels');
		const button = custom.getByRole('button', { name: 'Kopieren: Quelltext', exact: true });
		await expect(button).toHaveText('Kopieren');
		await button.click();
		await expect(custom.getByRole('button', { name: 'Kopiert', exact: true })).toHaveText('Kopiert');
		await expect(custom.getByRole('status')).toHaveText('Kopiert');
		await custom.locator('bui-code-block').evaluate((element: BuiCodeBlock) => {
			element.variant = 'diff';
		});
		await expect(custom.getByText(/^(Hinzugefügt|Entfernt)$/)).toHaveText(['Entfernt', 'Hinzugefügt', 'Hinzugefügt']);
		// Each call starts from the defaults.
		await custom.locator('bui-code-block').evaluate((element: BuiCodeBlock) => element.setLabels({ removedLine: 'Gone' }));
		await expect(custom.getByText(/^(Gone|Added)$/)).toHaveText(['Gone', 'Added', 'Added']);
	});

	test('a kept line, row and piece keep their nodes, only nodes past the end go, and switching views keeps both', async ({ page }) => {
		const block = await CodeBlockDriver.open(page, 'catalog');
		const marks = (nodes: Locator): Promise<Array<string | null>> => nodes.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-test-mark')));
		await mark(block.codes.nth(0), 'line 1');
		await mark(block.codes.nth(1), 'line 2');
		await mark(block.copyButton, 'button');
		await block.setLines(['changed', 'changed too', 'third']);
		expect(await marks(block.codes)).toEqual(['line 1', 'line 2', null]);

		await block.setVariant('diff');
		await mark(block.codes.nth(3), 'row 4');
		// Pieces without tokens, each found by its text.
		const piece = (text: string): Locator => block.codes.nth(3).getByText(text, { exact: true });
		const setPieces = (...texts: string[]): Promise<void> =>
			block.setDiff([...demo.diff.slice(0, 3), { old: null, cur: 8, type: 'add', pieces: texts.map((text) => ({ text })) }]);
		await setPieces('vanilla', 'mango');
		await mark(piece('mango'), 'piece 2');
		await setPieces('cherry', 'lemon', 'hazelnut');
		expect(await marks(block.codes)).toEqual([null, null, null, 'row 4']);
		await expect(piece('lemon')).toHaveAttribute('data-test-mark', 'piece 2');
		expect([...await marks(piece('cherry')), ...await marks(piece('hazelnut'))]).toEqual([null, null]);
		await block.setDiff([...unusual.diff, ...unusual.diff]);
		expect(await marks(block.codes)).toEqual([null, null, null, 'row 4', null, null, null, null, null, null]);

		await block.setVariant('code');
		await block.setLines(['one', 'two', 'three', 'four']);
		expect(await marks(block.codes)).toEqual(['line 1', 'line 2', null, null]);
		await expect(block.copyButton).toHaveAttribute('data-test-mark', 'button');
		await block.setVariant('diff');
		expect((await marks(block.codes))[3]).toBe('row 4');
	});

	test('replacing the data keeps the focus on the copy button and its "Copied"', async ({ page }) => {
		await replaceClipboard(page, 'record');
		await keepCopied(page);
		const block = await CodeBlockDriver.open(page, 'catalog');
		await block.copyButton.press('Enter');
		await expect(block.copyButton).toHaveText('Copied');
		await block.setLines(['new']);
		await block.setDiff([]);
		await expect(block.copyButton).toHaveText('Copied');
		await expect(block.copyButton).toBeFocused();
	});

	test('the element fills its container up to 420px', async ({ page }) => {
		const block = await CodeBlockDriver.open(page, 'catalog');
		expect((await block.element.boundingBox())?.width).toBe(420);
		const narrow = await CodeBlockDriver.open(page, 'catalog', { frame: 'constrained' });
		expect((await narrow.element.boundingBox())?.width).toBe(240);
	});

	test('the methods and properties work before the element connects', async ({ page }) => {
		const block = await CodeBlockDriver.open(page, 'catalog');
		await block.element.evaluate((element, { diff }) => {
			const next = document.createElement('bui-code-block');
			next.setLines(['one', 'two']);
			next.setDiff(diff);
			next.setLabels({ copy: 'Take', copyName: 'Take the code' });
			next.filename = 'early.ts';
			element.replaceWith(next);
		}, demo);
		expect(await block.rows()).toEqual([['1', 'one'], ['2', 'two']]);
		await expect(block.scope.getByRole('button', { name: 'Take the code', exact: true })).toHaveText('Take');
		await expect(block.scope.getByText('early.ts', { exact: true })).toBeVisible();
		await block.setVariant('diff');
		expect(await block.rows()).toEqual(code01.diff);
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await CodeBlockDriver.open(page, 'catalog', { theme });
			await page.mouse.move(0, 0);
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), surface: themeValue('--theme-bui-surface-card', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', surface: 'var(--global-bui-color-gray-209)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', surface: 'var(--global-bui-color-green-958)' },
			};
			const controls: string[] = [];
			for (const [name, { text, surface }] of Object.entries(instances)) {
				const container = region(page, name);
				const [color] = await computeIn(page, [{ property: 'color', value: text }]);
				const filename = container.getByText('churn.ts', { exact: true });
				await expect(filename, `${name}: text`).toHaveCSS('color', color);
				// The styled host's own font family and size do not reach inside.
				await expect(filename).toHaveCSS('font-family', /^"?BUI JetBrains Mono"?,/);
				await expect(filename).toHaveCSS('font-size', '12.5px');
				expect(await drawnSurface(container.locator('bui-code-block')), `${name}: surface`).toEqual(await drawnColor(page, surface));
				controls.push(await container.getByRole('button', { name: 'Surrounding control' }).evaluate((element) => {
					const style = getComputedStyle(element);
					return [style.backgroundColor, style.color, style.fontFamily, style.fontStyle].join(' | ');
				}));
			}
			expect(new Set(controls).size).toBe(1);
		});
	}
});

test('detaching clears the timers and "Copied", and reconnecting gives one event per press', async ({ page }) => {
	await replaceClipboard(page, 'record');
	await trackPending(page);
	const block = await CodeBlockDriver.open(page, 'catalog');
	await block.copyButton.click();
	await expect(block.copyButton).toHaveText('Copied');
	await block.copyButton.click();
	await block.expectCopied([joined, joined]);
	const { listeners } = await pending(page);
	const [detached, attached] = await block.element.evaluate((element: BuiCodeBlock) => {
		// Only the fixture, so what is left is this one's.
		for (const other of document.querySelectorAll('bui-code-block:not([data-example="fixture"])')) {
			other.remove();
		}
		const { parentElement } = element;
		element.remove();
		const left = window.pendingWork?.();
		// What the host changes meanwhile shows once the element is back.
		element.setLines(['new']);
		parentElement?.append(element);
		element.remove();
		parentElement?.append(element);
		return [left, window.pendingWork?.()];
	});
	expect(listeners).toBeGreaterThan(0);
	expect(detached).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });
	expect(attached?.listeners).toBe(1);
	await expect(block.copyButton).toHaveText('Copy');
	await expect(block.scope.getByRole('status')).toHaveText('');
	expect(await block.rows()).toEqual([['1', 'new']]);
	await block.copyButton.click();
	await block.expectCopied([joined, joined, 'new']);
});

test('a write that ends after the element left the document reports nothing, also when the element is back', async ({ page }) => {
	await page.addInitScript(() => {
		navigator.clipboard.writeText = () => new Promise((resolve) => {
			(window as unknown as { finishWrite: () => void }).finishWrite = resolve;
		});
	});
	const block = await CodeBlockDriver.open(page, 'catalog');
	for (const back of [false, true]) {
		await block.copyButton.click();
		await block.element.evaluate(async (element: BuiCodeBlock, back) => {
			const { parentElement } = element;
			element.remove();
			if (back) {
				parentElement?.append(element);
			}
			(window as unknown as { finishWrite: () => void }).finishWrite();
			await new Promise((resolve) => setTimeout(resolve));
			parentElement?.append(element);
		}, back);
		await expect(block.copyButton).toHaveText('Copy');
		await block.expectCopied([]);
	}
});

test.describe('bui-code-block with reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });

	test('a copy shows "Copied" in its ink without waiting', async ({ page }) => {
		await replaceClipboard(page, 'record');
		await keepCopied(page);
		const block = await CodeBlockDriver.open(page, 'catalog', { theme: 'dark' });
		await block.copyButton.press('Enter');
		await expect(block.copyButton).toHaveText('Copied');
		// In seconds: upstream's cap of 0.01ms.
		expect(await block.copyButton.evaluate((button) => parseFloat(getComputedStyle(button).transitionDuration))).toBe(0.00001);
		const [ink] = await computeIn(page, [{ property: 'color', value: themeValue('--theme-bui-status-success-text', 'dark') }]);
		await expect(block.copyButton).toHaveCSS('color', ink);
	});
});
