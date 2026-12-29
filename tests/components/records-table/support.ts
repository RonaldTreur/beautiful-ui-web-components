// Helpers shared by the tests of RecordsTable in the stage, on the reference
// route and on the catalog page. They locate by role and accessible name and
// measure geometry, so they work on both without knowing either's DOM.

import { type Locator, type Page, test as base, expect } from '@playwright/test';
import { sixteenRows, stageLabels } from './dataset.ts';
import { sixteenRowsExpected } from './expected.ts';

/** Playwright's test, failing any test whose page throws an uncaught error. */
export const test = base.extend<{ pageErrors: void }>({
	pageErrors: [async ({ page }, use) => {
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await use();
		expect(errors, 'errors thrown by the page').toEqual([]);
	}, { auto: true }],
});

declare global {
	interface Window {
		/** Listeners on window and document that are added and not removed yet. */
		__buiListeners?: Map<string, Set<unknown>>;
		/** The pointerId of the latest pointerdown anywhere on the page. */
		__buiPointerId?: number;
		/** How many times requestAnimationFrame has been called. */
		__buiFrames?: number;
	}
}

/**
 * Before any page script runs, records every listener added to and removed
 * from window and document, every requestAnimationFrame call, and the
 * pointerId of each pointerdown. The probe's own pointerdown listener is added
 * before the recording starts, so it is not counted.
 */
export async function installProbe(page: Page): Promise<void> {
	await page.addInitScript(() => {
		window.addEventListener('pointerdown', (event) => {
			window.__buiPointerId = event.pointerId;
		}, true);

		const live = new Map<string, Set<unknown>>();
		window.__buiListeners = live;
		const keyOf = (target: string, type: string, options?: boolean | EventListenerOptions): string =>
			`${target} ${type}${(typeof options === 'boolean' ? options : options?.capture) ? ' capture' : ''}`;
		for (const [name, target] of [['window', window], ['document', document]] as const) {
			const add = target.addEventListener.bind(target);
			const remove = target.removeEventListener.bind(target);
			target.addEventListener = (type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
				const key = keyOf(name, type, options);
				live.set(key, (live.get(key) ?? new Set()).add(listener));
				add(type, listener, options);
			};
			target.removeEventListener = (type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions) => {
				live.get(keyOf(name, type, options))?.delete(listener);
				remove(type, listener, options);
			};
		}

		window.__buiFrames = 0;
		const requestFrame = window.requestAnimationFrame.bind(window);
		window.requestAnimationFrame = (callback: FrameRequestCallback): number => {
			window.__buiFrames = (window.__buiFrames ?? 0) + 1;
			return requestFrame(callback);
		};
	});
}

/** The listeners on window and document that are still attached, sorted. */
export async function liveListeners(page: Page): Promise<string[]> {
	return page.evaluate(() => [...window.__buiListeners ?? []]
		.filter(([, listeners]) => listeners.size > 0)
		.map(([key, listeners]) => `${key} ×${listeners.size}`)
		.sort());
}

/** The pointerId of the latest pointerdown. */
export async function lastPointerId(page: Page): Promise<number> {
	const id = await page.evaluate(() => window.__buiPointerId);
	if (id === undefined) {
		throw new Error('No pointerdown was recorded. Call installProbe() before page.goto().');
	}
	return id;
}

/** Whether animation frames are still being requested after the page settles. */
export async function framesStillRequested(page: Page): Promise<boolean> {
	const count = (): Promise<number> => page.evaluate(() => window.__buiFrames ?? 0);
	await page.waitForTimeout(100);
	const before = await count();
	await page.waitForTimeout(200);
	return (await count()) !== before;
}

export interface CursorAndSelection {
	/** The computed cursor, which inherits. */
	readonly cursor: string;
	/**
	 * Whether the element or an ancestor, across shadow boundaries, has
	 * `user-select: none`. The property does not inherit, so its computed value
	 * on the element alone says nothing about text selection there.
	 */
	readonly selectionBlocked: boolean;
	/** Inline styles a script wrote on the element, as upstream's resize does on <body>. */
	readonly inlineCursor: string;
	readonly inlineUserSelect: string;
}

function readCursorAndSelection(element: Element): CursorAndSelection {
	let selectionBlocked = false;
	for (let node: Element | null = element; node; node = node.parentElement ?? (node.getRootNode() as ShadowRoot).host ?? null) {
		const computed = getComputedStyle(node);
		if ((computed.getPropertyValue('user-select') || computed.getPropertyValue('-webkit-user-select')) === 'none') {
			selectionBlocked = true;
		}
	}
	const inline = element instanceof HTMLElement ? element.style : null;
	return {
		cursor: getComputedStyle(element).cursor,
		selectionBlocked,
		inlineCursor: inline?.cursor ?? '',
		inlineUserSelect: inline?.getPropertyValue('user-select') ?? '',
	};
}

/** Cursor and text selection styles of the document's <body>. */
export async function documentStyles(page: Page): Promise<CursorAndSelection> {
	return page.locator('body').evaluate(readCursorAndSelection);
}

