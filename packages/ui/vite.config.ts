import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { createLibraryConfig } from './build/library-config.ts';
import { publicEntries } from './scripts/supported-components.ts';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(createLibraryConfig({
	root,
	entries: publicEntries(root),
	outDir: 'dist',
}));
