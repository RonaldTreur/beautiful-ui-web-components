// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/task-rows-plan';
import {
	type BuiTaskRowsPlan,
	type PlanStep,
	type PlanStepDetail,
	type PlanStepState,
	type TaskRowsPlanLabels,
	defaultTaskRowsPlanLabels,
} from 'beautiful-ui-web-components/components/task-rows-plan';

const state: PlanStepState = 'waiting';
const steps: readonly PlanStep[] = [
	{ id: 'test', title: 'Run the tests', doing: 'Running the tests', result: '12 passed', state: 'done' },
	{ id: 'publish', title: 'Publish', ask: 'Publish version 2.1?', state },
	{ id: 'tell', title: 'Tell the team' },
];
const labels: Partial<TaskRowsPlanLabels> = { run: defaultTaskRowsPlanLabels.run };

const element = document.querySelector('bui-task-rows-plan');
if (element) {
	element.heading = 'Publish the release';
	element.elapsedMs = 60_000;
	element.setSteps(steps);
	element.setLabels(labels);
	element.addEventListener('plan-run-requested', (event) => {
		const list: PlanStepDetail[] = event.detail.steps;
		// A detail is a list a host can give back.
		element.setSteps(list);
	});
	element.addEventListener('plan-edited', ({ detail }) => console.log(detail.steps.map(({ doing }) => doing)));
	element.addEventListener('step-approved', ({ detail }) => {
		const id: string = detail.id;
		console.log(id);
	});
	element.addEventListener('step-skipped', ({ detail }) => console.log(detail.id));
	element.addEventListener('plan-stop-requested', ({ detail }) => {
		const nothing: null = detail;
		console.log(nothing);
	});
	element.addEventListener('plan-reset-requested', ({ detail }) => console.log(detail));
	// Native events keep their own types.
	element.addEventListener('click', (event) => console.log(event.clientX));
	// @ts-expect-error the detail has no such field.
	element.addEventListener('step-approved', (event) => console.log(event.detail.steps));
}

const created: BuiTaskRowsPlan = document.createElement('bui-task-rows-plan');
// @ts-expect-error a state the element does not have.
created.setSteps([{ id: 'test', title: 'Run the tests', state: 'failed' }]);
// @ts-expect-error a step without a title.
created.setSteps([{ id: 'test' }]);
// @ts-expect-error a label the element does not have.
created.setLabels({ title: 'Plan' });
