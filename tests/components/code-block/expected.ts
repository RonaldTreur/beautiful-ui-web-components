// Expected outcomes for the CodeBlock datasets in dataset.ts, written out by
// hand and not derived from the dataset or from upstream's expression.
// docs/decisions/0023-code-block.md records where the sides differ.

export type TokenKind = 'plain' | 'literal' | 'keyword' | 'call';

/** CODE-01 · `demo`: the number and the text of each row in both views, and the counts of the diff. */
export const code01 = {
	code: [
		['1', 'export async function churnBatch() {'],
		['2', '  const flavor = await getFlavor("pistachio");'],
		['3', '  const base = await dairy.fetch({ flavor });'],
		['4', '  await freezer.store(base, { temp: "-16C" });'],
		['5', '  if (!base.approved) return null;'],
		['6', '  return base.gallons;'],
		['7', '}'],
	],
	diff: [
		['1', 'export async function churnBatch() {'],
		['2', '  const flavor = await getFlavor("pistachio");'],
		['3', '  const base = await dairy.fetch({ flavor });'],
		['4', '  await freezer.store(base, { temp: "-14C" });'],
		['4', '  await freezer.store(base, { temp: "-16C" });'],
		['5', '  if (!base.approved) return null;'],
		['6', '  return base.gallons;'],
		['7', '}'],
	],
	counts: ['+2', '-1'],
} as const;

/** CODE-03 · `unusual`: every text shows as it is, and a row without its number shows none. */
export const code03 = {
	code: [
		['1', '<b>bold</b> <script>alert(1)</script> &amp;'],
		['2', ''],
		['3', 'import x from \'./x\'; // import comments("too")'],
		['4', 'if (a1 > 42 && b < 3.14) call (`t ${n}`);'],
		['5', 'const s = "es\\"c"; "open; $new(_x(1))'],
		['6', 'returned(newValue, null, undefined) + 0x1F'],
	],
	diff: [
		['0', '<b>bold</b> <script>new Map(1)</script> &amp; return "x"'],
		['12', 'const a = await load("a", 1) ?? let b'],
		['12', 'const a = await load("a", 1)let 2'],
		['', 'no number'],
		['', 'no number either'],
	],
	counts: ['+1', '-2'],
} as const;

