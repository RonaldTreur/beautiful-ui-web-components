// Builds the fixture routes. Each route is its own HTML page, so the build has
// one input per route. Upstream files are imported straight from the pinned
// submodule and are never copied or edited (see patches/README.md).

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const path = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));

if (!existsSync(path('upstream/app/globals.css'))) {
	throw new Error('apps/reference/upstream is empty. Run `git submodule update --init` first.');
}

// One entry per fixture route. Later fixtures add a line here.
const routes = {
	'search-list': path('search-list/index.html'),
	'approval-card': path('approval-card/index.html'),
	'records-table': path('records-table/index.html'),
	'streaming-text': path('streaming-text/index.html'),
	'thinking-state': path('thinking-state/index.html'),
	'loading-state': path('loading-state/index.html'),
	'approval-expired': path('approval-expired/index.html'),
	'tool-chips': path('tool-chips/index.html'),
	'sidebar-nav': path('sidebar-nav/index.html'),
	'chat-composer': path('chat-composer/index.html'),
	'prompt-bar': path('prompt-bar/index.html'),
	'filter-table': path('filter-table/index.html'),
	'code-block': path('code-block/index.html'),
	'context-cards': path('context-cards/index.html'),
	'recommendation-card': path('recommendation-card/index.html'),
	'diff-table': path('diff-table/index.html'),
	'task-rows': path('task-rows/index.html'),
	'credential-setup': path('credential-setup/index.html'),
	'fine-tune-card': path('fine-tune-card/index.html'),
	'agent-screen': path('agent-screen/index.html'),
	'selection-actions': path('selection-actions/index.html'),
	'automation-sentence': path('automation-sentence/index.html'),
	'agent-ask': path('agent-ask/index.html'),
	'task-rows-plan': path('task-rows-plan/index.html'),
	'flowchart': path('flowchart/index.html'),
	'insight-cards': path('insight-cards/index.html'),
	'agent-avatar': path('agent-avatar/index.html'),
};

export default defineConfig({
	// Relative URLs, so the build works under any path the test server mounts it at.
	base: './',
	plugins: [react(), tailwindcss()],
	resolve: {
		// Upstream's own import alias, from its tsconfig.json: `@/` is the upstream root.
		alias: [{ find: /^@\//, replacement: path('upstream/') }],
	},
	css: {
		// An inline config stops Vite from searching for a PostCSS config file.
		// Tailwind runs through its Vite plugin instead.
		postcss: {},
	},
	server: {
		// The datasets live under tests/components/, outside this app.
		fs: { allow: [path('../../')] },
	},
	build: {
		rollupOptions: { input: routes },
	},
});
