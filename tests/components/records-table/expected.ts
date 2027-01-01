// Expected outcomes for the RecordsTable dataset in dataset.ts, written out by
// hand. Decision 0008 marks each observed reference behavior match, fix or
// drop; reference.spec.ts keeps the observations and panel.spec.ts and
// resize.spec.ts the approved behavior.

export const sixteenRowsExpected = {
	// The column whose panel opens, the last one, at the side of the scrolling
	// region. Upstream names the header button by its label.
	menuTriggerName: 'Links',
	// The column with the draggable edge, in the middle of the table, where the
	// edge is clear of any scrollbar. Upstream names the edge "Resize <label>
	// column".
	resizeColumnName: 'Connection strength',
	resizeHandleName: 'Resize Connection strength column',
	// The panel is a dialog named by its title, the column label.
	menuName: 'Links',
	pinName: 'Pin',
	unpinName: 'Unpin',
	// Upstream's menu has no role. Its prompt field identifies it.
	referencePromptName: 'Links calculation prompt',
	// A cell of the first row, the sticky Company column.
	firstCell: 'Aurora Scoops — Reykjavík',
	// The resized column's width in CSS pixels: the default and the narrowest a
	// drag reaches.
	startWidth: 210,
	minWidth: 120,
	// The menu sits this many CSS pixels from its trigger.
	menuGap: 6,
} as const;

/**
 * The order of the sixteen rows, by the button pressed and how many times.
 * "Last interaction" sorts by its text, as people read it. Rows that compare
 * equal keep the order of the dataset in both directions.
 */
export const orders = {
	atStart: [
		'Andes Snow Creamery — Quito',
		'Aurora Scoops — Reykjavík',
		'Blue Fig Gelato — Florence',
		'Cacao Norte — Oaxaca',
		'Cape Vanilla Co. — Cape Town',
		'Cloudberry Cone — Helsinki',
		'Kumo Creamery — Tokyo',
		'Lumen Soft Serve — Copenhagen',
		'Maple Orbit — Montréal',
		'Palm Sugar Creamery — Bangkok',
		'Pine & Pistachio — Istanbul',
		'Rosewater Kulfi — Jaipur',
		'Sahara Swirl — Marrakech',
		'Silk Road Sorbet — Tbilisi',
		'Sol y Nieve — Buenos Aires',
		'Tasman Sea Gelato — Hobart',
	],
	lastAscending: [
		'Maple Orbit — Montréal',
		'Sol y Nieve — Buenos Aires',
		'Tasman Sea Gelato — Hobart',
		'Rosewater Kulfi — Jaipur',
		'Palm Sugar Creamery — Bangkok',
		'Kumo Creamery — Tokyo',
		'Sahara Swirl — Marrakech',
		'Lumen Soft Serve — Copenhagen',
		'Aurora Scoops — Reykjavík',
		'Silk Road Sorbet — Tbilisi',
		'Pine & Pistachio — Istanbul',
		'Cacao Norte — Oaxaca',
		'Andes Snow Creamery — Quito',
		'Cloudberry Cone — Helsinki',
		'Blue Fig Gelato — Florence',
		'Cape Vanilla Co. — Cape Town',
	],
	lastDescending: [
		'Blue Fig Gelato — Florence',
		'Cape Vanilla Co. — Cape Town',
		'Cloudberry Cone — Helsinki',
		'Andes Snow Creamery — Quito',
		'Cacao Norte — Oaxaca',
		'Silk Road Sorbet — Tbilisi',
		'Pine & Pistachio — Istanbul',
		'Aurora Scoops — Reykjavík',
		'Lumen Soft Serve — Copenhagen',
		'Sahara Swirl — Marrakech',
		'Kumo Creamery — Tokyo',
		'Palm Sugar Creamery — Bangkok',
		'Sol y Nieve — Buenos Aires',
		'Tasman Sea Gelato — Hobart',
		'Rosewater Kulfi — Jaipur',
		'Maple Orbit — Montréal',
	],
	strengthAscending: [
		'Cloudberry Cone — Helsinki',
		'Cacao Norte — Oaxaca',
		'Blue Fig Gelato — Florence',
		'Sahara Swirl — Marrakech',
		'Palm Sugar Creamery — Bangkok',
		'Cape Vanilla Co. — Cape Town',
		'Andes Snow Creamery — Quito',
		'Rosewater Kulfi — Jaipur',
		'Pine & Pistachio — Istanbul',
		'Sol y Nieve — Buenos Aires',
		'Maple Orbit — Montréal',
		'Tasman Sea Gelato — Hobart',
		'Silk Road Sorbet — Tbilisi',
		'Lumen Soft Serve — Copenhagen',
		'Aurora Scoops — Reykjavík',
		'Kumo Creamery — Tokyo',
	],
	strengthDescending: [
		'Aurora Scoops — Reykjavík',
		'Kumo Creamery — Tokyo',
		'Sol y Nieve — Buenos Aires',
		'Maple Orbit — Montréal',
		'Tasman Sea Gelato — Hobart',
		'Silk Road Sorbet — Tbilisi',
		'Lumen Soft Serve — Copenhagen',
		'Blue Fig Gelato — Florence',
		'Sahara Swirl — Marrakech',
		'Palm Sugar Creamery — Bangkok',
		'Cape Vanilla Co. — Cape Town',
		'Andes Snow Creamery — Quito',
		'Rosewater Kulfi — Jaipur',
		'Pine & Pistachio — Istanbul',
		'Cloudberry Cone — Helsinki',
		'Cacao Norte — Oaxaca',
	],
} as const;

/** The widths of the columns and of the empty last one, in a frame narrower than their sum. */
export const ownWidths = [270, 275, 190, 210, 175, 100];

/** What the summary row shows for the sixteen rows. */
export const summaryTexts = ['16 count', 'Add calculation', '—', '48% average', '12 links', ''];

/** What the panel of each column shows at the start. A column without a prompt shows the placeholder. */
export const columnPanels: Readonly<Record<string, { type: string; tool: string; inputs: string; prompt?: string }>> = {
	'Company': { type: 'Text', tool: 'User input', inputs: 'Select inputs' },
	'Categories': { type: 'Multi select', tool: 'Sprinkles 5', inputs: 'Company', prompt: 'Tag each Company with its market categories.' },
	'Last interaction': { type: 'Date', tool: 'User input', inputs: 'Select inputs' },
	'Connection strength': { type: 'Single select', tool: 'Sprinkles 5', inputs: 'Last interaction', prompt: 'Score the relationship from Last interaction.' },
	'Links': { type: 'URL', tool: 'Web search', inputs: 'Company', prompt: 'Find the website for Company.' },
};

/** The rows of each menu of the last header. */
export const menuRows = {
	'New property': ['Text', 'File', 'Collection', 'Single select', 'Multi select', 'URL', 'Reference', 'JSON', 'File splitter'],
	'Table options': ['Add property', 'Compact columns', 'Reset column widths', 'Clear selection'],
} as const;

/** The widths after "Compact columns", with the last one as it was. */
export const compactWidths = [220, 220, 155, 180, 160, 100];
