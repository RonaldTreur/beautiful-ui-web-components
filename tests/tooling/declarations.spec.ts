import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const root = fileURLToPath(new URL('../../', import.meta.url));

test('a consumer compiles against the installed package\'s declarations, with typed event details', () => {
	const tsc = process.platform === 'win32' ? 'node_modules/.bin/tsc.cmd' : 'node_modules/.bin/tsc';
	const result = spawnSync(tsc, ['-p', 'tests/consumer/tsconfig.json'], {
		cwd: root,
		encoding: 'utf8',
		shell: process.platform === 'win32',
	});
	expect(result.stdout + result.stderr).toBe('');
	expect(result.status).toBe(0);
});
