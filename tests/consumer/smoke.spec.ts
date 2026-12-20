import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { parseSupportedList } from '../../packages/ui/scripts/supported-components.ts';

function readSupportedComponents(): string[] {
	const file = new URL('../../packages/ui/supported-components.json', import.meta.url);
	const { names, problems } = parseSupportedList(JSON.parse(readFileSync(file, 'utf8')));
	if (problems.length > 0) {
		throw new Error(problems.join('\n'));
	}
	return names;
}

test('the built aggregate module loads in a plain HTML page', async ({ page }) => {
	const tags = readSupportedComponents().map((name) => `bui-${name}`);
	const errors: Error[] = [];
	page.on('pageerror', (error) => errors.push(error));

	await page.goto('/tests/consumer/smoke.html');

	await expect(page.getByRole('status')).toHaveText('Aggregate module loaded');
	// Every supported component registers its tag.
	const undefinedTags = await page.evaluate(
		(names) => names.filter((name) => !customElements.get(name)),
		tags,
	);
	expect(undefinedTags).toEqual([]);
	expect(errors).toEqual([]);
});
