// Builds the catalog. Each component page is its own HTML file, so the build
// has one input per page. Pages import the built package through its exports,
// as any bundled consumer does, so the package must be built first.
//
// Prototypes compile from source instead, so the build lowers decorators and
// keeps light-dark() as the package build does.

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { libraryCssTarget, lowerDecorators } from '../../packages/ui/build/library-config.ts';

const path = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));

// One entry per supported component. Later components add a line here.
const pages = {
	'search-list': path('search-list.html'),
	'approval-card': path('approval-card.html'),
	'streaming-text': path('streaming-text.html'),
	'thinking-state': path('thinking-state.html'),
	'loading-state': path('loading-state.html'),
	'approval-expired': path('approval-expired.html'),
	'tool-chips': path('tool-chips.html'),
	'sidebar-nav': path('sidebar-nav.html'),
	'chat-composer': path('chat-composer.html'),
	'prompt-bar': path('prompt-bar.html'),
	// Not a supported component: a prototype, never shipped (decision 0008).
	'prototypes/records-table': path('prototypes/records-table/index.html'),
};

export default defineConfig({
	// Relative URLs, so the build works under any path the test server mounts it at.
	base: './',
	plugins: [lowerDecorators()],
	server: {
		// The datasets live under tests/components/, outside this app.
		fs: { allow: [path('../../')] },
	},
	build: {
		cssTarget: libraryCssTarget,
		rollupOptions: { input: pages },
	},
});