/** Cursor and text selection styles of one element, such as a table cell. */
export async function elementStyles(locator: Locator): Promise<CursorAndSelection> {
	return locator.evaluate(readCursorAndSelection);
}

export interface StageLocators {
	readonly host: Locator;
	readonly region: Locator;
	readonly outside: Locator;
	readonly remove: Locator;
	/** The header whose panel opens, and its button. */
	readonly header: Locator;
	readonly trigger: Locator;
	readonly resizedHeader: Locator;
	readonly handle: Locator;
	readonly firstCell: Locator;
}

export function stageLocators(page: Page): StageLocators {
	return {
		host: page.getByRole('region', { name: stageLabels.host }),
		region: page.getByLabel(sixteenRows.label, { exact: true }),
		outside: page.getByRole('textbox', { name: stageLabels.outside }),
		remove: page.getByRole('button', { name: stageLabels.remove }),
		header: page.getByRole('columnheader', { name: sixteenRowsExpected.menuTriggerName }),
		trigger: page.getByRole('button', { name: sixteenRowsExpected.menuTriggerName, exact: true }),
		resizedHeader: page.getByRole('columnheader', { name: sixteenRowsExpected.resizeColumnName }),
		handle: page.getByRole('separator', { name: sixteenRowsExpected.resizeHandleName }),
		firstCell: page.getByRole('cell', { name: sixteenRowsExpected.firstCell, exact: true }),
	};
}

/**
 * Scrolls the stage so the menu column's header sits 8px above the bottom of
 * the scrolling host, near the bottom of the viewport, and scrolls the table's
 * own region to its right end, so the header is at the region's right side.
 */
export async function revealHeaderAtBottomRight({ host, region, header }: StageLocators): Promise<void> {
	await expect(header).toBeAttached();
	await region.evaluate((element) => {
		element.scrollLeft = element.scrollWidth;
	});
	const headerBox = await box(header);
	const hostBox = await box(host);
	await host.evaluate((element, delta) => {
		element.scrollTop += delta;
	}, headerBox.y + headerBox.height - (hostBox.y + hostBox.height - 8));
}

/** Waits for every running animation on the page, such as a menu's entrance, to finish. */
export async function settleAnimations(page: Page): Promise<void> {
	await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
}

export async function box(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
	const result = await locator.boundingBox();
	if (!result) {
		throw new Error(`${locator} has no box.`);
	}
	return result;
}

/**
 * What keeps an open menu from being usable next to its trigger. Empty when it
 * is inside the viewport, beside the trigger on the side placement chose,
 * overlapping the trigger horizontally, and the topmost element at each of
 * its corners, so nothing clips or covers it.
 */
export async function placementProblems(page: Page, menu: Locator, trigger: Locator): Promise<string[]> {
	const viewport = page.viewportSize();
	if (!viewport) {
		throw new Error('The page has no viewport size.');
	}
	const m = await box(menu);
	const t = await box(trigger);
	const { menuGap } = sixteenRowsExpected;
	const problems: string[] = [];
	if (m.x < 0 || m.y < 0 || m.x + m.width > viewport.width || m.y + m.height > viewport.height) {
		problems.push(`outside the viewport: ${JSON.stringify(m)}`);
	}
	const below = Math.abs(m.y - (t.y + t.height + menuGap)) <= 1;
	const above = Math.abs(m.y + m.height - (t.y - menuGap)) <= 1;
	if (!below && !above) {
		problems.push(`not ${menuGap}px above or below the trigger: menu ${JSON.stringify(m)}, trigger ${JSON.stringify(t)}`);
	}
	if (m.x >= t.x + t.width || m.x + m.width <= t.x) {
		problems.push('not beside the trigger horizontally');
	}
	const covered = await menu.evaluate((element) => {
		const rect = element.getBoundingClientRect();
		const root = element.getRootNode() as Document | ShadowRoot;
		// Far enough inside to miss the rounded corners.
		const inset = 12;
		const corners: [number, number][] = [
			[rect.left + inset, rect.top + inset],
			[rect.right - inset, rect.top + inset],
			[rect.left + inset, rect.bottom - inset],
			[rect.right - inset, rect.bottom - inset],
		];
		return corners.filter(([x, y]) => {
			const hit = root.elementFromPoint(x, y);
			return !hit || !element.contains(hit);
		}).map(([x, y]) => `${Math.round(x)},${Math.round(y)}`);
	});
	if (covered.length > 0) {
		problems.push(`clipped or covered at ${covered.join(' ')}`);
	}
	return problems;
}

/** Waits until the menu sits usably beside its trigger, past its entrance animation. */
export async function expectUsablePlacement(page: Page, menu: Locator, trigger: Locator): Promise<void> {
	await expect.poll(() => placementProblems(page, menu, trigger)).toEqual([]);
}

/** Presses the mouse on the middle of `handle`. Returns that point. */
export async function pressHandle(page: Page, handle: Locator): Promise<{ x: number; y: number }> {
	const { x, y, width, height } = await box(handle);
	const point = { x: x + width / 2, y: y + height / 2 };
	await page.mouse.move(point.x, point.y);
	await page.mouse.down();
	return point;
}
