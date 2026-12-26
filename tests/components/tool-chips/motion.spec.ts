// Paired ToolChips motion. Each test reads the animations and transitions that
// one step starts on the React reference and on the catalog page, and checks
// that the port's are the reference's: the same durations, delays and timing
// functions. Runs in Chromium, Firefox and WebKit.
//
// CSS animations run on the document timeline, which Playwright's clock does
// not stop. So the motion a step starts is paused as it starts, and a reading
// finds all of it however long the browser takes to answer.

import { type Browser, type Page, expect, test } from '@playwright/test';
import { ToolChipsDriver, sides } from '../../drivers/tool-chips.ts';
import { type RunningMotion, animationsDone, holdNewMotion, runningMotion } from '../../support/animations.ts';
import { stepInterval } from './dataset.ts';
import { tool01, tool06 } from './expected.ts';

const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';
const standard = 'cubic-bezier(0.4, 0, 0.2, 1)';

/** The port's chip names go on with the counts the chip shows (decision 0014). The file is enough to tell them apart. */
function byFile(motion: RunningMotion[]): RunningMotion[] {
	return motion.map((entry) => ({ ...entry, target: entry.target.replace(/^(button Show diff for \S+).*$/, '$1') }));
}

/** What the timeline starts on each side when it goes from `before` to `before + 1`. Earlier motion has ended first, however long the machine took over it. */
async function readTimeline(browser: Browser, before: number): Promise<RunningMotion[][]> {
	const read: RunningMotion[][] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const tool = await ToolChipsDriver.openAtStart(page, side);
		await tool.advance(before);
		// The clock is stopped, so the page draws no frames of its own to wait for.
		await animationsDone(page, { frames: false });
		await holdNewMotion(tool.scope);
		await tool.advance(1);
		read.push(byFile(await runningMotion(tool.scope)));
		await page.close();
	}
	return read;
}

/**
 * What a press on the button named `click` starts on each side of a finished
 * run, once `prepare` has run and its motion has ended. The press is made at
 * the start of a frame, so the page's clock is real here, and the timeline
 * takes its 3500ms.
 */
async function readPress(browser: Browser, click: string, prepare?: (tool: ToolChipsDriver) => Promise<void>): Promise<RunningMotion[][]> {
	const read: RunningMotion[][] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const tool = await ToolChipsDriver.open(page, side);
		await expect(tool.chips).toHaveCount(3, { timeout: 10_000 });
		await prepare?.(tool);
		// The pointer leaves first, so the hover it ends has faded before the press.
		await page.mouse.move(0, 0);
		await animationsDone(page);
		read.push(byFile(await runningMotion(tool.scope, click)));
		await page.close();
	}
	return read;
}

interface Entrance {
	duration: number;
	delay: number;
	easing: string;
	origin: string;
}

/**
 * The entrance of the preview that shows `line`. Upstream's preview is on
 * <body> and the port's in its shadow tree, so it is found from the line. The
 * entrance fills forwards, so it is there to read after it ends.
 */
async function previewEntrance(tool: ToolChipsDriver, line: string): Promise<Entrance[]> {
	return tool.previewText(line).evaluate((text) => {
		let box: Element | null = text;
		while (box && getComputedStyle(box).position !== 'fixed') {
			box = box.parentElement;
		}
		if (!box) {
			throw new Error('The text is not inside a preview.');
		}
		// The size the box has without its scale, to name the origin as a share of it.
		const { offsetWidth, offsetHeight } = box as HTMLElement;
		const [x, y] = getComputedStyle(box).transformOrigin.split(' ').map(parseFloat);
		return box.getAnimations().filter((animation) => animation instanceof CSSAnimation).map((animation) => ({
			duration: Number(animation.effect?.getTiming().duration),
			delay: Number(animation.effect?.getTiming().delay),
			easing: String((animation.effect as KeyframeEffect).getKeyframes()[0]?.easing),
			origin: `${Math.round(x / offsetWidth * 100)}% ${Math.round(y / offsetHeight * 100)}%`,
		}));
	});
}

async function finished(page: Page, side: typeof sides[number]): Promise<ToolChipsDriver> {
	const tool = await ToolChipsDriver.openFinished(page, side);
	await page.mouse.move(0, 0);
	return tool;
}

