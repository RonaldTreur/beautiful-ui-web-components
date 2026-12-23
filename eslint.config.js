import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import globals from 'globals';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
	{
		// The upstream reference is a pinned submodule that is never edited or linted, and neither are the patched copies the build makes of its files.
		ignores: ['**/node_modules/', '**/dist/', 'test-results/', 'playwright-report/', 'blob-report/', '.rex-loop/', 'apps/reference/upstream/', 'apps/reference/patched/'],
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
			// Matches TypeScript's own rule: a leading underscore marks an unused parameter.
			'@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
			'@stylistic/indent': ['error', 'tab'],
			'@stylistic/quotes': ['error', 'single', { avoidEscape: true }],
			'@stylistic/semi': ['error', 'always'],
			'@stylistic/no-trailing-spaces': 'error',
			'@stylistic/eol-last': 'error',
		},
	},
);
