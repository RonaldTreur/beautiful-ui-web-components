import { expect, test } from '@playwright/test';
import { defineElements, openBasePage, type PageProblems } from './support.ts';

let problems: PageProblems;

test.beforeEach(async ({ page }) => {
	problems = await openBasePage(page);
	await defineElements(page, 'lifecycle');
});

test.afterEach(() => {
	expect(problems.errors).toEqual([]);
});

test('BASE-01: data set before connection, while detached and across two reconnections renders its latest state and one interaction emits one event', async ({ page }) => {
	const status = page.getByRole('status');
	const element = await page.evaluateHandle(() => {
		const created = document.createElement('test-base-lifecycle');
		window.baseEvents = [];
		created.addEventListener('test-activated', (event) => {
			window.baseEvents?.push(event instanceof CustomEvent ? String(event.detail.label) : '');
		});
		created.label = 'First';
		document.querySelector('main')?.append(created);
		return created;
	});
	await expect(status).toHaveText('First');
	const button = await page.getByRole('button', { name: 'Activate' }).elementHandle();

	// Detached work stays stopped: a change while detached does not render, and
	// the retained button does nothing.
	const rendersWhileDetached = await element.evaluate((created) => {
		created.remove();
		const before = created.renderCount;
		created.label = 'Second';
		return created.renderCount - before;
	});
	expect(rendersWhileDetached).toBe(0);
	await button?.evaluate((detachedButton) => {
		if (detachedButton instanceof HTMLElement) {
			detachedButton.click();
		}
	});
	expect(await page.evaluate(() => window.baseEvents)).toEqual([]);

	await element.evaluate((created) => document.querySelector('main')?.append(created));
	await expect(status).toHaveText('Second');

	await element.evaluate((created) => {
		created.remove();
		created.label = 'Third';
		document.querySelector('main')?.append(created);
	});
	await expect(status).toHaveText('Third');

	await page.getByRole('button', { name: 'Activate' }).click();
	expect(await page.evaluate(() => window.baseEvents)).toEqual(['Third']);
});

test('attribute changes before connection, while detached and after reattachment end in the latest state', async ({ page }) => {
	const status = page.getByRole('status');
	const element = await page.evaluateHandle(() => {
		const created = document.createElement('test-base-lifecycle');
		created.setAttribute('label', 'Before');
		document.querySelector('main')?.append(created);
		return created;
	});
	await expect(status).toHaveText('Before');

	await element.evaluate((created) => {
		created.remove();
		created.setAttribute('label', 'Detached');
		document.querySelector('main')?.append(created);
	});
	await expect(status).toHaveText('Detached');

	await element.evaluate((created) => created.setAttribute('label', 'Reattached'));
	await expect(status).toHaveText('Reattached');
});

test('a bound attribute written while connecting is rendered', async ({ page }) => {
	await page.evaluate(() => {
		document.querySelector('main')?.append(document.createElement('test-base-connect-write'));
	});
	await expect(page.getByRole('status')).toHaveText('State connected');
});

test('a bound attribute written during the first render renders once that render returns, without re-entering it', async ({ page }) => {
	await page.evaluate(() => {
		document.querySelector('main')?.append(document.createElement('test-base-normalize'));
	});
	await expect(page.getByRole('status')).toHaveCount(1);
	await expect(page.getByRole('status')).toHaveText('Fallback');
});

test('a render that never stops changing bound attributes is reported instead of looping', async ({ page }) => {
	await page.evaluate(() => {
		document.querySelector('main')?.append(document.createElement('test-base-runaway'));
	});
	await expect.poll(() => problems.errors).toEqual([
		'<test-base-runaway> kept changing its bound attributes while rendering. Stopped after 10 renders.',
	]);
	problems.errors.length = 0;
});

test('detaching after a failed first render still runs the disconnect cleanup', async ({ page }) => {
	const element = await page.evaluateHandle(() => {
		const created = document.createElement('test-base-render-failure');
		document.querySelector('main')?.append(created);
		return created;
	});
	await expect.poll(() => problems.errors).toEqual(['Missing required attribute `name` on <test-base-render-failure>.']);
	problems.errors.length = 0;

	const pings = await element.evaluate((created) => {
		created.remove();
		window.dispatchEvent(new Event('test-base-ping'));
		return created.pings;
	});
	expect(pings).toBe(0);
});

