import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { loadSupportedComponents } from '../../packages/ui/scripts/supported-components.ts';
import { entrySizes, formatEntrySizes } from '../../scripts/entry-sizes.ts';
import { installedDir, packageName } from '../consumer/install-package.ts';

const packageDir = fileURLToPath(new URL('../../packages/ui/', import.meta.url));

test('the compressed size of each entry of the installed package is in the test report', async () => {
	const sizes = entrySizes(installedDir);
	const table = formatEntrySizes(sizes);
	await test.info().attach('entry-sizes.md', { body: table, contentType: 'text/markdown' });
	for (const { entry, gzip, brotli } of sizes) {
		test.info().annotations.push({ type: 'entry size', description: `${entry}: ${gzip} bytes gzip, ${brotli} bytes brotli` });
	}
	console.log(`Entry sizes in bytes:\n${table}`);

	// Every entry a host can import is measured: the aggregate, each supported component and the stylesheets.
	expect(sizes.map(({ entry }) => entry).sort()).toEqual([
		packageName,
		...loadSupportedComponents(packageDir).map((name) => `${packageName}/components/${name}`),
		`${packageName}/fonts.css`,
		`${packageName}/tokens/global.css`,
		`${packageName}/tokens/theme.css`,
	].sort());
	for (const { entry, files, gzip, brotli } of sizes) {
		expect(files.length, entry).toBeGreaterThan(0);
		expect(gzip, entry).toBeGreaterThan(0);
		expect(brotli, entry).toBeGreaterThan(0);
	}
});
