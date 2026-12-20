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

test('a property written before definition on an unconnected element applies when it upgrades', async ({ page }) => {
	const element = await page.evaluateHandle(() => {
		const early = document.createElement('test-base-upgrade');
		early.label = 'Waiting';
		return early;
	});
	await defineElements(page, 'upgrade');
	// An element outside the document upgrades when it is connected.
	await element.evaluate((early) => document.querySelector('main')?.append(early));
	await expect(page.getByRole('status')).toHaveText('Waiting 7');
	expect(await element.evaluate((upgraded) => upgraded.getAttribute('label'))).toBe('Waiting');
});

test.describe('a subclass that overrides a bound accessor and uses its own fields', () => {
	test('receives a property written before definition once it is constructed, when it upgrades in the document', async ({ page }) => {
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

	test('receives a property written before definition after an explicit upgrade outside the document', async ({ page }) => {
		const element = await page.evaluateHandle(() => {
			const early = document.createElement('test-base-upgrade-override');
			early.text = 'Early';
			return early;
		});
		await defineElements(page, 'upgrade-override');

		const result = await element.evaluate(async (early) => {
			customElements.upgrade(early);
			// The replay waits for the subclass constructor to finish, then runs in a microtask.
			await Promise.resolve();
			return [early.getAttribute('text'), early.writes];
		});
		expect(result).toEqual(['Early', ['Early']]);
	});

	test('keeps a write made after the upgrade over the early one', async ({ page }) => {
		const element = await page.evaluateHandle(() => {
			const early = document.createElement('test-base-upgrade-override');
			early.text = 'Early';
			return early;
		});
		await defineElements(page, 'upgrade-override');

		const result = await element.evaluate(async (early) => {
			customElements.upgrade(early);
			early.text = 'Later';
			await Promise.resolve();
			return [early.getAttribute('text'), early.writes];
		});
		expect(result).toEqual(['Later', ['Later']]);
	});
});

test('an attribute written after an explicit upgrade wins over a property written before definition', async ({ page }) => {
	const element = await page.evaluateHandle(() => {
		const early = document.createElement('test-base-upgrade-override');
		early.text = 'Early';
		return early;
	});
	await defineElements(page, 'upgrade-override');

	const result = await element.evaluate(async (early) => {
		customElements.upgrade(early);
		early.setAttribute('text', 'Late attribute');
		const before = early.text;
		await Promise.resolve();
		return [before, early.text, early.writes];
	});
	expect(result).toEqual(['Late attribute', 'Late attribute', []]);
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

test('a replayed setter that writes another early property keeps its newer value', async ({ page }) => {
	const element = await page.evaluateHandle(() => {
		const early = document.createElement('test-base-upgrade-chain');
		early.first = 'Early first';
		early.second = 'Early second';
		document.querySelector('main')?.append(early);
		return early;
	});
	await defineElements(page, 'upgrade-override');

	const result = await element.evaluate(async (upgraded) => {
		await Promise.resolve();
		return [upgraded.getAttribute('first'), upgraded.getAttribute('second'), upgraded.secondWrites];
	});
	expect(result).toEqual(['Early first', 'Early first via first', ['Early first via first']]);
});

test.describe('a host that reacts while a property written before definition is replayed', () => {
	test('moving the element sets it up once, in its new place', async ({ page }) => {
		const element = await page.evaluateHandle(() => {
			const main = document.querySelector('main');
			const first = document.createElement('section');
			const second = document.createElement('section');
			first.setAttribute('aria-label', 'First section');
			second.setAttribute('aria-label', 'Second section');
			main?.append(first, second);

			const early = document.createElement('test-base-replay-notify');
			first.append(early);
			early.text = 'Early';
			early.addEventListener('test-base-text-written', () => second.append(early), { once: true });
			return early;
		});
		await defineElements(page, 'replay');

		await expect(page.getByRole('region', { name: 'Second section' }).getByRole('status')).toHaveText('Early');
		expect(await element.evaluate((upgraded) => upgraded.log)).toEqual(['disconnect', 'render', 'connect']);
	});

	test('connecting the element after an explicit upgrade renders and sets it up once', async ({ page }) => {
		const element = await page.evaluateHandle(() => {
			const early = document.createElement('test-base-replay-notify');
			early.text = 'Early';
			early.addEventListener('test-base-text-written', () => document.querySelector('main')?.append(early), { once: true });
			return early;
		});
		await defineElements(page, 'replay');

		const log = await element.evaluate(async (early) => {
			customElements.upgrade(early);
			await Promise.resolve();
			return early.log;
		});
		expect(log).toEqual(['render', 'connect']);
		await expect(page.getByRole('status')).toHaveText('Early');
	});

	test('removing the element leaves it unrendered and not set up', async ({ page }) => {
		const element = await page.evaluateHandle(() => {
			const early = document.createElement('test-base-replay-notify');
			document.querySelector('main')?.append(early);
			early.text = 'Early';
			early.addEventListener('test-base-text-written', () => early.remove(), { once: true });
			return early;
		});
		await defineElements(page, 'replay');

		expect(await element.evaluate((upgraded) => [upgraded.isConnected, upgraded.getAttribute('text'), upgraded.log]))
			.toEqual([false, 'Early', ['disconnect']]);
	});
});

test('an attached element whose early property was rejected renders and sets up after a valid write', async ({ page }) => {
	const element = await page.evaluateHandle(() => {
		const early = document.createElement('test-base-replay-reject');
		document.querySelector('main')?.append(early);
		early.text = 'Invalid';
		return early;
	});
	await defineElements(page, 'replay');
	await expect.poll(() => problems.errors).toEqual(['Rejected the text Invalid']);
	problems.errors.length = 0;

	await element.evaluate((upgraded) => {
		upgraded.text = 'Corrected';
	});
	await expect(page.getByRole('status')).toHaveText('Corrected');
	expect(await element.evaluate((upgraded) => upgraded.log)).toEqual(['render', 'connect']);
});

test.describe('a subclass that binds an inherited accessor to a different attribute', () => {
	test('observes only its own attribute and leaves the parent class unchanged', async ({ page }) => {
		await defineElements(page, 'rebind');
		const observed = await page.evaluate(() => ['test-base-rebind-parent', 'test-base-rebind-child']
			.map((tag) => Reflect.get(customElements.get(tag) ?? {}, 'observedAttributes')));
		expect(observed).toEqual([['parent-label'], ['child-label']]);
	});

	test('lets a write to its own attribute after an explicit upgrade win over a property written before definition', async ({ page }) => {
		const element = await page.evaluateHandle(() => {
			const early = document.createElement('test-base-rebind-child');
			early.label = 'Early';
			return early;
		});
		await defineElements(page, 'rebind');

		const result = await element.evaluate(async (early) => {
			customElements.upgrade(early);
			early.setAttribute('child-label', 'Later');
			await Promise.resolve();
			return [early.label, early.getAttribute('child-label'), early.getAttribute('parent-label')];
		});
		expect(result).toEqual(['Later', 'Later', null]);
	});
});

test('an attached element whose early property was rejected recovers when the valid value equals its markup attribute', async ({ page }) => {
	const element = await page.evaluateHandle(() => {
		const early = document.createElement('test-base-replay-reject');
		early.setAttribute('text', 'Safe');
		document.querySelector('main')?.append(early);
		early.text = 'Invalid';
		return early;
	});
	await defineElements(page, 'replay');
	await expect.poll(() => problems.errors).toEqual(['Rejected the text Invalid']);
	problems.errors.length = 0;

	await element.evaluate((upgraded) => {
		upgraded.text = 'Safe';
	});
	await expect(page.getByRole('status')).toHaveText('Safe');
	expect(await element.evaluate((upgraded) => upgraded.log)).toEqual(['render', 'connect']);
});

test('an attached element whose early boolean was rejected recovers when the valid value leaves the attribute absent', async ({ page }) => {
	const element = await page.evaluateHandle(() => {
		const early = document.createElement('test-base-replay-toggle');
		document.querySelector('main')?.append(early);
		early.active = true;
		return early;
	});
	await defineElements(page, 'replay');
	await expect.poll(() => problems.errors).toEqual(['Rejected activation']);
	problems.errors.length = 0;

	await element.evaluate((upgraded) => {
		upgraded.active = false;
	});
	await expect(page.getByRole('status')).toHaveText('Inactive');
	expect(await element.evaluate((upgraded) => [upgraded.hasAttribute('active'), upgraded.log]))
		.toEqual([false, ['render', 'connect']]);
});
