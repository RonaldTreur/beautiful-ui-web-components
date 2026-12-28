// What only the port has: the host contract (the attribute, the methods and
// the events), which controls can be reached, its focus rules, stable nodes,
// placement inside a transformed and scrolled host, cleanup on detaching,
// theming (THEME-01) and an automated accessibility check. They run on the
// catalog page in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiSelectionActions, SelectionActionsStatus } from '../../../packages/ui/src/components/selection-actions/index.ts';
import { SelectionActionsDriver } from '../../drivers/selection-actions.ts';
import { animationsDone, framesDrawn } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { appearDelay, reveal, revealTime } from './dataset.ts';
import { actionRequested, original, promptRequested, rewriteDiscarded, rewriteKept, rewritten, select01, select02, select03, select08, select11 } from './expected.ts';

const themes = ['light', 'dark'] as const;
const statuses = ['idle', 'thinking', 'streaming', 'result'] as const;
const before = 'Pistachio holds the top slot all weekend. ';

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

async function setStatus(selection: SelectionActionsDriver, status: string | null): Promise<void> {
	await selection.element.evaluate((element, status) => {
		if (status === null) {
			element.removeAttribute('status');
		} else {
			element.setAttribute('status', status);
		}
	}, status);
}

async function setRewrite(selection: SelectionActionsDriver, text: string): Promise<void> {
	await selection.element.evaluate((element: BuiSelectionActions, text) => element.setRewrite(text), text);
}

async function highlighted(selection: SelectionActionsDriver): Promise<string> {
	return (await selection.shown()).highlighted;
}

/** Takes the page's other instances away, so what is pending is the fixture's. */
async function onlyFixture(page: Page): Promise<void> {
	await page.evaluate(() => {
		for (const other of document.querySelectorAll('bui-selection-actions:not([data-example="fixture"])')) {
			other.remove();
		}
	});
}

type Setter = 'setPassage' | 'setActions' | 'setRewrite' | 'setLabels';

/** The name of the error a setter throws for `argument`, or null. */
async function thrown(element: Locator, setter: Setter, argument: unknown): Promise<string | null> {
	return element.evaluate((host: BuiSelectionActions, { setter, argument }) => {
		try {
			(host[setter] as (value: unknown) => void)(argument);
			return null;
		} catch (error) {
			return error instanceof Error ? error.name : String(error);
		}
	}, { setter, argument });
}

test.describe('bui-selection-actions: accessibility', () => {
	for (const theme of themes) {
		test(`an automated check passes in the ${theme} theme, at rest, expanded, with a draft and with a result`, async ({ page }) => {
			// The page's clock is real here: axe waits on timers of its own.
			const selection = await SelectionActionsDriver.open(page, 'catalog', { theme });
			await selection.expectShown(select01.start);
			const check = async (): Promise<void> => {
				await animationsDone(page);
				expect(await axeViolations(page)).toEqual([]);
			};
			// The page's other instances show the busy bar and the result.
			await expect(region(page, 'Result').getByRole('button', { name: 'Keep' })).toBeVisible();
			await check();
			await selection.press('Show more actions');
			await check();
			await selection.press('Show fewer actions');
			await selection.type('Make it warmer');
			await check();
		});
	}
});

