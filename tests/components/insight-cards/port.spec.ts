// What only the port has: the host contract (the attribute, the methods and the
// events), its focus rules, its charts, stable nodes, cleanup on detaching,
// theming (THEME-01) and an automated accessibility check. They run on the
// catalog page in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiInsightCards, InsightAllocationCard, InsightAnomalyCard, InsightCompareCard, InsightPage } from '../../../packages/ui/src/components/insight-cards/index.ts';
import { InsightCardsDriver } from '../../drivers/insight-cards.ts';
import { animationsDone } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { box } from '../records-table/support.ts';
import { blank, demo, points, tones } from './dataset.ts';
import { allocation, anomaly, compare, insight01, insight02, insight03, insight04 } from './expected.ts';

const themes = ['light', 'dark'] as const;
const [comparePage, anomalyPage, allocationPage] = demo;
const compareCard = comparePage.card as InsightCompareCard;
const anomalyCard = anomalyPage.card as InsightAnomalyCard;
const allocationCard = allocationPage.card as InsightAllocationCard;

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

async function openPage(page: Page, key?: string): Promise<InsightCardsDriver> {
	const cards = await InsightCardsDriver.open(page, 'catalog');
	if (key !== undefined) {
		await setPage(cards, key);
	}
	return cards;
}

/** Sets the page as a host does. */
async function setPage(cards: InsightCardsDriver, key: string): Promise<void> {
	await cards.element.evaluate((element: BuiInsightCards, key) => {
		element.page = key;
	}, key);
}

function chart(cards: InsightCardsDriver, names: string): Locator {
	return cards.scope.getByRole('img', { name: `Chart of ${names}`, exact: true });
}

/** The chart shown, whatever its name. */
function drawing(cards: InsightCardsDriver): Locator {
	return cards.scope.getByRole('img', { name: /^Chart of / });
}

/** The texts of a chart's table, row by row. */
async function table(cards: InsightCardsDriver): Promise<string[][]> {
	const rows = await cards.scope.getByRole('table').getByRole('row').all();
	return Promise.all(rows.map((row) => row.locator('th, td').allTextContents()));
}

/** Where each line of the chart shown starts and ends, in shares of the stage's width. */
async function lineBoxes(cards: InsightCardsDriver): Promise<{ left: number; right: number }[]> {
	return drawing(cards).evaluate((svg) => {
		const stage = svg.getBoundingClientRect();
		return [...svg.querySelectorAll('path')].map((path) => {
			// Without the stroke, which the engines count in different ways.
			const { x, width } = path.getBBox();
			const { a: scale, e: start } = path.getScreenCTM() ?? new DOMMatrix();
			const share = (at: number): number => (at * scale + start - stage.left) / stage.width;
			return { left: share(x), right: share(x + width) };
		});
	});
}

/** What the lines of the chart shown are drawn with. */
async function drawnLines(cards: InsightCardsDriver): Promise<(string | null)[]> {
	return drawing(cards).locator('path').evaluateAll((paths) => paths.map((path) => path.getAttribute('d')));
}

