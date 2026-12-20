import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import globals from 'globals';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
	{
		// The upstream reference is a pinned submodule that is never edited or linted.
		ignores: ['**/node_modules/', '**/dist/', 'test-results/', 'playwright-report/', 'blob-report/', '.rex-loop/', 'apps/reference/upstream/'],
	},
	js.configs.recommended,
	tseslint.configs.recommended,
	{
		languageOptions: {
			ecmaVersion: 'latest',
			sourceType: 'module',
			globals: { ...globals.browser, ...globals.node },
		},
		plugins: { '@stylistic': stylistic },
		rules: {
			'@typescript-eslint/no-explicit-any': 'error',
			'@stylistic/indent': ['error', 'tab'],
			'@stylistic/quotes': ['error', 'single', { avoidEscape: true }],
			'@stylistic/semi': ['error', 'always'],
			'@stylistic/no-trailing-spaces': 'error',
			'@stylistic/eol-last': 'error',
		},
	},
	{
		// Vendored as an unmodified copy (see its PROVENANCE.md). Fixes go through
		// that file's change log, not through lint suppressions in the file.
		files: ['packages/ui/src/base/base-component.ts'],
		rules: {
			'@typescript-eslint/no-explicit-any': 'off',
			'@typescript-eslint/no-unused-expressions': 'off',
		},
	},
);