test.describe('ToolChips motion', () => {
	test('a row rises in over 300ms, and the rows that were there do not move again, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readTimeline(browser, stepInterval - 1);
		expect(port).toEqual(reference);
		expect(port).toEqual([{ target: 'other', kind: 'animation', duration: 300, delay: 0, easing: strong }]);

		// The third row: one entrance again, not three.
		const [referenceThird, portThird] = await readTimeline(browser, stepInterval * 3 - 1);
		expect(portThird).toEqual(referenceThird);
		expect(portThird).toEqual([{ target: 'other', kind: 'animation', duration: 300, delay: 0, easing: strong }]);
	});

	test('the chips pop in over 250ms, 80ms apart, and the control after them fades in last, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readTimeline(browser, stepInterval * 5 - 1);
		expect(port).toEqual(reference);
		expect(port).toEqual([
			{ target: `button ${tool01.more}`, kind: 'animation', duration: 300, delay: 240, easing: 'ease-out' },
			{ target: 'button Show diff for ChurnSchedule.tsx', kind: 'animation', duration: 250, delay: 80, easing: strong },
			{ target: 'button Show diff for flavors.css', kind: 'animation', duration: 250, delay: 0, easing: strong },
			{ target: 'button Show diff for menu.ts', kind: 'animation', duration: 250, delay: 160, easing: strong },
		]);
	});

	test('a row opens and closes over 300ms, with its chevron in place of its glyph, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readPress(browser, 'Write 204 linesChurnSchedule.tsx');
		expect(port).toEqual(reference);
		expect(port.filter(({ kind }) => kind === 'transition grid-template-rows')).toEqual([
			{ target: 'other', kind: 'transition grid-template-rows', duration: 300, delay: 0, easing: strong },
		]);
		// The detail fades in over 300ms, the chevron over 150ms and the glyph out over 100ms.
		expect(port.filter(({ kind }) => kind === 'transition opacity').map(({ duration }) => duration).sort()).toEqual([100, 150, 300]);
		expect(port.filter(({ kind }) => kind === 'transition transform').map(({ duration, easing }) => [duration, easing])).toEqual([[150, standard]]);

		const [referenceClose, portClose] = await readPress(browser, 'Write 204 linesChurnSchedule.tsx', (tool) => tool.row('Write 204 lines').click());
		expect(portClose).toEqual(referenceClose);
		expect(portClose.filter(({ kind }) => kind === 'transition grid-template-rows').map(({ duration, easing }) => [duration, easing])).toEqual([[300, strong]]);
	});

	test('the run closes and opens over 300ms while the header\'s chevron turns over 200ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await readPress(browser, tool01.header);
		expect(port).toEqual(reference);
		expect(port.filter(({ kind }) => kind !== 'transition transform').map(({ kind, duration, easing }) => [kind, duration, easing]).sort()).toEqual([
			['transition grid-template-rows', 300, standard],
			['transition opacity', 300, standard],
		]);
		expect(port.filter(({ kind }) => kind === 'transition transform').map(({ duration, easing }) => [duration, easing])).toEqual([[200, standard]]);

		const [referenceOpen, portOpen] = await readPress(browser, tool01.header, async (tool) => {
			await tool.header.click();
			await tool.expectOpen(false);
		});
		expect(portOpen).toEqual(referenceOpen);
		expect(portOpen.map(({ duration }) => duration).sort()).toEqual([200, 300, 300]);
	});

	test('the preview pops in over 160ms from the corner nearest its chip, the same on both sides', async ({ browser }) => {
		const below: Entrance[][] = [];
		const above: Entrance[][] = [];
		for (const side of sides) {
			const page = await browser.newPage();
			const tool = await finished(page, side);
			const chip = tool.chip(tool06.file);
			await chip.hover();
			below.push(await previewEntrance(tool, tool06.line));
			await page.mouse.move(0, 0);
			await expect(tool.previewText(tool06.line)).toHaveCount(0);

			await tool.leaveRoomBelow(chip, 60);
			await tool.pointAt(chip);
			above.push(await previewEntrance(tool, tool06.line));
			await page.close();
		}
		expect(below[1]).toEqual(below[0]);
		expect(below[1]).toEqual([{ duration: 160, delay: 0, easing: strong, origin: '0% 0%' }]);
		expect(above[1]).toEqual(above[0]);
		expect(above[1]).toEqual([{ duration: 160, delay: 0, easing: strong, origin: '0% 100%' }]);
	});
});
