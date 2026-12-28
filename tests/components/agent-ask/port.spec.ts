// What only the port has: the host contract (the four methods, the two
// attributes and the events), unusual asks, transitions that new data or
// removal interrupts, focus, stable nodes, cleanup on detaching, theming
// (THEME-01) and an automated accessibility check. They run on the catalog
// page in Chromium, Firefox and WebKit.

import { type Page, expect, test } from '@playwright/test';
import type { AgentAskLabels, BuiAgentAsk } from '../../../packages/ui/src/components/agent-ask/index.ts';
import { AgentAskDriver, type FixtureOptions } from '../../drivers/agent-ask.ts';
import { animationsDone, holdNewMotion } from '../../support/animations.ts';
import { axeViolations } from '../../support/axe.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { mark } from '../../support/fixture.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { installProbe, liveListeners } from '../records-table/support.ts';
import { type Ask, agentAskDatasets, marks } from './dataset.ts';
import { accepted, broughtForward, calendar, dismissed, figma, foldedChanged, linear, restoreRequested, stripe, suppliers, timing } from './expected.ts';

const { demo, five } = agentAskDatasets;
const themes = ['light', 'dark'] as const;

const open = (page: Page, options?: FixtureOptions): Promise<AgentAskDriver> => AgentAskDriver.open(page, 'catalog', options);

/** Animations of the element that end, and transitions that still run. */
async function running(ask: AgentAskDriver): Promise<number> {
	return ask.element.evaluate((element) => (element.shadowRoot?.getAnimations() ?? [])
		.filter((animation) => animation.playState === 'running' && !(animation instanceof CSSAnimation) && !(animation instanceof CSSTransition)).length);
}

/** Calls a method with input a typed host cannot give, and says what it threw. */
async function errorOf(ask: AgentAskDriver, method: 'setAsks' | 'setAskStatus' | 'setLabels', ...input: unknown[]): Promise<string> {
	return ask.element.evaluate((element: BuiAgentAsk, [method, input]) => {
		try {
			(element[method] as (...input: unknown[]) => void)(...input);
			return 'accepted';
		} catch (error) {
			return error instanceof TypeError ? 'TypeError' : String(error);
		}
	}, [method, input] as const);
}

