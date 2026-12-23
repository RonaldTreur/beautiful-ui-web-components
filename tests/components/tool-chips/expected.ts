// Expected outcomes for the ToolChips datasets in dataset.ts. They are written
// out by hand, not derived from the dataset, so a fixture that drops, repeats
// or reorders rows or chips fails. Where the reference behaves differently
// from the approved expectation, the observed reference result sits beside it
// as `reference`, and docs/decisions/0014-tool-chips.md records why.
//
// Both fixtures log events in the same shape: the catalog page logs the
// element's events, and the reference route logs upstream's onOpenChange and
// onToggleRow callbacks as `open-changed` and `row-toggled`. Upstream's
// onToggleRow does not say which row, so the reference logs no `index`, and
// its "more" control has no callback, so only the port logs `more-requested`.

/** An event as either fixture logs it: its type and its detail. */
export type LoggedEvent =
	| { type: 'open-changed'; detail: { open: boolean } }
	| { type: 'row-toggled'; detail: { index?: number; label: string; open: boolean } }
	| { type: 'more-requested'; detail: null };

export const openChanged = (open: boolean): LoggedEvent => ({ type: 'open-changed', detail: { open } });
/** A row press as the port reports it. */
export const rowToggled = (index: number, label: string, open: boolean): LoggedEvent => ({ type: 'row-toggled', detail: { index, label, open } });
/** A row press as upstream reports it: by label alone. */
export const rowToggledByLabel = (label: string, open: boolean): LoggedEvent => ({ type: 'row-toggled', detail: { label, open } });
export const moreRequested: LoggedEvent = { type: 'more-requested', detail: null };

/** Where a fixture's focus is, in terms a scenario can compare across sides. */
export type FocusPlace = 'page' | `button ${string}` | 'elsewhere';

/** The texts of each row of the `run` dataset: its label, its chip and its detail lines, shown or not. */
const runRows = [
	['Thinking', 'Planning the churn schedule…', 'Weekend demand carries pistachio, so it churns first.', 'Batch capacity leaves two evening freezer windows.'],
	['Write 204 lines', 'ChurnSchedule.tsx', '+ const windows = slots.filter((s) => s.temp <= -12)', '+ return schedule(windows, { hero: "pistachio" })'],
	['Rebuild and verify', 'npm run freeze', '✓ built in 1.2s', '✓ 34 checks passed'],
	['Read image', 'flavor-chart.png', '1280 × 720 · line chart, three summers.', 'Mint chip trends up 12% through July.'],
] as const;

/** The texts of the chips of the `run` dataset, and the control after them. A file with nothing removed shows no count for it. */
const runChips = ['flavors.css', '+13', 'ChurnSchedule.tsx', '+74', '−41', 'menu.ts', '+8', '−2', '+2 more'] as const;

/**
 * TOOL-01 · Upstream's timeline for the `run` dataset: the header from the
 * start, one more row every 700ms, and the chips 700ms after the last row.
 * `texts[n]` is what the run holds below the header from `n * 700`ms.
 */
export const tool01 = {
	header: '4 tool calls, 2 messages',
	texts: [
		[],
		[...runRows[0]],
		[...runRows[0], ...runRows[1]],
		[...runRows[0], ...runRows[1], ...runRows[2]],
		[...runRows[0], ...runRows[1], ...runRows[2], ...runRows[3]],
		[...runRows[0], ...runRows[1], ...runRows[2], ...runRows[3], ...runChips],
	],
	/** The names the rows have, and the files of the chips, in order. */
	rows: ['Thinking', 'Write 204 lines', 'Rebuild and verify', 'Read image'],
	files: ['flavors.css', 'ChurnSchedule.tsx', 'menu.ts'],
	more: '+2 more',
} as const;

/** TOOL-02 · The header closes and opens the run, by pointer and by keyboard. Both sides report each press. */
export const tool02 = {
	events: [openChanged(false), openChanged(true), openChanged(false)],
} as const;

/**
 * TOOL-03 · Rows open and close one by one, and any number may be open. Each
 * step names the row to press and what is open after it, as "false" or "true"
 * for each row. The port says which row by its index too.
 */
export const tool03 = {
	steps: [
		{ press: 'Write 204 lines', open: ['false', 'true', 'false', 'false'] },
		{ press: 'Read image', open: ['false', 'true', 'false', 'true'] },
		{ press: 'Read image', open: ['false', 'true', 'false', 'false'] },
	],
	events: {
		port: [rowToggled(1, 'Write 204 lines', true), rowToggled(3, 'Read image', true), rowToggled(3, 'Read image', false)],
		reference: [rowToggledByLabel('Write 204 lines', true), rowToggledByLabel('Read image', true), rowToggledByLabel('Read image', false)],
	},
} as const;

