import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

/** A component folder name, which is also its tag without the `bui-` prefix. */
export const componentNamePattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export interface ParsedList {
	names: string[];
	problems: string[];
}

/** Reads supported-components.json: an array of unique component folder names. */
export function parseSupportedList(value: unknown): ParsedList {
	if (!Array.isArray(value)) {
		return { names: [], problems: ['supported-components.json must be a JSON array of component names.'] };
	}
	const names: string[] = [];
	const problems: string[] = [];
	for (const item of value) {
		if (typeof item !== 'string' || !componentNamePattern.test(item)) {
			problems.push(`supported-components.json: ${JSON.stringify(item)} is not a kebab-case component name.`);
		} else if (names.includes(item)) {
			problems.push(`supported-components.json lists "${item}" more than once.`);
		} else {
			names.push(item);
		}
	}
	return { names, problems };
}

const canonicalExport = /^\.\/components\/([a-z][a-z0-9]*(?:-[a-z0-9]+)*)\/index\.js$/;

/** The component name a statement re-exports, if it is `export * from './components/<name>/index.js';`. */
function canonicalComponent(statement: ts.Statement): string | null {
	if (!ts.isExportDeclaration(statement) || statement.isTypeOnly || statement.exportClause || statement.modifiers) {
		return null;
	}
	const specifier = statement.moduleSpecifier;
	if (!specifier || !ts.isStringLiteral(specifier) || statement.attributes) {
		return null;
	}
	return canonicalExport.exec(specifier.text)?.[1] ?? null;
}

/** `export {};`, which keeps an entry with no components a module. */
function isEmptyExport(statement: ts.Statement): boolean {
	return ts.isExportDeclaration(statement)
		&& !statement.isTypeOnly
		&& !statement.moduleSpecifier
		&& !!statement.exportClause
		&& ts.isNamedExports(statement.exportClause)
		&& statement.exportClause.elements.length === 0;
}

/**
 * Reads the component names the aggregate entry re-exports. The entry may
 * contain only comments, `export {};` and one line per supported component,
 * written `export * from './components/<name>/index.js';`. Every other
 * statement is reported, so no other path can register a component.
 */
export function parseAggregateEntry(source: string): ParsedList {
	const file = ts.createSourceFile('index.ts', source, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
	const names: string[] = [];
	const problems: string[] = [];
	for (const statement of file.statements) {
		const name = canonicalComponent(statement);
		if (name === null) {
			if (!isEmptyExport(statement)) {
				problems.push(`src/index.ts may contain only export * from './components/<name>/index.js'; lines and export {};. Found: ${statement.getText(file)}`);
			}
		} else if (names.includes(name)) {
			problems.push(`src/index.ts exports "${name}" more than once.`);
		} else {
			names.push(name);
		}
	}
	return { names, problems };
}

export interface SupportedComponentsInput {
	list: unknown;
	aggregateSource: string;
	hasComponentEntry: (name: string) => boolean;
}

/** Every way the list, the aggregate entry and the component folders disagree. Empty when they agree. */
export function checkSupportedComponents({ list, aggregateSource, hasComponentEntry }: SupportedComponentsInput): string[] {
	const supported = parseSupportedList(list);
	const aggregate = parseAggregateEntry(aggregateSource);
	const problems = [...supported.problems, ...aggregate.problems];
	for (const name of supported.names) {
		if (!hasComponentEntry(name)) {
			problems.push(`"${name}" is supported but src/components/${name}/index.ts does not exist.`);
		}
		if (!aggregate.names.includes(name)) {
			problems.push(`"${name}" is supported but src/index.ts does not export it.`);
		}
	}
	for (const name of aggregate.names) {
		if (!supported.names.includes(name)) {
			problems.push(`src/index.ts exports "${name}" but supported-components.json does not list it.`);
		}
	}
	return problems;
}

function readList(packageDir: string): unknown {
	const file = join(packageDir, 'supported-components.json');
	try {
		return JSON.parse(readFileSync(file, 'utf8'));
	} catch (error) {
		throw new Error(`${file} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
	}
}

/** Reads and validates `<packageDir>/supported-components.json`. Throws if it is invalid. */
export function loadSupportedComponents(packageDir: string): string[] {
	const { names, problems } = parseSupportedList(readList(packageDir));
	if (problems.length > 0) {
		throw new Error(problems.join('\n'));
	}
	return names;
}

/** A readable report of the problems {@link checkSupportedComponents} found. */
export function formatProblems(problems: string[]): string {
	return ['The supported-components list and src/index.ts disagree:', ...problems.map((problem) => `- ${problem}`)].join('\n');
}

/** Runs {@link checkSupportedComponents} on the files of the package in `packageDir`. */
export function checkPackage(packageDir: string): string[] {
	return checkSupportedComponents({
		list: readList(packageDir),
		aggregateSource: readFileSync(join(packageDir, 'src', 'index.ts'), 'utf8'),
		hasComponentEntry: (name) => existsSync(join(packageDir, 'src', 'components', name, 'index.ts')),
	});
}

/**
 * The package's public build entries: the aggregate `src/index.ts`, named
 * `index`, plus `components/<name>/index` for each supported component.
 *
 * Both emitters take their entries from here, so it runs the full consistency
 * check first. A stale aggregate entry that still exports a component removed
 * from the list stops the build before anything is written to `dist`.
 */
export function publicEntries(packageDir: string): Record<string, string> {
	const problems = checkPackage(packageDir);
	if (problems.length > 0) {
		throw new Error(formatProblems(problems));
	}
	const src = join(packageDir, 'src');
	const entries: Record<string, string> = { index: join(src, 'index.ts') };
	for (const name of loadSupportedComponents(packageDir)) {
		entries[`components/${name}/index`] = join(src, 'components', name, 'index.ts');
	}
	return entries;
}
