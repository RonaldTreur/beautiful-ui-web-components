// What only the port has: the host contract (the methods, `streaming` and the
// events), what can be reached before the stream is finished, its focus rules,
// stable nodes, cleanup on detaching, keyboard use, reduced motion, theming
// (THEME-01) and an automated accessibility check. They run on the catalog
// page in Chromium, Firefox and WebKit.

import { type Locator, type Page, expect, test } from '@playwright/test';
import type { BuiStreamingText } from '../../../packages/ui/src/components/streaming-text/index.ts';
import { StreamingTextDriver } from '../../drivers/streaming-text.ts';
import { axeViolations } from '../../support/axe.ts';
import { tabReachesLinks } from '../../support/keyboard.ts';
import { computeIn, themeValue } from '../../support/css.ts';
import { pending, trackPending } from '../../support/pending.ts';
import { demo, unusualData, words } from './dataset.ts';
import {
	actionNames,
	actionSelected,
	demoFollowUps,
	demoSources,
	demoText,
	demoTokenCount,
	followUpSelected,
	streamFinished,
} from './expected.ts';

const themes = ['light', 'dark'] as const;

function region(page: Page, name: string): Locator {
	return page.getByRole('region', { name, exact: true });
}

/** Opens the catalog with the page's clock installed and stopped. Until the next runFor(), no token shows. */
async function openPaused(page: Page): Promise<StreamingTextDriver> {
	await page.clock.install();
	const text = await StreamingTextDriver.open(page, 'catalog');
	await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
	return text;
}

/** Opens the catalog and waits until its fixture's stream is finished. */
async function openFinished(page: Page, options: { theme?: 'light' | 'dark' } = {}): Promise<StreamingTextDriver> {
	const text = await StreamingTextDriver.open(page, 'catalog', options);
	await text.expectEvents([streamFinished]);
	return text;
}

/** Resolves once no animation or transition in the element's shadow tree is running. */
async function animationsFinished(locator: Locator): Promise<void> {
	await locator.evaluate(async (element) => {
		for (let round = 0; round < 10; round++) {
			const running = (element.shadowRoot?.getAnimations() ?? []).filter((animation) => animation.playState === 'running');
			if (running.length === 0) {
				return;
			}
			await Promise.all(running.map((animation) => animation.finished.catch(() => undefined)));
		}
	});
}

/**
 * Checks that a control can be reached neither by focus nor by pointer: focusing
 * it leaves focus where it was, and a click at its middle reports nothing.
 */
async function expectUnreachable(text: StreamingTextDriver, control: Locator): Promise<void> {
	const before = await text.events();
	await control.focus();
	await expect(control).not.toBeFocused();
	const box = await control.boundingBox();
	if (box && box.width > 0 && box.height > 0) {
		await text.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
	}
	expect(await text.events()).toEqual(before);
}

/** Resolves once no animation or transition runs in any instance on the page. */
async function everyAnimationFinished(page: Page): Promise<void> {
	for (const element of await page.locator('bui-streaming-text').all()) {
		await animationsFinished(element);
	}
}

/** Marks a node, so a later check can tell whether it is still the same node. */
async function mark(locator: Locator, value: string): Promise<void> {
	await locator.evaluate((element, value) => {
		element.setAttribute('data-test-mark', value);
	}, value);
}

/** Every control of the fixture that waits for the stream to finish, found even while it is unreachable. */
function waitingControls(text: StreamingTextDriver): Locator[] {
	return [
		...actionNames.port.map((name) => text.scope.getByRole('button', { name, exact: true, includeHidden: true })),
		text.scope.getByRole('button', { name: demo.labels.sources, exact: true, includeHidden: true }),
		...demoFollowUps.map((name) => text.scope.getByRole('button', { name, exact: true, includeHidden: true })),
	];
}