test.describe('bui-selection-actions: contract', () => {
	test('status follows the attribute in every order, and an unknown value is idle', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'catalog');
		const bars: Record<SelectionActionsStatus, readonly string[]> = {
			idle: select01.start.bar,
			thinking: ['Editing…'],
			streaming: ['Editing…'],
			result: select03.result.bar,
		};
		const texts: Record<SelectionActionsStatus, string> = { idle: original, thinking: original, streaming: rewritten, result: rewritten };
		for (const from of statuses) {
			for (const to of statuses) {
				await setStatus(selection, from);
				await setStatus(selection, to);
				// Only a state that shows the rewrite is given one.
				if (to === 'streaming' || to === 'result') {
					await setRewrite(selection, rewritten);
				}
				await selection.advance(revealTime(rewritten));
				await selection.settle();
				await selection.expectShown({ passage: before + texts[to], highlighted: texts[to], bar: bars[to] });
			}
		}
		await setStatus(selection, 'finished');
		await selection.settle();
		await selection.expectShown(select01.start);
		await setStatus(selection, 'result');
		await setStatus(selection, null);
		await selection.settle();
		await selection.expectShown(select01.start);
		await selection.expectEvents([]);
	});

	test('idle and thinking empty the rewrite and leave nothing of a reveal running', async ({ page }) => {
		// The page's clock is real here: Playwright's would take the place of what counts the timers.
		await trackPending(page);
		const selection = await SelectionActionsDriver.open(page, 'catalog');
		await onlyFixture(page);
		await selection.expectShown(select01.start);
		// Long enough that no machine reveals all of it during the test.
		const text = rewritten.repeat(500);
		for (const status of ['idle', 'thinking'] as const) {
			await setStatus(selection, 'streaming');
			await setRewrite(selection, text);
			await expect.poll(async () => (await highlighted(selection)).length).toBeGreaterThan(20);
			expect((await pending(page)).intervals).toBe(1);
			await setStatus(selection, status);
			expect((await pending(page)).intervals).toBe(0);
			await framesDrawn(page);
			expect(await pending(page)).toMatchObject({ timeouts: 0, intervals: 0 });
			// The bar's new size can be reported after those frames, and asks for one more to place the bar.
			await expect.poll(async () => (await pending(page)).frames).toBe(0);
			expect(await highlighted(selection)).toBe(original);
			// The next rewrite starts from nothing.
			await setStatus(selection, 'streaming');
			expect(await highlighted(selection)).toBe('');
		}
	});

	test('setRewrite() continues a text that grows, starts over for another, and result waits for the last character', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'catalog');
		await setStatus(selection, 'streaming');
		await setRewrite(selection, 'Churn');
		await selection.advance(revealTime('Churn'));
		expect(await highlighted(selection)).toBe('Churn');
		await setRewrite(selection, 'Churn pistachio');
		expect(await highlighted(selection)).toBe('Churn');
		await selection.advance(2 * reveal.tick);
		expect(await highlighted(selection)).toBe('Churn pis');

		await setRewrite(selection, 'Freeze it first.');
		expect(await highlighted(selection)).toBe('');
		await selection.advance(2 * reveal.tick);
		expect(await highlighted(selection)).toBe('Free');
		await setStatus(selection, 'result');
		await selection.settle();
		expect((await selection.shown()).bar).toEqual(['Editing…']);
		await selection.advance(revealTime('Freeze it first.'));
		await selection.settle();
		expect(await selection.shown()).toEqual({ passage: `${before}Freeze it first.`, highlighted: 'Freeze it first.', bar: select03.result.bar });

		// More text after the result: the bar is busy until it shows too.
		await setRewrite(selection, 'Freeze it first. Then churn.');
		await selection.settle();
		expect((await selection.shown()).bar).toEqual(['Editing…']);
		await selection.advance(revealTime('Freeze it first. Then churn.'));
		await selection.settle();
		expect((await selection.shown()).bar).toEqual(select03.result.bar);
	});

	test('every event is a snapshot that crosses shadow roots, dispatched after the bar has collapsed and the draft is empty', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'catalog');
		await page.evaluate(() => {
			const seen: unknown[] = [];
			(window as unknown as { seen: unknown[] }).seen = seen;
			for (const type of ['action-requested', 'rewrite-kept', 'rewrite-discarded'] as const) {
				// Before the page's own host answers.
				document.addEventListener(type, (event) => {
					const element = event.composedPath().find((target) => target instanceof HTMLElement && target.localName === 'bui-selection-actions') as HTMLElement;
					const detail: unknown = event instanceof CustomEvent ? event.detail : undefined;
					seen.push([
						event.type,
						structuredClone(detail),
						[event.bubbles, event.composed, event.cancelable],
						element.shadowRoot?.querySelector('input')?.value,
						element.shadowRoot?.querySelector('[aria-expanded]')?.getAttribute('aria-expanded'),
						element.getAttribute('status') ?? 'idle',
					]);
				}, { capture: true });
				document.addEventListener(type, (event) => {
					if (event instanceof CustomEvent && typeof event.detail === 'object' && event.detail !== null) {
						Object.assign(event.detail, { id: 'changed', prompt: 'changed', text: 'changed' });
					}
				});
			}
		});
		await selection.press('Show more actions');
		await selection.settle();
		await selection.press('Shorten');
		await selection.finish();
		await selection.press('Try again');
		await selection.finish();
		await selection.press('Keep');
		await selection.settle();
		await selection.type(' Make it warmer ');
		await selection.key('Enter');
		await selection.finish();
		await selection.press('Discard');
		const flags = [true, true, false];
		expect(await page.evaluate(() => (window as unknown as { seen: unknown[] }).seen)).toEqual([
			['action-requested', { id: 'shorten', prompt: null, retry: false }, flags, '', 'false', 'idle'],
			// A listener changed the first detail, and Try again still repeats what was requested.
			['action-requested', { id: 'shorten', prompt: null, retry: true }, flags, '', 'false', 'result'],
			['rewrite-kept', { text: rewritten }, flags, '', 'false', 'result'],
			['action-requested', { id: null, prompt: 'Make it warmer', retry: false }, flags, ' Make it warmer ', 'false', 'idle'],
			['rewrite-discarded', null, flags, '', 'false', 'result'],
		]);
	});

	test('the busy text goes by the id that was requested, not by what was typed', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'catalog');
		await selection.type('Improve');
		await selection.key('Enter');
		await selection.settle();
		expect((await selection.shown()).bar).toEqual(['Editing…']);
		await selection.expectEvents([promptRequested('Improve')]);
	});

	test('Try again without an earlier request says so', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'catalog');
		await setStatus(selection, 'result');
		await selection.settle();
		await selection.press('Try again');
		await selection.expectEvents([{ type: 'action-requested', detail: { id: null, prompt: null, retry: true } }]);
	});

	test('input of the wrong shape throws a TypeError and changes nothing', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'catalog');
		const action = { id: 'a', label: 'A' };
		const wrong: Array<[Setter, unknown[]]> = [
			['setPassage', [undefined, null, 'text', {}, { selected: 1 }, { selected: 'x', before: 1 }, { selected: 'x', after: null }]],
			['setActions', [
				undefined, null, [], {}, { primary: [action] }, { primary: action, more: [] }, { primary: [null], more: [] },
				{ primary: [{ id: '', label: 'A' }], more: [] }, { primary: [{ id: 1, label: 'A' }], more: [] },
				{ primary: [action, action], more: [] }, { primary: [action], more: [action] },
				{ primary: [{ id: 'a', label: ' ' }], more: [] }, { primary: [{ id: 'a' }], more: [] },
				{ primary: [], more: [{ ...action, busyLabel: '' }] }, { primary: [], more: [{ ...action, busyLabel: 3 }] },
			]],
			['setRewrite', [undefined, null, 1, ['x']]],
			['setLabels', [undefined, null, 'x', { keep: '' }, { keep: ' \n' }, { send: 1 }, { title: 'x' }]],
		];
		for (const [setter, values] of wrong) {
			for (const value of values) {
				expect(await thrown(selection.element, setter, value), `${setter}(${JSON.stringify(value)})`).toBe('TypeError');
			}
		}
		await selection.settle();
		await selection.expectShown(select01.start);
	});

	test('texts are shown as text, and the element keeps copies', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'catalog');
		await selection.element.evaluate((element: BuiSelectionActions) => {
			const passage = { before: '<b>One</b> ', selected: '<i>two</i>', after: ' & three' };
			const actions = { primary: [{ id: 'a b"c', label: '<u>Go</u>' }], more: [] };
			element.setPassage(passage);
			element.setActions(actions);
			passage.selected = 'changed';
			actions.primary[0].label = 'changed';
			element.setLabels({ keep: 'Yes' });
			element.setLabels({ discard: 'No' });
		});
		await selection.settle();
		await selection.expectShown({ passage: '<b>One</b> <i>two</i> & three', highlighted: '<i>two</i>', bar: ['Describe edits', '<u>Go</u>'] });
		await selection.press('<u>Go</u>');
		await selection.expectEvents([actionRequested('a b"c')]);
		// A label left out of the second call is the default again.
		await setStatus(selection, 'result');
		await selection.settle();
		expect((await selection.shown()).bar).toEqual(['Keep', 'No', 'Try again']);
	});

	test('methods work before the element connects, and every label is used', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'catalog');
		await selection.element.evaluate((old) => {
			const element = document.createElement('bui-selection-actions');
			element.setPassage({ selected: 'Two' });
			element.setActions({ primary: [{ id: 'a', label: 'Go' }], more: [{ id: 'b', label: 'Stop' }] });
			element.setLabels({ keep: 'K', discard: 'D', placeholder: 'P', retry: 'R', showMore: 'M', showFewer: 'F', send: 'S', editing: 'E' });
			element.status = 'result';
			element.setRewrite('Three');
			old.replaceWith(element);
		});
		await selection.advance(appearDelay + revealTime('Three'));
		await selection.settle();
		await selection.expectShown({ passage: 'Three', highlighted: 'Three', bar: ['K', 'D', 'R'] });
		await setStatus(selection, 'thinking');
		await selection.settle();
		await selection.expectShown({ passage: 'Two', highlighted: 'Two', bar: ['E…'] });
		await setStatus(selection, 'idle');
		await selection.settle();
		await selection.expectShown({ passage: 'Two', highlighted: 'Two', bar: ['P', 'Go', 'M'] });
		await selection.press('M');
		await selection.settle();
		await selection.expectShown({ passage: 'Two', highlighted: 'Two', bar: ['Go', 'Stop', 'F'] });
		await selection.press('F');
		await selection.settle();
		await selection.scope.getByRole('textbox', { name: 'P', exact: true }).fill('x');
		await selection.settle();
		await selection.expectShown({ passage: 'Two', highlighted: 'Two', bar: ['P', 'S'] });
	});

	test('without extra actions nothing expands, without actions only the field is left, and without a highlighted part there is no bar', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'catalog');
		const { primary, more } = selection.dataset;
		await selection.press('Show more actions');
		await selection.setActions({ primary, more: [] });
		await selection.settle();
		expect((await selection.shown()).bar).toEqual(['Describe edits', 'Explain', 'Improve']);
		await selection.setActions({ primary: [], more: [] });
		await selection.settle();
		expect((await selection.shown()).bar).toEqual(['Describe edits']);
		// It had collapsed, and stays so.
		await selection.setActions({ primary, more });
		await selection.settle();
		await selection.expectShown(select02.collapsed);

		await selection.setPassage({ before: 'Nothing to edit.', selected: '' });
		await selection.settle();
		await selection.expectShown({ passage: 'Nothing to edit.', highlighted: '', bar: [] });
		await expect(selection.field).toBeHidden();
		await selection.setPassage({ before, selected: original });
		await selection.settle();
		await selection.expectShown(select01.start);
	});
});

