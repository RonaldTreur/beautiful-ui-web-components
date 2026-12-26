// What only the port has: the host contract (the methods and the events), what
// can be reached while the run is closed, its focus rules, stable nodes, the
// preview in the top layer, cleanup on detaching, reduced motion, theming
// (THEME-01) and an automated accessibility check. They run on the catalog
// page in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiToolChips } from '../../../packages/ui/src/components/tool-chips/index.ts';
import { type Box, ToolChipsDriver } from '../../drivers/tool-chips.ts';
import { animationsDone, framesDrawn, shadowAnimationsFinished } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { repeated, run } from './dataset.ts';
import { moreRequested, openChanged, previewGeometry, rowToggled, tool01, tool06 } from './expected.ts';

const themes = ['light', 'dark'] as const;
const { gap, margin, width } = previewGeometry;

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

/** The header of an example: its first button. */
function headerIn(container: Locator): Locator {
	return container.getByRole('button').first();
}

/** The preview an element shows in the top layer: its texts and, once its entrance ends, its box. Null when it shows none. */
async function shownPreview(element: Locator): Promise<{ texts: string[]; box: Box } | null> {
	return element.evaluate(async (host) => {
		const preview = [...host.shadowRoot?.querySelectorAll('[popover]') ?? []].find((node) => node.matches(':popover-open'));
		if (!preview) {
			return null;
		}
		await Promise.all(preview.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
		const texts: string[] = [];
		const walker = document.createTreeWalker(preview, NodeFilter.SHOW_ELEMENT);
		while (walker.nextNode()) {
			const node = walker.currentNode as Element;
			const own = [...node.childNodes].filter((child) => child.nodeType === Node.TEXT_NODE)
				.map((child) => child.textContent ?? '').join('').replace(/\s+/g, ' ').trim();
			if (own && getComputedStyle(node).display !== 'none' && !node.closest('[hidden]')) {
				texts.push(own);
			}
		}
		const { x, y, width, height } = preview.getBoundingClientRect();
		return { texts, box: { x, y, width, height } };
	});
}

/** What a listener the page adds sees of each event, read back later. */
interface Seen {
	type: string;
	detail: unknown;
	bubbles: boolean;
	composed: boolean;
	cancelable: boolean;
	/** What the header and each row said was expanded, inside the listener. */
	expanded: string[];
}

/** Records every event of the element that reaches the document, with what the element showed at that moment. */
async function watchEvents(page: Page): Promise<() => Promise<Seen[]>> {
	await page.evaluate(() => {
		const seen: unknown[] = [];
		(window as unknown as { seen: unknown[] }).seen = seen;
		for (const type of ['open-changed', 'row-toggled', 'more-requested'] as const) {
			document.addEventListener(type, (event) => {
				const element = event.composedPath().find((target) => target instanceof HTMLElement && target.localName === 'bui-tool-chips') as HTMLElement;
				const detail: unknown = event instanceof CustomEvent ? event.detail : undefined;
				seen.push({
					type: event.type,
					detail: structuredClone(detail),
					bubbles: event.bubbles,
					composed: event.composed,
					cancelable: event.cancelable,
					expanded: [...element.shadowRoot?.querySelectorAll('button[aria-expanded]') ?? []]
						.filter((button) => !button.hasAttribute('aria-label'))
						.map((button) => String(button.getAttribute('aria-expanded'))),
				});
				// A listener that writes to the detail changes nothing in the element.
				if (typeof detail === 'object' && detail !== null) {
					Object.assign(detail, { open: 'changed', index: 99, label: 'changed' });
				}
			});
		}
	});
	return () => page.evaluate(() => (window as unknown as { seen: Seen[] }).seen);
}

test.describe('bui-tool-chips on the catalog page', () => {
	for (const theme of themes) {
		test(`an automated accessibility check passes in the ${theme} theme, with rows and a preview open and with the fixture closed`, async ({ page }) => {
			// The page's clock is real here: axe waits on timers of its own. The
			// host's timeline takes its 3500ms.
			const tool = await ToolChipsDriver.open(page, 'catalog', { theme });
			await expect(tool.chips).toHaveCount(3, { timeout: 10_000 });
			// Open: every row of the fixture and of the examples that differ from it.
			for (const container of [tool.scope, region(page, 'Custom labels'), region(page, 'Repeated labels and file names'), region(page, 'Unknown icon, blank texts, long names')]) {
				const buttons = container.getByRole('button');
				const names = await buttons.evaluateAll((all) => all.map((button) => button.getAttribute('aria-label') ?? ''));
				// The rows sit between the header and the first chip, which a label names.
				const firstChip = names.findIndex((name, index) => index > 0 && /diff|changes/.test(name));
				for (let index = 1; index < firstChip; index++) {
					await buttons.nth(index).click();
				}
			}
			// A preview with a context line, a removed line and added lines.
			await tool.chip(tool06.file).focus();
			expect((await shownPreview(tool.element))?.texts).toEqual(tool06.preview);
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
			// The same chip under the pointer, on its hover surface. It counts removed lines.
			await tool.chip(tool06.file).hover();
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);

			await tool.header.click();
			await tool.expectOpen(false);
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
		});
	}

	test('every control has an accessible name', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'catalog');
		await expect(tool.header).toHaveAccessibleName(tool01.header);
		const names = [
			'Thinking Planning the churn schedule…',
			'Write 204 lines ChurnSchedule.tsx',
			'Rebuild and verify npm run freeze',
			'Read image flavor-chart.png',
			// A chip's name holds the counts it shows, so it holds all its visible text (decision 0014).
			'Show diff for flavors.css +13',
			'Show diff for ChurnSchedule.tsx +74 −41',
			'Show diff for menu.ts +8 −2',
			'+2 more',
		];
		for (const name of names) {
			await expect(tool.scope.getByRole('button', { name, exact: true })).toBeVisible();
		}

		// Blank texts take their fallback names.
		const unusual = region(page, 'Unknown icon, blank texts, long names');
		for (const name of ['Deploy preview', 'Untitled entry', 'Lint npm run lint', 'Show diff for Untitled file +1', 'Show diff for notes.md +0 −4']) {
			await expect(unusual.getByRole('button', { name, exact: true })).toBeVisible();
		}
		const custom = region(page, 'Custom labels');
		await expect(custom.getByRole('button', { name: 'Preview the changes to menu.ts +8 −2', exact: true })).toBeVisible();
		await expect(custom.getByRole('button', { name: 'and 2 more files', exact: true })).toBeVisible();
		for (const control of await page.getByRole('main').getByRole('button').all()) {
			await expect(control).toHaveAccessibleName(/\S/);
		}
	});

	test('while the run is closed its rows and chips cannot be reached by keyboard or pointer; open, Tab goes through them', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'catalog');
		await tool.header.click();
		await tool.expectOpen(false);
		await tool.clearEvents();
		for (const control of [tool.row('Thinking'), tool.row('Read image'), tool.chip('flavors.css'), tool.more(tool01.more)]) {
			await tool.expectUnreachable(control);
		}
		expect(await shownPreview(tool.element)).toBeNull();
		await tool.header.focus();
		await page.keyboard.press('Tab');
		expect(await tool.focusPlace()).toBe('elsewhere');
		await tool.expectEvents([]);

		await tool.header.focus();
		await page.keyboard.press('Space');
		await tool.expectOpen(true);
		const order = [
			'button Thinking Planning the churn schedule…',
			'button Write 204 lines ChurnSchedule.tsx',
			'button Rebuild and verify npm run freeze',
			'button Read image flavor-chart.png',
			'button Show diff for flavors.css +13',
			'button Show diff for ChurnSchedule.tsx +74 −41',
			'button Show diff for menu.ts +8 −2',
			'button +2 more',
			'elsewhere',
		];
		for (const place of order) {
			await page.keyboard.press('Tab');
			expect(await tool.focusPlace()).toBe(place);
		}
	});

	test('each event fires once per press, after the element shows the change, and its detail is a snapshot', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'catalog');
		const seen = await watchEvents(page);

		await tool.row('Write 204 lines').click();
		await tool.row('Read image').click();
		await tool.row('Write 204 lines').click();
		await tool.more(tool01.more).click();
		await tool.header.click();
		await tool.header.click();

		const events = await seen();
		const expected = [
			rowToggled(1, 'Write 204 lines', true),
			rowToggled(3, 'Read image', true),
			rowToggled(1, 'Write 204 lines', false),
			moreRequested,
			openChanged(false),
			openChanged(true),
		];
		expect(events.map(({ type, detail }) => ({ type, detail }))).toEqual(expected);
		for (const event of events) {
			expect(event).toMatchObject({ bubbles: true, composed: true, cancelable: false });
		}
		// Inside each listener the header and the rows already said what the detail says.
		expect(events.map(({ expanded }) => expanded.join(' '))).toEqual([
			'true false true false false',
			'true false true false true',
			'true false false false true',
			'true false false false true',
			'false false false false true',
			'true false false false true',
		]);
		// The listener wrote to every detail. The fixture's own log read each afresh, and the state is untouched.
		await tool.expectEvents(expected);
		expect(await tool.openRows()).toEqual(['false', 'false', 'false', 'true']);
		await tool.expectOpen(true);
	});

	test('the methods refuse input of the wrong shape and keep their state', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'catalog');
		const errors = await tool.element.evaluate((element: BuiToolChips) => {
			const step = { icon: 'read', label: 'Read', chip: 'a.ts', mono: true, detailMono: false, detail: [] };
			const steps: unknown[] = [
				null,
				'Read',
				[null],
				[{ ...step, icon: 1 }],
				[{ ...step, label: undefined }],
				[{ ...step, chip: 2 }],
				[{ ...step, mono: 'yes' }],
				[{ ...step, detailMono: undefined }],
				[{ ...step, detail: 'line' }],
				[{ ...step, detail: [null] }],
				[{ ...step, detail: [{ text: 3 }] }],
				[{ ...step, detail: [{ text: 'line', tone: 'del' }] }],
			];
			const diff = { file: 'a.ts', add: 1, del: 0 };
			const diffs: unknown[] = [
				null,
				{ file: 'a.ts' },
				[null],
				[{ ...diff, file: 1 }],
				[{ ...diff, add: -1 }],
				[{ ...diff, del: 1.5 }],
				[{ ...diff, add: '4' }],
				[{ file: 'a.ts', add: 1 }],
				[{ ...diff, lines: 'text' }],
				[{ ...diff, lines: [null] }],
				[{ ...diff, lines: [{ text: 'line' }] }],
				[{ ...diff, lines: [{ text: 'line', tone: 'warn' }] }],
				[{ ...diff, lines: [{ text: 4, tone: 'add' }] }],
			];
			const labels: unknown[] = [null, [], 'Tool calls', { nope: 'x' }, { header: 3 }, { header: ' ' }, { more: '' }, { diffLabel: '\u200b' }, { blankRowLabel: '' }, { blankFileLabel: ' ' }];
			const name = (call: () => void): string => {
				try {
					call();
					return 'no error';
				} catch (error) {
					return error instanceof TypeError ? 'TypeError' : String(error);
				}
			};
			return [
				...steps.map((value) => name(() => element.setSteps(value as never))),
				...diffs.map((value) => name(() => element.setDiffs(value as never))),
				...labels.map((value) => name(() => element.setLabels(value as never))),
			];
		});
		expect(errors).toEqual(Array.from({ length: 35 }, () => 'TypeError'));
		await tool.expectRun(tool01.texts[5]);
		await expect(tool.header).toHaveAccessibleName(tool01.header);
	});

	test('the element keeps copies, so later changes to the host\'s steps, diffs and labels do not show', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'catalog');
		await tool.element.evaluate((element: BuiToolChips) => {
			const steps = [{ icon: 'read', label: 'First', chip: 'a.ts', mono: true, detailMono: false, detail: [{ text: 'One line.' }] }];
			const diffs = [{ file: 'a.ts', add: 1, del: 0, lines: [{ text: 'const a = 1;', tone: 'add' as const }] }];
			const labels = { header: 'One call' };
			element.setSteps(steps);
			element.setDiffs(diffs);
			element.setLabels(labels);
			steps[0].label = 'Changed';
			steps[0].detail.push({ text: 'Another line.' });
			diffs[0].file = 'changed.ts';
			diffs[0].lines[0].text = 'changed';
			labels.header = 'Changed';
			// Another update of each, with what the element holds itself: a detached round trip renders all of it.
			const parent = element.parentElement;
			element.remove();
			parent?.append(element);
		});
		await tool.expectRun(['First', 'a.ts', 'One line.', 'a.ts', '+1']);
		await expect(tool.header).toHaveAccessibleName('One call');
		await tool.chip('a.ts').focus();
		expect((await shownPreview(tool.element))?.texts).toEqual(['a.ts', '+1', '+', 'const a = 1;']);
	});

	test('steps, diffs and labels show as text, never as markup', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'catalog');
		const markup = '<img src=x onerror="document.body.dataset.injected = 1"><b>bold</b>';
		await tool.setSteps([{ icon: markup, label: markup, chip: markup, mono: false, detailMono: false, detail: [{ text: markup }] }]);
		await tool.setDiffs([{ file: markup, add: 1, del: 1, lines: [{ text: markup, tone: 'ctx' }] }]);
		await tool.element.evaluate((element: BuiToolChips, markup) => element.setLabels({ header: markup, more: markup, diffLabel: `${markup} {file}` }), markup);
		await tool.expectRun([markup, markup, markup, markup, '+1', '−1', markup]);
		await expect(tool.header).toHaveAccessibleName(markup);
		await tool.scope.getByRole('button', { name: `${markup} ${markup} +1 −1`, exact: true }).focus();
		expect((await shownPreview(tool.element))?.texts).toEqual([markup, '+1', '−1', markup]);
		expect(await tool.element.evaluate((element) => element.shadowRoot?.querySelectorAll('img, b').length)).toBe(0);
		expect(await page.evaluate(() => document.body.dataset.injected)).toBeUndefined();
	});

	test('without labels the header reads "Tool calls", and the chips and the control after them show only when given', async ({ page }) => {
		await ToolChipsDriver.openFinished(page, 'catalog');
		const example = region(page, 'Steps only, default labels');
		const element = example.locator('bui-tool-chips');
		await expect(headerIn(example)).toHaveAccessibleName('Tool calls');
		// The header and four rows: no chip, and no control after them.
		await expect(example.getByRole('button')).toHaveCount(5);

		// A "more" text alone shows nothing: there are no chips to follow.
		await element.evaluate((host: BuiToolChips) => host.setLabels({ more: '+3 more' }));
		await expect(example.getByRole('button')).toHaveCount(5);
		await element.evaluate((host: BuiToolChips) => host.setDiffs([]));
		await expect(example.getByRole('button')).toHaveCount(5);
		// The header keeps its default beside the label that was given.
		await expect(headerIn(example)).toHaveAccessibleName('Tool calls');

		await element.evaluate((host: BuiToolChips, diffs) => host.setDiffs(diffs), run.diffs.slice(0, 1));
		await expect(example.getByRole('button', { name: 'Show diff for flavors.css +13', exact: true })).toBeVisible();
		await expect(example.getByRole('button', { name: '+3 more', exact: true })).toBeVisible();

		// Each call starts from the defaults: a label left out reverts, and "more" has none.
		await example.getByRole('button', { name: '+3 more', exact: true }).focus();
		await element.evaluate((host: BuiToolChips) => host.setLabels({ header: 'One call' }));
		await expect(example.getByRole('button', { name: '+3 more', exact: true })).toHaveCount(0);
		await expect(example.getByRole('button')).toHaveCount(6);
		// The control that had focus went, so focus moved to the header.
		await expect(headerIn(example)).toBeFocused();

		// No diffs again: the chips go.
		await element.evaluate((host: BuiToolChips) => host.setDiffs([]));
		await expect(example.getByRole('button')).toHaveCount(5);
	});

	test('an unknown icon draws no glyph, a row without detail opens on nothing, and a diff without lines previews its name and counts', async ({ page }) => {
		await ToolChipsDriver.openFinished(page, 'catalog');
		const example = region(page, 'Unknown icon, blank texts, long names');
		const element = example.locator('bui-tool-chips');
		/** How wide the glyph of a row is drawn: nothing for a row without one. */
		const glyphWidth = (row: Locator): Promise<number> =>
			row.evaluate((button) => button.querySelector('svg')?.getBBox().width ?? -1);
		expect(await glyphWidth(example.getByRole('button', { name: 'Deploy preview', exact: true }))).toBe(0);
		expect(await glyphWidth(example.getByRole('button', { name: 'Lint npm run lint', exact: true }))).toBeGreaterThan(0);

		const lint = example.getByRole('button', { name: 'Lint npm run lint', exact: true });
		await lint.click();
		await expect(lint).toHaveAttribute('aria-expanded', 'true');

		await example.getByRole('button', { name: 'Show diff for notes.md +0 −4', exact: true }).focus();
		expect((await shownPreview(element))?.texts).toEqual(['notes.md', '+0', '−4']);
		await example.getByRole('button', { name: 'Show diff for Untitled file +1', exact: true }).focus();
		expect((await shownPreview(element))?.texts).toEqual(['+1', 'A file without a name.']);

		// A long name is cut short in its chip, so its counts stay in view, and long lines in the preview, which keeps its width.
		const long = example.getByRole('button', { name: /^Show diff for packages\/storefront/ });
		await long.focus();
		const preview = await shownPreview(element);
		expect(preview?.box.width).toBe(width);
		const [chipRight, runRight] = await long.evaluate((chip) => {
			const host = (chip.getRootNode() as ShadowRoot).host;
			return [chip.getBoundingClientRect().right, host.getBoundingClientRect().right];
		});
		expect(chipRight).toBeLessThanOrEqual(runRight);
		await expect(long.getByText('−96')).toBeInViewport({ ratio: 1 });
	});

	test('two chips with one file name each preview their own diff', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'catalog', { dataset: 'repeated' });
		await tool.chip('index.ts').first().focus();
		expect((await shownPreview(tool.element))?.texts).toEqual(['index.ts', '+3', '+', 'export * from "./flavors";']);
		expect(await tool.expandedChips()).toEqual(['true', 'false']);
		await page.keyboard.press('Tab');
		expect((await shownPreview(tool.element))?.texts).toEqual(['index.ts', '+5', '−1', '−', 'export * from "./cones";', '+', 'export * from "./suppliers";']);
		expect(await tool.expandedChips()).toEqual(['false', 'true']);
	});

	test('nodes are stable: a longer list keeps every row and chip, and those that were there do not animate again', async ({ page }) => {
		const tool = await ToolChipsDriver.openAtStart(page, 'catalog');
		await tool.advance(1400);
		await shadowAnimationsFinished(tool.element);
		await tool.row('Thinking').click();
		await mark(tool.row('Thinking'), 'thinking');
		await mark(tool.row('Write 204 lines'), 'write');
		await mark(tool.scope.getByText('Batch capacity leaves two evening freezer windows.'), 'detail');
		await mark(tool.header, 'header');
		/** Each entrance: what it brings in, when it started, and whether it still runs. */
		const entrances = (): Promise<Array<{ what: string; started: number | null; state: string; delay: number }>> =>
			tool.element.evaluate((element) => (element.shadowRoot?.getAnimations() ?? [])
				.filter((animation) => animation instanceof CSSAnimation)
				.map((animation) => ({
					what: ((animation.effect as KeyframeEffect).target?.textContent ?? '').trim().slice(0, 8),
					started: animation.startTime === null ? null : Number(animation.startTime),
					state: animation.playState,
					delay: Number(animation.effect?.getTiming().delay),
				})));
		const before = await entrances();
		expect(before.map(({ what, state }) => [what, state])).toEqual([['Thinking', 'finished'], ['Write 20', 'finished']]);

		// Two more rows, then the chips.
		await tool.advance(1400);
		await expect.poll(async () => (await entrances())[3]?.started ?? null).not.toBeNull();
		const withRows = await entrances();
		expect(withRows.slice(0, 2)).toEqual(before);
		expect(withRows.slice(2).map(({ what }) => what)).toEqual(['Rebuild ', 'Read ima']);
		expect(Number(withRows[2].started)).toBeGreaterThan(Number(before[1].started));
		expect(await tool.openRows()).toEqual(['true', 'false', 'false', 'false']);
		await expect.poll(() => tool.detailHeight(tool.row('Thinking'))).toBeGreaterThan(0);

		await tool.advance(700);
		await shadowAnimationsFinished(tool.element);
		const withChips = await entrances();
		expect(withChips.slice(0, 4).map(({ what, started }) => [what, started])).toEqual(withRows.map(({ what, started }) => [what, started]));
		// Each chip enters 80ms after the one before it, and the control after the last.
		expect(withChips.slice(4).map(({ what, delay }) => [what, delay])).toEqual([['flavors.', 0], ['ChurnSch', 80], ['menu.ts+', 160], ['+2 more', 240]]);
		await mark(tool.chip('flavors.css'), 'flavors');
		await mark(tool.more(tool01.more), 'more');

		// The same lists again with new text in one entry each, then one more diff: the nodes that stay are the same nodes.
		await tool.setSteps(run.steps.map((step, index) => index === 1 ? { ...step, chip: 'Schedule.tsx' } : step));
		await tool.setDiffs([...run.diffs.map((diff, index) => index === 0 ? { ...diff, add: 14 } : diff), repeated.diffs[1]]);
		await expect(tool.row('Write 204 lines')).toHaveAccessibleName('Write 204 lines Schedule.tsx');
		await expect(tool.chip('flavors.css')).toHaveAccessibleName('Show diff for flavors.css +14');
		await expect(tool.chips).toHaveCount(4);
		for (const [control, value] of [[tool.row('Thinking'), 'thinking'], [tool.row('Write 204 lines'), 'write'], [tool.header, 'header'], [tool.chip('flavors.css'), 'flavors'], [tool.more(tool01.more), 'more']] as const) {
			await expect(control).toHaveAttribute('data-test-mark', value);
		}
		await expect(tool.scope.getByText('Batch capacity leaves two evening freezer windows.')).toHaveAttribute('data-test-mark', 'detail');
		expect(await tool.openRows()).toEqual(['true', 'false', 'false', 'false']);
		await expect.poll(async () => (await entrances()).find(({ what }) => what.startsWith('index.ts'))?.started ?? null).not.toBeNull();
		const after = await entrances();
		// Only the new chip animates in, in its place in the stagger. Every other entrance started when it did before.
		const added = after.filter(({ what }) => what.startsWith('index.ts'));
		expect(added).toHaveLength(1);
		expect(added[0].delay).toBe(240);
		expect(after.filter((entrance) => entrance !== added[0]).map(({ what, started }) => [what.slice(0, 4), started]))
			.toEqual(withChips.map(({ what, started }) => [what.slice(0, 4), started]));
	});

	test('focus stays on a control through an update, and moves to the header when its control goes', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'catalog');
		// A row keeps focus while steps are added and its own text changes.
		await tool.row('Read image').focus();
		await tool.setSteps([...run.steps.map((step, index) => index === 3 ? { ...step, chip: 'chart.png' } : step), run.steps[0]]);
		expect(await tool.focusPlace()).toBe('button Read image chart.png');
		// A chip keeps focus, and its preview, while its diff changes.
		await tool.chip('menu.ts').focus();
		await tool.setDiffs(run.diffs.map((diff, index) => index === 2 ? { ...diff, add: 9 } : diff));
		expect(await tool.focusPlace()).toBe('button Show diff for menu.ts +9 −2');
		expect((await shownPreview(tool.element))?.texts.slice(0, 3)).toEqual(['menu.ts', '+9', '−2']);

		// The chip goes: its preview closes and focus moves to the header.
		await tool.setDiffs(run.diffs.slice(0, 2));
		expect(await tool.focusPlace()).toBe(`button ${tool01.header}`);
		expect(await shownPreview(tool.element)).toBeNull();
		// A row goes.
		await tool.row('Thinking').nth(1).focus();
		await tool.setSteps(run.steps);
		expect(await tool.focusPlace()).toBe(`button ${tool01.header}`);
		// The last diff goes, and the control after the chips with it.
		await tool.more(tool01.more).focus();
		await tool.setDiffs([]);
		expect(await tool.focusPlace()).toBe(`button ${tool01.header}`);
		// Focus elsewhere stays where it is.
		await tool.row('Thinking').focus();
		await tool.setSteps(run.steps.slice(0, 2));
		expect(await tool.focusPlace()).toBe('button Thinking Planning the churn schedule…');

		// The run closes while a row has focus, as a pointer press on the header leaves it in WebKit.
		await tool.header.dispatchEvent('click');
		await tool.expectOpen(false);
		expect(await tool.focusPlace()).toBe(`button ${tool01.header}`);
		await tool.expectEvents([openChanged(false)]);
	});

	test('the preview closes when its chip loses the pointer or focus, when the run closes and when the element is removed', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'catalog');
		const chip = tool.chip(tool06.file);
		await chip.hover();
		expect((await shownPreview(tool.element))?.texts).toEqual(tool06.preview);
		await page.mouse.move(0, 0);
		expect(await shownPreview(tool.element)).toBeNull();

		await chip.focus();
		expect(await shownPreview(tool.element)).not.toBeNull();
		await chip.blur();
		expect(await shownPreview(tool.element)).toBeNull();

		// The pointer leaves one chip while another has focus: the focused chip's preview stays.
		await tool.chip('flavors.css').hover();
		await chip.focus();
		await page.mouse.move(0, 0);
		expect((await shownPreview(tool.element))?.texts).toEqual(tool06.preview);
		expect(await tool.expandedChips()).toEqual(tool06.expanded);

		// The header closes the run with a preview open.
		await tool.header.dispatchEvent('click');
		expect(await shownPreview(tool.element)).toBeNull();
		expect(await tool.expandedChips()).toEqual(['false', 'false', 'false']);
		await tool.header.click();
		await tool.expectOpen(true);

		// Removed with a preview open, and put back: none shows, and the next one opens as the first did.
		await chip.focus();
		expect(await shownPreview(tool.element)).not.toBeNull();
		await tool.element.evaluate((element) => {
			const parent = element.parentElement;
			element.remove();
			parent?.append(element);
		});
		expect(await shownPreview(tool.element)).toBeNull();
		expect(await tool.expandedChips()).toEqual(['false', 'false', 'false']);
		await tool.chip('menu.ts').focus();
		expect((await shownPreview(tool.element))?.texts.slice(0, 3)).toEqual(['menu.ts', '+8', '−2']);
		expect(await tool.expandedChips()).toEqual(['false', 'false', 'true']);
	});

	test('in a scrolling box inside a transformed one, the preview is in the top layer: by its chip and unclipped', async ({ page }) => {
		await ToolChipsDriver.openFinished(page, 'catalog');
		const stage = region(page, 'Overlay stage');
		const scroller = stage.getByRole('group', { name: 'Scrolling box' });
		const element = stage.locator('bui-tool-chips');
		const chip = stage.getByRole('button', { name: /^Show diff for menu\.ts/ });
		// Scrolled to its end, where the chips are.
		const scrolled = await scroller.evaluate((box) => {
			// In the middle of the viewport, so there is room below the chip.
			box.scrollIntoView({ block: 'center' });
			box.scrollTop = box.scrollHeight;
			return box.scrollTop;
		});
		expect(scrolled).toBeGreaterThan(0);
		// The chips have entered, so the pointer and the preview find the chip where it rests.
		await animationsDone(page, { frames: false });
		const { x, y, width: chipWidth, height: chipHeight } = await chip.evaluate((button) => button.getBoundingClientRect().toJSON() as DOMRect);
		await page.mouse.move(x + chipWidth / 2, y + chipHeight / 2);
		const preview = await shownPreview(element);
		const anchor = await chip.evaluate((button) => {
			const { x, y, height } = button.getBoundingClientRect();
			return { x, y, height };
		});
		const box = await scroller.evaluate((node) => {
			const { y, height } = node.getBoundingClientRect();
			return { bottom: y + height };
		});
		expect(preview?.texts.slice(0, 3)).toEqual(['menu.ts', '+8', '−2']);
		expect(preview?.box.x).toBeCloseTo(anchor.x, 1);
		expect(preview?.box.y).toBeCloseTo(anchor.y + anchor.height + gap, 1);
		// It reaches past the end of the box that scrolls, whole.
		expect(Number(preview?.box.y) + Number(preview?.box.height)).toBeGreaterThan(box.bottom);
		await expect(page.getByText('export const hero = "pistachio";', { exact: true }).filter({ visible: true })).toBeInViewport({ ratio: 1 });
	});

	test('the preview keeps 12px from every edge of the viewport, also when it fits on neither side of its chip', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'catalog');
		const chip = tool.chip(tool06.file);
		// A viewport too short for the preview on either side of the chip.
		await page.setViewportSize({ width: 1280, height: 200 });
		await chip.scrollIntoViewIfNeeded();
		await tool.pointAt(chip);
		const preview = await shownPreview(tool.element);
		expect(preview?.texts).toEqual(tool06.preview);
		expect(preview?.box.y).toBeGreaterThanOrEqual(margin);
		expect(Number(preview?.box.y) + Number(preview?.box.height)).toBeLessThanOrEqual(200 - margin + 0.05);
	});

	test('the element fills the width of its container, up to 320px, and is at least 220px tall', async ({ page }) => {
		const wide = await ToolChipsDriver.open(page, 'catalog');
		const box = await wide.element.boundingBox();
		expect(box?.width).toBe(320);
		expect(box?.height).toBeGreaterThanOrEqual(220);

		const narrow = await ToolChipsDriver.open(page, 'catalog', { frame: 'constrained' });
		const [element, parent] = await narrow.element.evaluate((element) =>
			[element.getBoundingClientRect().width, element.parentElement?.clientWidth]);
		expect(element).toBe(parent);
		expect(element).toBeLessThan(320);
	});

	test('the methods work before the element connects', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'catalog');
		await tool.element.evaluate((element, { steps, diffs, labels }) => {
			const next = document.createElement('bui-tool-chips');
			next.setLabels(labels);
			next.setSteps(steps);
			next.setDiffs(diffs);
			element.replaceWith(next);
		}, repeated);
		await expect(tool.header).toHaveAccessibleName('3 tool calls');
		await expect(tool.row('Read file')).toHaveCount(2);
		await expect(tool.chip('index.ts')).toHaveCount(2);
		await expect(tool.more('+1 more')).toBeVisible();
		await tool.expectOpen(true);
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme, in the preview too`, async ({ page }) => {
			await ToolChipsDriver.openFinished(page, 'catalog', { theme });
			// Away from the page, so no chip that scrolls under the pointer shows its preview or its hover color.
			await page.mouse.move(0, 0);
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), surface: themeValue('--theme-bui-surface-card', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', surface: 'var(--global-bui-color-gray-209)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', surface: 'var(--global-bui-color-green-958)' },
			};
			const controls: string[] = [];
			for (const [name, { text, surface }] of Object.entries(instances)) {
				const container = region(page, name);
				const label = container.getByText('Rebuild and verify');
				const [color, background] = await computeIn(page, [{ property: 'color', value: text }, { property: 'background-color', value: surface }]);
				await expect(label, `${name}: text`).toHaveCSS('color', color);
				// The styled host's own font family and size do not reach inside.
				await expect(label).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(label).toHaveCSS('font-size', '12.5px');

				// The preview is in the top layer, and still takes the tokens of its own instance.
				const chip = container.getByRole('button', { name: /^Show diff for menu\.ts/ });
				await chip.focus();
				await expect(chip, `${name}: chip`).toHaveCSS('background-color', background);
				const file = page.getByText('export const hero = "mint-chip";', { exact: true }).filter({ visible: true });
				await expect(file).toHaveCSS('font-family', /^"?BUI JetBrains Mono"?,/);
				const painted = await container.locator('bui-tool-chips').evaluate((host) => {
					const preview = [...host.shadowRoot?.querySelectorAll('[popover]') ?? []].find((node) => node.matches(':popover-open'));
					return preview ? getComputedStyle(preview).backgroundColor : '';
				});
				expect(painted, `${name}: preview`).toBe(background);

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

test.describe('bui-tool-chips on detaching', () => {
	test.beforeEach(async ({ page }) => {
		await trackPending(page);
	});

	test('detaching leaves no timer, frame, observer or listener; reconnecting keeps what was open, with one event per press', async ({ page }) => {
		const tool = await ToolChipsDriver.open(page, 'catalog');
		// The page's clock is real here: the host's timeline takes its 3500ms.
		await expect(tool.chips).toHaveCount(3, { timeout: 10_000 });
		// Only the fixture: the page's other instances go, so what is left is this one's.
		await page.evaluate(() => {
			for (const other of document.querySelectorAll('bui-tool-chips:not([data-example="fixture"])')) {
				other.remove();
			}
		});
		await tool.row('Write 204 lines').click();
		await tool.chip('menu.ts').focus();
		expect(await shownPreview(tool.element)).not.toBeNull();
		await tool.clearEvents();
		// The element sets no timer, frame or observer at any time: it only listens.
		const connected = await pending(page);
		expect(connected).toMatchObject({ timeouts: 0, intervals: 0, observed: 0 });
		expect(connected.listeners).toBeGreaterThan(0);

		const detached = await tool.element.evaluate((element) => {
			const parent = element.parentElement;
			element.remove();
			(window as unknown as { detached: { parent: HTMLElement | null; element: Element } }).detached = { parent, element };
			return window.pendingWork?.();
		});
		expect(detached).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });

		// Reconnected twice: the same listeners, once each.
		await page.evaluate(() => {
			const { parent, element } = (window as unknown as { detached: { parent: HTMLElement; element: Element } }).detached;
			parent.append(element);
			element.remove();
			parent.append(element);
		});
		expect(await pending(page)).toMatchObject({ timeouts: 0, intervals: 0, observed: 0, listeners: connected.listeners });
		// What was open is open, and the preview is not: its chip no longer has focus.
		expect(await tool.openRows()).toEqual(['false', 'true', 'false', 'false']);
		expect(await shownPreview(tool.element)).toBeNull();
		await tool.expectOpen(true);

		await tool.row('Read image').click();
		await tool.more(tool01.more).click();
		await tool.header.click();
		await tool.expectOpen(false);
		await tool.expectEvents([rowToggled(3, 'Read image', true), moreRequested, openChanged(false)]);
		await tool.header.click();
		// Once the run has opened, so the chips are where they stay.
		await tool.expectOpen(true);
		await animationsDone(page);
		await tool.chip('menu.ts').hover();
		expect((await shownPreview(tool.element))?.texts.slice(0, 3)).toEqual(['menu.ts', '+8', '−2']);
		await tool.expectEvents([rowToggled(3, 'Read image', true), moreRequested, openChanged(false), openChanged(true)]);
	});
});

test.describe('bui-tool-chips with reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });

	test('each state is reached without its animation: the chips have no stagger, and nothing is left running', async ({ page }) => {
		const tool = await ToolChipsDriver.openFinished(page, 'catalog');
		await tool.expectRun(tool01.texts[5]);
		for (const chip of [...tool01.files.map((file) => tool.chip(file)), tool.more(tool01.more)]) {
			await expect(chip).toHaveCSS('animation-delay', '0s');
			await expect(chip).toHaveCSS('opacity', '1');
		}
		await tool.row('Write 204 lines').click();
		await expect.poll(() => tool.detailHeight(tool.row('Write 204 lines'))).toBeGreaterThan(0);
		await tool.chip(tool06.file).focus();
		expect((await shownPreview(tool.element))?.texts).toEqual(tool06.preview);
		await tool.header.click();
		await tool.expectOpen(false);
		// Flush the closing styles before counting frames so WebKit has registered
		// the transitions that must finish within those two frames.
		await tool.element.evaluate((element) => element.shadowRoot?.getAnimations().length);
		await framesDrawn(page);
		const running = await tool.element.evaluate((element) =>
			(element.shadowRoot?.getAnimations() ?? []).filter((animation) => animation.playState === 'running')
				.map((animation) => ({
					name: animation instanceof CSSTransition ? animation.transitionProperty : animation instanceof CSSAnimation ? animation.animationName : animation.id,
					pending: animation.pending,
					duration: animation.effect?.getTiming().duration,
				})));
		expect(running).toHaveLength(0);
	});
});
