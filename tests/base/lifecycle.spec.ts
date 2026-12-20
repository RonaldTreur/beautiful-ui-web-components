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

	const rendersWhileDetached = await element.evaluate((created) => {
		created.remove();
		const before = created.renderCount;
		created.setAttribute('label', 'Detached');
		const renders = created.renderCount - before;
		document.querySelector('main')?.append(created);
		return renders;
	});
	expect(rendersWhileDetached).toBe(0);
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
	const status = page.getByRole('status');
	await expect(status).toHaveCount(1);
	// Exact text: the first render shows the label before trimming it, so only the second render shows it trimmed.
	expect(await status.evaluate((node) => node.textContent)).toBe('Fallback');
});

test('an update that settles within nine renders finishes', async ({ page }) => {
	const renders = await page.evaluate(() => {
		const element = document.createElement('test-base-count-up');
		element.limit = 8;
		document.querySelector('main')?.append(element);
		return element.renderCount;
	});
	expect(renders).toBe(9);
});

test('an update that asks for a tenth render in a row is reported instead of rendering again', async ({ page }) => {
	const renders = await page.evaluate(() => {
		const element = document.createElement('test-base-count-up');
		element.limit = 9;
		document.querySelector('main')?.append(element);
		return element.renderCount;
	});
	expect(renders).toBe(9);
	await expect.poll(() => problems.errors).toEqual([
		'<test-base-count-up> kept changing its bound attributes while rendering. Stopped before render 10.',
	]);
	problems.errors.length = 0;
});

test('setup runs after the first render that succeeds, even when the render it asked for throws', async ({ page }) => {
	const log = await page.evaluate(() => {
		const element = document.createElement('test-base-follow-up-failure');
		document.querySelector('main')?.append(element);
		return element.log;
	});
	expect(log).toEqual(['render idle', 'setup', 'render follow-up']);
	await expect.poll(() => problems.errors).toEqual(['The follow-up render failed']);
	problems.errors.length = 0;
});

test.describe('a setup that throws is reported', () => {
	test('and the render that the first render asked for still runs', async ({ page }) => {
		await page.evaluate(() => {
			document.querySelector('main')?.append(document.createElement('test-base-setup-failure'));
		});
		await expect(page.getByRole('status')).toHaveText('State ready');
		await expect.poll(() => problems.errors).toEqual(['The setup failed']);
		problems.errors.length = 0;
	});

	test('and a bound attribute it wrote before throwing is rendered as soon as it is written', async ({ page }) => {
		const statusAfterSetupWrite = await page.evaluate(() => {
			const element = document.createElement('test-base-setup-failure');
			element.setupState = 'set up';
			document.querySelector('main')?.append(element);
			return element.statusAfterSetupWrite;
		});
		expect(statusAfterSetupWrite).toBe('State set up');
		await expect(page.getByRole('status')).toHaveText('State set up');
		await expect.poll(() => problems.errors).toEqual(['The setup failed']);
		problems.errors.length = 0;
	});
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

test('a render that writes back an unchanged bound value settles', async ({ page }) => {
	await page.evaluate(() => {
		document.querySelector('main')?.append(document.createElement('test-base-normalize-always'));
	});
	await expect(page.getByRole('status')).toHaveText('Fallback');
});

declare global {
	interface Window {
		baseEvents?: string[];
	}
}
