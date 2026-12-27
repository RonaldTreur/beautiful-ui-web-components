// What only the port has: the host contract (the attributes, the methods and
// the events), its focus rules, what can be reached while the drawer is
// closed, stable nodes, cleanup on detaching, theming (THEME-01) and an
// automated accessibility check. They run on the catalog page in Chromium,
// Firefox and WebKit.

import { type ElementHandle, type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiRecommendationCard } from '../../../packages/ui/src/components/recommendation-card/index.ts';
import { RecommendationCardDriver } from '../../drivers/recommendation-card.ts';
import { animationsDone } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { demo, sparse } from './dataset.ts';
import { type Shown, acceptedLabel, recommend01 } from './expected.ts';

const themes = ['light', 'dark'] as const;
const [high, review, none] = demo.options;
const shorts = { high: high.short, review: review.short, none: none.short };
const empty: Shown = { body: '', meter: ['unlit', 'unlit', 'unlit'], label: '', button: 'Accept', entries: [] };

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

/** Opens the catalog page, and the fixture's drawer. */
async function openWithDrawer(page: Page): Promise<RecommendationCardDriver> {
	const card = await RecommendationCardDriver.open(page, 'catalog');
	await openDrawer(card);
	return card;
}

async function openDrawer(card: RecommendationCardDriver): Promise<void> {
	await card.alternatives.click();
	await animationsDone(card.page);
}

/** Sets properties as a host does. */
async function set(card: RecommendationCardDriver, values: Partial<Pick<BuiRecommendationCard, 'heading' | 'selected' | 'accepted'>>): Promise<void> {
	await card.element.evaluate((element: BuiRecommendationCard, values) => {
		Object.assign(element, values);
	}, values);
}

async function expectAttributes(card: RecommendationCardDriver, { selected, accepted }: { selected: string | null; accepted: boolean }): Promise<void> {
	expect(await card.element.evaluate((element) => ({ selected: element.getAttribute('selected'), accepted: element.hasAttribute('accepted') }))).toEqual({ selected, accepted });
}

