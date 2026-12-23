// Upstream behavior that only the reference has, observed on its production
// build. Decision 0014 triages each one; these tests keep the observations
// true, so a change in the pinned reference is noticed. Runs in Chromium,
// Firefox and WebKit.

import { expect, test } from '@playwright/test';
import { ToolChipsDriver } from '../../drivers/tool-chips.ts';
import { run, unusualData } from './dataset.ts';
import { previewGeometry, rowToggledByLabel, tool01, tool06 } from './expected.ts';

test.describe('ToolChips reference: what the port fixes or drops', () => {
	test('the rows and chips of a closed run still take focus and presses', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'reference');
		await tool.header.click();
		await tool.expectOpen(false);
		await tool.clearEvents();

		await tool.row('Write 204 lines').focus();
		await expect(tool.row('Write 204 lines')).toBeFocused();
		await page.keyboard.press('Enter');
		expect(await tool.openRows()).toEqual(['false', 'true', 'false', 'false']);
		await tool.expectEvents([rowToggledByLabel('Write 204 lines', true)]);
		// A chip of the closed run shows its preview.
		await tool.chip('menu.ts').focus();
		await expect(tool.previewText('export const hero = "pistachio";')).toBeVisible();
	});

	test('a chip\'s name leaves out the counts the chip shows', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'reference');
		await expect(tool.chip('ChurnSchedule.tsx')).toHaveAccessibleName('Show diff for ChurnSchedule.tsx');
		await expect(tool.chip('ChurnSchedule.tsx')).toHaveText('ChurnSchedule.tsx+74−41');
	});

	test('without labels the header counts the demo\'s own run, and the control after the chips reads "+2 more"', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'reference', { dataset: 'repeated' });
		await tool.setLabels({});
		await expect(tool.header).toHaveAccessibleName(tool01.header);
		await expect(tool.more(tool01.more)).toBeVisible();
	});

	test('a row whose texts show nothing is a button without a name, and so is a chip for a file without one', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'reference');
		await tool.setSteps(unusualData.steps);
		await tool.setDiffs(unusualData.diffs);
		// Upstream runs its timer again for a list of another length.
		await tool.advance(tool.duration);
		const buttons = tool.scope.getByRole('button');
		// The header, three rows, three chips and the control after them.
		await expect(buttons).toHaveCount(8);
		await expect(buttons.nth(2)).toHaveAccessibleName('');
		await expect(buttons.nth(4)).toHaveAccessibleName('Show diff for');
	});

	test('a chip with a long file name runs out of the run, and its counts with it', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'reference');
		await tool.setDiffs(unusualData.diffs.slice(2));
		const chip = tool.chip('packages/storefront');
		const [chipRight, frameRight] = await chip.evaluate((button) => [
			button.getBoundingClientRect().right,
			document.querySelector('[data-testid="fixture-frame"]')?.getBoundingClientRect().right ?? 0,
		]);
		expect(chipRight).toBeGreaterThan(frameRight);
	});

	test('the timeline belongs to the instance: a new one starts from the first row again', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'reference');
		await tool.expectRun(tool01.texts[5]);
		await tool.replay();
		await tool.expectRun(tool01.texts[0]);
		await tool.advance(tool.duration);
		await tool.expectRun(tool01.texts[5]);
	});

	test('a list of steps under other labels replaces the rows, and what was open is forgotten with its label', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'reference');
		await tool.row('Thinking').click();
		expect(await tool.openRows()).toEqual(['true', 'false', 'false', 'false']);
		// The same four steps, the first under another label.
		await tool.setSteps(run.steps.map((step, index) => index === 0 ? { ...step, label: 'Planning' } : step));
		expect(await tool.openRows()).toEqual(['false', 'false', 'false', 'false']);
	});

	test('a preview that fits on neither side of its chip goes above it, off the viewport', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'reference');
		const chip = tool.chip(tool06.file);
		// A viewport too short for the preview on either side of the chip, as in the port's test.
		await page.setViewportSize({ width: 1280, height: 200 });
		await chip.scrollIntoViewIfNeeded();
		await tool.pointAt(chip);
		const preview = await tool.previewBox(tool06.line);
		const anchor = await tool.chipBox(chip);
		// Observed: 136.5px tall with its top at -56.6px, so its header and first lines cannot be seen.
		expect(preview.y).toBeLessThan(-50);
		// Its bottom is 6px above the chip, which draws up to 0.7px smaller under the pointer.
		expect(Math.abs(preview.y + preview.height - (anchor.y - previewGeometry.gap))).toBeLessThan(1);
	});
});
