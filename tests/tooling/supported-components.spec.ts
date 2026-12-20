import { expect, test } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkSupportedComponents, publicEntries } from '../../packages/ui/scripts/supported-components.ts';

const entry = (name: string): string => `export * from './components/${name}/index.js';\n`;
const existing = (...names: string[]) => (name: string): boolean => names.includes(name);

test('an empty list and an entry that exports nothing agree', () => {
	expect(checkSupportedComponents({ list: [], aggregateSource: 'export {};\n', hasComponentEntry: existing() })).toEqual([]);
});

test('a list and an entry with the same components agree', () => {
	expect(checkSupportedComponents({
		list: ['search-list', 'approval-card'],
		aggregateSource: `// Aggregate entry\n${entry('approval-card')}${entry('search-list')}`,
		hasComponentEntry: existing('search-list', 'approval-card'),
	})).toEqual([]);
});

test('a supported component missing from the entry is reported', () => {
	expect(checkSupportedComponents({
		list: ['search-list'],
		aggregateSource: 'export {};\n',
		hasComponentEntry: existing('search-list'),
	})).toEqual(['"search-list" is supported but src/index.ts does not export it.']);
});

test('an exported component missing from the list is reported', () => {
	expect(checkSupportedComponents({
		list: [],
		aggregateSource: entry('search-list'),
		hasComponentEntry: existing('search-list'),
	})).toEqual(['src/index.ts exports "search-list" but supported-components.json does not list it.']);
});

test('a commented-out export does not count', () => {
	expect(checkSupportedComponents({
		list: ['search-list'],
		aggregateSource: `// ${entry('search-list')}`,
		hasComponentEntry: existing('search-list'),
	})).toEqual(['"search-list" is supported but src/index.ts does not export it.']);
});

test('a supported component without a folder entry is reported', () => {
	expect(checkSupportedComponents({
		list: ['search-list'],
		aggregateSource: entry('search-list'),
		hasComponentEntry: existing(),
	})).toEqual(['"search-list" is supported but src/components/search-list/index.ts does not exist.']);
});

test('other ways of referencing a component folder are reported', () => {
	const problems = checkSupportedComponents({
		list: [],
		aggregateSource: [
			"import './components/search-list/index.js';",
			"export { SearchList } from './components/search-list/index.js';",
			"export type * from './components/search-list/index.js';",
			"export * from './components/search-list/index.ts';",
			"export * from './components/search-list';",
			"export * from '././components/search-list/index.js';",
			"export * from './components/../components/search-list/index.js';",
			"export * as searchList from './components/search-list/index.js';",
		].join('\n'),
		hasComponentEntry: existing('search-list'),
	});
	expect(problems).toHaveLength(8);
	for (const problem of problems) {
		expect(problem).toContain("export * from './components/<name>/index.js';");
	}
});

test('a list that is not an array of unique kebab-case names is reported', () => {
	expect(checkSupportedComponents({ list: {}, aggregateSource: '', hasComponentEntry: existing() }))
		.toEqual(['supported-components.json must be a JSON array of component names.']);
	expect(checkSupportedComponents({
		list: ['search-list', 'search-list', 'SearchList', 3],
		aggregateSource: entry('search-list'),
		hasComponentEntry: existing('search-list'),
	})).toEqual([
		'supported-components.json lists "search-list" more than once.',
		'supported-components.json: "SearchList" is not a kebab-case component name.',
		'supported-components.json: 3 is not a kebab-case component name.',
	]);
});

test('an export listed twice in the entry is reported', () => {
	expect(checkSupportedComponents({
		list: ['search-list'],
		aggregateSource: entry('search-list') + entry('search-list'),
		hasComponentEntry: existing('search-list'),
	})).toEqual(['src/index.ts exports "search-list" more than once.']);
});

test('statements other than component exports and export {} are reported', () => {
	const problems = checkSupportedComponents({
		list: [],
		aggregateSource: [
			"import './register.js';",
			"export * from './register.js';",
			"export const version = '0.0.0';",
			"customElements.define('bui-sample', class extends HTMLElement {});",
		].join('\n'),
		hasComponentEntry: existing(),
	});
	expect(problems).toHaveLength(4);
	for (const problem of problems) {
		expect(problem).toContain('src/index.ts may contain only');
	}
});

/** A throwaway package folder with the given list, aggregate entry and component folders. */
function withPackage(
	files: { list: string; aggregate: string; components: string[] },
	run: (packageDir: string) => void,
): void {
	const packageDir = mkdtempSync(join(tmpdir(), 'bui-entries-'));
	try {
		writeFileSync(join(packageDir, 'supported-components.json'), files.list);
		mkdirSync(join(packageDir, 'src'));
		writeFileSync(join(packageDir, 'src', 'index.ts'), files.aggregate);
		for (const name of files.components) {
			mkdirSync(join(packageDir, 'src', 'components', name), { recursive: true });
			writeFileSync(join(packageDir, 'src', 'components', name, 'index.ts'), 'export {};\n');
		}
		run(packageDir);
	} finally {
		rmSync(packageDir, { recursive: true, force: true });
	}
}

test('public entries are the aggregate entry and the supported components only', () => {
	withPackage({ list: '["search-list"]', aggregate: entry('search-list'), components: ['search-list', 'draft'] }, (packageDir) => {
		expect(publicEntries(packageDir)).toEqual({
			'index': join(packageDir, 'src', 'index.ts'),
			'components/search-list/index': join(packageDir, 'src', 'components', 'search-list', 'index.ts'),
		});
	});
});

test('public entries refuse an invalid list', () => {
	withPackage({ list: '["Search List"]', aggregate: 'export {};\n', components: [] }, (packageDir) => {
		expect(() => publicEntries(packageDir)).toThrow('is not a kebab-case component name');
	});
	withPackage({ list: '[', aggregate: 'export {};\n', components: [] }, (packageDir) => {
		expect(() => publicEntries(packageDir)).toThrow('is not valid JSON');
	});
});

test('public entries refuse an aggregate entry that still exports a delisted component', () => {
	withPackage({ list: '["search-list"]', aggregate: entry('search-list') + entry('draft'), components: ['search-list', 'draft'] }, (packageDir) => {
		expect(() => publicEntries(packageDir)).toThrow('src/index.ts exports "draft" but supported-components.json does not list it.');
	});
});