test.describe('bui-selection-actions: what can be reached', () => {
	test('no control takes focus or a press while it does not show', async ({ page }) => {
		const selection = await SelectionActionsDriver.openStopped(page, 'catalog');
		/** The names of the controls that take focus when asked to, in order. */
		const reachable = (): Promise<string[]> => selection.element.evaluate((element) => {
			const names: string[] = [];
			for (const control of element.shadowRoot?.querySelectorAll<HTMLElement>('button, input') ?? []) {
				control.focus();
				if (element.shadowRoot?.activeElement === control) {
					names.push((control.getAttribute('aria-label') ?? control.textContent ?? '').trim());
					control.blur();
				}
			}
			return names;
		});
		expect(await reachable()).toEqual([]);
		await selection.advance(appearDelay);
		await selection.settle();
		expect(await reachable()).toEqual(select01.start.bar);
		// Where the send button will be, at the bar's right end, is the expand button now.
		const { x, y, width, height } = await selection.button('Show more actions').boundingBox() ?? { x: 0, y: 0, width: 0, height: 0 };

		await selection.press('Show more actions');
		await selection.settle();
		expect(await reachable()).toEqual(select02.expanded.bar);
		await selection.press('Show fewer actions');
		await selection.settle();
		await selection.type('x');
		await selection.settle();
		expect(await reachable()).toEqual(select11.drafted.bar);
		// A press there now meets the send button, and nothing that was there before.
		await page.mouse.click(x + width / 2, y + height / 2);
		await selection.settle();
		await selection.expectEvents([promptRequested('x')]);
		expect(await reachable()).toEqual([]);
		await selection.finish();
		expect(await reachable()).toEqual(select03.result.bar);
	});
});

