// Which pages the catalog builds, worked out from the supported list and the
// folders under prototypes/. The build reads its inputs from here, so a
// supported component without a page or a card stops the build.

import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export interface GalleryFiles {
	/** The names on the supported list, in its order. */
	supported: readonly string[];
	/** The names of the folders under prototypes/. */
	prototypes: readonly string[];
	/** Whether a file exists, by its path from the catalog's folder. */
	exists: (file: string) => boolean;
}

/** The files a supported component needs: its page and its card on the start page. */
export function componentFiles(name: string): string[] {
	return [`${name}.html`, `src/cards/${name}.ts`];
}

/** The files a prototype needs: its page and its card on the start page. */
export function prototypeFiles(name: string): string[] {
	return [`prototypes/${name}/index.html`, `prototypes/${name}/card.ts`];
}

/** Every file the gallery needs and does not have. Empty when it is complete. */
export function missingGalleryFiles({ supported, prototypes, exists }: GalleryFiles): string[] {
	const problems: string[] = [];
	for (const name of supported) {
		for (const file of componentFiles(name).filter((candidate) => !exists(candidate))) {
			problems.push(`"${name}" is supported but apps/catalog/${file} does not exist.`);
		}
	}
	for (const name of prototypes) {
		for (const file of prototypeFiles(name).filter((candidate) => !exists(candidate))) {
			problems.push(`The prototype "${name}" has no apps/catalog/${file}.`);
		}
	}
	return problems;
}

/**
 * The build's inputs: the start page, one page per supported component and
 * one per prototype. Throws when a page or a card is missing.
 */
export function galleryInputs(catalogDir: string, supported: readonly string[]): Record<string, string> {
	const prototypes = readdirSync(join(catalogDir, 'prototypes'), { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => entry.name)
		.sort();
	const problems = missingGalleryFiles({ supported, prototypes, exists: (file) => existsSync(join(catalogDir, file)) });
	if (problems.length > 0) {
		throw new Error(['The catalog is incomplete:', ...problems.map((problem) => `- ${problem}`)].join('\n'));
	}
	const inputs: Record<string, string> = { index: join(catalogDir, 'index.html') };
	for (const name of supported) {
		inputs[name] = join(catalogDir, `${name}.html`);
	}
	for (const name of prototypes) {
		inputs[`prototypes/${name}`] = join(catalogDir, 'prototypes', name, 'index.html');
	}
	return inputs;
}
