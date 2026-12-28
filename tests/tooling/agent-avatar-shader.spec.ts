// The marble's shader is a large text that only AgentAvatar needs, so no other
// component's entry may reach it through static imports.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { entrySizes } from '../../scripts/entry-sizes.ts';
import { installedDir, packageName } from '../consumer/install-package.ts';

test('only the entry of AgentAvatar and the aggregate entry reach the marble\'s shader', () => {
	const reaching = entrySizes(installedDir)
		.filter(({ files }) => files.some((file) => /\bgl_FragColor\b/.test(readFileSync(join(installedDir, file), 'utf8'))))
		.map(({ entry }) => entry);
	expect(reaching.sort()).toEqual([packageName, `${packageName}/components/agent-avatar`]);
});