test.describe('bui-selection-actions: focus and nodes', () => {
	test('a whole run by keyboard keeps focus in the bar', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'catalog');
		const at = async (place: string): Promise<void> => expect.poll(() => selection.focusPlace()).toBe(place);
		await selection.field.focus();
		await selection.key('Tab');
		await selection.key('Tab');
		await at('button Improve');
		await selection.key('Enter');
		await at('busy text');
		await selection.finish();
		await at('button Keep');
		await selection.key('Tab');
		await selection.key('Tab');
		await at('button Try again');
		await selection.key('Space');
		await at('busy text');
		await selection.finish();
		await at('button Keep');
		await selection.key('Tab');
		await at('button Discard');
		await selection.key('Enter');
		await at('field');

		// The extra actions, and Keep.
		await selection.key('Tab');
		await selection.key('Tab');
		await selection.key('Tab');
		await at('button Show more actions');
		await selection.key('Enter');
		await selection.key('Shift+Tab');
		await at('button Grammar');
		await selection.key('Enter');
		await at('busy text');
		await selection.finish();
		await at('button Keep');
		await selection.key('Enter');
		await at('field');
		await selection.expectEvents([
			actionRequested('improve'), actionRequested('improve', true), rewriteDiscarded, actionRequested('grammar'), rewriteKept(rewritten),
		]);
	});

	test('a host that takes an expanded bar through a status without a request gives focus back to the field', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'catalog');
		await selection.button('Show more actions').focus();
		await selection.key('Enter');
		await selection.settle();
		await setStatus(selection, 'thinking');
		await selection.settle();
		expect(await selection.focusPlace()).toBe('busy text');
		await setStatus(selection, 'idle');
		expect(await selection.focusPlace()).toBe('field');
		await selection.settle();
		await selection.expectShown(select02.collapsed);
	});

	test('focus and a selection elsewhere on the page stay through a whole run', async ({ page }) => {
		const selection = await SelectionActionsDriver.openStopped(page, 'catalog');
		const outside = page.getByRole('button', { name: 'Clear the log' });
		await outside.focus();
		const chosen = await page.getByRole('heading', { name: 'Usage' }).evaluate((heading) => {
			window.getSelection()?.selectAllChildren(heading);
			return window.getSelection()?.toString();
		});
		expect(chosen).toBe('Usage');
		const unchanged = async (): Promise<void> => {
			await expect(outside).toBeFocused();
			expect(await page.evaluate(() => window.getSelection()?.toString())).toBe('Usage');
		};
		await selection.advance(appearDelay);
		await selection.settle();
		await unchanged();
		for (const status of ['thinking', 'streaming', 'result', 'idle']) {
			await setStatus(selection, status);
			await unchanged();
			if (status === 'streaming') {
				await setRewrite(selection, rewritten);
				await selection.advance(10 * reveal.tick);
				await unchanged();
			}
			await selection.advance(revealTime(rewritten));
			await selection.settle();
			await unchanged();
		}
	});

	test('an action keeps its button while its id stays in its group, and focus never leaves the bar with one', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'catalog');
		const { primary: [explain, improve], more: [shorten, tone] } = selection.dataset;
		for (const name of ['Explain', 'Improve']) {
			await mark(selection.button(name), name);
		}
		await selection.button('Improve').focus();
		await selection.setActions({ primary: [{ ...improve, label: 'Polish' }, shorten, explain], more: [tone] });
		await expect(selection.button('Polish')).toHaveAttribute('data-test-mark', 'Improve');
		await expect(selection.button('Explain')).toHaveAttribute('data-test-mark', 'Explain');
		expect(await selection.focusPlace()).toBe('button Polish');
		await selection.settle();
		expect((await selection.shown()).bar.slice(1, 4)).toEqual(['Polish', 'Shorten', 'Explain']);

		// It goes to the other group: another button, and focus to the field.
		await selection.setActions({ primary: [explain], more: [improve, tone] });
		expect(await selection.focusPlace()).toBe('field');
		await selection.press('Show more actions');
		await expect(selection.button('Improve')).not.toHaveAttribute('data-test-mark');
		// While the bar is expanded the field cannot take focus. The expand button does.
		await selection.button('Improve').focus();
		await selection.setActions({ primary: [explain], more: [tone] });
		expect(await selection.focusPlace()).toBe('button Show fewer actions');
		// That button goes with the last extra action, and the field is back.
		await selection.setActions({ primary: [explain], more: [] });
		expect(await selection.focusPlace()).toBe('field');
	});

	test('collapsing from within the extra actions and new data leave focus on a control that shows', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'catalog');
		await selection.press('Show more actions');
		await selection.button('Tone').focus();
		// A press by script does not move focus first, as Safari's pointer press does not.
		await selection.button('Show fewer actions').evaluate((button: HTMLElement) => button.click());
		expect(await selection.focusPlace()).toBe('button Show more actions');
	});

	test('a replaced icon shows in its action, which keeps its focus and name, and a press on it presses the action', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'catalog');
		await selection.button('Improve').focus();
		const icon = await selection.element.evaluate((element) => {
			const replacement = document.createElement('span');
			replacement.slot = 'action-icon-improve';
			replacement.setAttribute('aria-hidden', 'true');
			element.querySelector('[slot="action-icon-improve"]')?.replaceWith(replacement);
			const { x, y, width, height } = replacement.getBoundingClientRect();
			return { x: x + width / 2, y: y + height / 2, width, height };
		});
		expect(icon).toMatchObject({ width: 14, height: 14 });
		await expect(selection.button('Improve')).toBeFocused();
		await page.mouse.click(icon.x, icon.y);
		await selection.expectEvents([actionRequested('improve')]);
	});
});

