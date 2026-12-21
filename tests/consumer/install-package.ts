// pnpm consumer:install
//
// Packs packages/ui as a release would and installs the archive into the
// consumer project in this folder, which declares no dependencies. The
// consumer pages and tests load the installed copy in
// tests/consumer/node_modules/, never the workspace source or its dist/.
// Playwright's global setup runs this before every test run. Run
// `pnpm build` first: the archive holds packages/ui/dist/ as it is.
//
// npm installs the archive, with --no-save, so the committed package.json
// stays empty. --offline proves the package needs nothing from a registry.

import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const consumerDir = fileURLToPath(new URL('./', import.meta.url));
export const packageName = 'beautiful-ui-web-components';
/** Where the consumer project has the package installed. */
export const installedDir = join(consumerDir, 'node_modules', packageName);

const packageDir = fileURLToPath(new URL('../../packages/ui/', import.meta.url));

function run(command: string, args: string[], cwd: string): string {
	const executable = process.platform === 'win32' ? `${command}.cmd` : command;
	const result = spawnSync(executable, args, { cwd, encoding: 'utf8', shell: process.platform === 'win32' });
	if (result.error || result.status !== 0) {
		throw new Error(`${command} ${args.join(' ')} failed: ${result.error?.message ?? result.stderr}`);
	}
	return result.stdout;
}

/** Packs packages/ui into this folder and returns the archive's path. */
export function packPackage(): string {
	if (!existsSync(join(packageDir, 'dist', 'index.js'))) {
		throw new Error('packages/ui/dist/ is missing. Run `pnpm build` before packing the package.');
	}
	// Relative paths, because Windows runs these commands through a shell.
	const output: unknown = JSON.parse(run('pnpm', ['pack', '--json', '--pack-destination', relative(packageDir, consumerDir)], packageDir));
	if (typeof output !== 'object' || output === null || !('filename' in output) || typeof output.filename !== 'string') {
		throw new Error(`Unexpected pnpm pack output: ${JSON.stringify(output)}`);
	}
	return output.filename;
}

/** Packs packages/ui and installs the archive into a consumer project with nothing installed. Returns the archive's path. */
export function installPackedPackage(): string {
	const archive = packPackage();
	rmSync(join(consumerDir, 'node_modules'), { recursive: true, force: true });
	run('npm', ['install', '--no-save', '--no-package-lock', '--ignore-scripts', '--no-audit', '--no-fund', '--offline', `./${basename(archive)}`], consumerDir);
	if (!existsSync(join(installedDir, 'package.json'))) {
		throw new Error(`npm reported success, but ${installedDir} holds no package.json.`);
	}
	return archive;
}

if (import.meta.main) {
	const archive = installPackedPackage();
	console.log(`Packed ${archive} and installed it in ${installedDir}.`);
}
