// Builds the bundled consumer in tests/consumer/bundled/ as a host application
// would: a production Vite build, minified and tree-shaken, that resolves
// beautiful-ui-web-components from the installed copy in
// tests/consumer/node_modules/. Relative URLs let the output work under any
// path; the tests serve it from /tests/consumer/bundled/dist/.

import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('./bundled/', import.meta.url));

export async function buildBundledConsumer(): Promise<void> {
	await build({
		root,
		base: './',
		configFile: false,
		publicDir: false,
		logLevel: 'warn',
		mode: 'production',
		build: {
			outDir: 'dist',
			emptyOutDir: true,
			rolldownOptions: {
				input: ['index.html', 'prompt-bar.html'].map((page) => `${root}${page}`),
			},
		},
	});
}
