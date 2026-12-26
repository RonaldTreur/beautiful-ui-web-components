// The CodeBlock datasets. The React reference route and the catalog page both
// import this file, so each side renders exactly the same input.
//
// `demo` holds the file name, the lines and the diff upstream's CodeBlock
// ships as its defaults (components/primitives/CodeBlock.tsx at d89776f). The
// other data is made up for the scenarios. All of it is synthetic.

export interface CodePiece {
	readonly text: string;
	readonly change?: 'add' | 'del';
}

export interface DiffRow {
	readonly old: number | null;
	readonly cur: number | null;
	readonly type: 'ctx' | 'add' | 'del';
	readonly pieces: readonly CodePiece[];
}

export interface CodeBlockDataset {
	readonly filename: string;
	readonly lines: readonly string[];
	/** What Copy writes. Left out, the lines joined with a line break. */
	readonly copyText?: string;
	readonly diff: readonly DiffRow[];
}

export const demo: CodeBlockDataset = {
	filename: 'churn.ts',
	lines: [
		'export async function churnBatch() {',
		'  const flavor = await getFlavor("pistachio");',
		'  const base = await dairy.fetch({ flavor });',
		'  await freezer.store(base, { temp: "-16C" });',
		'  if (!base.approved) return null;',
		'  return base.gallons;',
		'}',
	],
	diff: [
		{ old: 1, cur: 1, type: 'ctx', pieces: [{ text: 'export async function churnBatch() {' }] },
		{ old: 2, cur: 2, type: 'ctx', pieces: [{ text: '  const flavor = await getFlavor("pistachio");' }] },
		{ old: 3, cur: 3, type: 'ctx', pieces: [{ text: '  const base = await dairy.fetch({ flavor });' }] },
		{ old: 4, cur: null, type: 'del', pieces: [{ text: '  await freezer.store(base, { temp: ' }, { text: '"-14C"', change: 'del' }, { text: ' });' }] },
		{ old: null, cur: 4, type: 'add', pieces: [{ text: '  await freezer.store(base, { temp: ' }, { text: '"-16C"', change: 'add' }, { text: ' });' }] },
		{ old: null, cur: 5, type: 'add', pieces: [{ text: '  if (!base.approved) return null;' }] },
		{ old: 5, cur: 6, type: 'ctx', pieces: [{ text: '  return base.gallons;' }] },
		{ old: 6, cur: 7, type: 'ctx', pieces: [{ text: '}' }] },
	],
};

/** A file name, lines and rows that are too long for the panel, one of them without a place to break. */
export const wrapping: CodeBlockDataset = {
	filename: 'recipes/seasonal/summer/roasted-pistachio-and-honey.config.ts',
	lines: [
		'const short = 1;',
		'const description = "A slow churned pistachio base with roasted nuts, a little salt and honey from the hill";',
		`const key = "${'pistachio-'.repeat(12)}";`,
	],
	diff: [
		{ old: 1, cur: 1, type: 'ctx', pieces: [{ text: 'const short = 1;' }] },
		{ old: 2, cur: null, type: 'del', pieces: [{ text: 'const description = ' }, { text: '"A slow churned pistachio base with roasted nuts, a little salt and honey"', change: 'del' }, { text: ';' }] },
		{ old: null, cur: 2, type: 'add', pieces: [{ text: 'const description = ' }, { text: '"A slow churned pistachio base with roasted nuts, a little salt and honey from the hill"', change: 'add' }, { text: ';' }] },
		{ old: 3, cur: 3, type: 'ctx', pieces: [{ text: `const key = "${'pistachio-'.repeat(12)}";` }] },
	],
};

/**
 * Text that looks like HTML, every kind of token and what is nearly one, an
 * empty line and an empty piece, rows without a number, and highlights of
 * every kind on rows of every type.
 */
export const unusual: CodeBlockDataset = {
	filename: '<b>menu</b>.ts',
	lines: [
		'<b>bold</b> <script>alert(1)</script> &amp;',
		'',
		'import x from \'./x\'; // import comments("too")',
		'if (a1 > 42 && b < 3.14) call (`t ${n}`);',
		'const s = "es\\"c"; "open; $new(_x(1))',
		'returned(newValue, null, undefined) + 0x1F',
	],
	copyText: '<b>&amp;</b>\n\tas given ',
	diff: [
		{ old: 0, cur: 0, type: 'ctx', pieces: [{ text: '<b>bold</b> ' }, { text: '<script>new Map(1)</script>', change: 'add' }, { text: ' &amp; ' }, { text: 'return "x"', change: 'del' }] },
		{ old: null, cur: 12, type: 'add', pieces: [{ text: 'const a = ' }, { text: 'await load("a", 1)', change: 'add' }, { text: '' }, { text: ' ?? ' }, { text: 'let b', change: 'del' }] },
		{ old: 12, cur: null, type: 'del', pieces: [{ text: 'const a = ' }, { text: 'await load("a', change: 'del' }, { text: '", 1)' }, { text: 'let 2', change: 'add' }] },
		{ old: 7, cur: null, type: 'ctx', pieces: [{ text: 'no number' }] },
		{ old: null, cur: 8, type: 'del', pieces: [{ text: 'no number either' }] },
	],
};

export const codeBlockDatasets = { demo, wrapping, unusual } as const;

export type CodeBlockDatasetName = keyof typeof codeBlockDatasets;

export const codeBlockDatasetNames = ['demo', 'wrapping', 'unusual'] as const satisfies readonly CodeBlockDatasetName[];

export const codeBlockVariants = ['code', 'diff'] as const;

export type CodeBlockVariantName = typeof codeBlockVariants[number];