test.describe('AgentAsk host contract', () => {
	test('before the first setAsks() it shows nothing, and methods called before it connects count', async ({ page }) => {
		const ask = await open(page);
		const heights = await ask.element.evaluate((element: BuiAgentAsk, asks) => {
			const other = document.createElement('bui-agent-ask');
			element.after(other);
			const before = other.offsetHeight;
			other.remove();
			other.setAsks(asks);
			other.setAskStatus(asks[0].id, 'done');
			other.setLabels({ fold: 'Hide' });
			element.replaceWith(other);
			return [before, other.offsetHeight > 100];
		}, demo);
		expect(heights).toEqual([0, true]);
		await expect(ask.text(figma.doneText)).toBeVisible();
	});

	test('setAsks() rejects asks of the wrong shape and keeps what it had', async ({ page }) => {
		const ask = await open(page);
		const [first] = demo;
		const wrong: unknown[] = [
			null, {}, [null], [{ ...first, id: '' }], [{ ...first, id: 1 }], [first, first], [{ ...first, title: undefined }], [{ ...first, mark: 1 }],
			[{ ...first, evidence: 'x' }], [{ ...first, evidence: { ...first.evidence, rows: 'x' } }], [{ ...first, evidence: { ...first.evidence, rows: [{ text: 1 }] } }],
			[{ ...first, evidence: { ...first.evidence, note: 3 } }],
		];
		for (const asks of wrong) {
			expect(await errorOf(ask, 'setAsks', asks), JSON.stringify(asks)).toBe('TypeError');
		}
		expect(await errorOf(ask, 'setAskStatus', 'figma', 'busy')).toBe('TypeError');
		await ask.expectAsks(figma, [stripe, linear]);
	});

	test('the order the user left survives setAsks(): asks that stay keep it, new ones join at the back, missing ones leave', async ({ page }) => {
		const ask = await open(page);
		await ask.press(ask.cover(linear.title));
		await ask.expectAsks(linear, [stripe, figma]);
		await ask.setAsks([five[3], ...demo]);
		await ask.expectAsks(linear, [stripe, figma]);
		await ask.setAsks([five[4], five[3], demo[0], demo[2]]);
		await ask.expectAsks(linear, [figma, calendar]);
		await ask.setAsks([five[4], five[3], demo[0]]);
		await ask.expectAsks(figma, [calendar, suppliers]);
		expect(await ask.events()).toEqual([broughtForward('linear')]);
	});

	test('a status is set by the host, survives setAsks(), goes with its ask, and blocks what the contract says', async ({ page }) => {
		const ask = await open(page);
		await ask.setAskStatus('nobody', 'done');
		await ask.setAskStatus('stripe', 'done');
		await ask.expectAsks(figma, [stripe, linear]);
		await ask.setAskStatus('figma', 'working');
		await ask.setAsks(demo);
		await expect(ask.text(figma.workingText)).toBeVisible();
		await ask.bringForward('linear');
		await expect(ask.card(figma.title)).toBeVisible();
		await expect(ask.cover(stripe.title)).toBeDisabled();
		await ask.setAskStatus('figma', 'idle');
		await ask.expectAsks(figma, [stripe, linear]);
		await ask.bringForward('stripe');
		await expect(ask.text('Stripe connected')).toBeVisible();
		await ask.setAsks([demo[0], demo[2]]);
		await ask.expectAsks(figma, [linear]);
		await ask.setAsks([demo[1]]);
		await ask.expectAsks(stripe, []);
		expect(await ask.events()).toEqual([]);
	});

	test('bringForward() reaches an ask that waits unseen, and does nothing for the front ask or an unknown id', async ({ page }) => {
		const ask = await open(page, { dataset: 'five' });
		await ask.bringForward('figma');
		await ask.bringForward('nobody');
		await ask.expectAsks(figma, [stripe, linear]);
		await ask.bringForward('suppliers');
		await ask.expectAsks(suppliers, [stripe, linear]);
		await ask.bringForward('figma');
		await ask.expectAsks(figma, [stripe, linear]);
		expect(await ask.events()).toEqual([]);
	});

	test('folded and restorable reflect, and a fold by the host fires nothing and leaves focus alone', async ({ page }) => {
		const ask = await open(page);
		await page.getByRole('button', { name: 'Clear the log' }).focus();
		await ask.setFolded(true);
		await expect(ask.element).toHaveAttribute('folded');
		await expect(ask.pill).toBeVisible();
		await ask.expectFocus('button Clear the log');
		await ask.element.evaluate((element) => element.removeAttribute('folded'));
		await ask.expectAsks(figma, [stripe, linear]);
		await ask.expectFocus('button Clear the log');
		// Unless the control that holds focus goes.
		await ask.fold.focus();
		await ask.setFolded(true);
		await ask.expectFocus('button Show 3 suggestions');
		expect(await ask.events()).toEqual([]);

		await ask.setAsks([]);
		await expect(ask.restore).toBeVisible();
		await expect(ask.pill).toHaveCount(0);
		await ask.restore.focus();
		await ask.element.evaluate((element: BuiAgentAsk) => {
			element.restorable = false;
		});
		await expect(ask.restore).toHaveCount(0);
		await expect(ask.element).not.toHaveAttribute('restorable');
		await ask.expectFocus('text No more suggestions for now');
	});

	test('each event fires once, after the state changed, and its detail is a copy', async ({ page }) => {
		const ask = await open(page);
		await ask.element.evaluate((element: BuiAgentAsk) => {
			const seen: string[] = [];
			Object.assign(window, { seen });
			for (const name of ['ask-accepted', 'ask-dismissed', 'ask-brought-forward', 'folded-changed', 'restore-requested'] as const) {
				document.addEventListener(name, (event) => {
					const { detail } = event as CustomEvent<Record<string, unknown> | null>;
					seen.push(`${name} ${JSON.stringify(detail)} ${element.folded} ${event.bubbles} ${event.composed} ${event.cancelable}`);
					if (detail) {
						detail.id = 'changed';
						detail.folded = 'changed';
					}
				});
			}
		});
		await ask.press(ask.cover(stripe.title));
		await ask.expectAsks(stripe, [figma, linear]);
		await ask.press(ask.fold);
		await ask.press(ask.pill);
		await ask.press(ask.notNow);
		await ask.expectAsks(figma, [linear]);
		await ask.press(ask.accept(figma.action));
		await expect(ask.text(figma.workingText)).toBeVisible();
		expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([
			'ask-brought-forward {"id":"stripe"} false true true false',
			'folded-changed {"folded":true} true true true false',
			'folded-changed {"folded":false} false true true false',
			'ask-dismissed {"id":"stripe"} false true true false',
			'ask-accepted {"id":"figma"} false true true false',
		]);
	});

	test('setLabels() names every text, starts from the defaults and rejects what it does not take', async ({ page }) => {
		const ask = await open(page, { dataset: 'blank' });
		const setLabels = (labels: Partial<AgentAskLabels>): Promise<void> => ask.element.evaluate((element: BuiAgentAsk, labels) => element.setLabels(labels), labels);
		await setLabels({ notNow: 'Later', fold: 'Hide', untitled: '$& {title}', accept: 'Yes', working: 'Busy', done: 'Ready', bringForward: '{title} first', showMany: 'All {count}', countMany: '{count} of {count}' });
		await expect(ask.card('$& {title}')).toBeVisible();
		await expect(ask.accept('Yes')).toBeVisible();
		await expect(ask.accept('Later')).toBeVisible();
		await expect(ask.accept(`${stripe.title} first`)).toBeVisible();
		await ask.setAskStatus('figma', 'working');
		await expect(ask.text('Busy')).toBeVisible();
		await ask.setAskStatus('figma', 'done');
		await expect(ask.text('Ready')).toBeVisible();
		await ask.setAskStatus('figma', 'idle');
		await ask.accept('Hide').click();
		await expect(ask.accept('All 2')).toHaveText('2 of 2', { useInnerText: true });
		await setLabels({});
		await expect(ask.pill).toHaveAccessibleName('Show 2 suggestions');
		for (const labels of [null, 'x', [], { title: 'x' }, { empty: ' ' }, { empty: '\u200b' }, { done: 3 }]) {
			expect(await errorOf(ask, 'setLabels', labels)).toBe('TypeError');
		}
		await expect(ask.pill).toHaveAccessibleName('Show 2 suggestions');
	});
});

