// The RecordsTable dataset. The React reference route and the catalog
// prototype page both import this file, so each side renders the same input.
//
// The rows are the first sixteen of the demo rows upstream's RecordsTable
// ships as its default (INITIAL_ROWS in components/primitives/RecordsTable.tsx
// at d89776f). They are synthetic: every website is under example.com. Sixteen
// rows are more than the 438px scrolling region shows, so it scrolls in both
// directions.
//
// Identity rules: a row is identified by its `id`, which is unique. A column is
// identified by its `key`, which is unique.
//
// inputs.ts gives these rows and columns the shape <bui-records-table> takes.

export type Strength = 'strong' | 'weak' | 'veryweak' | 'none';

export interface RecordsRow {
	readonly id: string;
	readonly name: string;
	readonly tags: readonly string[];
	readonly last: string;
	readonly strength: Strength;
	readonly website?: string;
}

export type ColumnKey = 'company' | 'categories' | 'last' | 'strength' | 'links';

export interface RecordsColumn {
	readonly key: ColumnKey;
	readonly label: string;
	/** Width in CSS pixels, upstream's DEFAULT_COLUMN_WIDTHS. */
	readonly width: number;
	/** The narrowest width a drag can reach, upstream's startColumnResize minimum. */
	readonly minWidth: number;
	/** Whether the header opens the column menu. The prototype isolates one. */
	readonly menu: boolean;
	/** Whether the header has a draggable edge. The prototype isolates one. */
	readonly resizable: boolean;
}

export interface RecordsTableDataset {
	/** Upstream's accessible name for the scrolling region. */
	readonly label: string;
	readonly columns: readonly RecordsColumn[];
	readonly rows: readonly RecordsRow[];
}

/**
 * The page around the table, the same on the reference route and the prototype
 * page (layout in stage.css): a text field outside the table, a button that
 * removes the table, and the scrolling host the table sits in, inside a
 * transformed ancestor. The outside control is a text field because WebKit
 * does not focus a button that is clicked.
 */
export const stageLabels = {
	outside: 'Outside control',
	remove: 'Remove table',
	host: 'Scrolling host',
} as const;

/** Upstream's labels for each strength (STRENGTH in RecordsTable.tsx). */
export const strengthLabels: Readonly<Record<Strength, string>> = {
	strong: 'Very strong',
	weak: 'Weak',
	veryweak: 'Very weak',
	none: 'No communication',
};

/** The text upstream shows in each cell of a row, by column key. */
export function cellTexts(row: RecordsRow): Record<ColumnKey, string> {
	return {
		company: row.name,
		categories: row.tags.join(', '),
		last: row.last,
		strength: strengthLabels[row.strength],
		links: row.website ?? '—',
	};
}

export const sixteenRows: RecordsTableDataset = {
	label: 'Companies table. Scroll horizontally and vertically to view all columns and records.',
	columns: [
		{ key: 'company', label: 'Company', width: 270, minWidth: 180, menu: false, resizable: false },
		{ key: 'categories', label: 'Categories', width: 275, minWidth: 120, menu: false, resizable: false },
		{ key: 'last', label: 'Last interaction', width: 190, minWidth: 120, menu: false, resizable: false },
		{ key: 'strength', label: 'Connection strength', width: 210, minWidth: 120, menu: false, resizable: true },
		{ key: 'links', label: 'Links', width: 175, minWidth: 120, menu: true, resizable: false },
	],
	rows: [
		{ id: 'aurora', name: 'Aurora Scoops — Reykjavík', tags: ['Gelato', 'Seasonal'], last: '9 days ago', strength: 'strong', website: 'aurora-scoops.example.com' },
		{ id: 'kumo', name: 'Kumo Creamery — Tokyo', tags: ['B2C', 'Cafe', 'Vegan'], last: '3 weeks ago', strength: 'strong', website: 'kumo-creamery.example.com' },
		{ id: 'sol-nieve', name: 'Sol y Nieve — Buenos Aires', tags: ['Gelato', 'Local'], last: '2 months ago', strength: 'weak', website: 'sol-y-nieve.example.com' },
		{ id: 'maple-orbit', name: 'Maple Orbit — Montréal', tags: ['B2B', 'Wholesale', 'Seasonal'], last: '15 days ago', strength: 'weak', website: 'maple-orbit.example.com' },
		{ id: 'blue-fig', name: 'Blue Fig Gelato — Florence', tags: ['Gelato', 'Cafe'], last: 'over 1 year ago', strength: 'veryweak', website: 'blue-fig.example.com' },
		{ id: 'sahara-swirl', name: 'Sahara Swirl — Marrakech', tags: ['Sorbet', 'Local'], last: '5 months ago', strength: 'veryweak' },
		{ id: 'cloudberry', name: 'Cloudberry Cone — Helsinki', tags: ['Dairy-free', 'Seasonal'], last: 'No contact', strength: 'none', website: 'cloudberry-cone.example.com' },
		{ id: 'palm-sugar', name: 'Palm Sugar Creamery — Bangkok', tags: ['B2C', 'Vegan'], last: '3 months ago', strength: 'veryweak', website: 'palm-sugar.example.com' },
		{ id: 'cape-vanilla', name: 'Cape Vanilla Co. — Cape Town', tags: ['Wholesale', 'Imports'], last: 'over 1 year ago', strength: 'veryweak', website: 'cape-vanilla.example.com' },
		{ id: 'andes-snow', name: 'Andes Snow Creamery — Quito', tags: ['Gelato', 'Catering'], last: 'almost 2 years ago', strength: 'veryweak' },
		{ id: 'tasman-sea', name: 'Tasman Sea Gelato — Hobart', tags: ['Gelato', 'Local'], last: '2 months ago', strength: 'weak', website: 'tasman-sea.example.com' },
		{ id: 'silk-road', name: 'Silk Road Sorbet — Tbilisi', tags: ['Sorbet', 'Imports'], last: 'about 1 month ago', strength: 'weak', website: 'silk-road.example.com' },
		{ id: 'rosewater', name: 'Rosewater Kulfi — Jaipur', tags: ['B2C', 'Seasonal'], last: '2 months ago', strength: 'veryweak' },
		{ id: 'lumen', name: 'Lumen Soft Serve — Copenhagen', tags: ['Dairy-free', 'Cafe'], last: '8 months ago', strength: 'weak', website: 'lumen-soft-serve.example.com' },
		{ id: 'cacao-norte', name: 'Cacao Norte — Oaxaca', tags: ['B2B', 'Local', 'Wholesale'], last: 'about 2 years ago', strength: 'none', website: 'cacao-norte.example.com' },
		{ id: 'pine-pistachio', name: 'Pine & Pistachio — Istanbul', tags: ['Gelato', 'Catering'], last: 'about 1 month ago', strength: 'veryweak' },
	],
};

/** `wide` gives the fixture more room than the columns ask for (frame.css). */
export const recordsTableWidths = ['default', 'wide'] as const;
