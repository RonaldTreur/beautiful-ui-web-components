import { expect, test } from '@playwright/test';
import { defineElements, openBasePage, type PageProblems } from './support.ts';

let problems: PageProblems;

test.beforeEach(async ({ page }) => {
	problems = await openBasePage(page);
	await defineElements(page, 'attributes');
});

test.describe('bindAttribute setter', () => {
	test('writes zero as an attribute instead of removing it', async ({ page }) => {
		const result = await page.evaluate(() => {
			const element = document.createElement('test-base-attributes');
			element.count = 0;
			element.size = 0;
			return {
				count: element.getAttribute('count'),
				size: element.getAttribute('size'),
				sizeValue: element.size,
			};
		});
		expect(result).toEqual({ count: '0', size: '0', sizeValue: 0 });
	});

	test('writes the empty string as an attribute instead of removing it', async ({ page }) => {
		const result = await page.evaluate(() => {
			const element = document.createElement('test-base-attributes');
			element.label = '';
			return { attribute: element.getAttribute('label'), value: element.label };
		});
		expect(result).toEqual({ attribute: '', value: '' });
	});

	test('true adds a boolean attribute', async ({ page }) => {
		const attribute = await page.evaluate(() => {
			const element = document.createElement('test-base-attributes');
			element.open = true;
			return element.getAttribute('open');
		});
		expect(attribute).toBe('');
	});

	test('false removes a boolean attribute', async ({ page }) => {
		const present = await page.evaluate(() => {
			const element = document.createElement('test-base-attributes');
			element.setAttribute('open', '');
			element.open = false;
			return element.hasAttribute('open');
		});
		expect(present).toBe(false);
	});

	test('null removes an attribute', async ({ page }) => {
		const present = await page.evaluate(() => {
			const element = document.createElement('test-base-attributes');
			element.setAttribute('label', 'Named');
			// Typed callers cannot pass null. Plain JavaScript callers can.
			Reflect.set(element, 'label', null);
			return element.hasAttribute('label');
		});
		expect(present).toBe(false);
	});
});

test.describe('bindAttribute getter', () => {
	test('an absent string without a default reads as the empty string', async ({ page }) => {
		const note = await page.evaluate(() => document.createElement('test-base-attributes').note);
		expect(note).toBe('');
	});

	test('an absent string reads its default', async ({ page }) => {
		const label = await page.evaluate(() => document.createElement('test-base-attributes').label);
		expect(label).toBe('Untitled');
	});

	test('an absent number reads its default, or zero without one', async ({ page }) => {
		const result = await page.evaluate(() => {
			const element = document.createElement('test-base-attributes');
			return { size: element.size, count: element.count };
		});
		expect(result).toEqual({ size: 5, count: 0 });
	});

	test('an invalid number reads its default, or zero without one', async ({ page }) => {
		const result = await page.evaluate(() => {
			const read = (value: string) => {
				const element = document.createElement('test-base-attributes');
				element.setAttribute('size', value);
				element.setAttribute('count', value);
				return [element.size, element.count];
			};
			return { text: read('many'), empty: read(''), infinite: read('Infinity') };
		});
		expect(result).toEqual({ text: [5, 0], empty: [5, 0], infinite: [5, 0] });
	});

	test('a number reads leading numeric text', async ({ page }) => {
		const size = await page.evaluate(() => {
			const element = document.createElement('test-base-attributes');
			element.setAttribute('size', '12.5px');
			return element.size;
		});
		expect(size).toBe(12.5);
	});

	test('a literal zero wins over a nonzero default', async ({ page }) => {
		const size = await page.evaluate(() => {
			const element = document.createElement('test-base-attributes');
			element.setAttribute('size', '0');
			return element.size;
		});
		expect(size).toBe(0);
	});

	test('a boolean reads its presence, whatever its text', async ({ page }) => {
		const result = await page.evaluate(() => {
			const element = document.createElement('test-base-attributes');
			const absent = element.open;
			element.setAttribute('open', 'false');
			const textFalse = element.open;
			element.removeAttribute('open');
			return { absent, textFalse, removed: element.open };
		});
		expect(result).toEqual({ absent: false, textFalse: true, removed: false });
	});
});

test.describe('required attributes', () => {
	test('reading a missing required attribute throws, even with a default', async ({ page }) => {
		const message = await page.evaluate(() => {
			try {
				return `read ${document.createElement('test-base-required').name}`;
			} catch (error) {
				return error instanceof Error ? error.message : String(error);
			}
		});
		expect(message).toBe('Missing required attribute `name` on <test-base-required>.');
	});

	test('a present required attribute renders', async ({ page }) => {
		await page.evaluate(() => {
			const element = document.createElement('test-base-required');
			element.setAttribute('name', 'Ada');
			document.querySelector('main')?.append(element);
		});
		await expect(page.getByRole('status')).toHaveText('Hello Ada');
	});

	test('removing a required attribute is reported', async ({ page }) => {
		await page.evaluate(() => {
			const element = document.createElement('test-base-required');
			element.setAttribute('name', 'Ada');
			document.querySelector('main')?.append(element);
			element.removeAttribute('name');
		});
		await expect.poll(() => problems.errors).toEqual(['Missing required attribute `name` on <test-base-required>.']);
	});
});

test.describe('required attributes at connection', () => {
	test('supplying a missing required attribute renders and finishes connecting', async ({ page }) => {
		await page.evaluate(() => {
			const element = document.createElement('test-base-required');
			window.baseEvents = [];
			element.addEventListener('test-greeted', (event) => {
				window.baseEvents?.push(event instanceof CustomEvent ? String(event.detail.name) : '');
			});
			document.querySelector('main')?.append(element);
		});
		await expect.poll(() => problems.errors).toEqual(['Missing required attribute `name` on <test-base-required>.']);

		await page.evaluate(() => document.querySelector('test-base-required')?.setAttribute('name', 'Ada'));
		await expect(page.getByRole('status')).toHaveText('Hello Ada');
		await page.getByRole('button', { name: 'Greet' }).click();
		expect(await page.evaluate(() => window.baseEvents)).toEqual(['Ada']);
		expect(problems.errors).toHaveLength(1);
	});
});

test('initializer defaults are kept per instance', async ({ page }) => {
	const result = await page.evaluate(() => {
		const first = document.createElement('test-base-defaults');
		const second = document.createElement('test-base-defaults');
		return [first.label, first.rank, second.label, second.rank];
	});
	expect(result).toEqual(['Default 1', 10, 'Default 2', 20]);
});

declare global {
	interface Window {
		baseEvents?: string[];
	}
}
