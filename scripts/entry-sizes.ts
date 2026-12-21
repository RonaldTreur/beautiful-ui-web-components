// pnpm sizes [package folder]
//
// Reports the compressed size of each entry in a package's exports map: what a
// browser downloads for one import. For a module entry that is the entry file
// and every module it imports statically, each compressed on its own as a
// server sends it. A module loaded with import() is not counted. For a
// stylesheet it is the file itself: the font files fonts.css names load only
// for the characters a page uses, so they are not counted.
//
// The folder defaults to packages/ui. The consumer tests measure the copy
// installed from the packed archive and attach the table to the test report.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import ts from 'typescript';

export interface EntrySize {
	/** The import specifier, such as beautiful-ui-web-components/components/search-list. */
	entry: string;
	/** The files counted, relative to the package folder. */
	files: string[];
	raw: number;
	gzip: number;
	brotli: number;
}

/** The specifiers a module imports statically: import and export … from statements. */
export function staticImports(source: string): string[] {
	const file = ts.createSourceFile('module.js', source, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
	return file.statements.flatMap((statement) => {
		if ((ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement))
			&& statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)) {
			return [statement.moduleSpecifier.text];
		}
		return [];
	});
}

/** The entry file and every module it imports statically, as absolute paths. Throws on an import outside the package. */
function moduleGraph(entryFile: string, packageDir: string): string[] {
	const seen = new Set<string>();
	const visit = (file: string): void => {
		if (seen.has(file)) {
			return;
		}
		seen.add(file);
		for (const specifier of staticImports(readFileSync(file, 'utf8'))) {
			if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
				throw new Error(`${relative(packageDir, file)} imports "${specifier}", which a browser cannot load without an import map.`);
			}
			const target = resolve(dirname(file), specifier);
			if (!target.startsWith(packageDir + sep) || !existsSync(target)) {
				throw new Error(`${relative(packageDir, file)} imports "${specifier}", which is not a file of the package.`);
			}
			visit(target);
		}
	};
	visit(entryFile);
	return [...seen];
}

interface Manifest {
	name: string;
	exports: object;
}

function readManifest(packageDir: string): Manifest {
	const manifest: unknown = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));
	if (typeof manifest !== 'object' || manifest === null || !('name' in manifest) || typeof manifest.name !== 'string'
		|| !('exports' in manifest) || typeof manifest.exports !== 'object' || manifest.exports === null) {
		throw new Error(`${join(packageDir, 'package.json')} has no name or no exports map.`);
	}
	return { name: manifest.name, exports: manifest.exports };
}

/** Each export subpath with its file, with `*` expanded to the folders that hold a matching file. */
function exportedFiles(packageDir: string, exports: object): Array<{ subpath: string; file: string }> {
	return Object.entries(exports).flatMap(([subpath, target]: [string, unknown]) => {
		const path = typeof target === 'string' ? target
			: typeof target === 'object' && target !== null && 'default' in target && typeof target.default === 'string' ? target.default
				: null;
		if (path === null || subpath === './package.json') {
			return [];
		}
		const [before, after] = path.split('*');
		if (after === undefined) {
			return [{ subpath, file: join(packageDir, path) }];
		}
		const folder = join(packageDir, before);
		return readdirSync(folder, { withFileTypes: true })
			.filter((entry) => entry.isDirectory() && existsSync(join(folder, entry.name, after)))
			.map((entry) => ({ subpath: subpath.replace('*', entry.name), file: join(folder, entry.name, after) }));
	});
}

function compressed(files: string[]): Omit<EntrySize, 'entry' | 'files'> {
	let raw = 0;
	let gzip = 0;
	let brotli = 0;
	for (const file of files) {
		const content = readFileSync(file);
		raw += content.length;
		gzip += gzipSync(content, { level: 9 }).length;
		brotli += brotliCompressSync(content, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
	}
	return { raw, gzip, brotli };
}

/** The size of every entry in the exports map of the package in `packageDir`. */
export function entrySizes(packageDir: string): EntrySize[] {
	const root = resolve(packageDir);
	const { name, exports } = readManifest(root);
	return exportedFiles(root, exports).map(({ subpath, file }) => {
		const files = file.endsWith('.js') ? moduleGraph(file, root) : [file];
		return {
			entry: subpath === '.' ? name : `${name}/${subpath.slice(2)}`,
			files: files.map((path) => relative(root, path).split(sep).join('/')),
			...compressed(files),
		};
	});
}

/** A Markdown table of the sizes, in bytes. */
export function formatEntrySizes(sizes: EntrySize[]): string {
	const rows = sizes.map(({ entry, files, raw, gzip, brotli }) => `| \`${entry}\` | ${files.length} | ${raw} | ${gzip} | ${brotli} |`);
	return [
		'| Entry | Files | Bytes | gzip | brotli |',
		'|---|---:|---:|---:|---:|',
		...rows,
	].join('\n');
}

if (import.meta.main) {
	const packageDir = process.argv[2] ?? fileURLToPath(new URL('../packages/ui/', import.meta.url));
	console.log(formatEntrySizes(entrySizes(packageDir)));
}