test.describe('AgentAsk with unusual asks', () => {
	test('one, two, three and five asks: at most two wait in view, and the pill counts them all', async ({ page }) => {
		for (const [dataset, waiting, name] of [
			['one', [], 'Show 1 suggestion'], ['two', [stripe], 'Show 2 suggestions'], ['demo', [stripe, linear], 'Show 3 suggestions'], ['five', [stripe, linear], 'Show 5 suggestions'],
		] as const) {
			const ask = await open(page, { dataset });
			await ask.expectAsks(figma, waiting);
			await ask.press(ask.fold);
			await expect(ask.pill).toHaveAccessibleName(name);
			await expect(ask.pill).toHaveText(name.replace('Show ', ''), { useInnerText: true });
			await expect(ask.pill.locator('img:visible')).toHaveCount(Math.min(waiting.length + 1, 3));
		}
	});

	test('blank texts show the fallback labels', async ({ page }) => {
		const ask = await open(page, { dataset: 'blank' });
		await expect(ask.card('Untitled suggestion')).toBeVisible();
		await expect(ask.accept('Accept')).toBeVisible();
		await ask.setAskStatus('figma', 'working');
		await expect(ask.text('Working…')).toBeVisible();
		await ask.setAskStatus('figma', 'done');
		await expect(ask.text('Done')).toBeVisible();
	});

	test('without a mark, or with one that does not load, the pill shows the first characters and nothing broken shows', async ({ page }) => {
		for (const [dataset, characters] of [['plain', 'LL'], ['broken', 'LLL']] as const) {
			const ask = await open(page, { dataset });
			await expect(ask.scope.locator('img:visible')).toHaveCount(0);
			await ask.press(ask.fold);
			await expect.poll(async () => (await ask.pill.innerText()).replace(/\s/g, '')).toMatch(new RegExp(`^${characters}\\dsuggestions$`));
			await expect(ask.pill).toHaveAccessibleName(/^Show \d suggestions$/);
		}
		const ask = await open(page, { dataset: 'one' });
		await ask.setAsks([{ ...demo[0], title: ' 👩‍🚀 Fly', mark: undefined }]);
		await ask.press(ask.fold);
		await expect(ask.pill).toHaveText(/^👩‍🚀\s*1 suggestion$/, { useInnerText: true });
	});

	test('a mark loads only from an address that is safe', async ({ page }) => {
		const ask = await open(page, { dataset: 'one' });
		const loads = async (url: string): Promise<boolean> => {
			await ask.setAsks([{ ...demo[0], mark: url }]);
			return ask.element.evaluate((element) => element.shadowRoot?.querySelector('section img')?.hasAttribute('src') ?? false);
		};
		for (const url of [marks.circle, '/marks/a.png', 'https://bui.invalid/a.png']) {
			expect(await loads(url), url).toBe(true);
		}
		for (const url of ['', 'javascript:alert(1)', 'data:text/html,x', 'blob:x', 'file:///a.png', 'http://']) {
			expect(await loads(url), url).toBe(false);
		}
	});

	test('texts show as text, never as markup', async ({ page }) => {
		const ask = await open(page, { dataset: 'one' });
		const title = '<img src=x onerror=alert(1)>';
		await ask.setAsks([{ ...demo[0], title, reason: '<b>why</b>' }]);
		await expect(ask.card(title)).toBeVisible();
		await expect(ask.text('<b>why</b>')).toBeVisible();
	});
});