test.describe('bui-streaming-text on the catalog page', () => {
	for (const theme of themes) {
		test(`an automated accessibility check passes in the ${theme} theme, streaming and finished with the sources open`, async ({ page }) => {
			const text = await openFinished(page, { theme });
			await text.setStreaming(true);
			await text.setContent(demo.tokens.slice(0, 12));
			await text.expectText('Pistachio is your fastest-growing flavor — sales are up 23% this month');
			await everyAnimationFinished(page);
			expect(await axeViolations(page)).toEqual([]);

			await text.setStreaming(false);
			await expect(text.sourcesToggle()).toBeVisible();
			await text.sourcesToggle().click();
			await everyAnimationFinished(page);
			expect(await axeViolations(page)).toEqual([]);
		});
	}

	test('every control has an accessible name', async ({ page }) => {
		const text = await openFinished(page);
		for (const name of actionNames.port) {
			await expect(text.action(name)).toBeVisible();
		}
		await expect(text.chips).toHaveText(['scoopdata.io']);
		// The toggle names the list it opens.
		const controlled = await text.sourcesToggle().evaluate((toggle) => {
			const id = toggle.getAttribute('aria-controls') ?? '';
			const root = toggle.getRootNode();
			return root instanceof ShadowRoot ? root.getElementById(id) !== null : false;
		});
		expect(controlled).toBe(true);
		await text.sourcesToggle().click();
		for (const { name } of demoSources) {
			await expect(text.source(name)).toBeVisible();
		}
		for (const name of demoFollowUps) {
			await expect(text.followUp(name)).toBeVisible();
		}
		await expect(text.scope.getByRole('button')).toHaveCount(4 + 1 + demoFollowUps.length);
	});

	test('before the stream is finished, nothing after the text can be reached by keyboard or pointer', async ({ page, browserName }) => {
		const text = await openPaused(page);
		await text.setStreaming(true);
		await text.setContent(demo.tokens);
		await text.reveal(demoTokenCount);
		await text.expectText(demoText);
		await text.clearEvents();

		// From the text, Tab reaches the chip, where the engine puts links in the Tab order, then leaves the element.
		const chip = tabReachesLinks(browserName) ? ['link scoopdata.io'] : [];
		await text.response.focus();
		const order: string[] = [];
		for (let tab = 0; tab < chip.length + 1; tab++) {
			await page.keyboard.press('Tab');
			order.push(await text.focusPlace());
		}
		expect(order).toEqual([...chip, 'elsewhere']);

		// Neither focus nor a pointer reaches any of them, and choosing one by its position reports nothing.
		for (const control of waitingControls(text)) {
			await expectUnreachable(text, control);
		}
		await expect(text.sourcesToggle()).toHaveAttribute('aria-expanded', 'false');
		await page.clock.runFor(1000);
		await text.expectEvents([]);

		// Once the stream is finished, all are reachable, in order.
		await text.setStreaming(false);
		await page.clock.runFor(1);
		await text.expectEvents([streamFinished]);
		await text.response.focus();
		const finished: string[] = [];
		for (let tab = 0; tab < chip.length + 7; tab++) {
			await page.keyboard.press('Tab');
			finished.push(await text.focusPlace());
		}
		expect(finished).toEqual([
			...chip,
			...actionNames.port.map((name) => `button ${name}`),
			`button ${demo.labels.sources}`,
			...demoFollowUps.map((name) => `button ${name}`),
		]);
	});

	test('the closed sources list cannot be reached; open, it sits between the toggle and the follow-ups', async ({ page, browserName }) => {
		test.skip(!tabReachesLinks(browserName), 'This engine leaves links out of the Tab order.');
		const text = await openFinished(page);
		await text.sourcesToggle().focus();
		await page.keyboard.press('Tab');
		expect(await text.focusPlace()).toBe(`button ${demoFollowUps[0]}`);
		await text.sourcesToggle().press('Enter');
		await expect(text.sourcesToggle()).toHaveAttribute('aria-expanded', 'true');
		const order: string[] = [];
		for (let tab = 0; tab < 4; tab++) {
			await page.keyboard.press('Tab');
			order.push(await text.focusPlace());
		}
		expect(order).toEqual([
			'link Scoop Datascoopdata.io',
			'link Trends Indextrends.google.com',
			'link Market Basketmarketbasket.io',
			`button ${demoFollowUps[0]}`,
		]);
		await expect(text.source('Scoop Data')).toHaveAttribute('href', 'https://scoopdata.io/');
		await expect(text.source('Scoop Data')).toHaveAttribute('target', '_blank');
	});

	test('each action reports action-selected once, by pointer and keyboard, and copies nothing itself', async ({ page }) => {
		const text = await openFinished(page);
		for (const name of actionNames.port) {
			await text.action(name).click();
		}
		await text.action('Copy').press('Enter');
		await text.action('Dislike').press('Space');
		await text.expectEvents([
			streamFinished,
			actionSelected('copy-text'),
			actionSelected('retry'),
			actionSelected('like'),
			actionSelected('dislike'),
			actionSelected('copy-text'),
			actionSelected('dislike'),
		]);
		// The toggle and the follow-ups fire nothing but their own.
		await text.sourcesToggle().click();
		await text.followUp(demoFollowUps[0]).press('Enter');
		await expect.poll(async () => (await text.events()).length).toBe(8);
		expect((await text.events()).at(-1)).toEqual(followUpSelected(demoFollowUps[0], 0));
	});

	test('event details are copies: a listener that changes one changes nothing in the element', async ({ page }) => {
		const text = await openFinished(page);
		await text.element.evaluate((element: BuiStreamingText) => {
			element.addEventListener('follow-up-selected', (event) => {
				event.detail.text = 'Changed';
				event.detail.index = 7;
			});
			element.addEventListener('action-selected', (event) => {
				Object.assign(event.detail, { action: 'changed' });
			});
		});
		await text.followUp(demoFollowUps[1]).click();
		await text.followUp(demoFollowUps[1]).click();
		await text.action('Like').click();
		await text.action('Like').click();
		await text.expectEvents([
			streamFinished,
			followUpSelected(demoFollowUps[1], 1),
			followUpSelected(demoFollowUps[1], 1),
			actionSelected('like'),
			actionSelected('like'),
		]);
		await expect(text.followUp(demoFollowUps[1])).toBeVisible();
	});

	test('stream-finished never fires inside a call of the host\'s, and fires again when the stream reopens', async ({ page }) => {
		// The clock is stopped, so each step below happens only when the test advances it.
		const text = await openPaused(page);
		const during = await text.element.evaluate((element: BuiStreamingText) => {
			const seen: string[] = [];
			element.addEventListener('stream-finished', () => seen.push('finished'));
			element.setContent([]);
			element.setSources([]);
			element.setFollowUps([]);
			element.setLabels({});
			element.streaming = true;
			element.streaming = false;
			return seen;
		});
		expect(during).toEqual([]);
		await text.clearEvents();
		await page.clock.runFor(1);
		await text.expectEvents([streamFinished]);

		// Appending after the finish reopens the stream: the actions wait again, then it finishes again.
		await text.appendTokens(words('One more line.'));
		await expectUnreachable(text, text.action('Copy'));
		await text.reveal(3);
		await text.expectText('One more line.');
		await text.expectEvents([streamFinished, streamFinished]);

		// So does setting streaming: nothing finishes until it is removed.
		await text.setStreaming(true);
		await expectUnreachable(text, text.action('Copy'));
		await page.clock.runFor(1000);
		await text.expectEvents([streamFinished, streamFinished]);
		await text.setStreaming(false);
		await page.clock.runFor(1);
		await text.expectEvents([streamFinished, streamFinished, streamFinished]);
		await text.action('Copy').click();
		await text.expectEvents([streamFinished, streamFinished, streamFinished, actionSelected('copy-text')]);
	});

	test('the streaming attribute holds the stream open after the last token shows', async ({ page }) => {
		const text = await openPaused(page);
		await text.element.evaluate((element: BuiStreamingText) => element.setAttribute('streaming', ''));
		expect(await text.element.evaluate((element: BuiStreamingText) => element.streaming)).toBe(true);
		await text.setContent(words('Waiting for more'));
		await text.reveal(3);
		await text.clearEvents();
		await page.clock.runFor(10000);
		await text.expectEvents([]);
		await expectUnreachable(text, text.action('Copy'));
		await text.element.evaluate((element: BuiStreamingText) => element.removeAttribute('streaming'));
		expect(await text.element.evaluate((element: BuiStreamingText) => element.streaming)).toBe(false);
		await page.clock.runFor(1);
		await text.expectEvents([streamFinished]);
		await expect(text.action('Copy')).toBeVisible();
	});

	test('the methods refuse input of the wrong shape and keep their state', async ({ page }) => {
		const text = await openFinished(page);
		const errors = await text.element.evaluate((element: BuiStreamingText) => {
			const attempts: Array<() => void> = [
				() => element.setContent('words' as unknown as []),
				() => element.setContent([{ text: 3 }] as unknown as []),
				() => element.setContent([null] as unknown as []),
				() => element.setContent([{ text: '', cite: 'yes' }] as unknown as []),
				() => element.setContent([{ text: '', cite: true, source: -1 }]),
				() => element.setContent([{ text: '', cite: true, source: 1.5 }]),
				() => element.setContent(new Array(2)),
				() => element.appendTokens([{ text: 'Fine' }, {}] as unknown as []),
				() => element.setSources([{ name: 'A', domain: 'a.example', href: 'https://a.example/' }] as unknown as []),
				() => element.setSources({} as unknown as []),
				() => element.setFollowUps(['Fine', 2] as unknown as []),
				() => element.setFollowUps(new Array<string>(1)),
				() => element.setLabels(null as unknown as object),
				() => element.setLabels({ sorces: 'Typo' } as unknown as object),
				() => element.setLabels({ likeLabel: 3 } as unknown as object),
				// A label names a control or a heading, so one that shows nothing is refused.
				() => element.setLabels({ likeLabel: ' ' }),
				() => element.setLabels({ sources: '\u200b' }),
			];
			return attempts.map((attempt) => {
				try {
					attempt();
					return 'no error';
				} catch (error) {
					return error instanceof TypeError ? 'TypeError' : String(error);
				}
			});
		});
		expect(errors).toEqual(Array(17).fill('TypeError'));
		await text.expectText(demoText);
		await expect(text.sourcesToggle()).toBeVisible();
		await expect(text.followUp(demoFollowUps[0])).toBeVisible();
		await expect(text.action('Like')).toBeVisible();
		await page.waitForTimeout(200);
		await text.expectEvents([streamFinished]);
	});

	test('the element keeps copies, so later changes to the host\'s arrays do not show', async ({ page }) => {
		const text = await openFinished(page);
		await text.setLabels({});
		await text.element.evaluate((element: BuiStreamingText) => {
			const tokens = [{ text: 'Kept' }, { text: 'as' }, { text: 'given.' }];
			const sources = [{ name: 'Kept source', domain: 'kept.example', href: 'https://kept.example/', image: '' }];
			const followUps = ['Kept follow-up'];
			element.setContent(tokens);
			element.setSources(sources);
			element.setFollowUps(followUps);
			tokens[0].text = 'Changed';
			tokens.push({ text: 'later' });
			sources[0].name = 'Changed source';
			followUps[0] = 'Changed follow-up';
		});
		await text.expectText('Kept as given.');
		await text.expectEvents([streamFinished, streamFinished]);
		await expect(text.followUp('Kept follow-up')).toBeVisible();
		await text.sourcesToggle('1 source').click();
		await expect(text.source('Kept source')).toBeVisible();
	});

	test('the element fills the width of its container', async ({ page }) => {
		const text = await openFinished(page);
		await expect.poll(async () => (await text.response.boundingBox())?.width).toBe(380);
		await text.element.evaluate((element) => {
			const host = document.createElement('section');
			host.setAttribute('aria-label', 'Wide host');
			host.style.width = '37.5rem';
			document.querySelector('main')?.append(host);
			host.append(element);
		});
		const wide = region(page, 'Wide host').getByRole('paragraph').first();
		await expect.poll(async () => (await wide.boundingBox())?.width).toBe(600);
	});

	test('tokens show as text, never as markup', async ({ page }) => {
		const text = await openFinished(page);
		await text.setContent([{ text: '<b>bold</b>' }, { text: '&amp;' }]);
		await text.expectText('<b>bold</b> &amp;');
		await expect(text.response.getByRole('strong')).toHaveCount(0);
	});

	test('before setContent the element shows nothing; data set before connection renders', async ({ page }) => {
		await openFinished(page);
		await page.evaluate((sources) => {
			const empty = document.createElement('section');
			empty.setAttribute('aria-label', 'No content');
			const idle = document.createElement('bui-streaming-text');
			idle.setSources(sources);
			idle.setFollowUps(['Never shown']);
			empty.append(idle);
			const early = document.createElement('section');
			early.setAttribute('aria-label', 'Early data');
			const element = document.createElement('bui-streaming-text');
			element.setSources(sources);
			element.setFollowUps(['Shown later']);
			element.setLabels({ likeLabel: 'Thumbs up' });
			element.setContent([{ text: 'Given' }, { text: 'early.' }]);
			early.append(element);
			document.querySelector('main')?.append(empty, early);
		}, demo.sources);
		const empty = region(page, 'No content');
		await expect(empty.locator('bui-streaming-text')).toBeAttached();
		await expect(empty.getByRole('button')).toHaveCount(0);
		await expect(empty.getByRole('paragraph')).toHaveCount(0);
		const early = region(page, 'Early data');
		await expect(early.getByRole('paragraph').first()).toHaveText('Given early.');
		await expect(early.getByRole('button', { name: 'Thumbs up' })).toBeVisible();
		await expect(early.getByRole('button', { name: 'Shown later' })).toBeVisible();
		await expect(early.getByRole('button', { name: '3 sources' })).toBeVisible();
	});

	test('only http: and https: sources are links, and blank entries are named by their fallback', async ({ page }) => {
		await openFinished(page);
		const example = region(page, 'Links that are not links, blank entries');
		const paragraph = example.locator('bui-streaming-text').getByRole('paragraph').first();
		await expect(paragraph.getByRole('link')).toHaveText(['plain.example', '']);
		await expect(paragraph.getByRole('link', { name: 'Untitled source', exact: true })).toHaveAttribute('href', 'https://blank.example/');
		// A blank source that is not a link cannot take a name, so it shows the fallback as text.
		await expect(paragraph.getByText('Untitled source', { exact: true })).toBeVisible();
		await example.getByRole('button', { name: '6 sources' }).click();
		const links = example.getByRole('link');
		await expect(links).toHaveCount(4);
		await expect(example.getByRole('link', { name: /^Plain link/ })).toHaveAttribute('href', 'http://plain.example/');
		await expect(example.getByRole('link', { name: 'Untitled source', exact: true })).toHaveCount(2);
		await expect(example.getByText('Untitled source', { exact: true })).toHaveCount(2);
		// Only http:, https: and image data: URLs load as images.
		const images = await example.locator('bui-streaming-text').evaluate((element) => [...element.shadowRoot?.querySelectorAll('img') ?? []]
			.map((image) => image.getAttribute('src')?.slice(0, 11) ?? null));
		expect(images).toContain(null);
		expect(images.filter((src) => src !== null && src !== 'data:image/')).toEqual([]);
		for (const name of ['Script link', 'File share', 'Relative link']) {
			await expect(example.getByText(name, { exact: true })).toBeVisible();
			await expect(example.getByRole('link', { name: new RegExp(`^${name}`) })).toHaveCount(0);
		}
		await expect(example.getByRole('button', { name: 'Blank follow-up', exact: true })).toBeVisible();
		await expect(example.getByRole('button', { name: 'Compare cones', exact: true })).toHaveCount(2);
	});

	test('repeated follow-ups are separate entries, reported by index', async ({ page }) => {
		const text = await openFinished(page);
		await text.setFollowUps(unusualData.followUps);
		await text.followUp('Compare cones').nth(1).click();
		await text.scope.getByRole('button', { name: 'Blank follow-up', exact: true }).click();
		await text.expectEvents([streamFinished, followUpSelected('Compare cones', 2), followUpSelected('\u200b', 1)]);
	});

	test('setLabels overrides every label, a later call starts from the defaults, and the default counts the sources', async ({ page }) => {
		const text = await openFinished(page);
		const example = region(page, 'Custom labels');
		for (const name of ['Copy the answer', 'Answer again', 'Helpful', 'Not helpful', 'Where this comes from']) {
			await expect(example.getByRole('button', { name, exact: true })).toBeVisible();
		}
		await expect(example.getByText('Ask next', { exact: true })).toBeVisible();

		await text.setLabels({ retryLabel: 'Try again' });
		await expect(text.action('Try again')).toBeVisible();
		await expect(text.action('Copy')).toBeVisible();
		await expect(text.sourcesToggle('3 sources')).toBeVisible();
		await expect(text.scope.getByText('Follow-ups', { exact: true })).toBeVisible();
		await text.setSources(unusualData.oneSource);
		await expect(text.sourcesToggle('1 source')).toBeVisible();
		await text.setSources([]);
		await expect(text.sourcesToggle('0 sources')).toBeVisible();
		await expect(text.chips).toHaveCount(0);
	});

	test('nodes are stable: replacing data of the same length keeps every node, with focus and the open list', async ({ page }) => {
		const text = await openFinished(page);
		await text.sourcesToggle().click();
		await mark(text.source('Trends Index'), 'second-source');
		await mark(text.followUp(demoFollowUps[1]), 'second-follow-up');
		await mark(text.chips.first(), 'chip');
		await text.followUp(demoFollowUps[1]).focus();

		await text.setFollowUps(['Which toppings sell best', 'Compare cups and cones']);
		await expect(text.followUp('Compare cups and cones')).toHaveAttribute('data-test-mark', 'second-follow-up');
		await expect(text.followUp('Compare cups and cones')).toBeFocused();

		await text.setSources([demo.sources[0], { ...demo.sources[1], name: 'Trends Monthly' }, demo.sources[2]]);
		await expect(text.source('Trends Monthly')).toHaveAttribute('data-test-mark', 'second-source');
		await expect(text.chips.first()).toHaveAttribute('data-test-mark', 'chip');
		await expect(text.sourcesToggle()).toHaveAttribute('aria-expanded', 'true');
		await expect(text.followUp('Compare cups and cones')).toBeFocused();

		// A label update rewrites no text it does not own, so a selection in the response or a list survives it.
		const textNodes = (): Promise<boolean> => text.scope.evaluate((scope) => {
			const held = (window as unknown as { heldText?: Text[] }).heldText;
			const element = scope.querySelector('bui-streaming-text');
			const walker = document.createTreeWalker(element?.shadowRoot ?? scope, NodeFilter.SHOW_TEXT);
			const nodes: Text[] = [];
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				if (node instanceof Text && /scoopdata\.io|Trends Monthly|Compare cups and cones/.test(node.data)) {
					nodes.push(node);
				}
			}
			(window as unknown as { heldText?: Text[] }).heldText = nodes;
			return held !== undefined && nodes.length >= 3 && held.length === nodes.length && held.every((node, index) => node === nodes[index]);
		});
		await textNodes();
		await text.setLabels({ retryLabel: 'Try again' });
		expect(await textNodes()).toBe(true);

		// Appending keeps the revealed tokens' nodes.
		await text.appendTokens(words('Sorbets follow.'));
		await text.expectText(`${demoText} Sorbets follow.`);
		await expect(text.chips.first()).toHaveAttribute('data-test-mark', 'chip');

		// The list stays open through a new stream, and shows again once it is finished.
		await text.setContent(demo.tokens.slice(-4));
		await expect(text.sourcesToggle()).toHaveAttribute('aria-expanded', 'true');
		await expect(text.source('Trends Monthly')).toBeVisible();
		await expect(text.source('Trends Monthly')).toHaveAttribute('data-test-mark', 'second-source');
	});

	test('when an update takes away the control that has focus, focus moves to the text', async ({ page }) => {
		const text = await openFinished(page);
		// setContent while an action has focus.
		await text.action('Retry').focus();
		await text.setContent(demo.tokens.slice(0, 3));
		expect(await text.focusPlace()).toBe('response');

		// A shorter list of follow-ups while the last has focus.
		await expect(text.followUp(demoFollowUps[1])).toBeVisible();
		await text.followUp(demoFollowUps[1]).focus();
		await text.setFollowUps([demoFollowUps[0]]);
		expect(await text.focusPlace()).toBe('response');

		// A focused source that stops being a link.
		await text.sourcesToggle().click();
		await text.source('Market Basket').focus();
		await text.setSources([demo.sources[0], demo.sources[1], { ...demo.sources[2], href: 'javascript:void 0' }]);
		expect(await text.focusPlace()).toBe('response');

		// Setting streaming while the toggle has focus.
		await text.sourcesToggle().focus();
		await text.setStreaming(true);
		expect(await text.focusPlace()).toBe('response');
		await text.setStreaming(false);

		// Focus elsewhere stays where it is.
		await expect(text.followUp(demoFollowUps[0])).toBeVisible();
		await text.followUp(demoFollowUps[0]).focus();
		await text.setSources([]);
		await text.setFollowUps([demoFollowUps[0], 'Another']);
		expect(await text.focusPlace()).toBe(`button ${demoFollowUps[0]}`);
	});

	test('a chip whose source is missing shows nothing until a source is there', async ({ page }) => {
		const text = await openFinished(page);
		await text.setSources([]);
		await expect(text.chips).toHaveCount(0);
		await text.expectText(demoText.replace(' scoopdata.io', ''));
		await text.setSources(demo.sources);
		await expect(text.chips).toHaveText(['scoopdata.io']);
	});

	for (const theme of themes) {
		test(`THEME-01 · three instances in a styled host each use their own tokens in the ${theme} theme`, async ({ page }) => {
			await openFinished(page, { theme });
			const instances = {
				'Unthemed': themeValue('--theme-bui-text-default', theme),
				'Container override': 'var(--global-bui-color-blue-788)',
				'Instance override': 'var(--global-bui-color-gray-247)',
			};
			const controls: string[] = [];
			for (const [name, color] of Object.entries(instances)) {
				const container = region(page, name);
				const paragraph = container.getByRole('paragraph').first();
				const [text] = await computeIn(page, [{ property: 'color', value: color }]);
				await expect(paragraph, `${name}: text`).toHaveCSS('color', text);
				// The styled host's own font family and size do not reach inside.
				await expect(paragraph).toHaveCSS('font-family', /^"?BUI Inter"?,/);
				await expect(paragraph).toHaveCSS('font-size', '13px');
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

test.describe('bui-streaming-text on detaching', () => {
	test.beforeEach(async ({ page }) => {
		await trackPending(page);
	});

	test('detaching mid-reveal leaves no timer or listener; reconnecting continues where it was, with one event per action', async ({ page }) => {
		const text = await StreamingTextDriver.open(page, 'catalog');
		await text.expectEvents([streamFinished]);
		// Only the fixture: the page's other instances go, so what is left is this one's.
		await page.evaluate(() => {
			for (const other of document.querySelectorAll('bui-streaming-text:not([data-example="fixture"])')) {
				other.remove();
			}
		});
		await expect.poll(() => pending(page)).toMatchObject({ timeouts: 0, frames: 0 });
		const connected = await pending(page);
		expect(connected.listeners).toBeGreaterThan(0);

		await text.setContent(demo.tokens);
		await expect.poll(() => text.shownText()).toMatch(/^Pistachio is/);
		const detached = await text.element.evaluate((element) => {
			const parent = element.parentElement;
			element.remove();
			(window as unknown as { detached: { parent: HTMLElement | null; element: Element } }).detached = { parent, element };
			return window.pendingWork?.();
		});
		expect(detached).toEqual({ timeouts: 0, frames: 0, observed: 0, listeners: 0 });
		await page.waitForTimeout(500);
		expect(await pending(page)).toEqual({ timeouts: 0, frames: 0, observed: 0, listeners: 0 });
		await text.expectEvents([streamFinished]);

		// Reconnected twice: the reveal continues, finishes once, and each action reports once.
		await page.evaluate(() => {
			const { parent, element } = (window as unknown as { detached: { parent: HTMLElement; element: Element } }).detached;
			parent.append(element);
			element.remove();
			parent.append(element);
		});
		expect((await pending(page)).listeners).toBe(connected.listeners);
		await text.expectText(demoText);
		await text.expectEvents([streamFinished, streamFinished]);
		await text.followUp(demoFollowUps[0]).click();
		await text.action('Retry').click();
		await text.expectEvents([streamFinished, streamFinished, followUpSelected(demoFollowUps[0], 0), actionSelected('retry')]);
		await expect.poll(() => pending(page)).toMatchObject({ timeouts: 0, frames: 0 });
	});
});

test.describe('bui-streaming-text with reduced motion', () => {
	test.use({ contextOptions: { reducedMotion: 'reduce' } });

	test('every token shows at once, with the page\'s timers stopped, and the stream finishes without the 55ms pace', async ({ page }) => {
		const text = await openPaused(page);
		await text.setContent(demo.tokens);
		await text.expectText(demoText);
		await text.clearEvents();
		await page.clock.runFor(0);
		await text.expectEvents([streamFinished]);
		await text.action('Copy').click();
		await text.expectEvents([streamFinished, actionSelected('copy-text')]);

		// Appended tokens show at once too.
		await text.setStreaming(true);
		await text.appendTokens(words('And more.'));
		await text.expectText(`${demoText} And more.`);
	});

	test('the follow-ups appear without their 90ms stagger', async ({ page }) => {
		const text = await openFinished(page);
		for (const name of demoFollowUps) {
			await expect(text.followUp(name)).toHaveCSS('animation-delay', '0s');
		}
	});
});
