import { expect, test } from '@playwright/test';

test('decorators, accessor, ?raw HTML and ?inline CSS work after the build', async ({ page }) => {
	const errors: Error[] = [];
	page.on('pageerror', (error) => errors.push(error));

	await page.goto('/tests/build/probe.html');

	// The template and the attribute binding reach the page.
	const count = page.getByRole('status');
	await expect(count).toHaveText('Count 3');
	// The inline stylesheet applies inside the shadow root.
	await expect(count).toHaveCSS('color', 'rgb(0, 128, 0)');

	// The bound click handler writes the accessor, which re-renders.
	await page.getByRole('button', { name: 'Increment' }).click();
	await expect(count).toHaveText('Count 4');
	expect(errors).toEqual([]);
});