test.describe('AgentAsk transitions that something interrupts', () => {
	/** Each starts a transition and leaves it running: the page's clock is stopped, and each animation is paused. */
	const transitions: Record<string, { start: (ask: AgentAskDriver) => Promise<void>; front: typeof stripe; waiting: Array<typeof stripe>; folded?: boolean }> = {
		exit: { start: (ask) => ask.press(ask.notNow), front: stripe, waiting: [linear] },
		lift: { start: (ask) => ask.press(ask.cover(linear.title)), front: linear, waiting: [stripe, figma] },
		drop: {
			start: async (ask) => {
				await ask.press(ask.cover(linear.title));
				await ask.element.evaluate((element) => {
					for (const animation of element.shadowRoot?.getAnimations() ?? []) {
						if (!(animation instanceof CSSTransition) && !(animation instanceof CSSAnimation)) {
							animation.finish();
						}
					}
				});
				await expect(ask.accept(linear.action)).toBeVisible();
			},
			front: linear,
			waiting: [stripe, figma],
		},
		morph: { start: (ask) => ask.press(ask.fold), front: figma, waiting: [stripe, linear], folded: true },
	};

	for (const [name, { start, front, waiting, folded }] of Object.entries(transitions)) {
		test(`new data, a removal and a fold during the ${name} finish it at once and leave nothing running`, async ({ page }) => {
			await trackPending(page);
			const ask = await AgentAskDriver.openAtRest(page, 'catalog');
			const timeouts = (await pending(page)).timeouts;
			const left = name === 'exit' ? demo.slice(1) : demo;
			/** Freezes the lift and the drop, so that they last until they are interrupted. */
			const freeze = (): Promise<void> => page.evaluate(() => {
				const { animate } = Element.prototype;
				Element.prototype.animate = function (keyframes, options) {
					const animation = animate.call(this, keyframes, options);
					animation.playbackRate = 0.001;
					return animation;
				};
			});
			await freeze();
			const expectSettled = async (): Promise<void> => {
				if (folded) {
					await expect(ask.pill).toBeVisible();
					await expect(ask.card(front.title)).toHaveCount(0);
				} else {
					await ask.expectAsks(front, waiting);
				}
				expect(await running(ask)).toBe(0);
				expect((await pending(page)).timeouts).toBe(timeouts);
			};

			await start(ask);
			await ask.setAsks(left);
			await expectSettled();

			// The same again, from the start, with a removal.
			await ask.setFolded(false);
			await ask.advance(timing.open);
			await ask.setAsks([]);
			await ask.advance(timing.exit);
			await ask.setAsks(demo);
			await start(ask);
			await ask.element.evaluate((element) => {
				const home = element.parentElement;
				element.remove();
				Object.assign(window, { home, element });
			});
			expect((await pending(page)).timeouts).toBe(timeouts);
			await page.evaluate(() => {
				const { home, element } = window as unknown as { home: Element; element: Element };
				home.append(element);
			});
			await expectSettled();
		});
	}

	for (const name of ['exit', 'morph']) {
		test(`new data during the ${name} ends the motion of every card, the waiting ones too`, async ({ page }) => {
			const ask = await AgentAskDriver.openAtRest(page, 'catalog');
			// Paused as it starts, the motion cannot end by itself before the new data comes.
			await holdNewMotion(ask.scope);
			await transitions[name].start(ask);
			const [before, after] = await ask.element.evaluate((element: BuiAgentAsk, asks) => {
				const motion = (element.shadowRoot?.getAnimations() ?? [])
					.filter((animation) => !(animation instanceof CSSTransition) || ['transform', 'opacity', 'width', 'height'].includes(animation.transitionProperty));
				const active = (): number => motion.filter(({ playState }) => playState === 'running' || playState === 'paused').length;
				const before = active();
				element.setAsks(asks);
				return [before, active()];
			}, name === 'exit' ? demo.slice(1) : demo);
			// Two waiting cards that move and fade are the least of it.
			expect(before).toBeGreaterThanOrEqual(4);
			expect(after).toBe(0);
		});
	}

	test('a fold during a lift finishes the lift, and the pill opens the card that was picked', async ({ page }) => {
		const ask = await AgentAskDriver.openAtRest(page, 'catalog');
		await ask.press(ask.cover(linear.title));
		await page.keyboard.press('Escape');
		await ask.advance(timing.fold);
		await expect(ask.pill).toBeVisible();
		await ask.press(ask.pill);
		await ask.advance(timing.open);
		await ask.expectAsks(linear, [stripe, figma]);
		expect(await ask.events()).toEqual([broughtForward('linear'), foldedChanged(true), foldedChanged(false)]);
	});
});

