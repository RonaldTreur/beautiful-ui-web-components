// pnpm verify <component>
//
// Runs every check in a component's checklist. For now that is the full suite:
// type check, lint, build and the tests in all three engines. Later issues
// narrow it to the named component.

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const componentNamePattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const steps = ['typecheck', 'lint', 'build', 'test'];
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';

const args = process.argv.slice(2);
const component = args[0];
if (args.length !== 1 || !component || !componentNamePattern.test(component)) {
	console.error('Usage: pnpm verify <component>, where <component> is a kebab-case folder name such as search-list.');
	process.exit(2);
}

const folder = fileURLToPath(new URL(`../packages/ui/src/components/${component}/`, import.meta.url));
if (!existsSync(folder)) {
	console.warn(`Note: packages/ui/src/components/${component}/ does not exist yet.`);
}
console.log(`Verifying ${component}. This runs the full suite for now.`);

for (const step of steps) {
	console.log(`\n> pnpm ${step}`);
	const { status, error } = spawnSync(pnpm, [step], { stdio: 'inherit', shell: process.platform === 'win32' });
	if (error) {
		console.error(`Could not run pnpm ${step}: ${error.message}`);
		process.exit(1);
	}
	if (status !== 0) {
		console.error(`\npnpm ${step} failed. Verification of ${component} stopped.`);
		process.exit(status ?? 1);
	}
}
console.log(`\nVerified ${component}.`);
