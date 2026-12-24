import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { galleryInputs, missingGalleryFiles } from '../../apps/catalog/gallery-pages.ts';
import { loadSupportedComponents } from '../../packages/ui/scripts/supported-components.ts';

const existing = (...files: string[]) => (file: string): boolean => files.includes(file);

test('a supported component with its page and its card is complete', () => {
	expect(missingGalleryFiles({
		supported: ['search-list'],
		prototypes: [],
		exists: existing('search-list.html', 'src/cards/search-list.ts'),
	})).toEqual([]);
});

test('a supported component without a catalog page is reported', () => {
	expect(missingGalleryFiles({
		supported: ['search-list', 'data-grid'],
		prototypes: [],
		exists: existing('search-list.html', 'src/cards/search-list.ts', 'src/cards/data-grid.ts'),
	})).toEqual(['"data-grid" is supported but apps/catalog/data-grid.html does not exist.']);
});

test('a supported component without a card for the start page is reported', () => {
	expect(missingGalleryFiles({
		supported: ['search-list'],
		prototypes: [],
		exists: existing('search-list.html'),
	})).toEqual(['"search-list" is supported but apps/catalog/src/cards/search-list.ts does not exist.']);
});

test('a prototype without a page or a card is reported', () => {
	expect(missingGalleryFiles({
		supported: [],
		prototypes: ['records-table', 'kanban'],
		exists: existing('prototypes/records-table/index.html', 'prototypes/records-table/card.ts', 'prototypes/kanban/index.html'),
	})).toEqual(['The prototype "kanban" has no apps/catalog/prototypes/kanban/card.ts.']);
});

test('the catalog builds the start page and one page for every supported component', () => {
	const supported = loadSupportedComponents(fileURLToPath(new URL('../../packages/ui/', import.meta.url)));
	const inputs = galleryInputs(fileURLToPath(new URL('../../apps/catalog/', import.meta.url)), supported);
	expect(Object.keys(inputs)).toEqual(expect.arrayContaining(['index', ...supported]));
});

test('the build stops when a supported component has no catalog page', () => {
	const catalog = fileURLToPath(new URL('../../apps/catalog/', import.meta.url));
	expect(() => galleryInputs(catalog, ['search-list', 'data-grid'])).toThrow('"data-grid" is supported but apps/catalog/data-grid.html does not exist.');
});