test.describe('bui-recommendation-card on the catalog page', () => {
	for (const theme of themes) {
		for (const dataset of ['demo', 'parts'] as const) {
			test(`an automated accessibility check passes in the ${theme} theme with ${dataset}, closed, open, under the pointer and accepted`, async ({ page }) => {
				const card = await RecommendationCardDriver.open(page, 'catalog', { theme, dataset });
				// The texts fade in first.
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
				// Every drawer that opens, on the overridden surfaces too.
				// By key: a click first waits until the button stands still, and each drawer that
				// opens moves the page. On CI that took half of the test's time (decision 0020).
				for (const button of await page.getByRole('main').getByRole('button', { name: /^Alternativ/ }).all()) {
					if (await button.isEnabled()) {
						await button.press('Enter');
						await expect(button).toHaveAttribute('aria-expanded', 'true');
					}
				}
				const entry = card.entry(dataset === 'demo' ? shorts.none : 'Wait');
				for (const target of [entry, card.alternatives, card.primary]) {
					await target.hover();
					await animationsDone(page);
					expect(await axeViolations(page)).toEqual([]);
				}
				await card.primary.click();
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
				await entry.click();
				await page.mouse.move(0, 0);
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
			});
		}
	}

	test('every control has an accessible name, the meter is hidden and the heading is plain text', async ({ page }) => {
		const card = await openWithDrawer(page);
		await expect(card.scope).toMatchAriaSnapshot(`
			- text: Want me to place this restock order?
			- paragraph: Reorder waffle cones from C Cone King with lead time 7 days
			- paragraph: Other options
			- button "Switch to Vanilla Madagascar Needs review"
			- button "Full restock across every SKU No signal"
			- text: High confidence
			- button "Alternatives" [expanded]
			- button "Accept"
		`);
		await expect(card.scope.getByRole('heading')).toHaveCount(0);
		for (const control of await page.getByRole('main').getByRole('button').all()) {
			await expect(control).toHaveAccessibleName(/\S/);
		}
	});

	test('a closed drawer takes no focus, and an open one comes before the buttons', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'catalog');
		await card.entry(shorts.review).evaluate((entry) => entry.focus());
		await expect(card.entry(shorts.review)).not.toBeFocused();
		await card.alternatives.focus();
		await page.keyboard.press('Shift+Tab');
		expect(await card.element.evaluate((element) => element.shadowRoot?.activeElement)).toBeNull();

		await card.alternatives.focus();
		await page.keyboard.press('Space');
		await page.keyboard.press('Shift+Tab');
		await expect(card.entry(shorts.none)).toBeFocused();
		await page.keyboard.press('Shift+Tab');
		await expect(card.entry(shorts.review)).toBeFocused();
		await page.keyboard.press('Tab');
		await page.keyboard.press('Tab');
		await expect(card.alternatives).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(card.primary).toBeFocused();
		await card.expectEvents([['open-changed', { open: true }]]);
		// The button names the drawer it opens.
		expect(await card.entry(shorts.review).evaluate((entry) => {
			const root = entry.getRootNode() as ShadowRoot;
			const controls = root.querySelector('[aria-expanded]')?.getAttribute('aria-controls') ?? '';
			return root.getElementById(controls)?.contains(entry);
		})).toBe(true);
	});

	for (const key of ['Enter', 'Space']) {
		test(`an alternative is picked with ${key}, focus moves to Alternatives, and the key held down does nothing more`, async ({ page }) => {
			const card = await openWithDrawer(page);
			await card.entry(shorts.review).focus();
			await page.keyboard.down(key);
			if (key === 'Enter') {
				// Enter acts as it goes down, so its repeats reach Alternatives.
				await expect(card.alternatives).toBeFocused();
			}
			await page.keyboard.down(key);
			await page.keyboard.down(key);
			await page.keyboard.up(key);
			await card.expectShown(recommend01.review);
			await expect(card.alternatives).toBeFocused();
			await expect(card.alternatives).toHaveAttribute('aria-expanded', 'true');
			await card.expectEvents([['open-changed', { open: true }], ['option-selected', { key: 'review', index: 1 }]]);
			// A press of its own closes the drawer.
			await page.keyboard.press(key);
			await expect(card.alternatives).toHaveAttribute('aria-expanded', 'false');
		});
	}

	test('an alternative is picked with the pointer, and focus moves to Alternatives', async ({ page }) => {
		const card = await openWithDrawer(page);
		await card.entry(shorts.review).click();
		await card.expectShown(recommend01.review);
		await expect(card.alternatives).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(card.primary).toBeFocused();
	});

	test('a drawer that closes with focus inside passes it to Alternatives', async ({ page }) => {
		const card = await openWithDrawer(page);
		await card.entry(shorts.review).focus();
		// As in Safari, where a click on a button does not focus it.
		await card.alternatives.evaluate((button: HTMLButtonElement) => button.click());
		await expect(card.alternatives).toBeFocused();
		await expect(card.alternatives).toHaveAttribute('aria-expanded', 'false');
	});

	test('option-accepted names the option that shows, once per acceptance, also after a pick and a new order', async ({ page }) => {
		const card = await openWithDrawer(page);
		await card.primary.click();
		await card.primary.click();
		await expectAttributes(card, { selected: null, accepted: true });
		await card.entry(shorts.none).click();
		await expectAttributes(card, { selected: 'none', accepted: false });
		await card.expectShown(recommend01.none);
		await card.setOptions([none, review, high]);
		await card.primary.click();
		await card.expectEvents([
			['open-changed', { open: true }],
			['option-accepted', { key: 'high', index: 0 }],
			['option-selected', { key: 'none', index: 2 }],
			['option-accepted', { key: 'none', index: 0 }],
		]);
	});

	test('each event fires after the card shows the change, and its detail is a snapshot', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'catalog');
		const controls = {
			alternatives: await card.alternatives.elementHandle() as ElementHandle<HTMLButtonElement>,
			primary: await card.primary.elementHandle() as ElementHandle<HTMLButtonElement>,
			entry: await card.entry(shorts.review).elementHandle() as ElementHandle<HTMLButtonElement>,
		};
		const seen = await card.element.evaluate((element: BuiRecommendationCard, { alternatives, primary, entry }) => {
			const seen: unknown[] = [];
			for (const type of ['open-changed', 'option-accepted', 'option-selected'] as const) {
				document.addEventListener(type, (event) => {
					const { bubbles, composed, cancelable, detail } = event as CustomEvent<object>;
					seen.push([type, { ...detail }, { bubbles, composed, cancelable }, element.selected, element.accepted, alternatives.ariaExpanded, primary.textContent]);
					Object.assign(detail, { key: 'changed', index: 9, open: 'changed' });
				});
			}
			alternatives.click();
			primary.click();
			entry.click();
			alternatives.click();
			return seen;
		}, controls);
		const flags = { bubbles: true, composed: true, cancelable: false };
		expect(seen).toEqual([
			['open-changed', { open: true }, flags, '', false, 'true', 'Accept'],
			['option-accepted', { key: 'high', index: 0 }, flags, '', true, 'true', acceptedLabel],
			['option-selected', { key: 'review', index: 1 }, flags, 'review', false, 'true', 'Configure'],
			['open-changed', { open: false }, flags, 'review', false, 'false', 'Configure'],
		]);
		await card.expectShown(recommend01.review);
	});

	test('a host that sets and removes selected and accepted sees the card follow, with no event', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'catalog');
		await set(card, { selected: 'review', accepted: true });
		await card.expectShown({ ...recommend01.review, button: acceptedLabel });
		await set(card, { accepted: false });
		await card.expectShown(recommend01.review);
		await set(card, { selected: 'none' });
		await card.expectShown(recommend01.none);
		await set(card, { selected: 'unknown' });
		await card.expectShown(recommend01.high);
		await card.element.evaluate((element) => element.setAttribute('selected', 'review'));
		await card.expectShown(recommend01.review);
		await card.element.evaluate((element) => element.removeAttribute('selected'));
		await card.expectShown(recommend01.high);
		await card.expectEvents([]);
	});

	test('a list that keeps the option shown keeps it, accepted and all, wherever it moves', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'catalog');
		await card.primary.click();
		await card.setOptions([review, high, none]);
		await card.expectShown({ ...recommend01.high, button: acceptedLabel });
		await expectAttributes(card, { selected: 'high', accepted: true });

		// It goes: the first shows, and nothing says it was accepted.
		await card.setOptions([review, none]);
		await card.expectShown({ ...recommend01.review, entries: [recommend01.high.entries[1]] });
		await expectAttributes(card, { selected: null, accepted: false });
		await card.expectEvents([['option-accepted', { key: 'high', index: 0 }]]);
	});

	test('an option that arrives under the key in selected does not take over an acceptance', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'catalog');
		const acceptFirst = async (): Promise<void> => {
			await card.setOptions([high, review]);
			await set(card, { selected: 'none', accepted: false });
			await card.primary.click();
		};
		// The option shown stays, and so does its acceptance.
		await acceptFirst();
		await card.setOptions([high, review, none]);
		await card.expectShown({ ...recommend01.high, button: acceptedLabel });
		await expectAttributes(card, { selected: 'high', accepted: true });

		// It goes: the first shows, and nothing is accepted.
		await acceptFirst();
		await card.setOptions([review, none]);
		await card.expectShown({ ...recommend01.review, entries: [recommend01.high.entries[1]] });
		await expectAttributes(card, { selected: null, accepted: false });
	});

	test('attributes set before the options arrive apply to them', async ({ page }) => {
		await RecommendationCardDriver.open(page, 'catalog');
		const example = region(page, 'Accepted earlier');
		await expect(example.getByRole('paragraph').filter({ hasText: recommend01.review.body })).toBeVisible();
		await expect(example.getByRole('button', { name: acceptedLabel, exact: true })).toBeVisible();
	});

	test('setOptions() with focus on an entry: the entry stays and moves, then goes, then the option shown goes', async ({ page }) => {
		const card = await openWithDrawer(page);
		const entry = card.entry(shorts.none);
		await entry.focus();
		await mark(entry, 'kept');
		await card.setOptions([none, { ...high, body: 'Changed.' }, review]);
		await expect(entry).toBeFocused();
		await expect(entry).toHaveAttribute('data-test-mark', 'kept');

		// The entry with focus goes.
		await card.setOptions([high, review]);
		await expect(card.alternatives).toBeFocused();
		await expect(card.alternatives).toHaveAttribute('aria-expanded', 'true');

		// The option shown goes, and the entry with focus becomes the one shown.
		await card.entry(shorts.review).focus();
		await card.setOptions([review, none]);
		await expect(card.alternatives).toBeFocused();
		await card.expectShown({ ...recommend01.review, entries: [recommend01.high.entries[1]] });

		// The option shown goes, and the entry with focus stays.
		await card.entry(shorts.none).focus();
		await card.setOptions([high, none]);
		await expect(card.entry(shorts.none)).toBeFocused();
		await card.expectShown({ ...recommend01.high, entries: [recommend01.high.entries[1]] });
		await card.expectEvents([['open-changed', { open: true }]]);
	});

	test('with one option Alternatives is disabled and the drawer closed, and with none the primary button too', async ({ page }) => {
		const card = await openWithDrawer(page);
		await card.entry(shorts.review).focus();
		await card.setOptions([high]);
		await expect(card.alternatives).toBeDisabled();
		await expect(card.alternatives).toHaveAttribute('aria-expanded', 'false');
		await expect(card.primary).toBeEnabled();
		await card.expectShown({ ...recommend01.high, entries: [] });
		// Focus stays in the card: from there Tab reaches the button that is left.
		await page.keyboard.press('Tab');
		await expect(card.primary).toBeFocused();

		await card.setOptions([]);
		await expect(card.alternatives).toBeDisabled();
		await expect(card.primary).toBeDisabled();
		await card.expectShown(empty);
		expect(await card.element.evaluate((element) => element.shadowRoot?.activeElement !== null)).toBe(true);

		// Two options again: the drawer is still closed.
		await card.setOptions([high, review]);
		await expect(card.alternatives).toBeEnabled();
		await expect(card.alternatives).toHaveAttribute('aria-expanded', 'false');
		await card.expectShown({ ...recommend01.high, entries: [recommend01.high.entries[0]] });
		await card.expectEvents([['open-changed', { open: true }]]);
	});

	test('a blank short, a missing or blank cta and a character outside the basic plane', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'catalog');
		await card.setOptions(sparse.options);
		const plain = { short: 'Order as usual', label: 'Some signal', meter: ['neutral', 'unlit', 'unlit'] } as const;
		const blank = { short: 'Untitled option', label: '', meter: ['unlit', 'unlit', 'unlit'] } as const;
		const astral = { short: 'Ask Cone King', label: 'High confidence', meter: ['accent', 'accent', 'accent'] } as const;
		await card.expectShown({ body: 'Order as usual.', meter: [...plain.meter], label: plain.label, button: 'Accept', entries: [{ ...blank, meter: [...blank.meter] }, { ...astral, meter: [...astral.meter] }] });
		await set(card, { selected: 'blank' });
		await expect(card.primary).toHaveText('Accept');
		await expect(card.body).toHaveText('');
		await set(card, { selected: 'astral' });
		await expect(card.body).toHaveText('🍦🍦 Cone King');
	});

	test('labels replace the defaults, and one left out reverts', async ({ page }) => {
		const card = await openWithDrawer(page);
		await card.setOptions(sparse.options);
		await card.element.evaluate((element: BuiRecommendationCard) =>
			element.setLabels({ alternatives: 'More', otherOptions: 'The rest', accepted: 'Done', accept: 'Yes', blankOptionLabel: 'No name' }));
		await expect(card.scope.getByRole('button')).toHaveText(['No name', 'Ask Cone KingHigh confidence', 'More', 'Yes']);
		await expect(card.scope.getByText('The rest', { exact: true })).toBeVisible();
		await set(card, { accepted: true });
		await expect(card.scope.getByRole('button', { name: 'Done', exact: true })).toBeVisible();
		await card.element.evaluate((element: BuiRecommendationCard) => element.setLabels({ accept: 'Yes' }));
		await expect(card.scope.getByRole('button')).toHaveText(['Untitled option', 'Ask Cone KingHigh confidence', 'Alternatives', acceptedLabel]);
	});

	test('without a heading its line is not shown', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'catalog');
		const { height = 0 } = await card.element.boundingBox() ?? {};
		await card.element.evaluate((element) => element.removeAttribute('heading'));
		await expect(card.scope.getByText(demo.heading)).toHaveCount(0);
		// The line was 21px high: 14px at 1.5.
		expect((await card.element.boundingBox())?.height).toBeCloseTo(height - 21, 1);
	});

	test('the methods refuse input of the wrong shape and keep their state', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'catalog');
		const results = await card.element.evaluate((element: BuiRecommendationCard) => {
			const option = { key: 'a', body: 'Text.', short: 'A', signal: 1, label: 'Some' };
			const lists: unknown[] = [
				null,
				{ 0: option, length: 1 },
				[null],
				['a'],
				// A hole.
				new Array(1),
				[{ ...option, key: '' }],
				[{ ...option, key: 1 }],
				[option, option],
				...[-1, 4, 1.5, NaN, '1', undefined].map((signal) => [{ ...option, signal }]),
				...['green', null, 1].map((tone) => [{ ...option, tone }]),
				...['success', null].map((ctaVariant) => [{ ...option, ctaVariant }]),
				[{ ...option, short: undefined }],
				[{ ...option, label: 1 }],
				[{ ...option, cta: null }],
				...[undefined, 1, { type: 'strong', text: 'a' }].map((body) => [{ ...option, body }]),
				...[
					null, 1, {}, { type: 'link', text: 'a' }, { type: 'entity' }, { type: 'entity', name: 'a', monogram: 1 },
					{ type: 'value' }, { type: 'value', text: 'a', tone: 'green' }, { type: 'strong', text: 1 },
				].map((part) => [{ ...option, body: ['Text ', part] }]),
			];
			const labels: unknown[] = [null, 'Accept', [], { title: 'a' }, { accept: 1 }, { accept: undefined }, { accept: '' }, { accepted: ' ' }, { alternatives: '\u200b' }];
			const attempt = (call: () => void): string => {
				try {
					call();
					return 'no error';
				} catch (error) {
					return error instanceof TypeError ? 'TypeError' : String(error);
				}
			};
			return [
				...lists.map((value) => [JSON.stringify(value), attempt(() => element.setOptions(value as never))]),
				...labels.map((value) => [JSON.stringify(value), attempt(() => element.setLabels(value as never))]),
			];
		});
		expect(results.filter(([, result]) => result !== 'TypeError')).toEqual([]);
		await card.expectShown(recommend01.high);
	});

	test('the element keeps copies, and works before it connects', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'catalog');
		await card.element.evaluate((fixture: BuiRecommendationCard) => {
			const element = document.createElement('bui-recommendation-card');
			const part = { type: 'strong' as const, text: 'Kept' };
			const option = { key: 'a', body: [part], short: 'A', signal: 1, label: 'Kept', cta: 'Kept' };
			const options = [option];
			const labels = { accepted: 'Kept' };
			element.setOptions(options);
			element.setLabels(labels);
			part.text = 'Changed';
			option.body.push(part);
			Object.assign(option, { label: 'Changed', cta: 'Changed' });
			options.push({ ...option, key: 'b' });
			labels.accepted = 'Changed';
			fixture.replaceWith(element);
		});
		await card.expectShown({ body: 'Kept', meter: ['neutral', 'unlit', 'unlit'], label: 'Kept', button: 'Kept', entries: [] });
		await set(card, { accepted: true });
		await expect(card.primary).toHaveText('Kept');
	});

	test('a body part keeps its node while the type at its place stays', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'catalog');
		const kept = await card.element.evaluate((element: BuiRecommendationCard) => {
			const option = { key: 'a', short: 'A', signal: 1, label: 'Some' };
			const nodes = (): Node[] => [...element.shadowRoot?.querySelector('p')?.childNodes ?? []];
			element.setOptions([{ ...option, body: ['One ', { type: 'value', text: 'two' }, { type: 'strong', text: 'three' }] }]);
			const before = nodes();
			element.setOptions([{ ...option, body: ['1 ', { type: 'value', text: '2', tone: 'danger' }, { type: 'entity', name: '3' }, '.'] }]);
			const after = nodes();
			element.setOptions([{ ...option, body: '1' }]);
			return [after.map((node, index) => node === before[index]), nodes().map((node) => node === before[0])];
		});
		expect(kept).toEqual([[true, true, false, false], [true]]);
	});

	test('a card filled while hidden gives its button the text\'s width once it shows', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'catalog');
		await card.element.evaluate((element: BuiRecommendationCard) => {
			element.style.display = 'none';
			element.selected = 'none';
			element.style.display = '';
		});
		await animationsDone(page);
		const { box, text } = await card.primaryWidths();
		expect(text).toBeGreaterThan(50);
		expect(Math.abs(box - text)).toBeLessThanOrEqual(1);
	});

	test('the element fills its container up to 380px', async ({ page }) => {
		const card = await RecommendationCardDriver.open(page, 'catalog');
		expect((await card.element.boundingBox())?.width).toBe(380);
		const narrow = await RecommendationCardDriver.open(page, 'catalog', { frame: 'constrained' });
		expect((await narrow.element.boundingBox())?.width).toBe(240);
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await RecommendationCardDriver.open(page, 'catalog', { theme });
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), surface: themeValue('--theme-bui-surface-card', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', surface: 'var(--global-bui-color-gray-209)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', surface: 'var(--global-bui-color-green-958)' },
			};
			const controls: string[] = [];
			for (const [name, { text, surface }] of Object.entries(instances)) {
				const container = region(page, name);
				const title = container.getByText(demo.heading, { exact: true });
				const [color, background] = await computeIn(page, [{ property: 'color', value: text }, { property: 'background-color', value: surface }]);
				await expect(title, `${name}: text`).toHaveCSS('color', color);
				await expect(container.getByRole('button', { name: 'Alternatives', exact: true }), `${name}: surface`).toHaveCSS('background-color', background);
				// The styled host's own font does not reach inside.
				await expect(title).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(title).toHaveCSS('font-size', '14px');
				controls.push(await container.getByRole('button', { name: 'Surrounding control' }).evaluate((element) => {
					const style = getComputedStyle(element);
					return [style.backgroundColor, style.color, style.fontFamily, style.fontStyle].join(' | ');
				}));
			}
			expect(new Set(controls).size).toBe(1);
		});
	}
});

