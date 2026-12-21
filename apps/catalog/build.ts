// Builds the catalog's pages to dist/ with the package's own library settings,
// so a prototype compiles exactly as a shipped component would. Run by
// `pnpm --filter beautiful-ui-catalog build` and the root `pnpm build`.

import { fileURLToPath } from 'node:url';
import { buildWithLibraryConfig } from '../../packages/ui/build/library-config.ts';

const path = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));

await buildWithLibraryConfig({
	root: path('./'),
	entries: {
		'records-table': path('prototypes/records-table/page.ts'),
	},
	outDir: 'dist',
});
