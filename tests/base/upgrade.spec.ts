import { expect, test } from '@playwright/test';
import { defineElements, openBasePage, type PageProblems } from './support.ts';

let problems: PageProblems;

test.beforeEach(async ({ page }) => {
	problems = await openBasePage(page);
});

test.afterEach(() => {
	expect(problems.errors).toEqual([]);
});

test('a property written before definition reaches the attribute on upgrade, and so does a later write', async ({ page }) => {
	const status = page.getByRole('status');
	const element = await page.evaluateHandle(() => {
		const early = document.createElement('test-base-upgrade');
		document.querySelector('main')?.append(early);
		// Not defined yet: these become own properties of a plain HTMLElement.
		early.label = 'Early';
		early.count = 0;
		return early;
	});

	await defineElements(page, 'upgrade');
	await expect(status).toHaveText('Early 0');
	expect(await element.evaluate((upgraded) => [upgraded.getAttribute('label'), upgraded.getAttribute('count')]))
		.toEqual(['Early', '0']);

	await element.evaluate((upgraded) => {
		upgraded.label = 'Later';
	});
	await expect(status).toHaveText('Later 0');
	expect(await element.evaluate((upgraded) => upgraded.getAttribute('label'))).toBe('Later');
});

test('a property written before definition on an element outside the document applies when it connects', async ({ page }) => {
	const element = await page.evaluateHandle(() => {
		const early = document.createElement('test-base-upgrade');
		early.label = 'Waiting';
		return early;
	});
	await defineElements(page, 'upgrade');
	await element.evaluate((early) => document.querySelector('main')?.append(early));
	await expect(page.getByRole('status')).toHaveText('Waiting 7');
	expect(await element.evaluate((upgraded) => upgraded.getAttribute('label'))).toBe('Waiting');
});

test('a property written before definition wins over the attribute already in markup', async ({ page }) => {
	const element = await page.evaluateHandle(() => {
		const early = document.createElement('test-base-upgrade-override');
		early.setAttribute('text', 'Markup');
		document.querySelector('main')?.append(early);
		early.text = 'Early';
		return early;
	});
	await defineElements(page, 'upgrade-override');

	await expect(page.getByRole('status')).toHaveText('Early after 1 writes');
	expect(await element.evaluate((upgraded) => upgraded.getAttribute('text'))).toBe('Early');
});

test.describe('a subclass that overrides a bound accessor and uses its own fields', () => {
	test('receives a property written before definition through its setter when it upgrades in the document', async ({ page }) => {
		const element = await page.evaluateHandle(() => {
			const early = document.createElement('test-base-upgrade-override');
			document.querySelector('main')?.append(early);
			early.text = 'Early';
			return early;
		});
		await defineElements(page, 'upgrade-override');

		await expect(page.getByRole('status')).toHaveText('Early after 1 writes');
		expect(await element.evaluate((upgraded) => [upgraded.getAttribute('text'), upgraded.writes]))
			.toEqual(['Early', ['Early']]);
	});

	test('keeps the early property after an explicit upgrade outside the document and applies its latest value on connection', async ({ page }) => {
		const element = await page.evaluateHandle(() => {
			const early = document.createElement('test-base-upgrade-override');
			early.text = 'Early';
			return early;
		});
		await defineElements(page, 'upgrade-override');

		const beforeConnection = await element.evaluate((early) => {
			customElements.upgrade(early);
			const upgraded = { text: early.text, attribute: early.getAttribute('text'), writes: early.writes };
			early.text = 'Later';
			return { upgraded, later: early.text };
		});
		expect(beforeConnection).toEqual({ upgraded: { text: 'Early', attribute: null, writes: [] }, later: 'Later' });

		await element.evaluate((upgraded) => document.querySelector('main')?.append(upgraded));
		await expect(page.getByRole('status')).toHaveText('Later after 1 writes');
		expect(await element.evaluate((upgraded) => [upgraded.getAttribute('text'), upgraded.writes]))
			.toEqual(['Later', ['Later']]);
	});

	test('applies the early property over the attribute when an element upgraded outside the document connects', async ({ page }) => {
		const element = await page.evaluateHandle(() => {
			const early = document.createElement('test-base-upgrade-override');
			early.setAttribute('text', 'Markup');
			early.text = 'Early';
			return early;
		});
		await defineElements(page, 'upgrade-override');

		await element.evaluate((early) => {
			customElements.upgrade(early);
			document.querySelector('main')?.append(early);
		});
		await expect(page.getByRole('status')).toHaveText('Early after 1 writes');
		expect(await element.evaluate((upgraded) => upgraded.getAttribute('text'))).toBe('Early');
	});
});

test('an early setter that writes another early property leaves both attributes agreeing with the last write', async ({ page }) => {
	const element = await page.evaluateHandle(() => {
		const early = document.createElement('test-base-upgrade-chain');
		early.first = 'Early first';
		early.second = 'Early second';
		document.querySelector('main')?.append(early);
		return early;
	});
	await defineElements(page, 'upgrade-override');

	expect(await element.evaluate((upgraded) => [upgraded.getAttribute('first'), upgraded.getAttribute('second')]))
		.toEqual(['Early first', 'Early first via first']);
});

test('an early property whose setter throws is reported, and the others still apply and render', async ({ page }) => {
	const element = await page.evaluateHandle(() => {
		const early = document.createElement('test-base-reapply-reject');
		document.querySelector('main')?.append(early);
		early.text = 'Invalid';
		early.tone = 'Warm';
		return early;
	});
	await defineElements(page, 'reapply');

	await expect(page.getByRole('status')).toHaveText('Default Warm');
	expect(await element.evaluate((upgraded) => [upgraded.getAttribute('tone'), upgraded.hasAttribute('text'), upgraded.log]))
		.toEqual(['Warm', false, ['render', 'connect']]);
	await expect.poll(() => problems.errors).toEqual(['Rejected the text Invalid']);
	problems.errors.length = 0;
});

test.describe('a subclass that binds an inherited accessor to a different attribute', () => {
	test('observes only its own attribute and leaves the parent class unchanged', async ({ page }) => {
		await defineElements(page, 'rebind');
		const observed = await page.evaluate(() => ['test-base-rebind-parent', 'test-base-rebind-child']
			.map((tag) => Reflect.get(customElements.get(tag) ?? {}, 'observedAttributes')));
		expect(observed).toEqual([['parent-label'], ['child-label']]);
	});

	test('applies a property written before definition to its own attribute', async ({ page }) => {
		const element = await page.evaluateHandle(() => {
			const early = document.createElement('test-base-rebind-child');
			early.label = 'Early';
			document.querySelector('main')?.append(early);
			return early;
		});
		await defineElements(page, 'rebind');

		expect(await element.evaluate((upgraded) => [upgraded.label, upgraded.getAttribute('child-label'), upgraded.getAttribute('parent-label')]))
			.toEqual(['Early', 'Early', null]);
	});
});
