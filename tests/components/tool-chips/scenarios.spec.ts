// Paired ToolChips scenarios. Each test runs the same actions against the
// React reference route and the catalog page, in Chromium, Firefox and WebKit,
// and checks the same visible outcome on both. Where the port's approved
// behavior differs from the reference, the test checks each side against its
// own value in expected.ts, so a change on either side is noticed.
//
// Upstream's timeline runs inside its component; the port's runs in the
// catalog page, which is its host. Playwright's clock stands in for the page's
// timers, so each boundary is checked to the millisecond.

import { expect, test } from '@playwright/test';
import { ToolChipsDriver, fixtureUrl, sides } from '../../drivers/tool-chips.ts';
import { animationsDone } from '../../support/animations.ts';
import { mark } from '../../support/fixture.ts';
import { run, stepInterval } from './dataset.ts';
import {
	previewGeometry,
	tool01,
	tool02,
	tool03,
	tool04,
	tool05,
	tool06,
	tool10,
	tool11,
	tool12,
} from './expected.ts';

const { gap, margin, width } = previewGeometry;

for (const side of sides) {
	const own = side === 'catalog' ? 'port' : 'reference';

	test.describe(`ToolChips scenarios on the ${side}`, () => {
		test('refuses an unknown dataset or frame instead of falling back', async ({ page }) => {
			for (const [option, value] of [['dataset', 'nine'], ['frame', 'tiny']]) {
				const url = fixtureUrl(side).replace(new RegExp(`${option}=[a-z]+`), `${option}=${value}`);
				await page.goto(url);
				await expect(page.getByRole('alert')).toContainText(`Unknown ${option} "${value}"`);
				await expect(page.getByRole('main').getByRole('button', { name: /tool calls/ })).toHaveCount(0);
			}
		});

		test('TOOL-01 · the header from the start, one more row every 700ms, then the chips', async ({ page }) => {
			const tool = await ToolChipsDriver.openAtStart(page, side);
			await expect(tool.header).toHaveAccessibleName(tool01.header);
			await tool.expectOpen(true);
			await tool.expectRun(tool01.texts[0]);

			for (let shown = 1; shown < tool01.texts.length; shown++) {
				await tool.advance(stepInterval - 1);
				await tool.expectRun(tool01.texts[shown - 1]);
				await tool.advance(1);
				await tool.expectRun(tool01.texts[shown]);
			}
			// Every row is closed, every chip named for its file, and no preview shows.
			expect(await tool.openRows()).toEqual(['false', 'false', 'false', 'false']);
			expect(await tool.expandedChips()).toEqual(['false', 'false', 'false']);
			for (const file of tool01.files) {
				await expect(tool.chip(file)).toBeVisible();
			}
			await expect(tool.more(tool01.more)).toBeVisible();

			// Nothing more happens, and none of it was reported.
			await tool.advance(5000);
			await tool.expectRun(tool01.texts[5]);
			await tool.expectEvents([]);
		});

		test('TOOL-02 · the header closes and opens the run, by pointer and by keyboard', async ({ page }) => {
			const tool = await ToolChipsDriver.openFinished(page, side);
			await tool.header.click();
			await tool.expectOpen(false);
			// Closed, the run keeps what it holds.
			await tool.expectRun(tool01.texts[5]);

			await tool.header.focus();
			await page.keyboard.press('Enter');
			await tool.expectOpen(true);
			await page.keyboard.press('Space');
			await tool.expectOpen(false);
			await tool.expectEvents(tool02.events);
		});

		test('TOOL-03 · rows open and close one by one, by pointer and by keyboard', async ({ page }) => {
			const tool = await ToolChipsDriver.openFinished(page, side);
			const [byPointer, byEnter, bySpace] = tool03.steps;
			await tool.row(byPointer.press).click();
			expect(await tool.openRows()).toEqual(byPointer.open);
			await expect.poll(() => tool.detailHeight(tool.row(byPointer.press))).toBeGreaterThan(0);

			await tool.row(byEnter.press).focus();
			await page.keyboard.press('Enter');
			expect(await tool.openRows()).toEqual(byEnter.open);
			await page.keyboard.press('Space');
			expect(await tool.openRows()).toEqual(bySpace.open);
			await expect.poll(() => tool.detailHeight(tool.row(bySpace.press))).toBe(0);
			await tool.expectEvents(tool03.events[own]);
			// The run itself stayed open.
			await tool.expectOpen(true);
		});

		test('TOOL-04 · two rows with one label and two chips with one file name', async ({ page }) => {
			const tool = await ToolChipsDriver.openFinished(page, side, { dataset: 'repeated' });
			await tool.expectRun(tool04.texts);
			await expect(tool.row('Read file')).toHaveCount(2);
			await expect(tool.chip('index.ts')).toHaveCount(2);

			await tool.row('Read file').nth(1).click();
			expect(await tool.openRows()).toEqual(tool04.open[own]);
			await tool.expectEvents(tool04.events[own]);

			// The opening row pushes the chips down. A pointer placed before that ends would be left behind.
			await animationsDone(page, { frames: false });
			await tool.chip('index.ts').nth(1).hover();
			await expect(tool.previewText(tool04.line)).toBeVisible();
			expect(await tool.expandedChips()).toEqual(tool04.expanded[own]);
			expect(await tool.previewTexts(tool04.line)).toEqual(tool04.preview[own]);
		});

		test('TOOL-05 · a longer list of steps keeps the rows that were there, and what was open', async ({ page }) => {
			const tool = await ToolChipsDriver.openFinished(page, side);
			await tool.row('Write 204 lines').click();
			await mark(tool.row('Thinking'), 'thinking');
			await mark(tool.row('Write 204 lines'), 'write');
			await tool.clearEvents();

			await tool.setSteps([...run.steps, tool05.added]);
			// Upstream shows the new row, and its chips again, 700ms later.
			await tool.advance(stepInterval);
			await tool.expectRun(tool05.texts);
			expect(await tool.openRows()).toEqual(tool05.open);
			await expect(tool.row('Thinking')).toHaveAttribute('data-test-mark', 'thinking');
			await expect(tool.row('Write 204 lines')).toHaveAttribute('data-test-mark', 'write');
			await expect.poll(() => tool.detailHeight(tool.row('Write 204 lines'))).toBeGreaterThan(0);
			// Supplying steps reports nothing.
			await tool.expectEvents([]);
		});

		test('TOOL-06 · a chip shows its preview below it while the pointer is on it', async ({ page }) => {
			const tool = await ToolChipsDriver.openFinished(page, side);
			const chip = tool.chip(tool06.file);
			await chip.hover();
			const preview = await tool.previewBox(tool06.line);
			const anchor = await tool.chipBox(chip);
			expect(await tool.previewTexts(tool06.line)).toEqual(tool06.preview);
			expect(await tool.expandedChips()).toEqual(tool06.expanded);
			expect(preview.width).toBe(width);
			expect(preview.x).toBeCloseTo(anchor.x, 1);
			expect(preview.y).toBeCloseTo(anchor.y + anchor.height + gap, 1);

			// The pointer cannot enter the preview: on its way there it leaves the chip.
			await page.mouse.move(preview.x + preview.width - 20, preview.y + preview.height - 10);
			await expect(tool.previewText(tool06.line)).toHaveCount(0);
			expect(await tool.expandedChips()).toEqual(['false', 'false', 'false']);

			// From one chip to the next, the preview follows.
			await chip.hover();
			await expect(tool.previewText(tool06.line)).toBeVisible();
			await tool.chip(tool06.next.file).hover();
			await expect(tool.previewText(tool06.next.line)).toBeVisible();
			await expect(tool.previewText(tool06.line)).toHaveCount(0);
			expect(await tool.expandedChips()).toEqual(tool06.next.expanded);
			await page.mouse.move(0, 0);
			await expect(tool.previewText(tool06.next.line)).toHaveCount(0);
			// A preview reports nothing.
			await tool.expectEvents([]);
		});

		test('TOOL-07 · a chip shows its preview while it has focus, and no key closes it', async ({ page }) => {
			const tool = await ToolChipsDriver.openFinished(page, side);
			await page.mouse.move(0, 0);
			await tool.chip('flavors.css').focus();
			await page.keyboard.press('Tab');
			await expect(tool.previewText(tool06.line)).toBeVisible();
			expect(await tool.expandedChips()).toEqual(tool06.expanded);
			const preview = await tool.previewBox(tool06.line);
			const anchor = await tool.chipBox(tool.chip(tool06.file));
			expect(preview.x).toBeCloseTo(anchor.x, 1);
			expect(preview.y).toBeCloseTo(anchor.y + anchor.height + gap, 1);

			// Escape leaves it open, as upstream does (decision 0014).
			await page.keyboard.press('Escape');
			await expect(tool.previewText(tool06.line)).toBeVisible();
			// A press on the chip does nothing either.
			await page.keyboard.press('Enter');
			await expect(tool.previewText(tool06.line)).toBeVisible();

			await page.keyboard.press('Tab');
			await expect(tool.previewText(tool06.next.line)).toBeVisible();
			await expect(tool.previewText(tool06.line)).toHaveCount(0);
			expect(await tool.expandedChips()).toEqual(tool06.next.expanded);

			// On to the control after the chips: the chip lost focus, so its preview closes.
			await page.keyboard.press('Tab');
			expect(await tool.focusPlace()).toBe(`button ${tool01.more}`);
			await expect(tool.previewText(tool06.next.line)).toHaveCount(0);
			expect(await tool.expandedChips()).toEqual(['false', 'false', 'false']);
			await tool.expectEvents([]);
		});

		test('TOOL-08 · the preview sits above its chip when it does not fit below', async ({ page }) => {
			const tool = await ToolChipsDriver.openFinished(page, side);
			const chip = tool.chip(tool06.file);
			// 60px below the chip: less than the preview needs, with all the room above.
			await tool.leaveRoomBelow(chip, 60);
			await tool.pointAt(chip);
			const preview = await tool.previewBox(tool06.line);
			const anchor = await tool.chipBox(chip);
			expect(preview.y + preview.height).toBeCloseTo(anchor.y - gap, 1);
			expect(preview.x).toBeCloseTo(anchor.x, 1);
			expect(preview.y).toBeGreaterThanOrEqual(margin);
		});

		test.describe('at 375px', () => {
			test.use({ viewport: { width: 375, height: 800 } });

			test('TOOL-09 · at the right edge the preview stays 12px inside the viewport', async ({ page }) => {
				const tool = await ToolChipsDriver.openFinished(page, side, { dataset: 'repeated' });
				const chip = tool.chip('index.ts').nth(1);
				await chip.hover();
				const preview = await tool.previewBox(tool04.line);
				const anchor = await tool.chipBox(chip);
				const viewport = await page.evaluate(() => document.documentElement.clientWidth);
				// The chip starts further right than the preview can.
				expect(anchor.x).toBeGreaterThan(viewport - margin - width);
				expect(preview.x + preview.width).toBeCloseTo(viewport - margin, 1);
				expect(preview.width).toBe(width);
				expect(preview.y).toBeCloseTo(anchor.y + anchor.height + gap, 1);
			});
		});

		test('TOOL-09 · inside a transformed container and inside a scrolled one, the preview sits by its chip, unclipped', async ({ page }) => {
			const tool = await ToolChipsDriver.openFinished(page, side);
			const chip = tool.chip(tool06.file);
			// The fixture's frame moves its content with a transform.
			await tool.frame.evaluate((frame: HTMLElement) => {
				frame.style.transform = 'translate(40px, -30px)';
			});
			await chip.hover();
			let preview = await tool.previewBox(tool06.line);
			let anchor = await tool.chipBox(chip);
			expect(preview.x).toBeCloseTo(anchor.x, 1);
			expect(preview.y).toBeCloseTo(anchor.y + anchor.height + gap, 1);
			await page.mouse.move(0, 0);
			await expect(tool.previewText(tool06.line)).toHaveCount(0);

			// And it scrolls: a box too short for the run, scrolled to its end.
			const frame = await tool.frame.evaluate((frame: HTMLElement) => {
				frame.style.display = 'block';
				frame.style.minHeight = '0';
				frame.style.height = '160px';
				frame.style.overflow = 'auto';
				frame.scrollTop = frame.scrollHeight;
				const { y, height } = frame.getBoundingClientRect();
				return { scrolled: frame.scrollTop, bottom: y + height };
			});
			expect(frame.scrolled).toBeGreaterThan(0);
			await chip.hover();
			preview = await tool.previewBox(tool06.line);
			anchor = await tool.chipBox(chip);
			expect(preview.x).toBeCloseTo(anchor.x, 1);
			expect(preview.y).toBeCloseTo(anchor.y + anchor.height + gap, 1);
			// The whole preview shows, past the end of the box that scrolls.
			expect(preview.y + preview.height).toBeGreaterThan(frame.bottom);
			await expect(tool.previewText(');')).toBeVisible();
		});

		test('TOOL-10 · a shorter list of diffs takes the last chip away, and its preview', async ({ page }) => {
			const tool = await ToolChipsDriver.openFinished(page, side);
			await tool.chip(tool10.file).hover();
			await expect(tool.previewText(tool10.line)).toBeVisible();

			await tool.setDiffs(run.diffs.slice(0, 2));
			await tool.expectRun(tool10.texts);
			if (own === 'port') {
				await expect(tool.previewText(tool10.line)).toHaveCount(0);
				expect(await tool.expandedChips()).toEqual(['false', 'false']);
			} else {
				// The chip is gone, so the file's name shows in the preview alone.
				expect(await tool.previewTexts(tool10.file)).toEqual(tool10.stalePreview);
			}
			await tool.expectEvents([]);
		});

		test('TOOL-11 · the header and the control after the chips show the labels the host gives', async ({ page }) => {
			const tool = await ToolChipsDriver.openFinished(page, side);
			await mark(tool.header, 'header');
			await tool.setLabels(tool11.labels);
			await expect(tool.header).toHaveAccessibleName(tool11.labels.header);
			await expect(tool.header).toHaveAttribute('data-test-mark', 'header');
			await expect(tool.more(tool11.labels.more)).toBeVisible();
			await expect(tool.more(tool01.more)).toHaveCount(0);
			await tool.expectEvents([]);
		});

		test('TOOL-12 · a press on the control after the chips', async ({ page }) => {
			const tool = await ToolChipsDriver.openFinished(page, side);
			await tool.more(tool01.more).click();
			await tool.expectEvents(tool12.events[own]);
			// Nothing else changes.
			await tool.expectRun(tool01.texts[5]);
			await tool.expectOpen(true);
		});
	});
}
