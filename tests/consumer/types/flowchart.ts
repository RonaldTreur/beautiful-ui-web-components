// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/flowchart';
import type {
	BuiFlowchart,
	FlowchartCondition,
	FlowchartField,
	FlowchartFieldName,
	FlowchartFlow,
	FlowchartLabels,
} from 'beautiful-ui-web-components/components/flowchart';

const field: FlowchartField = { value: 'Mint Chip', options: [{ name: 'Mint Chip', tag: 'Classic' }], menuWidth: 176, menuAlign: 'right' };
const row: FlowchartCondition = { id: 'flavor', lead: 'If', source: 'order', property: { value: 'flavor', options: [] }, operator: 'is', value: field, valueBelow: true };
const flow: FlowchartFlow = {
	steps: [
		{ id: 'order', row: 0, x: 0.5, width: 300, kind: 'Trigger', hue: 'rebeccapurple', title: 'New order', caption: 'Now', dx: 8, dy: 0 },
		{ id: 'check', row: 1, x: 0.5, width: 356, conditions: [row] },
	],
	edges: [{ from: 'order', to: 'check' }],
};
const labels: Partial<FlowchartLabels> = { blankStep: 'No name' };

const chart = document.querySelector('bui-flowchart');
if (chart) {
	chart.selected = 'order';
	chart.setFlow(flow);
	chart.setLabels(labels);
	chart.addEventListener('step-selected', (event) => console.log(event.detail.id?.length));
	chart.addEventListener('step-moved', ({ detail }) => console.log(detail.id, detail.dx.toFixed(), detail.dy.toFixed()));
	chart.addEventListener('condition-changed', ({ detail }) => {
		const changed: FlowchartFieldName = detail.field;
		console.log(detail.stepId, detail.rowId, changed, detail.value);
	});
	// Native events keep their own types.
	chart.addEventListener('click', (event) => console.log(event.clientX));
	// @ts-expect-error the id can be null.
	chart.addEventListener('step-selected', (event) => console.log(event.detail.id.length));
	// @ts-expect-error the detail has no such field.
	chart.addEventListener('step-moved', (event) => console.log(event.detail.x));
}

const created: BuiFlowchart = document.createElement('bui-flowchart');
// @ts-expect-error the edges are required.
created.setFlow({ steps: [] });
// @ts-expect-error a width is required.
created.setFlow({ steps: [{ id: 'order', row: 0, x: 0.5 }], edges: [] });
// @ts-expect-error a menu lines up left or right.
const wrong: FlowchartField = { value: '', options: [], menuAlign: 'center' };
// @ts-expect-error a label the element does not have.
created.setLabels({ title: 'Label' });
console.log(wrong);
