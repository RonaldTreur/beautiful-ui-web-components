// The TaskRowsPlan catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the URL options of the
// React reference route, ?theme=light|dark and ?frame=default|constrained, and
// ?dataset=, which upstream's component has not.
//
// The page plays the host of upstream's demo: it runs the steps one after the
// other, each for as long as upstream's takes, and asks before a step that
// needs approval.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/task-rows-plan';
import type { BuiTaskRowsPlan, PlanStep, PlanStepState, TaskRowsPlanEventMap } from 'beautiful-ui-web-components/components/task-rows-plan';
import { type TaskRowsPlanDatasetName, addedStepMs, stepMs, taskRowsPlanDatasetNames, taskRowsPlanDatasets } from '../../../tests/components/task-rows-plan/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

const eventNames: ReadonlyArray<keyof TaskRowsPlanEventMap> = ['plan-run-requested', 'step-approved', 'step-skipped', 'plan-stop-requested', 'plan-reset-requested', 'plan-edited'];

function examples(name: string): BuiTaskRowsPlan[] {
	return [...document.querySelectorAll<BuiTaskRowsPlan>(`bui-task-rows-plan[data-example="${name}"]`)];
}

/** The host's side of upstream's demo. It keeps the steps, their states and the timer of the one that runs. */
function host(element: BuiTaskRowsPlan, plan: readonly PlanStep[]): void {
	let steps = plan;
	let timer: number | undefined;
	const show = (states: (step: PlanStep) => PlanStepState): void => {
		steps = steps.map((step) => ({ ...step, state: states(step) }));
		element.setSteps(steps);
	};
	const set = (id: string, state: PlanStepState): void => show((step) => step.id === id ? state : step.state ?? 'todo');
	const work = (id: string): void => {
		set(id, 'running');
		timer = window.setTimeout(() => leave(id, 'done'), stepMs[id] ?? addedStepMs);
	};
	/** Ends one step and begins the next: asks first if that needs approval, else runs it. */
	const leave = (id: string, state: PlanStepState): void => {
		steps = steps.map((step) => step.id === id ? { ...step, state } : step);
		begin(steps[steps.findIndex((step) => step.id === id) + 1]);
	};
	const begin = (next: PlanStep | undefined): void => {
		if (!next) {
			element.setSteps(steps);
		} else if (next.ask) {
			set(next.id, 'waiting');
		} else {
			work(next.id);
		}
	};
	element.addEventListener('plan-run-requested', ({ detail }) => {
		steps = detail.steps;
		begin(steps[0]);
	});
	element.addEventListener('step-approved', ({ detail: { id } }) => work(id));
	element.addEventListener('step-skipped', ({ detail: { id } }) => leave(id, 'skipped'));
	element.addEventListener('plan-stop-requested', () => {
		window.clearTimeout(timer);
		show(({ state = 'todo' }) => state === 'running' || state === 'waiting' ? 'stopped' : state);
	});
	element.addEventListener('plan-reset-requested', () => show(() => 'todo'));
	element.setSteps(steps);
}

function setUpLog(element: BuiTaskRowsPlan): void {
	const log = document.querySelector('[role="log"] ol');
	for (const name of eventNames) {
		element.addEventListener(name, (event) => {
			const entry = document.createElement('li');
			entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
			log?.append(entry);
		});
	}
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());
}

/** The demo's steps, with these states in order. */
function demoWith(...states: PlanStepState[]): PlanStep[] {
	return taskRowsPlanDatasets.demo.map((step, index) => ({ ...step, state: states[index] ?? 'todo' }));
}

async function main(): Promise<void> {
	const search = window.location.search;
	const theme = parseChoice(search, 'theme', themes);
	const frame = parseChoice(search, 'frame', frames);
	const dataset = parseChoice<TaskRowsPlanDatasetName>(search, 'dataset', taskRowsPlanDatasetNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error) {
		const [problem] = [theme, frame, dataset].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'task-rows-plan',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: taskRowsPlanDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-task-rows-plan');
	for (const element of examples('fixture')) {
		// Before the host's listeners, so the log has each event before what the host does about it.
		setUpLog(element);
		host(element, taskRowsPlanDatasets[dataset]);
	}
	const shown: Record<string, PlanStep[]> = {
		waiting: demoWith('done', 'done', 'done', 'waiting'),
		running: demoWith('done', 'running'),
		stopped: demoWith('done', 'stopped'),
		finished: demoWith('done', 'done', 'done', 'skipped', 'done'),
	};
	for (const [name, steps] of Object.entries(shown)) {
		for (const element of examples(name)) {
			element.setSteps(steps);
		}
	}
	for (const element of examples('theme')) {
		host(element, taskRowsPlanDatasets.demo);
	}
	for (const element of examples('labels')) {
		element.setLabels({
			countOne: '{count} Schritt',
			countMany: '{count} Schritte',
			edit: 'Bearbeiten',
			finishEditing: 'Fertig',
			run: 'Plan starten',
			stop: 'Anhalten',
			reset: 'Von vorn',
			approve: 'Freigeben',
			skip: 'Überspringen',
			addStep: 'Schritt hinzufügen',
			placeholder: 'Schritt beschreiben',
			field: 'Schritt {number}',
			move: 'Schritt {number} verschieben: {title}. Mit den Pfeiltasten nach oben und unten',
			remove: 'Schritt {number} entfernen: {title}',
			moved: '{title}, jetzt Schritt {number} von {count}',
			blankStep: 'Neuer Schritt',
			addedResult: 'Erledigt',
			todo: 'Offen',
			working: 'In Arbeit',
			done: 'Erledigt',
			waiting: 'Wartet auf dich',
			stopped: 'Angehalten',
			skipped: 'Übersprungen',
			running: 'Läuft',
			waitingFor: 'Wartet auf dich: {title}',
			progress: 'Schritt {number} von {count}',
			paused: 'Pause bei Schritt {number}',
			stoppedAfter: 'Angehalten nach {done} von {count}',
			summary: '{done} von {count} Schritten',
			finished: '{summary} in {time}',
			foldLine: 'Plan fertig in {time} · {summary}',
			fold: 'Plan einklappen',
		});
		host(element, [
			{ id: 'stock', title: 'Bestand prüfen', doing: 'Bestand wird geprüft', result: '12 Becher' },
			{ id: 'order', title: 'Bestellung senden', doing: 'Bestellung wird gesendet', result: 'Gesendet', ask: '38 Becher Pistazie bestellen?' },
		]);
	}
	document.body.dataset.ready = '';
}

void main();
