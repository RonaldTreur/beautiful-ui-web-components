import { resolve } from 'node:path';
import { transformAsync } from '@babel/core';
import decorators from '@babel/plugin-proposal-decorators';
import { build, type InlineConfig, type Plugin } from 'vite';

const scriptFile = /\.[cm]?[jt]s$/;

/**
 * Lowers standard (2023-11) decorators and the `accessor` keyword.
 *
 * Vite's own transform strips TypeScript but leaves decorators in place, and no
 * browser parses them yet. This runs after it, on plain JavaScript.
 */
export function lowerDecorators(): Plugin {
	return {
		name: 'bui:lower-decorators',
		enforce: 'post',
		async transform(code, id) {
			const path = id.split('?')[0];
			if (id.startsWith('\0') || path.includes('/node_modules/') || !scriptFile.test(path)) {
				return null;
			}
			const result = await transformAsync(code, {
				filename: path,
				babelrc: false,
				configFile: false,
				sourceMaps: true,
				plugins: [[decorators, { version: '2023-11' }]],
			});
			if (!result?.code) {
				return null;
			}
			// Babel types its map as readonly; Rolldown accepts the same map as JSON.
			return { code: result.code, map: result.map ? JSON.stringify(result.map) : null };
		},
	};
}

/**
 * The first versions with light-dark(), which component stylesheets use for
 * their defaults. With an older target, the CSS minifier rewrites
 * light-dark() into helper variables that nothing sets, and oklch() into
 * other color spaces. Decision 0004 records these minimums.
 */
export const libraryCssTarget = ['chrome123', 'edge123', 'firefox120', 'safari17.5'];

export interface LibraryConfigOptions {
	/** Folder the paths below are relative to. */
	root: string;
	/** Entry name, without extension, mapped to its source file. */
	entries: Record<string, string>;
	outDir: string;
}

/** Browser-ready ES modules, one file per entry and shared code in chunks. */
export function createLibraryConfig({ root, entries, outDir }: LibraryConfigOptions): InlineConfig {
	return {
		root,
		publicDir: false,
		plugins: [lowerDecorators()],
		build: {
			outDir: resolve(root, outDir),
			emptyOutDir: true,
			target: 'es2022',
			cssTarget: libraryCssTarget,
			sourcemap: true,
			lib: {
				entry: entries,
				formats: ['es'],
				fileName: (_format, entryName) => `${entryName}.js`,
			},
			rolldownOptions: {
				output: {
					chunkFileNames: 'chunks/[name]-[hash].js',
				},
			},
		},
	};
}

/** Builds with the library settings outside the package, for test fixtures. */
export async function buildWithLibraryConfig(options: LibraryConfigOptions): Promise<void> {
	await build({ ...createLibraryConfig(options), configFile: false, logLevel: 'warn' });
}
