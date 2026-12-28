import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { matchesGlob } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { loadSupportedComponents } from '../../packages/ui/scripts/supported-components.ts';

const packageDir = fileURLToPath(new URL('../../packages/ui/', import.meta.url));

/** File paths `pnpm pack` would put in the archive, from the current build. */
function packedFiles(): string[] {
	const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
	const result = spawnSync(pnpm, ['pack', '--dry-run', '--json'], {
		cwd: packageDir,
		encoding: 'utf8',
		shell: process.platform === 'win32',
	});
	if (result.status !== 0) {
		throw new Error(`pnpm pack failed: ${result.error?.message ?? result.stderr}`);
	}
	const output: unknown = JSON.parse(result.stdout);
	if (typeof output !== 'object' || output === null || !('files' in output) || !Array.isArray(output.files)) {
		throw new Error(`Unexpected pnpm pack output: ${result.stdout}`);
	}
	return output.files.map((file: unknown) => {
		if (typeof file !== 'object' || file === null || !('path' in file) || typeof file.path !== 'string') {
			throw new Error(`Unexpected file entry in pnpm pack output: ${JSON.stringify(file)}`);
		}
		return file.path;
	});
}

test('the packed package holds the aggregate entry and exactly the supported components', () => {
	const files = packedFiles();
	const supported = loadSupportedComponents(packageDir);

	expect(files).toEqual(expect.arrayContaining(['dist/index.js', 'dist/index.d.ts']));
	const packedComponents = [...new Set(files.flatMap((file) => /^dist\/components\/([^/]+)\//.exec(file)?.[1] ?? []))];
	expect(packedComponents.sort()).toEqual([...supported].sort());
	for (const name of supported) {
		expect(files).toEqual(expect.arrayContaining([
			`dist/components/${name}/index.js`,
			`dist/components/${name}/index.d.ts`,
		]));
	}
});

test('the packed package holds the token and font stylesheets, every font file they name, both font licenses and the third-party notices', () => {
	const files = packedFiles();
	const fontUrls = [...readFileSync(`${packageDir}src/fonts/fonts.css`, 'utf8').matchAll(/url\('\.\/(files\/[^']+)'\)/g)]
		.map(([, path]) => `dist/fonts/${path}`);

	expect(fontUrls.length).toBeGreaterThan(0);
	expect(files).toEqual(expect.arrayContaining([
		'dist/styles/tokens/global.css',
		'dist/styles/tokens/theme.css',
		'dist/fonts/fonts.css',
		'dist/fonts/LICENSE-Inter.txt',
		'dist/fonts/LICENSE-JetBrains-Mono.txt',
		...fontUrls,
	]));
	// The MIT notices for the upstream values and rules the tokens and the foundation carry.
	expect(files).toContain('dist/THIRD_PARTY_NOTICES.md');
	const notices = readFileSync(`${packageDir}dist/THIRD_PARTY_NOTICES.md`, 'utf8');
	for (const project of ['Beautiful UI', 'glimm', 'Tailwind CSS', 'shadow-plugin', 'Inter and JetBrains Mono']) {
		expect(notices).toContain(`## ${project}`);
	}
	// Only the files fonts.css names, so no unused font file is shipped.
	expect(files.filter((file) => file.startsWith('dist/fonts/files/')).sort()).toEqual([...fontUrls].sort());
	// The foundation is inlined into component modules, never shipped as source.
	expect(files.filter((file) => file.endsWith('.css') && !file.startsWith('dist/styles/tokens/') && file !== 'dist/fonts/fonts.css')).toEqual([]);
});

test('every fixed export of the package points at a packed file', () => {
	const files = packedFiles();
	const manifest: unknown = JSON.parse(readFileSync(`${packageDir}package.json`, 'utf8'));
	if (typeof manifest !== 'object' || manifest === null || !('exports' in manifest) || typeof manifest.exports !== 'object' || manifest.exports === null) {
		throw new Error('packages/ui/package.json has no exports map.');
	}
	const targets = Object.entries(manifest.exports).flatMap(([subpath, target]: [string, unknown]) => {
		const values = typeof target === 'string' ? [target] : typeof target === 'object' && target !== null ? Object.values(target) : [];
		return subpath.includes('*') ? [] : values.filter((value): value is string => typeof value === 'string');
	});
	const missing = targets.map((target) => target.replace(/^\.\//, '')).filter((target) => !files.includes(target));
	expect(missing).toEqual([]);
	expect(Object.keys(manifest.exports)).toEqual(expect.arrayContaining(['./tokens/global.css', './tokens/theme.css', './fonts.css']));
});

test('the packed package leaves out the reference app, the tests, recordings and sources', () => {
	const files = packedFiles();
	// Built modules and their maps, declarations, stylesheets, fonts, licenses and notices, and the manifest.
	const shipped = /^dist\/.+\.(?:js|js\.map|d\.ts|css|woff2|txt|md)$/;
	expect(files.filter((file) => file !== 'package.json' && !shipped.test(file))).toEqual([]);
	const left = /(?:^|\/)(?:apps|reference|upstream|src|tests?|test-results|playwright-report|blob-report|screenshots|node_modules)\/|\.(?:spec\.|png$|jpe?g$|webm$|mp4$|zip$|tgz$|html$)/;
	expect(files.filter((file) => left.test(file))).toEqual([]);
});

test('sideEffects names every packed module and stylesheet, so a bundler keeps registrations and imported styles', () => {
	const manifest: unknown = JSON.parse(readFileSync(`${packageDir}package.json`, 'utf8'));
	if (typeof manifest !== 'object' || manifest === null || !('sideEffects' in manifest) || !Array.isArray(manifest.sideEffects)) {
		throw new Error('packages/ui/package.json must list the files with side effects in sideEffects.');
	}
	const patterns = manifest.sideEffects.map((pattern: unknown) => {
		if (typeof pattern !== 'string') {
			throw new Error(`sideEffects holds ${JSON.stringify(pattern)}, which is not a glob.`);
		}
		return pattern.replace(/^\.\//, '');
	});
	const withEffects = packedFiles().filter((file) => file.endsWith('.js') || file.endsWith('.css'));
	expect(withEffects.length).toBeGreaterThan(0);
	expect(withEffects.filter((file) => !patterns.some((pattern) => matchesGlob(file, pattern)))).toEqual([]);
});
