// What the catalog page gives <bui-records-table>. `sixteen` and `sixty` are
// upstream's rows, from dataset.ts and sixty-rows.ts, in the port's shape.
// `mixed` and `empty` only the port can show. The reference route does not
// import this file, as it reads the package's types.

import type {
	RecordsTableColumn,
	RecordsTableColumnSetting,
	RecordsTableColumnType,
	RecordsTableLabels,
	RecordsTableRow,
	RecordsTableSummary,
	RecordsTableTagColor,
	RecordsTableTone,
	RecordsTableTool,
} from '../../../packages/ui/src/components/records-table/index.ts';
import { type ColumnKey, type RecordsRow, type Strength, sixteenRows, strengthLabels } from './dataset.ts';
import { furtherRows } from './sixty-rows.ts';

/** What a host gives <bui-records-table>. */
export interface RecordsTableInput {
	/** The table's name, the `label` attribute. */
	readonly name: string;
	readonly labels: Partial<RecordsTableLabels>;
	readonly columns: readonly RecordsTableColumn[];
	readonly rows: readonly RecordsTableRow[];
	readonly summaries: Readonly<Record<string, RecordsTableSummary>>;
	/** The column that sorts at the start. */
	readonly sortKey: string;
	/** What the columns' panels offer. */
	readonly types: readonly RecordsTableColumnType[];
	readonly tools: readonly RecordsTableTool[];
	readonly settings: readonly RecordsTableColumnSetting[];
}

/** Upstream's NEW_PROPERTY_TYPES. A column can have the type Date, which upstream does not offer. */
const types: readonly RecordsTableColumnType[] = [
	{ key: 'text', label: 'Text', icon: 'text' },
	{ key: 'file', label: 'File', icon: 'file' },
	{ key: 'collection', label: 'Collection', icon: 'collection' },
	{ key: 'single-select', label: 'Single select', icon: 'single-select' },
	{ key: 'multi-select', label: 'Multi select', icon: 'multi-select' },
	{ key: 'url', label: 'URL', icon: 'url' },
	{ key: 'reference', label: 'Reference', icon: 'reference' },
	{ key: 'json', label: 'JSON', icon: 'json' },
	{ key: 'file-splitter', label: 'File splitter', icon: 'file-splitter' },
];

/** Upstream's MODEL_OPTIONS, and the two tools that only its columns have. */
const tools: readonly RecordsTableTool[] = [
	{ key: 'sprinkles-5', label: 'Sprinkles 5', kind: 'model' },
	{ key: 'sprinkles-4-2', label: 'Sprinkles 4.2', kind: 'model' },
	{ key: 'sprinkles-mini', label: 'Sprinkles Mini', kind: 'model' },
	{ key: 'web-search', label: 'Web search', kind: 'web', selectable: false },
	{ key: 'user-input', label: 'User input', kind: 'user', selectable: false },
];

/** Upstream's switches under "More settings". */
const settings: readonly RecordsTableColumnSetting[] = [
	{ key: 'required', label: 'Required value' },
	{ key: 'allow-empty', label: 'Allow empty results' },
	{ key: 'confidence', label: 'Show confidence' },
];

/** Upstream's start of the switches of every panel. */
const atStart = { grounding: false, settings: { 'required': false, 'allow-empty': true, 'confidence': false } } as const;

/** Upstream's hue for each tag (TAG_COLORS in RecordsTable.tsx). */
const tagColors: Readonly<Record<string, RecordsTableTagColor>> = {
	'B2B': 'amber',
	'B2C': 'lime',
	'Cafe': 'red',
	'Catering': 'magenta',
	'Dairy-free': 'cyan',
	'Gelato': 'purple',
	'Imports': 'orange',
	'Local': 'green',
	'Seasonal': 'yellow',
	'Sorbet': 'pink',
	'Vegan': 'lime',
	'Wholesale': 'amber',
};

/** Upstream's dot and rank for each strength (STRENGTH in RecordsTable.tsx). It sorts by the rank. */
const strengths: Readonly<Record<Strength, { tone: RecordsTableTone; rank: number }>> = {
	strong: { tone: 'positive', rank: 3 },
	weak: { tone: 'warning', rank: 2 },
	veryweak: { tone: 'danger', rank: 1 },
	none: { tone: 'neutral', rank: 0 },
};

/** A row of upstream's in the port's shape. */
function toPortRow({ id, name, tags, last, strength, website }: RecordsRow): RecordsTableRow {
	const href = website === undefined ? undefined : `https://${website}`;
	return {
		id,
		cells: {
			company: { text: name, href },
			categories: { tags: tags.map((text) => ({ text, color: tagColors[text] })) },
			last: { text: last, muted: last === 'No contact' },
			strength: { text: strengthLabels[strength], tone: strengths[strength].tone, sortValue: strengths[strength].rank },
			...website === undefined || href === undefined ? {} : { links: { text: website, href } },
		},
	};
}

/** What upstream fixes for each column in its source (COLUMN_META and the headers). */
const kinds = {
	company: { kind: 'primary', config: { type: 'text', tool: 'user-input', ...atStart } },
	categories: {
		kind: 'tags',
		icon: 'multi-select',
		summaryAction: true,
		config: { type: 'multi-select', tool: 'sprinkles-5', inputs: ['company'], prompt: ['Tag each ', { column: 'company' }, ' with its market categories.'], ...atStart },
	},
	last: { kind: 'text', icon: 'date', sortable: true, config: { type: 'Date', tool: 'user-input', ...atStart } },
	strength: {
		kind: 'status',
		icon: 'single-select',
		sortable: true,
		config: { type: 'single-select', tool: 'sprinkles-5', inputs: ['last'], prompt: ['Score the relationship from ', { column: 'last' }, '.'], ...atStart },
	},
	links: { kind: 'link', icon: 'url', config: { type: 'url', tool: 'web-search', inputs: ['company'], prompt: ['Find the website for ', { column: 'company' }, '.'], ...atStart } },
} as const satisfies Record<ColumnKey, Partial<RecordsTableColumn>>;

