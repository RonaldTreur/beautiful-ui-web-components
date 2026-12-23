// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not, which proves the detail types are
// not `any`.

import 'beautiful-ui-web-components/components/tool-chips';
import type {
	BuiToolChips,
	ToolChipsLabels,
	ToolDiff,
	ToolStep,
} from 'beautiful-ui-web-components/components/tool-chips';

const steps: ToolStep[] = [
	{ icon: 'read', label: 'Read file', chip: 'report.ts', mono: true, detailMono: false, detail: [{ text: '48 lines.' }] },
	{ icon: 'write', label: 'Write 3 lines', chip: 'report.ts', mono: true, detailMono: true, detail: [{ text: '+ const total = 3;', tone: 'add' }] },
];
const diffs: ToolDiff[] = [
	{ file: 'report.ts', add: 3, del: 1, lines: [{ text: 'const total = 3;', tone: 'add' }] },
	{ file: 'notes.md', add: 1, del: 0 },
];
const labels: Partial<ToolChipsLabels> = { header: '2 tool calls', more: '+1 more', diffLabel: 'Show diff for {file}' };

const run = document.querySelector('bui-tool-chips');
if (run) {
	run.setSteps(steps);
	run.setDiffs(diffs);
	run.setLabels(labels);

	run.addEventListener('open-changed', (event) => {
		const open: boolean = event.detail.open;
		// @ts-expect-error open-changed has no index.
		console.log(open, event.detail.index);
	});
	run.addEventListener('row-toggled', (event) => {
		const index: number = event.detail.index;
		const label: string = event.detail.label;
		const open: boolean = event.detail.open;
		// @ts-expect-error row-toggled has no file.
		console.log(index, label, open, event.detail.file);
	});
	const onMore = (event: CustomEvent<null>): void => {
		console.log(event.detail);
	};
	run.addEventListener('more-requested', onMore);
	run.removeEventListener('more-requested', onMore);
	run.addEventListener('more-requested', (event) => {
		// @ts-expect-error more-requested has no detail.
		console.log(event.detail.index);
	});

	// Native events keep their own types.
	run.addEventListener('keydown', (event) => console.log(event.key));
}

const created: BuiToolChips = document.createElement('bui-tool-chips');
// @ts-expect-error a step's label is a string.
created.setSteps([{ icon: 'read', label: 1, chip: 'a.ts', mono: true, detailMono: false, detail: [] }]);
// @ts-expect-error a detail line's tone is "add" or left out.
created.setSteps([{ icon: 'read', label: 'Read', chip: 'a.ts', mono: true, detailMono: false, detail: [{ text: 'line', tone: 'del' }] }]);
// @ts-expect-error a count is a number.
created.setDiffs([{ file: 'a.ts', add: '3', del: 0 }]);
// @ts-expect-error a preview line has a tone.
created.setDiffs([{ file: 'a.ts', add: 3, del: 0, lines: [{ text: 'line' }] }]);
// @ts-expect-error there is no label of this name.
created.setLabels({ title: 'Tool calls' });
