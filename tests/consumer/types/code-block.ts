// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/code-block';
import type {
	BuiCodeBlock,
	CodeBlockDiffRow,
	CodeBlockEventMap,
	CodeBlockLabels,
	CodeBlockVariant,
} from 'beautiful-ui-web-components/components/code-block';

const rows: CodeBlockDiffRow[] = [
	{ old: 1, cur: null, type: 'del', pieces: [{ text: 'const scoops = ' }, { text: '1', change: 'del' }] },
	{ old: null, cur: 1, type: 'add', pieces: [{ text: 'const scoops = 2' }] },
];
const labels: Partial<CodeBlockLabels> = { copy: 'Copy', addedLine: 'New line' };
const variant: CodeBlockVariant = 'diff';

const block = document.querySelector('bui-code-block');
if (block) {
	block.setLines(['const scoops = 2;']);
	block.setLines(['const scoops = 2;'], 'const scoops = 2;\n');
	block.setDiff(rows);
	block.setLabels(labels);
	block.variant = variant;
	block.filename = 'menu.ts';
	// @ts-expect-error there is no variant of this name.
	block.variant = 'Diff';

	block.addEventListener('code-copied', (event) => {
		const text: string = event.detail.text;
		// @ts-expect-error code-copied has no lines.
		console.log(text, event.detail.lines);
	});
	const onCopied = (event: CodeBlockEventMap['code-copied']): void => console.log(event.detail.text);
	block.addEventListener('code-copied', onCopied);
	block.removeEventListener('code-copied', onCopied);

	// Native events keep their own types.
	block.addEventListener('keydown', (event) => console.log(event.key));
}

const created: BuiCodeBlock = document.createElement('bui-code-block');
// @ts-expect-error a line is a string.
created.setLines([1]);
// @ts-expect-error a row has both numbers, or null.
created.setDiff([{ cur: 1, type: 'ctx', pieces: [] }]);
// @ts-expect-error there is no label of this name.
created.setLabels({ title: 'Code' });
