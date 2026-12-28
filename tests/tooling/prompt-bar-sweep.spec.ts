// PromptBar's sweep and the third-party code that draws it are a chunk of
// their own, which only the first sweep loads. The package bundles that code,
// so a host installs nothing for it, and its license goes with it.

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { entrySizes, staticImports } from '../../scripts/entry-sizes.ts';
import { installedDir } from '../consumer/install-package.ts';

const packageDir = fileURLToPath(new URL('../../packages/ui/', import.meta.url));

/** The one built file with glimm's shader, relative to the installed package. Found by a uniform of that shader. */
function sweepChunk(): string {
	const files = readdirSync(installedDir, { recursive: true, encoding: 'utf8' })
		.filter((file) => file.endsWith('.js') && readFileSync(join(installedDir, file), 'utf8').includes('uBandTight'))
		.map((file) => file.replaceAll('\\', '/'));
	expect(files).toHaveLength(1);
	return files[0];
}

function manifest(folder: string): Record<string, unknown> {
	return JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as Record<string, unknown>;
}

test('no entry reaches the sweep\'s chunk through static imports, and the chunk imports nothing', () => {
	const chunk = sweepChunk();
	const entries = entrySizes(installedDir);
	expect(entries.length).toBeGreaterThan(0);
	expect(entries.filter(({ files }) => files.includes(chunk)).map(({ entry }) => entry)).toEqual([]);
	expect(staticImports(readFileSync(join(installedDir, chunk), 'utf8'))).toEqual([]);
});

test('glimm is a build-time dependency at exactly 0.3.0, and the installed package has no runtime dependency', () => {
	expect(manifest(packageDir).devDependencies).toMatchObject({ glimm: '0.3.0' });
	const installed = manifest(installedDir);
	for (const kind of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
		expect(installed[kind], kind).toBeUndefined();
	}
});

test('the notices in the installed package hold glimm\'s version and the full text of its license', () => {
	const notices = readFileSync(join(installedDir, 'dist', 'THIRD_PARTY_NOTICES.md'), 'utf8');
	const [, section] = /^## glimm\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(notices) ?? [];
	expect(section).toContain('v0.3.0');
	expect(section).toContain('Copyright (c) 2026 Noman Ijaz - iamnoman.com');
	expect(section).toContain(readFileSync(join(packageDir, 'node_modules', 'glimm', 'LICENSE'), 'utf8').trim());
});
