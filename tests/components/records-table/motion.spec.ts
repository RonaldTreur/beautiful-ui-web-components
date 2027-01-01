// Paired RecordsTable motion. Each test reads the transitions that one action
// starts on the React reference and on the catalog page, and checks that the
// port has the reference's durations and timing functions. Runs in Chromium,
// Firefox and WebKit.

import { type Browser, expect, test } from '@playwright/test';
import { RecordsTableDriver, sides } from '../../drivers/records-table.ts';
import { animationsDone, holdNewMotion, runningMotion } from '../../support/animations.ts';

const easeOut = 'ease-out';
const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';

/** The kinds of transition `act` starts on each side, without repeats: every cell of a row starts the same one. */
async function read(browser: Browser, act: (table: RecordsTableDriver) => Promise<void>, prepare?: (table: RecordsTableDriver) => Promise<void>) {
	const result: string[][] = [];
	for (const side of sides) {
		const page = await browser.newPage();
		const table = await RecordsTableDriver.open(page, side);
		await prepare?.(table);
		await animationsDone(page);
		await holdNewMotion(table.scope);
		await act(table);
		const kinds = async () => [...new Set((await runningMotion(table.scope)).map(({ kind, duration, delay, easing }) => `${kind} ${duration}ms ${delay}ms ${easing}`))];
		await expect.poll(async () => (await kinds()).length).toBeGreaterThan(0);
		result.push(await kinds());
		await page.close();
	}
	return result;
}

test.describe('RecordsTable motion', () => {
	test('a selected row takes its tint over 120ms and its checkbox over 140ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, (table) => table.checkbox('Aurora Scoops — Reykjavík').press('Space'), async (table) => {
			await table.row('Aurora Scoops').hover();
		});
		for (const kind of [`transition background-color 120ms 0ms ${easeOut}`, `transition background-color 140ms 0ms ${easeOut}`]) {
			expect(reference).toContain(kind);
			expect(port).toContain(kind);
		}
	});

	test('the sort arrow turns over 160ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, (table) => table.sortButton('Last interaction').press('Enter'), async (table) => {
			await table.reveal('Last interaction');
			await table.sortButton('Last interaction').press('Enter');
		});
		const turn = `transition transform 160ms 0ms ${strong}`;
		expect(reference).toContain(turn);
		expect(port).toContain(turn);
	});

	test('the sort arrow shows over 120ms, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, (table) => table.sortButton('Last interaction').dispatchEvent('click'), (table) => table.page.mouse.move(0, 0));
		const show = `transition opacity 120ms 0ms ${easeOut}`;
		expect(reference).toContain(show);
		expect(port).toContain(show);
	});

	const openPanel = (table: RecordsTableDriver): Promise<void> => table.openPanel('Categories');
	// A test each: every one loads both pages, and four of those take a slow browser its whole time limit.
	const steps: Array<[name: string, kind: string, act: (table: RecordsTableDriver) => Promise<void>, prepare?: (table: RecordsTableDriver) => Promise<void>]> = [
		['the panel comes in over 160ms', `animation 160ms 0ms ${strong}`, openPanel],
		['a picker comes in over 140ms', `animation 140ms 0ms ${strong}`, (table) => table.choice('Type').press('Enter'), openPanel],
		['"More settings" comes in over 160ms', `animation 160ms 0ms ${strong}`, (table) => table.action('More settings').press('Enter'), openPanel],
		['the menu for a new column comes in over 160ms', `animation 160ms 0ms ${strong}`, (table) => table.openMenu('New property')],
		['the menu of the table comes in over 160ms', `animation 160ms 0ms ${strong}`, (table) => table.openMenu('Table options')],
		['a switch moves over 150ms', 'transition background-color 150ms 0ms cubic-bezier(0.4, 0, 0.2, 1)', (table) => table.panelSwitch('Grounding').press('Enter'), openPanel],
	];
	for (const [name, kind, act, prepare] of steps) {
		test(`${name}, as upstream's does`, async ({ browser }) => {
			const [reference, port] = await read(browser, act, prepare);
			expect(reference).toContain(kind);
			expect(port).toContain(kind);
		});
	}

	test('the dot of a calculating cell pulses every 1.1s, the same on both sides', async ({ browser }) => {
		const [reference, port] = await read(browser, (table) => table.action('Go calculate').press('Enter'), (table) => table.openPanel('Links'));
		const pulse = (kinds: string[]) => kinds.filter((kind) => kind.startsWith('animation 1100ms'));
		expect(pulse(reference)).toHaveLength(1);
		expect(pulse(port)).toEqual(pulse(reference));
	});
});