test.describe('bui-insight-cards on the catalog page', () => {
	for (const theme of themes) {
		for (const dataset of ['demo', 'tones'] as const) {
			test(`an automated accessibility check passes in the ${theme} theme with ${dataset}, on each page and under the pointer`, async ({ page }) => {
				const cards = await InsightCardsDriver.open(page, 'catalog', { theme, dataset });
				for (const key of ['compare', 'anomaly', 'allocation']) {
					await page.getByRole('main').locator('bui-insight-cards').evaluateAll((elements, key) => {
						for (const element of elements as BuiInsightCards[]) {
							element.page = key;
						}
					}, key);
					await animationsDone(page);
					expect(await axeViolations(page)).toEqual([]);
				}
				for (const target of [cards.next, cards.scope.getByRole('button', { pressed: false }).last()]) {
					await target.hover();
					await animationsDone(page);
					expect(await axeViolations(page)).toEqual([]);
				}
				await setPage(cards, 'compare');
				await cards.pointAt(0.5);
				expect(await axeViolations(page)).toEqual([]);
			});
		}
	}

	test('every part has a role and a name, and each chart a table with every label', async ({ page }) => {
		const cards = await openPage(page);
		await expect(cards.scope.getByRole('button')).toHaveText(['', '', compare.followUp]);
		await expect(chart(cards, 'Mint Chip, Pistachio')).toBeVisible();
		await expect(cards.scope.getByRole('table', { name: 'Chart of Mint Chip, Pistachio' })).toBeAttached();
		expect(await table(cards)).toEqual([['Mint Chip', ...insight04.mint], ['Pistachio', ...insight04.pistachio]]);

		await setPage(cards, 'anomaly');
		await expect(chart(cards, 'Spend')).toBeVisible();
		expect(await table(cards)).toEqual([['Spend', ...insight02.spend.labels]]);
		await cards.button('Usage').click();
		await expect(chart(cards, 'Usage')).toBeVisible();
		expect(await table(cards)).toEqual([['Usage', ...insight02.usage.labels]]);

		await setPage(cards, 'allocation');
		await expect(cards.bar.getByRole('button', { pressed: true })).toHaveAccessibleName('Vanilla: 72.5%');
		for (const control of await page.getByRole('main').getByRole('button').all()) {
			await expect(control).toHaveAccessibleName(/\S/);
		}
	});

	test('the keyboard reaches every control of the page shown, and no other', async ({ page }) => {
		const cards = await openPage(page, 'allocation');
		await cards.previous.focus();
		for (const button of [cards.next, ...insight03.map(({ part }) => cards.button(part)), ...insight03.map(({ key }) => cards.button(key)), cards.button(allocation.followUp)]) {
			await page.keyboard.press('Tab');
			await expect(button).toBeFocused();
		}
		// The bar would cut off a ring around a segment, so it lies inside.
		await cards.next.focus();
		await page.keyboard.press('Tab');
		const [ink] = await computeIn(page, [{ property: 'color', value: themeValue('--theme-bui-text-default', 'light') }]);
		await expect(cards.button(insight03[0].part)).toHaveCSS('outline-color', ink);
		await expect(cards.button(insight03[0].part)).toHaveCSS('outline-offset', '-2px');
		await cards.button(insight03[2].part).press('Enter');
		await cards.expectSelected(insight03[2]);
	});

	test('each event fires once per press, after the change, and its detail is a snapshot', async ({ page }) => {
		const cards = await openPage(page);
		await cards.element.evaluate((element: BuiInsightCards) => {
			const seen: unknown[] = [];
			Object.assign(window, { seen });
			for (const type of ['page-changed', 'follow-up-selected'] as const) {
				document.addEventListener(type, (event) => {
					const { bubbles, composed, cancelable, detail } = event as CustomEvent<object>;
					seen.push([type, { ...detail }, { bubbles, composed, cancelable }, element.page, [...element.shadowRoot?.querySelectorAll('p') ?? []].filter((prose) => prose.checkVisibility()).length]);
					Object.assign(detail, { key: 'changed', index: 9, text: 'changed' });
				});
			}
		});
		await cards.next.click();
		await cards.button(anomaly.followUp).click();
		await cards.button(anomaly.followUp).press('Enter');
		await cards.previous.click();
		await cards.previous.click();
		const flags = { bubbles: true, composed: true, cancelable: false };
		const followUp = { key: 'anomaly', text: anomaly.followUp };
		expect(await page.evaluate(() => (window as unknown as { seen: unknown }).seen)).toEqual([
			['page-changed', { key: 'anomaly', index: 1 }, flags, 'anomaly', 1],
			['follow-up-selected', followUp, flags, 'anomaly', 1],
			['follow-up-selected', followUp, flags, 'anomaly', 1],
			['page-changed', { key: 'compare', index: 0 }, flags, 'compare', 1],
			['page-changed', { key: 'allocation', index: 2 }, flags, 'allocation', 1],
		]);
		await expect(cards.prose).toHaveText(insight01[2].prose);
	});

	test('what the host sets, the toggle, the segments and the cursor fire nothing', async ({ page }) => {
		const cards = await openPage(page);
		await cards.pointAt(0.5);
		await setPage(cards, 'anomaly');
		await expect(cards.prose).toHaveText(anomaly.prose);
		await cards.button('Usage').click();
		await cards.element.evaluate((element) => element.setAttribute('page', 'allocation'));
		await expect(cards.prose).toHaveText(allocation.prose);
		await cards.button(insight03[1].part).click();
		await setPage(cards, 'unknown');
		await expect(cards.prose).toHaveText(compare.prose);
		await setPage(cards, 'anomaly');
		await cards.element.evaluate((element) => element.removeAttribute('page'));
		await expect(cards.prose).toHaveText(compare.prose);
		await cards.setPages(demo.slice(1));
		await expect(cards.prose).toHaveText(anomaly.prose);
		await cards.expectEvents([]);
	});

	test('leaving a page puts its metric and its segment back to the first', async ({ page }) => {
		const cards = await openPage(page, 'anomaly');
		await cards.button('Usage').click();
		await cards.next.click();
		await cards.button(insight03[2].key).click();
		await cards.previous.click();
		await expect(cards.button('Spend')).toHaveAttribute('aria-pressed', 'true');
		await expect(chart(cards, 'Spend')).toBeVisible();
		await cards.next.click();
		await cards.expectSelected(insight03[0]);
	});

	test('charts of 2 and of 30 points span the same width, and the cursor is on the line\'s points', async ({ page }) => {
		const cards = await openPage(page);
		for (const count of [2, 30]) {
			const values = Array.from({ length: count }, (_, index) => index % 5);
			await cards.setPages([
				{ ...comparePage, card: { ...compareCard, series: compareCard.series.map((series) => ({ ...series, points: points(values, String) })) } },
				{ ...anomalyPage, card: { ...anomalyCard, metrics: [{ ...anomalyCard.metrics[0], points: points(values, String) }] } },
			]);
			for (const [key, lag] of [['compare', 0.015], ['anomaly', 0.05]] as const) {
				await setPage(cards, key);
				for (const { left, right } of await lineBoxes(cards)) {
					expect(left).toBeCloseTo(-lag, 2);
					expect(right).toBeCloseTo(1 - lag, 2);
				}
				// The cursor is on the last point, at the end of the line.
				await cards.pointAt(0.99);
				const [stage, cursor] = [await box(cards.stage), await box(cards.cursor)];
				expect((cursor.x - stage.x) / stage.width).toBeCloseTo(1 - lag, 2);
				await expect(cards.tooltip).toHaveText(String(values[count - 1]).repeat(key === 'compare' ? 2 : 1));
			}
		}
	});

	test('a metric redraws the line, and a chart follows its container without a script', async ({ page }) => {
		const cards = await openPage(page, 'anomaly');
		const [spend] = await drawnLines(cards);
		await cards.button('Usage').click();
		const [usage] = await drawnLines(cards);
		expect(usage).not.toBe(spend);

		const wide = await lineBoxes(cards);
		await cards.element.evaluate((element) => element.style.setProperty('width', '200px'));
		const [narrow] = await lineBoxes(cards);
		expect(narrow.left).toBeCloseTo(wide[0].left, 3);
		expect(narrow.right).toBeCloseTo(wide[0].right, 3);

		const stroke = (): Promise<string> => drawing(cards).locator('path').evaluate((path) => getComputedStyle(path).stroke);
		const seen: string[] = [];
		for (const theme of themes) {
			// Set on a plain container around the element, not on the page.
			await cards.element.evaluate((element, theme) => element.parentElement?.setAttribute('data-theme', theme), theme);
			const [color] = await computeIn(page, [{ property: 'color', value: themeValue('--theme-bui-status-danger', theme) }]);
			seen.push(await stroke());
			expect(seen.at(-1)).toBe(color);
		}
		expect(new Set(seen).size).toBe(2);
	});

	test('a touch shows the cursor, follows the finger and lets go', async ({ page }) => {
		const cards = await openPage(page);
		const { x, y, width } = await box(cards.stage);
		const touch = (type: string, share: number): Promise<void> => drawing(cards)
			.dispatchEvent(type, { bubbles: true, composed: true, pointerType: 'touch', clientX: x + width * share, clientY: y + 50 });
		await touch('pointerdown', 0.01);
		await expect(cards.tooltip).toHaveText(`${insight04.mint[0]}${insight04.pistachio[0]}`);
		await touch('pointermove', 0.99);
		await expect(cards.tooltip).toHaveText(`${insight04.mint[7]}${insight04.pistachio[7]}`);
		await touch('pointerup', 0.99);
		await expect(cards.tooltip).toBeHidden();
	});

	test('setPages() during a hover hides the cursor until the pointer moves', async ({ page }) => {
		const cards = await openPage(page, 'anomaly');
		await cards.pointAt(0.5);
		await expect(cards.scope.getByText(insight02.spend.caption)).toBeHidden();
		await cards.setPages(demo);
		await expect(cards.tooltip).toBeHidden();
		await expect(cards.cursor).toBeHidden();
		await expect(cards.scope.getByText(insight02.spend.caption)).toBeVisible();
		await cards.pointAt(0.52);
		await expect(cards.tooltip).toHaveText('$331');
	});

	test('setPages() keeps the page, the metric, the segment, focus and every node whose key stays', async ({ page }) => {
		const cards = await openPage(page, 'anomaly');
		await cards.button('Usage').click();
		await cards.button('Usage').focus();
		await mark(cards.button('Usage'), 'metric');
		await mark(chart(cards, 'Usage'), 'chart');
		const metrics = [...anomalyCard.metrics].reverse();
		await cards.setPages([allocationPage, { ...anomalyPage, card: { ...anomalyCard, title: 'New title', metrics } }, comparePage]);
		await expect(cards.scope.getByText('New title')).toBeVisible();
		await expect(cards.button('Usage')).toHaveAttribute('aria-pressed', 'true');
		await expect(cards.button('Usage')).toHaveAttribute('data-test-mark', 'metric');
		await expect(cards.button('Usage')).toBeFocused();
		await expect(chart(cards, 'Usage')).toHaveAttribute('data-test-mark', 'chart');

		// The metric goes: the first shows, and focus moves to the next button.
		await cards.setPages([{ ...anomalyPage, card: { ...anomalyCard, metrics: [anomalyCard.metrics[0]] } }, allocationPage]);
		await expect(cards.button('Spend')).toHaveAttribute('aria-pressed', 'true');
		await expect(cards.next).toBeFocused();
		await cards.setPages(demo);
		await expect(cards.next).toBeFocused();
		await expect(cards.prose).toHaveText(anomaly.prose);

		await setPage(cards, 'allocation');
		await cards.button(insight03[2].key).click();
		await cards.button(insight03[2].part).focus();
		await mark(cards.button(insight03[2].part), 'segment');
		const segments = [...allocationCard.segments].reverse();
		await cards.setPages([{ ...allocationPage, card: { ...allocationCard, segments } }]);
		await expect(cards.button(insight03[2].part)).toBeFocused();
		await expect(cards.button(insight03[2].part)).toHaveAttribute('data-test-mark', 'segment');
		await cards.expectSelected(insight03[2]);
		await expect(cards.bar.getByRole('button').first()).toHaveAccessibleName(insight03[2].part);

		// The selected segment goes: the first shows.
		await cards.setPages([{ ...allocationPage, card: { ...allocationCard, segments: allocationCard.segments.slice(0, 2) } }]);
		await cards.expectSelected(insight03[0]);
		await expect(cards.next).toBeFocused();
		await cards.expectEvents([]);
	});

	test('setPages() without a list of the page shown shows the first, and focus in it moves to the next button', async ({ page }) => {
		const cards = await openPage(page, 'allocation');
		await cards.button(allocation.followUp).focus();
		await cards.setPages(demo.slice(0, 2));
		await expect(cards.prose).toHaveText(compare.prose);
		await expect(cards.next).toBeFocused();
		await expect(cards.element).not.toHaveAttribute('page');

		// The first page shown without `page` stays, wherever it moves.
		await cards.setPages([anomalyPage, comparePage]);
		await expect(cards.prose).toHaveText(compare.prose);
		await expect(cards.element).toHaveAttribute('page', 'compare');

		// Its follow-up goes, and later its card is of another kind.
		await cards.button(compare.followUp).focus();
		await cards.setPages([{ key: 'compare', prose: ['Now an anomaly.'], card: anomalyCard }]);
		await expect(cards.next).toBeFocused();
		await expect(chart(cards, 'Spend')).toBeVisible();
	});

	test('a metric or a segment that goes while the element is detached is not chosen when it comes back', async ({ page }) => {
		const cards = await openPage(page, 'anomaly');
		const replaceDetached = (page: InsightPage): Promise<void> => cards.element.evaluate((element: BuiInsightCards, [without, all]) => {
			const parent = element.parentElement;
			element.remove();
			element.setPages(without);
			element.setPages(all);
			parent?.append(element);
		}, [[page], demo] as const);
		await cards.button('Usage').click();
		await replaceDetached({ ...anomalyPage, card: { ...anomalyCard, metrics: anomalyCard.metrics.slice(0, 1) } });
		await expect(cards.button('Spend')).toHaveAttribute('aria-pressed', 'true');
		await expect(chart(cards, 'Spend')).toBeVisible();

		await setPage(cards, 'allocation');
		await cards.button(insight03[2].part).click();
		await replaceDetached({ ...allocationPage, card: { ...allocationCard, segments: allocationCard.segments.slice(0, 2) } });
		await cards.expectSelected(insight03[0]);
	});

	test('a tooltip with many labels stays on the stage at both edges', async ({ page }) => {
		const cards = await openPage(page);
		await cards.setPages(tones);
		const stage = await box(cards.stage);
		for (const share of [0.01, 0.5, 0.99]) {
			await cards.pointAt(share);
			await expect(cards.tooltip).toBeVisible();
			const tooltip = await box(cards.tooltip);
			expect(tooltip.x).toBeGreaterThanOrEqual(stage.x - 0.1);
			expect(tooltip.x + tooltip.width).toBeLessThanOrEqual(stage.x + stage.width + 0.1);
			expect(tooltip.y + tooltip.height).toBeLessThanOrEqual(stage.y + stage.height);
		}
	});

	test('every metric of a long toggle can be pressed in a narrow host', async ({ page }) => {
		const cards = await openPage(page);
		const names = ['Revenue', 'Expenses', 'Profit', 'Orders', 'Customers', 'Refunds'];
		const metrics = names.map((label) => ({ ...anomalyCard.metrics[0], key: label, label }));
		await cards.setPages([{ ...anomalyPage, card: { ...anomalyCard, metrics } }]);
		for (const width of ['344px', '200px']) {
			await cards.element.evaluate((element, width) => element.style.setProperty('width', width), width);
			const stage = await box(cards.stage);
			for (const name of names) {
				const { x, width } = await box(cards.button(name));
				expect(x).toBeGreaterThanOrEqual(stage.x);
				expect(x + width).toBeLessThanOrEqual(stage.x + stage.width);
				await cards.button(name).click();
				await expect(cards.button(name)).toHaveAttribute('aria-pressed', 'true');
			}
		}
	});

	test('with one page and with none, previous and next do nothing, say so and keep focus', async ({ page }) => {
		const cards = await openPage(page);
		await cards.next.focus();
		for (const [pages, count] of [[demo.slice(0, 1), '1'], [[], '0']] as const) {
			await cards.setPages(pages);
			await expect(cards.scope.getByText(count, { exact: true })).toBeVisible();
			for (const button of [cards.previous, cards.next]) {
				await expect(button).toHaveAttribute('aria-disabled', 'true');
				await button.press('Enter');
				await expect(button).toBeFocused();
			}
		}
		await expect(cards.scope.getByText('Insights', { exact: true })).toBeVisible();
		await expect(cards.scope.getByRole('button')).toHaveCount(2);
		await cards.setPages(demo);
		await expect(cards.next).not.toHaveAttribute('aria-disabled');
		await cards.expectEvents([]);
	});

	test('blank names, labels and optional fields', async ({ page }) => {
		const cards = await openPage(page);
		await cards.setPages(blank);
		await expect(cards.scope.getByRole('button')).toHaveText(['', '']);
		await expect(cards.scope.getByText('Untitled', { exact: true }).first()).toBeVisible();
		expect(await table(cards)).toEqual([['Untitled', '1.5', '2']]);
		await cards.pointAt(0.01);
		await expect(cards.tooltip).toHaveText('1.5');

		await setPage(cards, 'anomaly');
		await expect(cards.button('Untitled')).toBeVisible();
		// Previous, next, the chart and the curve in it, and no arrow.
		await expect(cards.scope.locator('svg').filter({ visible: true })).toHaveCount(4);
		await setPage(cards, 'allocation');
		await expect(cards.button('Untitled: 100%')).toBeVisible();
		await expect(cards.button('Untitled 100%')).toBeVisible();
	});

	test('all text shows as text, and a run keeps its node while the kind at its place stays', async ({ page }) => {
		const cards = await openPage(page);
		await cards.setPages(tones);
		await expect(cards.prose).toHaveText('Six flavors, from @Accent to @Subtle, are +12 or -3. <b>This</b> is text.');
		await cards.setPages([{ ...comparePage, prose: ['One ', { kind: 'strong', text: 'two' }, { kind: 'strong', text: 'three' }] }]);
		const kept = await cards.prose.evaluateHandle((prose) => [...prose.childNodes]);
		await cards.setPages([{ ...comparePage, prose: ['1 ', { kind: 'strong', text: '2' }, { kind: 'negative', text: '3' }, '.'] }]);
		expect(await cards.prose.evaluate((prose, before) => [...prose.childNodes].map((node, index) => node === before[index]), kept)).toEqual([true, true, false, false]);
		await expect(cards.prose).toHaveText('1 23.');
	});

	test('labels replace the defaults, and one left out reverts', async ({ page }) => {
		const cards = await openPage(page, 'allocation');
		await cards.element.evaluate((element: BuiInsightCards) => element.setLabels({ title: 'News', next: 'On', previous: 'Back', segments: 'Shares', segment: '{percent} of {label} {other}', chart: 'Lines: {names}' }));
		await expect(cards.scope.getByText('News', { exact: true })).toBeVisible();
		await expect(cards.scope.getByRole('group', { name: 'Shares' })).toBeVisible();
		await expect(cards.button('72.5 of Vanilla {other}')).toBeVisible();
		await cards.button('On').click();
		await expect(cards.scope.getByRole('img', { name: 'Lines: Mint Chip, Pistachio' })).toBeVisible();
		await cards.element.evaluate((element: BuiInsightCards) => element.setLabels({ title: 'News' }));
		await expect(cards.next).toBeVisible();
		await expect(cards.previous).toBeVisible();
		await expect(chart(cards, 'Mint Chip, Pistachio')).toBeVisible();
	});

	test('the methods refuse input of the wrong shape and keep their state', async ({ page }) => {
		const cards = await openPage(page);
		const results = await cards.element.evaluate((element: BuiInsightCards) => {
			const points = [{ value: 1, label: '1' }, { value: 2, label: '2' }];
			const series = { key: 'a', name: 'A', points, sub: '', sentiment: 'positive', tone: 'red' };
			const compare = { kind: 'compare', caption: '', series: [series] };
			const metric = { key: 'a', label: 'A', caption: '', points };
			const anomaly = { kind: 'anomaly', title: '', tone: 'red', metrics: [metric], summary: { text: '' } };
			const segment = { key: 'a', short: 'A', label: 'A', percent: 1, amount: '', tone: 'red' };
			const allocation = { kind: 'allocation', title: '', segments: [segment], note: '' };
			const page = { key: 'a', prose: [], card: compare };
			const withCard = (card: unknown): unknown[] => [{ ...page, card }];
			const withSeries = (...changes: object[]): unknown[] => withCard({ ...compare, series: changes.map((change) => ({ ...series, ...change })) });
			const withMetric = (change: object): unknown[] => withCard({ ...anomaly, metrics: [{ ...metric, ...change }] });
			const withSegment = (change: object): unknown[] => withCard({ ...allocation, segments: [{ ...segment, ...change }] });
			const lists: unknown[] = [
				null, 'a', { 0: page, length: 1 }, [null], new Array(1),
				[{ ...page, key: '' }], [{ ...page, key: 1 }], [page, page],
				[{ ...page, prose: 'Text' }], [{ ...page, followUp: null }],
				...[null, 1, {}, { kind: 'link', text: 'a' }, { kind: 'strong' }, { kind: 'entity', text: 'a' }, { kind: 'entity', text: 'a', tone: 'pink' }].map((run) => [{ ...page, prose: [run] }]),
				...[null, 'compare', {}, { ...compare, kind: 'pie' }, { ...compare, series: [] }, { ...compare, badge: 1 }, { ...compare, caption: undefined }].map(withCard),
				withSeries({}, {}), withSeries({ key: '' }), withSeries({ name: 1 }), withSeries({ tone: 'pink' }), withSeries({ sentiment: 'neutral' }), withSeries({ sub: undefined }),
				withSeries({ points: [] }), withSeries({ points: points.slice(1) }), withSeries({}, { key: 'b', points: [...points, points[0]] }),
				...[NaN, Infinity, '1', undefined].map((value) => withSeries({ points: [points[0], { value, label: '' }] })),
				withSeries({ points: [points[0], { value: 1 }] }),
				...[{ ...anomaly, metrics: [] }, { ...anomaly, metrics: [metric, metric] }, { ...anomaly, arrow: 'left' }, { ...anomaly, arrow: null }, { ...anomaly, tone: undefined }, { ...anomaly, summary: undefined }, { ...anomaly, summary: {} }, { ...anomaly, summary: { text: '', sentiment: 'bad' } }].map(withCard),
				withMetric({ points: points.slice(1) }), withMetric({ caption: undefined }),
				...[{ ...allocation, segments: [] }, { ...allocation, segments: [segment, segment] }, { ...allocation, mark: 'V' }, { ...allocation, mark: { text: 'V', tone: 'pink' } }, { ...allocation, note: undefined }].map(withCard),
				...[-1, NaN, Infinity, '5'].map((percent) => withSegment({ percent })), withSegment({ short: undefined }), withSegment({ tone: 'pink' }),
			];
			const labels: unknown[] = [null, 'Next', [], { heading: 'a' }, { next: 1 }, { next: '' }, { title: ' ' }, { blankName: '\u200b' }];
			const attempt = (call: () => void): string => {
				try {
					call();
					return 'no error';
				} catch (error) {
					return error instanceof TypeError ? 'TypeError' : String(error);
				}
			};
			// The parts are right by themselves.
			const other = document.createElement('bui-insight-cards');
			const right = [compare, anomaly, allocation].map((card) => attempt(() => other.setPages(withCard(card) as never)));
			return {
				right,
				wrong: [
					...lists.map((value) => [JSON.stringify(value), attempt(() => element.setPages(value as never))]),
					...labels.map((value) => [JSON.stringify(value), attempt(() => element.setLabels(value as never))]),
				].filter(([, result]) => result !== 'TypeError'),
			};
		});
		expect(results).toEqual({ right: ['no error', 'no error', 'no error'], wrong: [] });
		await expect(cards.prose).toHaveText(compare.prose);
	});

	test('the element keeps copies, and works before it connects', async ({ page }) => {
		const cards = await openPage(page);
		await cards.element.evaluate((fixture: BuiInsightCards) => {
			const element = document.createElement('bui-insight-cards');
			const point = { value: 1, label: 'Kept' };
			const segment = { key: 'a', short: 'Kept', label: 'Kept', percent: 100, amount: 'Kept', tone: 'red' as const };
			const run = { kind: 'strong' as const, text: 'Kept' };
			const pages: InsightPage[] = [
				{ key: 'a', prose: [run], card: { kind: 'allocation', title: 'Kept', segments: [segment], note: '' } },
				{ key: 'b', prose: [run], card: { kind: 'anomaly', title: 'Kept', tone: 'red', metrics: [{ key: 'a', label: 'Kept', caption: '', points: [point, point] }], summary: { text: '' } } },
			];
			element.setPages(pages);
			element.page = 'b';
			run.text = 'Changed';
			point.label = 'Changed';
			segment.amount = 'Changed';
			pages.pop();
			fixture.replaceWith(element);
		});
		await expect(cards.prose).toHaveText('Kept');
		expect(await table(cards)).toEqual([['Kept', 'Kept', 'Kept']]);
		await cards.next.click();
		await expect(cards.scope.getByText('Changed')).toHaveCount(0);
	});

	test('the element fills its container up to 344px, and a legend that does not fit takes another row', async ({ page }) => {
		const cards = await openPage(page, 'allocation');
		expect((await box(cards.element)).width).toBe(344);
		await cards.element.evaluate((element) => element.parentElement?.style.setProperty('width', '240px'));
		expect((await box(cards.element)).width).toBe(240);
		const bar = await box(cards.bar);
		for (const { key } of insight03) {
			const { x, width } = await box(cards.button(key));
			expect(x + width).toBeLessThanOrEqual(bar.x + bar.width);
		}
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await InsightCardsDriver.open(page, 'catalog', { theme });
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), surface: themeValue('--theme-bui-surface-card', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', surface: 'var(--global-bui-color-gray-209)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', surface: 'var(--global-bui-color-green-958)' },
			};
			const controls: string[] = [];
			for (const [name, { text, surface }] of Object.entries(instances)) {
				const container = region(page, name);
				const title = container.getByText('Insights', { exact: true });
				const [color, background] = await computeIn(page, [{ property: 'color', value: text }, { property: 'background-color', value: surface }]);
				await expect(title, `${name}: text`).toHaveCSS('color', color);
				await expect(container.getByRole('button', { name: compare.followUp }), `${name}: surface`).toHaveCSS('background-color', background);
				// The styled host's own font does not reach inside.
				await expect(title).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(title).toHaveCSS('font-size', '13px');
				controls.push(await container.getByRole('button', { name: 'Surrounding control' }).evaluate((element) => {
					const style = getComputedStyle(element);
					return [style.backgroundColor, style.color, style.fontFamily, style.fontStyle].join(' | ');
				}));
			}
			expect(new Set(controls).size).toBe(1);
		});
	}
});

