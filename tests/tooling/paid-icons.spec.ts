// Upstream's SidebarNav imports its icons from a paid package. The package is
// never installed and none of its files may be in this repository or in the
// published package (AGENTS.md, decision 0015). The reference route builds
// with free Iconoir substitutes, through apps/reference/patches/.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const paidName = /central-icons/i;

function run(command: string, args: string[], cwd = repoRoot): string {
	const result = spawnSync(command, args, { cwd, encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 64 * 1024 * 1024 });
	if (result.status !== 0) {
		throw new Error(`${command} ${args.join(' ')} failed: ${result.error?.message ?? result.stderr}`);
	}
	return result.stdout;
}

/** Every file of the repository: tracked, or new and not ignored. The upstream submodule is one entry, not its files. */
function repositoryFiles(): string[] {
	return run('git', ['ls-files', '--cached', '--others', '--exclude-standard']).split('\n').filter(Boolean);
}

/** Every folder that can hold installed packages: the workspace root, each workspace member and the packed package's consumer. */
function installFolders(): string[] {
	const members = ['apps', 'packages'].flatMap((group) => readdirSync(`${repoRoot}${group}`, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => `${group}/${entry.name}`));
	return ['.', ...members, 'tests/consumer', 'apps/reference/upstream'];
}

test('no file of the repository is one of the paid icon package\'s', () => {
	const files = repositoryFiles();
	expect(files.length).toBeGreaterThan(0);
	expect(files.filter((file) => paidName.test(file))).toEqual([]);
});

test('the paid icon package is installed nowhere', () => {
	for (const folder of installFolders()) {
		expect(existsSync(`${repoRoot}${folder}/node_modules/@central-icons-react`), `${folder}/node_modules`).toBe(false);
	}
	// pnpm keeps every installed package in its store folder, under the package's name.
	const store = `${repoRoot}node_modules/.pnpm`;
	const stored = existsSync(store) ? readdirSync(store).filter((name) => paidName.test(name)) : [];
	expect(stored).toEqual([]);
});

test('no manifest or lockfile of this repository names the paid icon package', () => {
	const manifests = repositoryFiles().filter((file) => /(^|\/)(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.npmrc)$/.test(file));
	expect(manifests).toEqual(expect.arrayContaining(['package.json', 'pnpm-lock.yaml', 'apps/reference/package.json', 'packages/ui/package.json']));
	for (const file of manifests) {
		expect(paidName.test(readFileSync(`${repoRoot}${file}`, 'utf8')), file).toBe(false);
	}
});

test('the reference app imports the paid icon package only where a patch replaces the import', () => {
	// The frozen checkout still has upstream's imports. The build reads the patched copy.
	const upstream = readFileSync(`${repoRoot}apps/reference/upstream/components/primitives/SidebarNav.tsx`, 'utf8');
	expect(upstream).toMatch(paidName);
	const patch = readFileSync(`${repoRoot}apps/reference/patches/sidebar-nav-icons.patch`, 'utf8');
	const removed = patch.split('\n').filter((line) => line.startsWith('-') && paidName.test(line));
	const kept = patch.split('\n').filter((line) => !line.startsWith('-') && paidName.test(line));
	expect(removed).toHaveLength(12);
	expect(kept).toEqual([]);
	const patched = `${repoRoot}apps/reference/patched/components/primitives/SidebarNav.tsx`;
	// Global setup has built the reference app, which writes the patched copy first.
	expect(readFileSync(patched, 'utf8')).not.toMatch(paidName);
	// The reference app's own sources name it in no import.
	const sources = repositoryFiles().filter((file) => /^apps\/reference\/(?!patches\/).*\.(ts|tsx|html|css)$/.test(file));
	for (const file of sources) {
		expect(/from\s+['"][^'"]*central-icons/i.test(readFileSync(`${repoRoot}${file}`, 'utf8')), file).toBe(false);
	}
});

test('the packed package holds no file of the paid icon package and no code that names it', () => {
	const packageDir = `${repoRoot}packages/ui/`;
	const output: unknown = JSON.parse(run(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', ['pack', '--dry-run', '--json'], packageDir));
	if (typeof output !== 'object' || output === null || !('files' in output) || !Array.isArray(output.files)) {
		throw new Error('Unexpected pnpm pack output.');
	}
	const files = output.files.map((file: unknown) => typeof file === 'object' && file !== null && 'path' in file ? String(file.path) : '');
	expect(files).toEqual(expect.arrayContaining(['dist/components/sidebar-nav/index.js']));
	expect(files.filter((file) => paidName.test(file))).toEqual([]);
	for (const file of files.filter((path) => /\.(js|ts|css|json|map)$/.test(path))) {
		expect(paidName.test(readFileSync(`${packageDir}${file}`, 'utf8')), file).toBe(false);
	}
});