for (const [scaleX, scaleY] of [[0.5, 0.5], [0.336, 0.336], [0.5, 1]]) {
	test(`the bar keeps its place in a scrolling container inside an ancestor scaled by ${scaleX} and ${scaleY}`, async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'catalog');
		const place = await selection.geometry();
		await selection.frame.evaluate((frame, scale) => {
			frame.style.cssText += `height: 120px; overflow: auto; transform: translate(30px, 10px) scale(${scale}); transform-origin: 0 0;`;
			frame.scrollTop = 40;
		}, `${scaleX}, ${scaleY}`);
		await selection.sizesReported();
		// A state change places the bar again, under the transform.
		await setStatus(selection, 'thinking');
		await selection.settle();
		await setStatus(selection, 'idle');
		await selection.settle();
		const scaled = await selection.geometry();
		for (const [side, scale] of [['x', scaleX], ['y', scaleY], ['width', scaleX], ['height', scaleY]] as const) {
			// Half a pixel of rounding on either side of the scale.
			expect(Math.abs(scaled.bar[side] / scale - place.bar[side]), side).toBeLessThanOrEqual(1);
		}
		await selection.frame.evaluate((frame) => {
			frame.scrollTop = 0;
		});
		await selection.settle();
		expect(await selection.geometry()).toEqual(scaled);
	});
}