/** Upstream's columns in the port's shape. */
const portColumns: readonly RecordsTableColumn[] = sixteenRows.columns
	.map(({ key, label, width, minWidth, compactWidth }) => ({ key, label, width, minWidth, compactWidth, ...kinds[key] }));

/** The column upstream adds, whatever type is picked, to a table whose first column has the key `first`. */
export const competitorsColumn = (first: string): RecordsTableColumn => ({
	key: 'competitors',
	label: 'Competitors',
	kind: 'text',
	icon: 'text',
	width: 240,
	minWidth: 120,
	compactWidth: 200,
	hideable: true,
	config: { type: 'text', tool: 'web-search', inputs: [first], prompt: ['Find competitors for ', { column: first }], ...atStart },
});

const competitors = [
	'Frost & Ladle',
	'Polar Pint Co.',
	'Meltwater Creamery',
	'Cirrus Scoops',
	'Golden Churn',
	'Velvet Freeze',
	'North Cone Collective',
	'Sundae Syndicate',
];

/** What upstream's calculation of that column finds for the row at `place` in the order shown. */
export const competitorsAt = (place: number): string => `${competitors[place % 8]}, ${competitors[(place + 3) % 8]}`;

/** Upstream's table with some of its rows. Upstream works out the two figures itself. */
function companies(rows: readonly RecordsRow[], average: string, links: string): RecordsTableInput {
	return {
		name: 'Companies',
		labels: { selectAll: 'Select all companies', promptPlaceholder: 'Set a prompt (press @ to mention an input)' },
		columns: portColumns,
		rows: rows.map(toPortRow),
		summaries: { strength: { text: average, tone: 'warning' }, links: { text: links, muted: true } },
		sortKey: 'company',
		types,
		tools,
		settings,
	};
}

const longText = 'A very long note that no column of this table has the room to show from its beginning to its end';

/** Other kinds in another order, with blank, repeated, long, unsafe and unknown data. Made up. */
const mixed: RecordsTableInput = {
	name: 'Shipments',
	labels: {},
	columns: [
		{ key: 'shipment', label: 'Shipment', kind: 'primary', width: 240, sortable: true },
		{ key: 'tracking', label: 'Tracking', kind: 'link', icon: 'reference' },
		{ key: 'state', label: 'State', kind: 'status', icon: 'collection', width: 160, summaryAction: true },
		{
			key: 'weight',
			label: 'Weight',
			kind: 'text',
			icon: 'json',
			width: 140,
			minWidth: 100,
			sortable: true,
			hideable: true,
			// A type and a tool that no list has, inputs that name no other column, and a prompt that mentions one that is gone.
			config: { type: 'Kilograms', tool: 'Scale 9', inputs: ['weight', 'gone', 'goods', 'tracking', '__proto__'], prompt: ['Weigh ', { column: 'goods' }, ' with ', { column: 'gone' }] },
		},
		{ key: 'goods', label: 'Goods', kind: 'tags', icon: 'file', width: 220 },
		{ key: '__proto__', label: 'Notes', kind: 'text', icon: 'text' },
	],
	rows: [
		{
			id: 'one',
			cells: JSON.parse(JSON.stringify({
				shipment: { text: 'Crate 10', href: 'https://shipments.example.com/10' },
				tracking: { text: 'track-10', href: 'https://tracking.example.com/10' },
				state: { text: 'Delivered', tone: 'positive' },
				weight: { text: '9 kg', sortValue: 9 },
				goods: { tags: [{ text: 'Cones', color: 'amber' }, { text: 'Cones', color: 'amber' }, { text: '  ' }, { text: 'Spoons' }] },
				NOTES: { text: 'Handle with care' },
			}).replace('NOTES', '__proto__')) as RecordsTableRow['cells'],
		},
		{
			id: 'two',
			cells: {
				shipment: { text: '   ', href: 'https://shipments.example.com/2' },
				tracking: { text: 'unsafe address', href: 'javascript:alert(1)' },
				state: { text: ' ' },
				weight: { text: '100 kg', sortValue: 100 },
				goods: { tags: [] },
			},
		},
		{
			id: 'three',
			cells: {
				shipment: { text: longText },
				tracking: { text: longText, href: 'https://tracking.example.com/3' },
				state: { text: longText, tone: 'danger' },
				weight: { text: '20 kg', sortValue: 20 },
				goods: { tags: [{ text: longText, color: 'green' }, { text: 'Cups', color: 'cyan' }, { text: 'Napkins', color: 'pink' }] },
			},
		},
	],
	summaries: { weight: { text: '129 kg' } },
	sortKey: '',
	types: types.slice(0, 2),
	tools: tools.slice(3),
	settings: [],
};

export const recordsTableInputs = {
	sixteen: companies(sixteenRows.rows, '48% average', '12 links'),
	sixty: companies([...sixteenRows.rows, ...furtherRows], '55% average', '48 links'),
	mixed,
	empty: companies([], '—', '0 links'),
} as const satisfies Record<string, RecordsTableInput>;

export type RecordsTableInputName = keyof typeof recordsTableInputs;

/** The first is each page's default. */
export const recordsTableInputNames = ['sixteen', 'sixty', 'mixed', 'empty'] as const satisfies readonly RecordsTableInputName[];