/**
 * TOOL-04 · Two rows share the label "Read file" and two chips the name
 * "index.ts". Upstream remembers open rows by label, so pressing the second
 * row opens both, and it looks a preview up by file name: both chips say they
 * are expanded, and the preview shows the counts of the first file with the
 * lines of the last. The port opens the one row, reports its index, and each
 * chip previews its own diff.
 */
export const tool04 = {
	texts: [
		'Read file', 'flavors.ts', '48 lines, six flavors.',
		'Read file', 'suppliers.ts', '112 lines, nine suppliers.',
		'Run tests', 'npm test', '✓ 12 passed',
		'index.ts', '+3', 'index.ts', '+5', '−1', '+1 more',
	],
	// After pressing the second "Read file": what is open, for each row.
	open: {
		port: ['false', 'true', 'false'],
		reference: ['true', 'true', 'false'],
	},
	events: {
		port: [rowToggled(1, 'Read file', true)],
		reference: [rowToggledByLabel('Read file', true)],
	},
	// With the pointer on the second "index.ts": which chips say they are expanded, and what the preview holds.
	expanded: {
		port: ['false', 'true'],
		reference: ['true', 'true'],
	},
	/** A line only the second file's preview has. */
	line: 'export * from "./suppliers";',
	preview: {
		port: ['index.ts', '+5', '−1', '−', 'export * from "./cones";', '+', 'export * from "./suppliers";'],
		reference: ['index.ts', '+3', '−', 'export * from "./cones";', '+', 'export * from "./suppliers";'],
	},
} as const;

/**
 * TOOL-05 · The host gives a longer list of steps after the run finished: the
 * rows that were there stay, open ones open. Upstream starts its timer again
 * for the new row and takes the chips away until it has shown: 700ms later
 * both sides show the same.
 */
export const tool05 = {
	added: { icon: 'run', label: 'Run tests', chip: 'npm test', mono: true, detailMono: true, detail: [{ text: '✓ 12 passed' }] },
	texts: [...tool01.texts[4], 'Run tests', 'npm test', '✓ 12 passed', ...runChips],
	open: ['false', 'true', 'false', 'false', 'false'],
} as const;

/**
 * TOOL-06 · The preview of a chip: what it holds, where it sits against its
 * chip, and which chip says it is expanded. A context line has a blank sign,
 * and leading spaces of a line are not compared.
 */
export const tool06 = {
	file: 'ChurnSchedule.tsx',
	/** A line only this preview has. */
	line: 'const slots = coldSlots(week);',
	preview: [
		'ChurnSchedule.tsx', '+74', '−41',
		'const slots = coldSlots(week);',
		'−', 'const windows = slots;',
		'+', 'const windows = slots.filter(',
		'+', '(s) => s.temp <= -12,',
		'+', ');',
	],
	expanded: ['false', 'true', 'false'],
	/** The next chip in the Tab order, a line of its preview, and what is expanded once focus is on it. */
	next: { file: 'menu.ts', line: 'export const hero = "pistachio";', expanded: ['false', 'false', 'true'] },
} as const;

/** Upstream's placement: 6px between a chip and its preview, 12px between the preview and the viewport's edge, 288px wide. */
export const previewGeometry = { gap: 6, margin: 12, width: 288 } as const;

/**
 * TOOL-10 · The host gives a shorter list of diffs while the last chip's
 * preview shows. The port closes the preview with its chip. Upstream's stays,
 * for a file it no longer has: it keeps the name, its count is a "+" without
 * a number and its lines are gone.
 */
export const tool10 = {
	file: 'menu.ts',
	line: 'export const hero = "pistachio";',
	/** The chips that stay. */
	texts: [...tool01.texts[4], 'flavors.css', '+13', 'ChurnSchedule.tsx', '+74', '−41', '+2 more'],
	stalePreview: ['menu.ts', '+'],
} as const;

/** TOOL-11 · The host changes the labels: the header and the control after the chips show the new texts. */
export const tool11 = {
	labels: { header: '6 tool calls', more: '+9 more' },
} as const;

/** TOOL-12 · A press on the control after the chips. Only the port reports it. */
export const tool12 = {
	events: {
		port: [moreRequested],
		reference: [],
	},
} as const;
