// Expected outcomes for the DiffTable datasets in dataset.ts, written out by
// hand and not derived from the dataset.
// docs/decisions/0026-diff-table.md records where the sides differ.

/** One row as it is drawn. A folded row is not listed. */
export interface ShownRow {
	texts: string[];
	tint: 'removed' | 'added' | 'none' | 'changing';
	/** A line goes through the third text. */
	struck: boolean;
	/** The mark at the end of a changed row. */
	mark: 'included' | 'excluded' | 'none';
}

/** Everything the table shows below its heading. */
export interface Shown {
	hint: string;
	columns: string[];
	rows: ShownRow[];
	/** The summary, or the applied message. Empty without a footer. */
	footer: string;
	button: string;
}

type Mark = 'included' | 'excluded';

const columns = ['Flavor', 'Category', 'Supplier'];
const hint = 'Click changed rows to toggle';

export const plainRow = (...texts: string[]): ShownRow => ({ texts, tint: 'none', struck: false, mark: 'none' });

export const removedRow = (mark: Mark, ...texts: string[]): ShownRow => ({ texts, tint: mark === 'included' ? 'removed' : 'none', struck: mark === 'included', mark });

export const addedRow = (mark: Mark, ...texts: string[]): ShownRow => ({ texts, tint: mark === 'included' ? 'added' : 'none', struck: false, mark });

const rocky = ['Rocky Road', 'Classic', 'aurora-scoops'];
const bubblegum = ['Bubblegum', 'Retro', 'kumo-creamery'];
const mint = ['Mint Chip', 'Classic', 'maple-orbit'];
const pistachio = ['Pistachio', 'Seasonal', 'maple-orbit'];

/** `demo` at the last stage with these marks, in the order of the changed rows. */
function demoShown(marks: readonly [Mark, Mark, Mark], footer: string, button: string): Shown {
	return {
		hint,
		columns,
		rows: [removedRow(marks[0], ...rocky), removedRow(marks[1], ...bubblegum), plainRow(...mint), addedRow(marks[2], ...pistachio)],
		footer,
		button,
	};
}

const complete = demoShown(['included', 'included', 'included'], '2 removals · 1 addition', 'Apply 3 changes');

/** DIFF-01 · `demo` at each stage. */
export const diff01 = {
	plain: { hint: '', columns, rows: [plainRow(...rocky), plainRow(...bubblegum), plainRow(...mint)], footer: '', button: '' },
	removals: {
		hint: '',
		columns,
		rows: [{ ...removedRow('included', ...rocky), mark: 'none' }, { ...removedRow('included', ...bubblegum), mark: 'none' }, plainRow(...mint)],
		footer: '',
		button: '',
	},
	complete,
} as const satisfies Record<string, Shown>;

/** DIFF-02 · what each press on `demo` leaves, for the pointer, Space and Enter in turn. */
export const diff02 = {
	steps: [
		{ row: 'Rocky Road', shown: demoShown(['excluded', 'included', 'included'], '1 removal · 1 addition', 'Apply 2 changes') },
		{ row: 'Pistachio', shown: demoShown(['excluded', 'included', 'excluded'], '1 removal · 0 additions', 'Apply 1 change') },
		{ row: 'Bubblegum', shown: demoShown(['excluded', 'excluded', 'excluded'], '0 removals · 0 additions', 'Apply 0 changes') },
		{ row: 'Pistachio', shown: demoShown(['excluded', 'excluded', 'included'], '0 removals · 1 addition', 'Apply 1 change') },
		{ row: 'Rocky Road', shown: demoShown(['included', 'excluded', 'included'], '1 removal · 1 addition', 'Apply 2 changes') },
		{ row: 'Bubblegum', shown: complete },
	],
	events: [
		['row-toggled', { key: 'rocky', index: 0, included: false }],
		['row-toggled', { key: 'pistachio', index: 3, included: false }],
		['row-toggled', { key: 'bubblegum', index: 1, included: false }],
		['row-toggled', { key: 'pistachio', index: 3, included: true }],
		['row-toggled', { key: 'rocky', index: 0, included: true }],
		['row-toggled', { key: 'bubblegum', index: 1, included: true }],
	],
} as const;

/** What applying leaves of a view. */
export const applied = (shown: Shown, message: string): Shown => ({ ...shown, hint: '', footer: message, button: '' });

/** DIFF-03 · `mixed`. The port follows the rows. */
export const diff03Port: Shown = {
	hint,
	columns,
	rows: [
		plainRow('Vanilla', 'Classic', 'northern-dairy'),
		addedRow('included', 'Fig & Honey', 'Seasonal', 'orchard-lane'),
		plainRow('Lemon', 'Sorbet', 'citrus-works'),
		removedRow('included', 'Cola Float', 'Retro', 'fizz-and-co'),
		plainRow('Mango', 'Sorbet', 'citrus-works'),
		addedRow('included', 'Plum', 'Seasonal', 'orchard-lane'),
	],
	footer: '1 removal · 2 additions',
	button: 'Apply 3 changes',
};

/**
 * DIFF-03 · `mixed` on the reference, an expected difference. It counts two
 * removals that are not in the table, shows the one that is as excluded, and
 * always adds its own row. The added rows of the dataset cannot be passed.
 */
export const diff03Reference: Shown = {
	hint,
	columns,
	rows: [
		plainRow('Vanilla', 'Classic', 'northern-dairy'),
		plainRow('Lemon', 'Sorbet', 'citrus-works'),
		removedRow('excluded', 'Cola Float', 'Retro', 'fizz-and-co'),
		plainRow('Mango', 'Sorbet', 'citrus-works'),
		addedRow('included', ...pistachio),
	],
	footer: '2 removals · 1 addition',
	button: 'Apply 3 changes',
};

/** DIFF-04 · other texts in another order under the keys of `demo`, after Rocky Road was excluded. */
export const diff04: Shown = {
	...complete,
	rows: [
		plainRow('Mint', 'Herbal', 'fern-hill'),
		removedRow('included', 'Gum', 'Old', 'kumo'),
		removedRow('excluded', 'Rocky', 'New', 'aurora'),
		addedRow('included', ...pistachio),
	],
	footer: '1 removal · 1 addition',
	button: 'Apply 2 changes',
};