test('detaching leaves no timer, frame, observer or listener, and reconnecting gives one event per press', async ({ page }) => {
	await trackPending(page);
	const card = await openWithDrawer(page);
	const results = await card.element.evaluate((element: BuiRecommendationCard) => {
		// Only the fixture, so what is left is this one's.
		document.querySelectorAll('bui-recommendation-card').forEach((other) => other !== element && other.remove());
		const parent = element.parentElement;
		const work = [];
		for (let round = 0; round < 2; round++) {
			element.remove();
			work.push(window.pendingWork?.());
			// What the host changes meanwhile shows once the element is back.
			element.selected = 'review';
			parent?.append(element);
		}
		return work;
	});
	const nothing = { timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 };
	expect(results).toEqual([nothing, nothing]);
	expect(await pending(page)).toEqual({ ...nothing, listeners: 4 });
	// The drawer is as it was.
	await expect(card.alternatives).toHaveAttribute('aria-expanded', 'true');
	await card.expectShown(recommend01.review);
	await animationsDone(page);
	const { box, text } = await card.primaryWidths();
	expect(box).toBeCloseTo(text + 1, 1);
	await card.primary.click();
	await card.entry(shorts.high).click();
	await card.alternatives.click();
	await card.expectEvents([
		['open-changed', { open: true }],
		['option-accepted', { key: 'review', index: 1 }],
		['option-selected', { key: 'high', index: 0 }],
		['open-changed', { open: false }],
	]);
});
