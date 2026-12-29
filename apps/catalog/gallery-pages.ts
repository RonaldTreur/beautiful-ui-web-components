// Which pages the catalog builds, worked out from the supported list. The build
// reads its inputs from here, so a supported component without a page or a card
// stops the build.

import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** The files a supported component needs: its page and its card on the start page. */
export function componentFiles(name: string): string[] {
	return [`${name}.html`, `src/cards/${name}.ts`];
}

/**
 * Every file the gallery needs for the `supported` components and does not
 * have. `exists` says whether a file exists, by its path from the catalog's
 * folder. Empty when the gallery is complete.
 */
export function missingGalleryFiles(supported: readonly string[], exists: (file: string) => boolean): string[] {
	return supported.flatMap((name) => componentFiles(name)
		.filter((file) => !exists(file))
		.map((file) => `"${name}" is supported but apps/catalog/${file} does not exist.`));
}

/**
 * The build's inputs: the start page and one page per supported component.
 * Throws when a page or a card is missing.
 */
export function galleryInputs(catalogDir: string, supported: readonly string[]): Record<string, string> {
	const problems = missingGalleryFiles(supported, (file) => existsSync(join(catalogDir, file)));
	if (problems.length > 0) {
		throw new Error(['The catalog is incomplete:', ...problems.map((problem) => `- ${problem}`)].join('\n'));
	}
	const inputs: Record<string, string> = { index: join(catalogDir, 'index.html') };
	for (const name of supported) {
		inputs[name] = join(catalogDir, `${name}.html`);
	}
	return inputs;
}
