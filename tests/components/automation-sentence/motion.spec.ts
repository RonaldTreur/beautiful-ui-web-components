// Paired AutomationSentence motion. Each test reads the animations and
// transitions that one action starts on the React reference and on the catalog
// page, and checks that the port's are the reference's: the same durations,
// delays and timing functions. Runs in Chromium, Firefox and WebKit.

import { type Browser, expect, test } from '@playwright/test';
import { AutomationSentenceDriver, sides } from '../../drivers/automation-sentence.ts';
import { type RunningMotion, animationsDone, holdNewMotion, runningMotion } from '../../support/animations.ts';

const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';
const motion = (kind: string, duration: number, easing: string, target = 'other', delay = 0): RunningMotion => ({ target, kind, duration, delay, easing });

/** What `act` starts on each side, once `prepare` has run and its motion has ended. */
async function read(
	browser: Browser,
	prepare: (card: AutomationSentenceDriver) => Promise<void>,
	act: (card: AutomationSentenceDriver) => Promise<void>,
	reducedMotion: 'reduce' | 'no-preference' = 'no-preference',
): Promise<RunningMotion[][]> {
	const result: RunningMotion[][] = [];
	for (const side of sides) {
		const page = await browser.newPage({ reducedMotion });
		const card = await AutomationSentenceDriver.open(page, side);
		await prepare(card);
		await animationsDone(page);
		await holdNewMotion(card.scope);
		await act(card);
		await expect.poll(async () => (await runningMotion(card.scope)).length).toBeGreaterThan(0);
		result.push(await runningMotion(card.scope));
		await page.close();
	}
	return result;
}

const ready = (card: AutomationSentenceDriver): Promise<void> => card.writeReady();

const start = async (card: AutomationSentenceDriver): Promise<void> => {
	await card.field.focus();
	await card.page.keyboard.type('When a f');
};

/** The highlight of a list glides unseen while its list opens, on the port from where it was before. */
const withoutHighlight = (list: RunningMotion[]): RunningMotion[] => list.filter(({ kind }) => !/transition (top|height|opacity)$/.test(kind));

test.describe('AutomationSentence motion', () => {
	test('a new tag pops in over 200ms with one sheen of 520ms, and its words roll in over 220ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, start, (card) => card.page.keyboard.press('Tab'));
		expect(port).toEqual(reference);
		const tag = 'button Trigger: a freezer runs warm. Change or remove';
		expect(port).toEqual(expect.arrayContaining([
			motion('animation', 200, strong, tag),
			motion('animation', 520, 'ease-out', tag, 80),
			motion('animation', 220, strong),
		]));
	});

	test('a tag that takes another phrase rolls its words again and does not pop, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, async (card) => {
			await ready(card);
			await card.tag('open a Linear').focus();
			await card.page.keyboard.press('Enter');
			await card.page.keyboard.press('ArrowUp');
			await animationsDone(card.page);
		}, (card) => card.page.keyboard.press('Enter'));
		expect(port).toContainEqual(motion('animation', 220, strong));
		expect(port.filter(({ kind }) => kind === 'animation')).toEqual(reference.filter(({ kind }) => kind === 'animation'));
		expect(port.filter(({ kind }) => kind === 'animation')).toHaveLength(1);
	});

	test('the list fades in over 160ms and a tag\'s menu pops in over 180ms, the same on both sides', async ({ browser }) => {
		const [list, portList] = await read(browser, (card) => card.field.focus(), (card) => card.page.keyboard.type('#'));
		expect(withoutHighlight(portList)).toEqual(withoutHighlight(list));
		expect(portList).toContainEqual(motion('animation', 160, strong));
		const [menu, portMenu] = await read(browser, async (card) => {
			await ready(card);
			await card.tag('open a Linear').focus();
		}, (card) => card.page.keyboard.press('Enter'));
		expect(withoutHighlight(portMenu)).toEqual(withoutHighlight(menu));
		expect(portMenu).toContainEqual(motion('animation', 180, strong));
	});

	test('the highlight glides between the rows of both lists over 220ms, the same on both sides', async ({ browser }) => {
		const down = (card: AutomationSentenceDriver): Promise<void> => card.page.keyboard.press('ArrowDown');
		for (const prepare of [
			async (card: AutomationSentenceDriver) => {
				await card.field.focus();
				await card.page.keyboard.type('#');
			},
			async (card: AutomationSentenceDriver) => {
				await ready(card);
				await card.openMenu('a freezer');
			},
		]) {
			const [reference, port] = await read(browser, prepare, down);
			expect(port).toEqual(reference);
			expect(port).toContainEqual(motion('transition top', 220, strong));
		}
	});

	test('the switch fades in over 200ms, and its knob moves over 200ms, the same on both sides', async ({ browser }) => {
		const [on, portOn] = await read(browser, ready, (card) => card.page.keyboard.press('Enter'));
		expect(portOn).toContainEqual(motion('animation', 200, strong));
		expect(portOn.filter(({ kind }) => kind === 'animation')).toEqual(on.filter(({ kind }) => kind === 'animation'));
		const [off, portOff] = await read(browser, async (card) => {
			await ready(card);
			await card.page.keyboard.press('Enter');
			await card.switch.focus();
		}, (card) => card.page.keyboard.press('Enter'));
		expect(portOff).toEqual(off);
		expect(portOff).toContainEqual(motion('transition transform', 200, strong));
	});

	test('with reduced motion the same states are reached without waiting, and a tag has no sheen', async ({ browser }) => {
		for (const side of sides) {
			const page = await browser.newPage({ reducedMotion: 'reduce' });
			const card = await AutomationSentenceDriver.open(page, side);
			await start(card);
			await page.keyboard.press('Tab');
			// What still runs is capped to an instant by the page's rule on both sides.
			await expect.poll(async () => (await runningMotion(card.scope)).filter(({ duration }) => duration > 1)).toEqual([]);
			await card.complete(', op');
			await card.openMenu('open a Linear issue');
			await card.choice('draft a reply').click();
			await page.keyboard.press('Enter');
			await expect(card.switch).toBeChecked();
			await card.expectSentence('When [a freezer runs warm], [draft a reply] ');
			expect((await runningMotion(card.scope)).filter(({ duration, delay }) => duration > 1 || delay > 1)).toEqual([]);
			await page.close();
		}
	});
});
