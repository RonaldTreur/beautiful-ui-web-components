// The upstream reference is frozen (plan section 8): a submodule pinned to one
// commit, with no local edits. Changes go in apps/reference/patches/.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const upstreamPath = 'apps/reference/upstream';
const pinnedCommit = 'd89776f300474b904958b28c414a50855bfbc181';

function git(args: string[], cwd = repoRoot): string {
	const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
	if (result.status !== 0) {
		throw new Error(`git ${args.join(' ')} failed: ${result.error?.message ?? result.stderr}`);
	}
	return result.stdout.trim();
}

test('the repository pins the upstream submodule to the frozen commit', () => {
	expect(git(['config', '--file', '.gitmodules', `submodule.${upstreamPath}.path`])).toBe(upstreamPath);
	expect(git(['config', '--file', '.gitmodules', `submodule.${upstreamPath}.url`]))
		.toBe('https://github.com/slev12397/beautiful-ui');
	// Mode 160000 is a submodule link. Its object id is the pinned commit.
	expect(git(['ls-files', '--stage', upstreamPath])).toMatch(new RegExp(`^160000 ${pinnedCommit} 0\\t`));
});

test('the upstream checkout is at the pinned commit and has no local changes', () => {
	const checkout = `${repoRoot}${upstreamPath}`;
	expect(git(['rev-parse', 'HEAD'], checkout)).toBe(pinnedCommit);
	expect(git(['status', '--porcelain', '--untracked-files=all'], checkout)).toBe('');
});

// Upstream's own .gitignore hides these from the status check above. Either
// would mean upstream's package.json was installed or its site was built, and
// modules imported from upstream would then resolve against them instead of
// against apps/reference/node_modules.
test('upstream has no installed dependencies or build output', () => {
	for (const folder of ['node_modules', '.next']) {
		expect(
			existsSync(`${repoRoot}${upstreamPath}/${folder}`),
			`${upstreamPath}/${folder} exists. Delete it: the reference installs its dependencies in apps/reference/node_modules through the workspace.`,
		).toBe(false);
	}
});

test('the reference app does not depend on the paid icon package', () => {
	const manifest = readFileSync(new URL('../../apps/reference/package.json', import.meta.url), 'utf8');
	expect(manifest).not.toContain('central-icons');
});

test('every reference patch is a .patch file', () => {
	const files = readdirSync(new URL('../../apps/reference/patches/', import.meta.url));
	expect(files.filter((file) => file !== 'README.md' && !file.endsWith('.patch'))).toEqual([]);
});