test.describe('bui-selection-actions with reduced motion', () => {
	test.use({ reducedMotion: 'reduce' });

	test('every state shows at once, without a timer', async ({ page }) => {
		// The clock never moves after the page has loaded.
		const selection = await SelectionActionsDriver.openStopped(page, 'catalog');
		await framesDrawn(page);
		await selection.expectShown(select01.start);
		await selection.press('Improve');
		await framesDrawn(page);
		await selection.expectShown(select03.thinking);
		await setStatus(selection, 'streaming');
		await setRewrite(selection, rewritten);
		await framesDrawn(page);
		await selection.expectShown({ ...select03.result, bar: ['Improving…'] });
		await setStatus(selection, 'result');
		await framesDrawn(page);
		await selection.expectShown(select03.result);
		const { bar, highlight } = await selection.geometry();
		expect(Math.abs(bar.x + bar.width / 2 - (highlight.x + highlight.width / 2))).toBeLessThanOrEqual(0.51);
	});
});

test.describe('bui-selection-actions on detaching', () => {
	test('leaves no timer, frame, observer or listener, and reconnecting goes on with one event per press', async ({ page }) => {
		// The page's clock is real here: Playwright's would take the place of what counts the timers.
		await trackPending(page);
		const selection = await SelectionActionsDriver.open(page, 'catalog');
		await onlyFixture(page);
		await selection.expectShown(select01.start);
		await selection.type('Make it');
		await animationsDone(page);
		const connected = await pending(page);
		expect(connected).toMatchObject({ timeouts: 0, intervals: 0, frames: 0, observed: 1 });
		expect(connected.listeners).toBeGreaterThan(0);

		// In the middle of a reveal. Long enough that no machine reveals all of it during the test.
		const text = rewritten.repeat(500);
		await setStatus(selection, 'streaming');
		await setRewrite(selection, text);
		await expect.poll(async () => (await highlighted(selection)).length).toBeGreaterThan(20);
		const nothing = { timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 };
		expect(await selection.element.evaluate((element) => {
			const parent = element.parentElement;
			element.remove();
			Object.assign(window, { detached: { parent, element } });
			return window.pendingWork?.();
		})).toEqual(nothing);

		// Twice, and away again before the bar has appeared: the same listeners, once each.
		const [first, away, second] = await page.evaluate(() => {
			const { parent, element } = (window as unknown as { detached: { parent: HTMLElement; element: BuiSelectionActions } }).detached;
			const counts: unknown[] = [];
			parent.append(element);
			counts.push(window.pendingWork?.().listeners);
			element.remove();
			counts.push(window.pendingWork?.());
			parent.append(element);
			counts.push(window.pendingWork?.().listeners);
			return counts;
		});
		expect(away).toEqual(nothing);
		expect(second).toBe(first);

		// The reveal goes on from where it was.
		const shown = (await highlighted(selection)).length;
		expect(shown).toBeGreaterThan(20);
		await expect.poll(async () => (await highlighted(selection)).length).toBeGreaterThan(shown);
		await setStatus(selection, 'idle');
		await expect(selection.field).toHaveValue('Make it');
		await expect.poll(async () => (await selection.shown()).bar).toEqual(select11.drafted.bar);
		await selection.type(' warmer');
		await selection.key('Enter');
		await selection.expectEvents([promptRequested('Make it warmer')]);
	});

	test('a status set while detached empties the rewrite', async ({ page }) => {
		const selection = await SelectionActionsDriver.openPaused(page, 'catalog');
		await setStatus(selection, 'result');
		await setRewrite(selection, rewritten);
		await selection.element.evaluate((element: BuiSelectionActions) => {
			const parent = element.parentElement;
			element.remove();
			element.status = 'thinking';
			element.status = 'streaming';
			element.setRewrite('Freeze');
			parent?.append(element);
		});
		await selection.advance(appearDelay);
		await selection.settle();
		expect(await selection.shown()).toEqual({ passage: `${before}Freeze`, highlighted: 'Freeze', bar: [...select08.grammar.bar] });
	});
});

