// Applies every patch in patches/ to a copy of the upstream file it names and
// writes the result under patched/, at the file's upstream path. The pinned
// checkout in upstream/ is only read. A fixture that needs a patched file
// imports it from patched/. The build and the type check both run this first.
//
// A patch is a unified diff of one file, with paths relative to the upstream
// root, after a one-line reason. It must apply exactly: upstream is frozen, so
// a line that does not match means the patch or the pin is wrong.

import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = fileURLToPath(new URL('../', import.meta.url));
const patchesDir = join(appDir, 'patches');
const upstreamDir = join(appDir, 'upstream');
const patchedDir = join(appDir, 'patched');

/**
 * Applies one unified diff to `source` and returns the result. Throws when a
 * line of the diff does not match. An empty line inside a hunk is an empty
 * context line, for an editor that trims the space such a line holds.
 */
function applyPatch(source: string, patch: string, name: string): string {
	const lines = source.split('\n');
	const result: string[] = [];
	let at = 0;
	let hunks = 0;
	// How many lines of the upstream file, and of the result, the current hunk still describes.
	let oldLeft = 0;
	let newLeft = 0;
	for (const line of patch.split('\n')) {
		if (oldLeft === 0 && newLeft === 0) {
			const hunk = /^@@ -(\d+)(?:,(\d+))? \+\d+(?:,(\d+))? @@/.exec(line);
			if (hunk) {
				const start = Number(hunk[1]) - 1;
				if (start < at) {
					throw new Error(`${name}: its hunks overlap or are out of order.`);
				}
				result.push(...lines.slice(at, start));
				at = start;
				oldLeft = Number(hunk[2] ?? 1);
				newLeft = Number(hunk[3] ?? 1);
				hunks++;
			}
			continue;
		}
		const mark = line === '' ? ' ' : line[0];
		const text = line.slice(1);
		if (mark === '+') {
			result.push(text);
			newLeft--;
			continue;
		}
		if ((mark !== ' ' && mark !== '-') || lines[at] !== text) {
			throw new Error(`${name}: line ${at + 1} of the upstream file is not what the patch expects.`);
		}
		if (mark === ' ') {
			result.push(text);
			newLeft--;
		}
		at++;
		oldLeft--;
	}
	if (hunks === 0 || oldLeft !== 0 || newLeft !== 0) {
		throw new Error(`${name}: it holds no hunk, or its last hunk is cut short.`);
	}
	return [...result, ...lines.slice(at)].join('\n');
}

/** The upstream path a patch names in its `+++ b/<path>` line. */
function targetOf(patch: string, name: string): string {
	const path = /^\+\+\+ b\/(\S+)$/m.exec(patch)?.[1];
	if (!path || path.split('/').includes('..')) {
		throw new Error(`${name}: it names no file under the upstream root.`);
	}
	return path;
}

rmSync(patchedDir, { recursive: true, force: true });
for (const name of readdirSync(patchesDir).filter((file) => file.endsWith('.patch')).sort()) {
	const patch = readFileSync(join(patchesDir, name), 'utf8');
	const path = targetOf(patch, name);
	const output = join(patchedDir, path);
	mkdirSync(dirname(output), { recursive: true });
	writeFileSync(output, applyPatch(readFileSync(join(upstreamDir, path), 'utf8'), patch, name));
	console.log(`Applied patches/${name} to patched/${path}`);
}