/** CODE-04 · the kind of token of each stretch of text. */
export const code04: Record<'demo' | 'unusual', Record<'code' | 'diff', ReadonlyArray<ReadonlyArray<readonly [string, TokenKind]>>>> = {
	demo: {
		code: [
			[['export', 'keyword'], [' ', 'plain'], ['async', 'keyword'], [' ', 'plain'], ['function', 'keyword'], [' ', 'plain'], ['churnBatch', 'call'], ['() {', 'plain']],
			[['  ', 'plain'], ['const', 'keyword'], [' flavor = ', 'plain'], ['await', 'keyword'], [' ', 'plain'], ['getFlavor', 'call'], ['(', 'plain'], ['"pistachio"', 'literal'], [');', 'plain']],
			[['  ', 'plain'], ['const', 'keyword'], [' base = ', 'plain'], ['await', 'keyword'], [' dairy.', 'plain'], ['fetch', 'call'], ['({ flavor });', 'plain']],
			[['  ', 'plain'], ['await', 'keyword'], [' freezer.', 'plain'], ['store', 'call'], ['(base, { temp: ', 'plain'], ['"-16C"', 'literal'], [' });', 'plain']],
			[['  ', 'plain'], ['if', 'keyword'], [' (!base.approved) ', 'plain'], ['return', 'keyword'], [' ', 'plain'], ['null', 'keyword'], [';', 'plain']],
			[['  ', 'plain'], ['return', 'keyword'], [' base.gallons;', 'plain']],
			[['}', 'plain']],
		],
		diff: [
			[['export', 'keyword'], [' ', 'plain'], ['async', 'keyword'], [' ', 'plain'], ['function', 'keyword'], [' ', 'plain'], ['churnBatch', 'call'], ['() {', 'plain']],
			[['  ', 'plain'], ['const', 'keyword'], [' flavor = ', 'plain'], ['await', 'keyword'], [' ', 'plain'], ['getFlavor', 'call'], ['(', 'plain'], ['"pistachio"', 'literal'], [');', 'plain']],
			[['  ', 'plain'], ['const', 'keyword'], [' base = ', 'plain'], ['await', 'keyword'], [' dairy.', 'plain'], ['fetch', 'call'], ['({ flavor });', 'plain']],
			[['  ', 'plain'], ['await', 'keyword'], [' freezer.', 'plain'], ['store', 'call'], ['(base, { temp: ', 'plain'], ['"-14C"', 'literal'], [' });', 'plain']],
			[['  ', 'plain'], ['await', 'keyword'], [' freezer.', 'plain'], ['store', 'call'], ['(base, { temp: ', 'plain'], ['"-16C"', 'literal'], [' });', 'plain']],
			[['  ', 'plain'], ['if', 'keyword'], [' (!base.approved) ', 'plain'], ['return', 'keyword'], [' ', 'plain'], ['null', 'keyword'], [';', 'plain']],
			[['  ', 'plain'], ['return', 'keyword'], [' base.gallons;', 'plain']],
			[['}', 'plain']],
		],
	},
	unusual: {
		code: [
			[['<b>bold</b> <script>', 'plain'], ['alert', 'call'], ['(', 'plain'], ['1', 'literal'], [')</script> &amp;', 'plain']],
			[],
			// A comment is not recognised.
			[['import', 'keyword'], [' x ', 'plain'], ['from', 'keyword'], [' ', 'plain'], ['\'./x\'', 'literal'], ['; // ', 'plain'], ['import', 'keyword'], [' ', 'plain'], ['comments', 'call'], ['(', 'plain'], ['"too"', 'literal'], [')', 'plain']],
			// A number within a name is not one, and a space may stand before the parenthesis.
			[['if', 'keyword'], [' (a1 > ', 'plain'], ['42', 'literal'], [' && b < ', 'plain'], ['3.14', 'literal'], [') ', 'plain'], ['call', 'call'], [' (', 'plain'], ['`t ${n}`', 'literal'], [');', 'plain']],
			// An escaped quote stays in its string, and a quote that is not closed starts none.
			[['const', 'keyword'], [' s = ', 'plain'], ['"es\\"c"', 'literal'], ['; "open; ', 'plain'], ['$new', 'call'], ['(', 'plain'], ['_x', 'call'], ['(', 'plain'], ['1', 'literal'], ['))', 'plain']],
			// A keyword within a name is not one, nor is a hexadecimal number a number.
			[['returned', 'call'], ['(newValue, ', 'plain'], ['null', 'keyword'], [', ', 'plain'], ['undefined', 'keyword'], [') + 0x1F', 'plain']],
		],
		diff: [
			[['<b>bold</b> ', 'plain'], ['<script>', 'plain'], ['new', 'keyword'], [' ', 'plain'], ['Map', 'call'], ['(', 'plain'], ['1', 'literal'], [')</script>', 'plain'], [' &amp; ', 'plain'], ['return', 'keyword'], [' ', 'plain'], ['"x"', 'literal']],
			[['const', 'keyword'], [' a = ', 'plain'], ['await', 'keyword'], [' ', 'plain'], ['load', 'call'], ['(', 'plain'], ['"a"', 'literal'], [', ', 'plain'], ['1', 'literal'], [')', 'plain'], [' ?? ', 'plain'], ['let', 'keyword'], [' b', 'plain']],
			// A string cut in two by a piece is not a string in either.
			[['const', 'keyword'], [' a = ', 'plain'], ['await', 'keyword'], [' ', 'plain'], ['load', 'call'], ['("a', 'plain'], ['", ', 'plain'], ['1', 'literal'], [')', 'plain'], ['let', 'keyword'], [' ', 'plain'], ['2', 'literal']],
			[['no number', 'plain']],
			[['no number either', 'plain']],
		],
	},
};