test('moving the element during its first render neither re-enters the render nor sets up twice', async ({ page }) => {
	const result = await page.evaluate(() => {
		const main = document.querySelector('main');
		const first = document.createElement('section');
		const second = document.createElement('section');
		first.setAttribute('aria-label', 'First section');
		second.setAttribute('aria-label', 'Second section');
		main?.append(first, second);

		const element = document.createElement('test-base-move');
		element.addEventListener('test-base-first-render', () => second.append(element), { once: true });
		first.append(element);
		return {
			maxDepth: element.maxDepth,
			connects: element.connects,
			disconnects: element.disconnects,
		};
	});
	expect(result).toEqual({ maxDepth: 1, connects: 1, disconnects: 1 });
	await expect(page.getByRole('region', { name: 'Second section' }).getByRole('status')).toHaveText('Rendered in Second section');
});

test('removing the element before a render that asked for another pass returns stops that pass', async ({ page }) => {
	const result = await page.evaluate(() => {
		const element = document.createElement('test-base-remove-during-render');
		element.addEventListener('test-base-normalized', () => element.remove(), { once: true });
		document.querySelector('main')?.append(element);
		window.dispatchEvent(new Event('test-base-ping'));
		return { log: element.log, pings: element.pings };
	});
	expect(result).toEqual({ log: ['render', 'disconnect'], pings: 0 });
});

test('a render that writes back an unchanged bound value settles', async ({ page }) => {
	await page.evaluate(() => {
		document.querySelector('main')?.append(document.createElement('test-base-normalize-always'));
	});
	await expect(page.getByRole('status')).toHaveText('Fallback');
});

test('a failed render that the host answers by moving the element and supplying data sets up the new connection', async ({ page }) => {
	const element = await page.evaluateHandle(() => {
		const main = document.querySelector('main');
		const first = document.createElement('section');
		const second = document.createElement('section');
		first.setAttribute('aria-label', 'First section');
		second.setAttribute('aria-label', 'Second section');
		main?.append(first, second);

		const created = document.createElement('test-base-move-and-correct');
		created.addEventListener('test-base-missing-name', () => {
			second.append(created);
			created.setAttribute('name', 'Ready');
		}, { once: true });
		first.append(created);
		return created;
	});

	await expect(page.getByRole('region', { name: 'Second section' }).getByRole('status')).toHaveText('Ready');
	expect(await element.evaluate((created) => created.log)).toEqual(['render', 'disconnect', 'render', 'connect']);
	await expect.poll(() => problems.errors).toEqual(['Missing required attribute `name` on <test-base-move-and-correct>.']);
	problems.errors.length = 0;
});

test('a connection callback that arrives after the element was removed starts no work', async ({ page }) => {
	const result = await page.evaluate(() => {
		const parent = document.createElement('test-base-removing-parent');
		const child = document.createElement('test-base-remove-during-render');
		parent.append(child);
		document.querySelector('main')?.append(parent);
		window.dispatchEvent(new Event('test-base-ping'));
		return { childConnected: child.isConnected, log: child.log, pings: child.pings };
	});
	expect(result).toEqual({ childConnected: false, log: ['disconnect'], pings: 0 });
});

test('removing an absent bound attribute through its property after setup does not render', async ({ page }) => {
	const element = await page.evaluateHandle(() => {
		const created = document.createElement('test-base-lifecycle');
		document.querySelector('main')?.append(created);
		return created;
	});
	await expect(page.getByRole('status')).toHaveText('Empty');

	const extraRenders = await element.evaluate((created) => {
		const before = created.renderCount;
		// Typed callers cannot pass null. Plain JavaScript callers can.
		Reflect.set(created, 'label', null);
		return created.renderCount - before;
	});
	expect(extraRenders).toBe(0);
});

declare global {
	interface Window {
		baseEvents?: string[];
	}
}