test.describe('bui-selection-actions theming', () => {
	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await SelectionActionsDriver.openPaused(page, 'catalog', { theme });
			await page.mouse.move(0, 0);
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), surface: themeValue('--theme-bui-surface-card', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', surface: 'var(--global-bui-color-gray-209)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', surface: 'var(--global-bui-color-green-958)' },
			};
			const controls: string[] = [];
			for (const [name, { text, surface }] of Object.entries(instances)) {
				const container = region(page, name);
				const [color, background] = await computeIn(page, [{ property: 'color', value: text }, { property: 'background-color', value: surface }]);
				const passage = container.getByRole('paragraph');
				await expect(passage, `${name}: text`).toHaveCSS('color', color);
				// The styled host's own font family and size do not reach inside.
				await expect(passage).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(passage).toHaveCSS('font-size', '13px');
				const field = container.getByRole('textbox', { name: 'Describe edits', exact: true });
				await expect(field).toHaveCSS('color', color);
				await expect(field).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				// With a draft the send button is drawn in the text color, with the card surface's color as its ink.
				await field.fill('x');
				const send = container.getByRole('button', { name: 'Send edit instruction', exact: true });
				await expect(send, `${name}: surface`).toHaveCSS('color', background);
				await expect(send).toHaveCSS('background-color', color);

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
