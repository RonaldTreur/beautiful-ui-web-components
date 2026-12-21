// Builds the catalog. Each component page is its own HTML file, so the build
// has one input per page. Pages import the built package through its exports,
// as any bundled consumer does, so the package must be built first.

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const path = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));

// One entry per supported component. Later components add a line here.
const pages = {
	'search-list': path('search-list.html'),
	'approval-card': path('approval-card.html'),
};

export default defineConfig({
	// Relative URLs, so the build works under any path the test server mounts it at.
	base: './',
	server: {
		// The datasets live under tests/components/, outside this app.
		fs: { allow: [path('../../')] },
	},
	build: {
		rollupOptions: { input: pages },
	},
});