test.describe('AgentAsk focus and nodes', () => {
	test('focus follows when the host replaces what holds it, and otherwise stays', async ({ page }) => {
		const ask = await open(page);
		await ask.notNow.focus();
		await ask.setAsks(demo.map((entry) => ({ ...entry, reason: 'Another reason.' })));
		await expect(ask.notNow).toBeFocused();
		await ask.setAskStatus('figma', 'working');
		await ask.expectFocus(`card ${figma.title}`);
		await ask.setAsks(demo.slice(1));
		await ask.expectFocus(`button ${stripe.action}`);
		await ask.cover(linear.title).focus();
		await ask.setAsks([demo[1]]);
		await ask.expectFocus(`button ${stripe.action}`);
		await ask.setAsks([]);
		await ask.expectFocus('button Show them again');
		await ask.setAsks(demo);
		await ask.expectFocus(`button ${figma.action}`);
	});

	test('without a restore button the text of the empty state gets focus', async ({ page }) => {
		const ask = await open(page, { dataset: 'one', restorable: false });
		await ask.press(ask.notNow);
		await expect(ask.emptyText).toBeVisible();
		await expect(ask.restore).toHaveCount(0);
		await ask.expectFocus('text No more suggestions for now');
	});

	test('a held Enter counts once', async ({ page }) => {
		const ask = await open(page);
		await ask.notNow.focus();
		await page.keyboard.down('Enter');
		await ask.expectAsks(stripe, [linear]);
		await ask.expectFocus(`button ${stripe.action}`);
		await page.keyboard.down('Enter');
		await page.keyboard.down('Enter');
		await page.keyboard.up('Enter');
		await ask.expectAsks(stripe, [linear]);
		expect(await ask.events()).toEqual([dismissed('figma')]);
	});

	test('Escape folds the card also while its ask is working', async ({ page }) => {
		const ask = await open(page);
		await ask.setAskStatus('figma', 'working');
		await ask.card(figma.title).focus();
		await page.keyboard.press('Escape');
		await expect(ask.pill).toBeVisible();
		await ask.expectFocus('button Show 3 suggestions');
		await page.keyboard.press('Enter');
		await expect(ask.text(figma.workingText)).toBeVisible();
		await ask.expectFocus(`card ${figma.title}`);
	});

	test('setAsks() with the same ids keeps every node and writes what changed', async ({ page }) => {
		const ask = await open(page);
		const row = ask.text('figma.com/design/pistachio-tub');
		const nodes = [ask.card(figma.title), ask.accept(figma.action), ask.cover(stripe.title), ask.cover(linear.title), row];
		for (const [index, node] of nodes.entries()) {
			await mark(node, String(index));
		}
		const changed: Ask[] = demo.map((entry) => ({ ...entry, title: `${entry.title} now` }));
		const [first] = changed;
		changed[0] = { ...first, action: 'Go', evidence: first.evidence && { ...first.evidence, rows: [{ text: 'one row' }, ...first.evidence.rows] } };
		await ask.setAsks(changed);
		const after = [ask.card(`${figma.title} now`), ask.accept('Go'), ask.cover(`${stripe.title} now`), ask.cover(`${linear.title} now`), ask.text('one row')];
		for (const [index, node] of after.entries()) {
			await expect(node).toHaveAttribute('data-test-mark', String(index));
		}
		// The same list again writes nothing.
		expect(await ask.element.evaluate((element: BuiAgentAsk, asks) => {
			const observer = new MutationObserver(() => undefined);
			observer.observe(element.shadowRoot ?? element, { subtree: true, childList: true, characterData: true, attributes: true });
			element.setAsks(asks);
			return observer.takeRecords().map(({ type, attributeName }) => `${type} ${attributeName}`);
		}, changed)).toEqual([]);
	});
});

