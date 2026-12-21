import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildWithLibraryConfig } from '../../packages/ui/build/library-config.ts';

const path = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));

export default async function globalSetup(): Promise<void> {
	const builtFiles = [
		'packages/ui/dist/index.js',
		'packages/ui/dist/fonts/fonts.css',
		'apps/reference/dist/search-list/index.html',
		'apps/reference/dist/records-table/index.html',
		'apps/catalog/dist/records-table.js',
	];
	for (const built of builtFiles) {
		if (!existsSync(path(`../../${built}`))) {
			throw new Error(`${built} is missing. Run \`pnpm build\` before \`pnpm test\`.`);
		}
	}
	await buildWithLibraryConfig({
		root: path('../build/'),
		entries: { probe: path('../build/probe/test-build-probe.ts') },
		outDir: 'dist',
	});
	await buildWithLibraryConfig({
		root: path('../styles/'),
		entries: { 'style-probe': path('../styles/probe/test-style-probe.ts') },
		outDir: 'dist',
	});
	// Test-only elements for the base class regressions in tests/base/.
	const baseElements = ['attributes', 'lifecycle', 'upgrade', 'upgrade-override', 'reapply', 'rebind', 'registration-same', 'registration-conflict'];
	await buildWithLibraryConfig({
		root: path('../base/'),
		entries: Object.fromEntries(baseElements.map((name) => [name, path(`../base/elements/${name}.ts`)])),
		outDir: 'dist',
	});
}
