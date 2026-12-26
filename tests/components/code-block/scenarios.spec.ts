// Paired CodeBlock scenarios: each runs against the React reference route and
// the catalog page, in Chromium, Firefox and WebKit.

import { type Locator, expect, test } from '@playwright/test';
import { CodeBlockDriver, fixtureUrl, replaceClipboard, sides } from '../../drivers/code-block.ts';
import { computeIn } from '../../support/css.ts';
import { settleReact } from '../../support/fixture.ts';
import { samplePixels } from '../../support/pixels.ts';
import { demo, unusual, wrapping } from './dataset.ts';
import { code01, code03, code04 } from './expected.ts';

/** The colour pixels of `row` at each point, counted from its top left corner. */
async function pixelsOf(row: Locator, points: Array<[number, number]>): Promise<string[]> {
	const pixels = await samplePixels(row.page(), await row.screenshot({ scale: 'css' }), points);
	return pixels.map((pixel) => pixel.join(' '));
}

for (const side of sides) {
	test.describe(`CodeBlock on the ${side}`, () => {
		test('CODE-01 · the code view, the diff view and back: numbers, counts, and a copy button in the code view only', async ({ page }) => {
			const block = await CodeBlockDriver.open(page, side);
			await expect(block.scope.getByText('churn.ts', { exact: true })).toBeVisible();
			for (let round = 0; round < 2; round++) {
				expect(await block.rows()).toEqual(code01.code);
				await expect(block.copyButton).toHaveText('Copy');
				await expect(block.copyButton).toHaveAccessibleName('Copy code');
				await expect(block.counts.filter({ visible: true })).toHaveCount(0);

				await block.setVariant('diff');
				expect(await block.rows()).toEqual(code01.diff);
				await expect(block.copyButton).toHaveCount(0);
				await expect(block.counts).toHaveText([...code01.counts]);
				await block.setVariant('code');
			}
			expect(await block.rows()).toEqual(code01.code);
		});

		for (const variant of ['code', 'diff'] as const) {
			test(`CODE-02 · in the ${variant} view a long line wraps, with its number at its first line`, async ({ page }) => {
				const block = await CodeBlockDriver.open(page, side, { dataset: 'wrapping', variant });
				const boxes = await block.rowBoxes();
				const lines = boxes.map(({ codeHeight, lineHeight }) => Math.round(codeHeight / lineHeight));
				expect(lines[0]).toBe(1);
				for (const count of lines.slice(1)) {
					expect(count).toBeGreaterThan(1);
				}
				for (const { row, numberTop, codeTop } of boxes) {
					expect(numberTop).toBeCloseTo(row.y, 1);
					expect(codeTop).toBeCloseTo(row.y, 1);
				}
				expect(await block.codes.evaluateAll((codes) => codes.every((code) => code.scrollWidth <= code.clientWidth))).toBe(true);
			});
		}

		test('CODE-02 · the tint and the bar cover the whole of a wrapped diff row', async ({ page }) => {
			const block = await CodeBlockDriver.open(page, side, { dataset: 'wrapping', variant: 'diff' });
			const heights = (await block.rowBoxes()).map(({ row }) => Math.floor(row.height));
			const [removed, added] = [block.codes.nth(1).locator('..'), block.codes.nth(2).locator('..')];
			const right = Math.floor((await block.rowBoxes())[1].row.width) - 4;
			const down = (height: number): number[] => Array.from({ length: height - 4 }, (_, index) => index + 2);
			for (const [row, height] of [[removed, heights[1]], [added, heights[2]]] as const) {
				// Beside the text, from the top of the row to its bottom, one colour that is not the surface's.
				const tint = new Set(await pixelsOf(row, down(height).map((y) => [right, y])));
				expect(tint.size).toBe(1);
				expect([...tint]).not.toEqual(['255 255 255 255']);
			}
			// The bar of an added row is solid. That of a removed one is hatched, with a
			// stripe beside every line of its text: Firefox draws only one in some 17px of a bar this narrow, on both sides.
			expect(new Set(await pixelsOf(added, down(heights[2]).map((y) => [1, y]))).size).toBe(1);
			const [solid, tint] = await pixelsOf(added, [[1, 4], [right, 4]]);
			expect(solid).not.toBe(tint);
			const hatch = await pixelsOf(removed, down(heights[1]).flatMap((y) => [0, 1, 2].map((x): [number, number] => [x, y])));
			for (let start = 0; start + 60 <= hatch.length; start += 3) {
				expect(new Set(hatch.slice(start, start + 60)).size, `the hatch ${start / 3 + 2}px down`).toBeGreaterThan(1);
			}
		});

		test('CODE-03 · text that looks like HTML shows as it is, and each kind of row shows its own number', async ({ page }) => {
			const block = await CodeBlockDriver.open(page, side, { dataset: 'unusual' });
			await expect(block.scope.getByText('<b>menu</b>.ts', { exact: true })).toBeVisible();
			expect(await block.rows()).toEqual(code03.code);
			await block.setVariant('diff');
			expect(await block.rows()).toEqual(code03.diff);
			await expect(block.counts).toHaveText([...code03.counts]);
			await expect(block.scope.locator('b, script')).toHaveCount(0);
		});

		for (const dataset of ['demo', 'unusual'] as const) {
			test(`CODE-04 · ${dataset}: each stretch of text is the kind of token it should be`, async ({ page }) => {
				const block = await CodeBlockDriver.open(page, side, { dataset, theme: 'dark' });
				expect(await block.tokens()).toEqual(code04[dataset].code);
				await block.setVariant('diff');
				expect(await block.tokens()).toEqual(code04[dataset].diff);
			});
		}

		test('CODE-05 · Copy writes the joined lines or the copy text, reports it once, and shows "Copied" for 1500ms', async ({ page }) => {
			await replaceClipboard(page, 'record');
			const block = await CodeBlockDriver.openPaused(page, side);
			await block.copyButton.click();
			await expect(block.copyButton).toHaveText('Copied');
			await settleReact(page);
			const joined = demo.lines.join('\n');
			await block.expectCopied([joined]);
			await page.clock.runFor(1499);
			await expect(block.copyButton).toHaveText('Copied');
			await page.clock.runFor(1);
			await expect(block.copyButton).toHaveText('Copy');

			// A copy text goes with the lines it came with.
			await block.setLines(unusual.lines, unusual.copyText);
			await block.copyButton.press('Enter');
			await expect(block.copyButton).toHaveText('Copied');
			await block.setLines(['one', 'two']);
			await expect(block.copyButton).toHaveText('Copied');
			await block.copyButton.press('Space');
			await expect.poll(() => block.clipboardWrites()).toEqual([joined, unusual.copyText, 'one\ntwo']);

			await block.setLines([]);
			await block.copyButton.click();
			await expect.poll(() => block.clipboardWrites()).toEqual([joined, unusual.copyText, 'one\ntwo', '']);
			await block.expectCopied([joined, unusual.copyText ?? '', 'one\ntwo', '']);
		});

		test('CODE-06 · each copy ends "Copied" 1500ms after itself, so a second one after 1000ms shows it for 500ms', async ({ page }) => {
			await replaceClipboard(page, 'record');
			const block = await CodeBlockDriver.openPaused(page, side);
			await block.copyButton.click();
			await block.expectCopied([demo.lines.join('\n')]);
			await page.clock.runFor(1000);
			await block.copyButton.click();
			await block.expectCopied([demo.lines.join('\n'), demo.lines.join('\n')]);
			await page.clock.runFor(499);
			await expect(block.copyButton).toHaveText('Copied');
			await page.clock.runFor(1);
			await expect(block.copyButton).toHaveText('Copy');
			await page.clock.runFor(1000);
			await expect(block.copyButton).toHaveText('Copy');
		});

		test('CODE-07 · the clipboard holds the text that was copied', async ({ context, page, browserName }) => {
			// Firefox lets a test read the clipboard without a permission, and knows none for it.
			if (browserName !== 'firefox') {
				await context.grantPermissions(browserName === 'chromium' ? ['clipboard-read', 'clipboard-write'] : ['clipboard-read']);
			}
			const block = await CodeBlockDriver.open(page, side, { dataset: 'unusual' });
			await block.copyButton.click();
			await expect(block.copyButton).toHaveText('Copied');
			expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(unusual.copyText);
		});

		test('CODE-08 · a file name that does not fit is cut short, and the control beside it keeps its size', async ({ page }) => {
			const block = await CodeBlockDriver.open(page, side, { dataset: 'wrapping' });
			const name = block.scope.getByText(wrapping.filename, { exact: true });
			await expect(name).toHaveCSS('text-overflow', 'ellipsis');
			expect(await name.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
			const nameBox = await name.boundingBox();
			const buttonBox = await block.copyButton.boundingBox();
			expect((nameBox?.x ?? 0) + (nameBox?.width ?? 0)).toBeLessThan(buttonBox?.x ?? 0);
		});

		test('CODE-09 · numbers are not selected with the code, and the code is in the system\'s monospace face', async ({ page }) => {
			const block = await CodeBlockDriver.open(page, side, { variant: 'diff' });
			const [face] = await computeIn(page, [{ property: 'font-family', value: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace' }]);
			await expect(block.codes.first()).toHaveCSS('font-family', face);
			expect(await block.codes.evaluateAll((codes) => codes.map((code) => {
				const { previousElementSibling } = code;
				const style = previousElementSibling && getComputedStyle(previousElementSibling);
				return style?.userSelect || style?.webkitUserSelect;
			}))).toEqual(demo.diff.map(() => 'none'));
		});

		test('CODE-10 · an update that leaves a text as it is keeps a selection in it', async ({ page }) => {
			const block = await CodeBlockDriver.open(page, side);
			// A selection is a range. This one starts in the second line's string and ends in the third line.
			const select = (): Promise<void> => block.codes.evaluateAll(([, second, third]) => {
				const texts = (node: Node): Node[] => node.hasChildNodes() ? [...node.childNodes].flatMap(texts) : [node];
				const range = new Range();
				range.setStart(texts(second).find(({ nodeValue }) => nodeValue === '"pistachio"') ?? second, 1);
				range.setEnd(texts(third)[1], 5);
				(window as unknown as { kept: Range }).kept = range;
			});
			const selected = (): Promise<string> => page.evaluate(() => (window as unknown as { kept: Range }).kept.toString());
			await select();
			const before = await selected();
			expect(before).toMatch(/^pistachio"\);.*const$/s);
			await block.setLines(['// Another first line', ...demo.lines.slice(1), 'churnBatch();'], 'another copy text');
			expect(await selected()).toBe(before);
			expect((await block.rows()).map(([, code]) => code)).toEqual(['// Another first line', ...demo.lines.slice(1), 'churnBatch();']);

			await block.setVariant('diff');
			await select();
			expect(await selected()).toBe(before);
			await block.setDiff([{ ...demo.diff[0], cur: 9 }, ...demo.diff.slice(1, 3)]);
			expect(await selected()).toBe(before);
			expect((await block.rows()).map(([number]) => number)).toEqual(['9', '2', '3']);
		});

		test('an unknown dataset shows an alert instead of a fallback', async ({ page }) => {
			await page.goto(fixtureUrl(side).replace('dataset=demo', 'dataset=nope'));
			await expect(page.getByRole('alert')).toContainText('Unknown dataset "nope".');
		});
	});
}
