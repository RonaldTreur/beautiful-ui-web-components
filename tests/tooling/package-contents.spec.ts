import { spawnSync } from 'node:child_process';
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