test('at rest there is no frame, no timer and no canvas; detaching leaves nothing, and reconnecting gives one event per press', async ({ page }) => {
	await trackPending(page);
	const cards = await openPage(page, 'anomaly');
	await cards.button('Usage').click();
	await cards.pointAt(0.5);
	await expect(cards.tooltip).toBeVisible();
	const results = await cards.element.evaluate((element: BuiInsightCards) => {
		// Only the fixture, so what is left is this one's.
		document.querySelectorAll('bui-insight-cards').forEach((other) => other !== element && other.remove());
		const parent = element.parentElement;
		const work = [window.pendingWork?.()];
		for (let round = 0; round < 2; round++) {
			element.remove();
			work.push(window.pendingWork?.());
			parent?.append(element);
		}
		return { work, canvases: element.shadowRoot?.querySelectorAll('canvas').length };
	});
	const nothing = { timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 };
	expect(results).toEqual({ work: [{ ...nothing, listeners: 8 }, nothing, nothing], canvases: 0 });
	expect(await pending(page)).toEqual({ ...nothing, listeners: 8 });
	// The metric is as it was, and the cursor is gone.
	await expect(cards.button('Usage')).toHaveAttribute('aria-pressed', 'true');
	await cards.next.click();
	await cards.button(allocation.followUp).click();
	await cards.expectEvents([
		['page-changed', { key: 'allocation', index: 2 }],
		['follow-up-selected', { key: 'allocation', text: allocation.followUp }],
	]);
});
