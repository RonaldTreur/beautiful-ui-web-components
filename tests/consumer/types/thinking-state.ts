// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not, which proves the detail types are
// not `any`.

import 'beautiful-ui-web-components/components/thinking-state';
import type {
	BuiThinkingState,
	ThinkingRow,
	ThinkingVariant,
} from 'beautiful-ui-web-components/components/thinking-state';

const rows: ThinkingRow[] = [
	{ primary: 'Read', secondary: 'report.ts', mono: true },
	{ primary: 'Edit', secondary: 'report.ts', mono: true, add: 12, del: 3 },
];
const variant: ThinkingVariant = 'coding';

const trace = document.querySelector('bui-thinking-state');
if (trace) {
	trace.variant = variant;
	trace.working = true;
	trace.query = 'release notes';
	trace.setRows(rows);
	trace.setLabels({ active: 'Running tools', done: 'Ran 2 tools', more: '+2 more' });

	trace.addEventListener('row-toggled', (event) => {
		const index: number = event.detail.index;
		const pressed: boolean = event.detail.pressed;
		// @ts-expect-error row-toggled has no text.
		console.log(index, pressed, event.detail.text);
	});
	const onSettled = (event: CustomEvent<null>): void => {
		console.log(event.detail);
	};
	trace.addEventListener('settled', onSettled);
	trace.removeEventListener('settled', onSettled);
	trace.addEventListener('settled', (event) => {
		// @ts-expect-error settled has no detail.
		console.log(event.detail.index);
	});

	// Native events keep their own types.
	trace.addEventListener('keydown', (event) => console.log(event.key));
}

const created: BuiThinkingState = document.createElement('bui-thinking-state');
// @ts-expect-error a variant is not any string.
created.variant = 'table';
// @ts-expect-error a row's primary is a string.
created.setRows([{ primary: 1 }]);
// @ts-expect-error a count is a number.
created.setRows([{ primary: 'Edit', add: '12' }]);
// @ts-expect-error there is no label of this name.
created.setLabels({ title: 'Thinking' });
