// Builds the catalog. The start page, each component page and each prototype
// page is its own HTML file, so the build has one input per page. Pages import
// the built package through its exports, as any bundled consumer does, so the
// package must be built first.
//
// Prototypes compile from source instead, so the build lowers decorators and
// keeps light-dark() as the package build does.

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { libraryCssTarget, lowerDecorators } from '../../packages/ui/build/library-config.ts';
import { loadSupportedComponents } from '../../packages/ui/scripts/supported-components.ts';
import { galleryInputs } from './gallery-pages.ts';

const path = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));

// One page per entry of the supported list and per folder under prototypes/.
// Nothing is listed here: a supported component without a page fails the build.
const pages = galleryInputs(path('./'), loadSupportedComponents(path('../../packages/ui/')));

export default defineConfig({
	// Relative URLs, so the build works under any path the test server mounts it at.
	base: './',
	plugins: [lowerDecorators()],
	server: {
		// The datasets and the supported list live outside this app.
		fs: { allow: [path('../../')] },
	},
	build: {
		cssTarget: libraryCssTarget,
		rollupOptions: { input: pages },
	},
});
