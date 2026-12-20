import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildWithLibraryConfig } from '../../packages/ui/build/library-config.ts';

const path = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));

export default async function globalSetup(): Promise<void> {
	if (!existsSync(path('../../packages/ui/dist/index.js'))) {
		throw new Error('packages/ui/dist/index.js is missing. Run `pnpm build` before `pnpm test`.');
	}
	await buildWithLibraryConfig({
		root: path('../build/'),
		entries: { probe: path('../build/probe/test-build-probe.ts') },
		outDir: 'dist',
	});
}
