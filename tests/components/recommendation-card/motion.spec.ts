// Paired RecommendationCard motion. Each test reads the animations and
// transitions that one press starts on the React reference and on the catalog
// page, and checks that the port's are the reference's: the same durations and
// timing functions. Runs in Chromium, Firefox and WebKit.

import { type Browser, expect, test } from '@playwright/test';
import { RecommendationCardDriver, sides } from '../../drivers/recommendation-card.ts';
import { type RunningMotion, animationsDone, holdNewMotion, runningMotion } from '../../support/animations.ts';
import { demo } from './dataset.ts';

const link = 'cubic-bezier(0.16, 1, 0.3, 1)';
const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';
const standard = 'cubic-bezier(0.4, 0, 0.2, 1)';

/** What `act` starts on each side, once `prepare` has run and its motion has ended. */
async function read(
	browser: Browser,
	act: (card: RecommendationCardDriver) => Promise<RunningMotion[]>,
	prepare?: (card: RecommendationCardDriver) => Promise<void>,
): Promise<RunningMotion[][]> {
	const result: RunningMotion[][] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const card = await RecommendationCardDriver.open(page, side);
		await prepare?.(card);
		// The pointer leaves first, so the hover it ends has faded before the press.
		await page.mouse.move(0, 0);
		await animationsDone(page);
		result.push(await act(card));
		await page.close();
	}
	return result;
}

const press = (name: string) => (card: RecommendationCardDriver): Promise<RunningMotion[]> => runningMotion(card.scope, name);
const open = (card: RecommendationCardDriver): Promise<void> => card.alternatives.click();

const drawer = [
	{ target: 'other', kind: 'transition grid-template-rows', duration: 300, delay: 0, easing: link },
	{ target: 'other', kind: 'transition opacity', duration: 300, delay: 0, easing: link },
];
const fade = { target: 'other', kind: 'animation', duration: 180, delay: 0, easing: 'ease-out' };
const width = { target: 'other', kind: 'transition width', duration: 200, delay: 0, easing: strong };

/** A bar of the meter changes color over 300ms. */
const isBar = ({ kind, duration, easing }: RunningMotion): boolean => kind === 'transition background-color' && duration === 300 && easing === standard;

test.describe('RecommendationCard motion', () => {
	test('the drawer opens and closes over 300ms, the same on both sides', async ({ browser }) => {
		for (const prepare of [undefined, open]) {
			const [reference, port] = await read(browser, press('Alternatives'), prepare);
			expect(port).toEqual(reference);
			// The button's own surface changes too.
			expect(port.filter(({ target }) => target === 'other')).toEqual(drawer);
		}
	});

	test('a pick fades the text and the button\'s text in, eases its width and recolors the bars, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, press('Switch to Vanilla MadagascarNeeds review'), open);
		expect(port).toEqual(reference);
		expect(port.filter(({ kind }) => kind === 'animation')).toEqual([fade, fade]);
		expect(port.filter(({ kind }) => kind === 'transition width')).toEqual([width]);
		// Three bars were green: two turn orange and one goes out.
		expect(port.filter(isBar)).toHaveLength(3);
	});

	test('accepting fades only the button\'s text in, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, press('Accept'));
		expect(port).toEqual(reference);
		expect(port.filter(({ kind }) => kind === 'animation')).toEqual([fade]);
		expect(port.filter(({ kind }) => kind === 'transition width')).toEqual([width]);
	});

	test('a text the host changes under the same key does not fade, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, async (card) => {
			await holdNewMotion(card.scope);
			await card.setOptions(demo.options.map((option) => ({ ...option, body: 'Changed.' })));
			await expect(card.body).toHaveText('Changed.');
			return runningMotion(card.scope);
		});
		expect(port).toEqual(reference);
		expect(port).toEqual([]);
	});
});