test.describe('AgentAsk accessibility, theming and cleanup', () => {
	for (const theme of themes) {
		test(`an automated accessibility check passes in the ${theme} theme, in every state of the page`, async ({ page }) => {
			const ask = await open(page, { theme });
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
			await ask.accept(figma.action).hover();
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
			await ask.setAsks([]);
			await expect(ask.restore).toBeVisible();
			await animationsDone(page);
			expect(await axeViolations(page)).toEqual([]);
		});

		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await open(page, { theme });
			const instances = {
				'Unthemed': { text: themeValue('--theme-bui-text-default', theme), quiet: themeValue('--theme-bui-text-muted', theme) },
				'Container override': { text: 'var(--global-bui-color-blue-788)', quiet: 'var(--global-bui-color-gray-731)' },
				'Instance override': { text: 'var(--global-bui-color-gray-247)', quiet: 'var(--global-bui-color-gray-506)' },
			};
			const controls: string[] = [];
			for (const [name, { text, quiet }] of Object.entries(instances)) {
				const container = page.getByRole('region', { name, exact: true });
				const [color, muted] = await computeIn(page, [{ property: 'color', value: text }, { property: 'color', value: quiet }]);
				const title = container.getByRole('heading', { name: `${figma.title} (${name})`, exact: true });
				await expect(title, `${name}: title`).toHaveCSS('color', color);
				await expect(container.getByRole('button', { name: 'Not now' }), `${name}: button`).toHaveCSS('color', muted);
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

	test('what the host sets while the element is detached shows when it is put back', async ({ page }) => {
		const ask = await open(page);
		await ask.element.evaluate((element: BuiAgentAsk) => {
			const home = element.parentElement;
			element.remove();
			element.setAskStatus('figma', 'done');
			element.setLabels({ bringForward: 'First: {title}' });
			home?.append(element);
		});
		await expect(ask.text(figma.doneText)).toBeVisible();
		await expect(ask.notNow).toHaveCount(0);
		await expect(ask.accept(`First: ${stripe.title}`)).toBeDisabled();
	});

	test('detaching leaves no timer, frame, observer or listener, and reconnecting gives one event per action', async ({ page }) => {
		await trackPending(page);
		await installProbe(page);
		const ask = await open(page);
		await animationsDone(page);
		const documentListeners = await liveListeners(page);
		const before = await pending(page);
		await page.evaluate(() => {
			const element = document.querySelector('bui-agent-ask[data-example="fixture"]');
			const home = element?.parentElement;
			element?.remove();
			Object.assign(window, { putBack: () => element && home?.append(element) });
		});
		const after = await pending(page);
		expect({ ...after, listeners: 0 }).toEqual({ timeouts: 0, intervals: 0, frames: 0, observed: 0, listeners: 0 });
		expect(before.listeners - after.listeners).toBe(8);
		expect(await liveListeners(page)).toEqual(documentListeners);

		await page.evaluate(() => (window as unknown as { putBack: () => void }).putBack());
		expect((await pending(page)).listeners).toBe(before.listeners);
		await ask.expectAsks(figma, [stripe, linear]);
		await ask.press(ask.cover(linear.title));
		await ask.expectAsks(linear, [stripe, figma]);
		await ask.press(ask.fold);
		await ask.press(ask.pill);
		await ask.press(ask.notNow);
		await ask.expectAsks(stripe, [figma]);
		await ask.press(ask.notNow);
		await ask.expectAsks(figma, []);
		await ask.press(ask.notNow);
		await ask.press(ask.restore);
		await ask.expectAsks(figma, [stripe, linear]);
		await ask.press(ask.accept(figma.action));
		expect(await ask.events()).toEqual([
			broughtForward('linear'), foldedChanged(true), foldedChanged(false), dismissed('linear'), dismissed('stripe'), dismissed('figma'), restoreRequested, accepted('figma'),
		]);
	});
});
