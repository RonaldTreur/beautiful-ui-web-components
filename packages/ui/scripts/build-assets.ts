// Copies the files the module build does not emit into dist/:
//
//   dist/styles/tokens/global.css, theme.css   the design tokens, unchanged
//   dist/fonts/fonts.css                        the @font-face rules
//   dist/fonts/files/*.woff2                    the font files fonts.css names
//   dist/fonts/LICENSE-*.txt                    both font licenses
//   dist/THIRD_PARTY_NOTICES.md                 the notices for ported and adapted code
//
// The font files come from the pinned Fontsource packages in devDependencies.
// The token checks run first, so a build cannot ship tokens that break them.

import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPackageTokens } from './tokens.ts';

const packageDir = fileURLToPath(new URL('../', import.meta.url));
const dist = join(packageDir, 'dist');
const require = createRequire(import.meta.url);

/** Font file prefix → the Fontsource package that ships it, and its license name in dist. */
const fontPackages = [
	{ prefix: 'jetbrains-mono-', name: '@fontsource-variable/jetbrains-mono', license: 'LICENSE-JetBrains-Mono.txt' },
	{ prefix: 'inter-', name: '@fontsource-variable/inter', license: 'LICENSE-Inter.txt' },
] as const;

function fail(message: string): never {
	console.error(message);
	process.exit(1);
}

function packageFolder(name: string): string {
	return dirname(require.resolve(`${name}/package.json`));
}

const problems = checkPackageTokens(packageDir);
if (problems.length > 0) {
	fail(['The token checks failed, so the assets were not copied:', ...problems.map((problem) => `- ${problem}`)].join('\n'));
}

const tokensOut = join(dist, 'styles', 'tokens');
mkdirSync(tokensOut, { recursive: true });
for (const file of ['global.css', 'theme.css']) {
	copyFileSync(join(packageDir, 'src', 'styles', 'tokens', file), join(tokensOut, file));
}

const fontsSource = join(packageDir, 'src', 'fonts', 'fonts.css');
const fontsOut = join(dist, 'fonts');
mkdirSync(join(fontsOut, 'files'), { recursive: true });
copyFileSync(fontsSource, join(fontsOut, 'fonts.css'));

const urls = [...readFileSync(fontsSource, 'utf8').matchAll(/url\((['"]?)([^'")]+)\1\)/g)].map(([, , url]) => url);
if (urls.length === 0) {
	fail('src/fonts/fonts.css names no font files.');
}
for (const url of urls) {
	const file = /^\.\/files\/([a-z0-9-]+\.woff2)$/.exec(url)?.[1];
	const source = file && fontPackages.find(({ prefix }) => file.startsWith(prefix));
	if (!file || !source) {
		fail(`src/fonts/fonts.css names ${url}. Font URLs look like ./files/inter-latin-wght-normal.woff2.`);
	}
	try {
		copyFileSync(join(packageFolder(source.name), 'files', file), join(fontsOut, 'files', file));
	} catch (error) {
		fail(`${source.name} has no files/${file}: ${error instanceof Error ? error.message : String(error)}`);
	}
}
for (const { name, license } of fontPackages) {
	copyFileSync(join(packageFolder(name), 'LICENSE'), join(fontsOut, license));
}
// The tokens and the foundation inlined into every component carry values and
// rules from Beautiful UI, Tailwind CSS and shadow-plugin, whose MIT notices
// must travel with them.
copyFileSync(join(packageDir, '..', '..', 'THIRD_PARTY_NOTICES.md'), join(dist, 'THIRD_PARTY_NOTICES.md'));
console.log(`Copied the tokens, fonts.css, ${urls.length} font files, ${fontPackages.length} font licenses and the third-party notices to dist/.`);
