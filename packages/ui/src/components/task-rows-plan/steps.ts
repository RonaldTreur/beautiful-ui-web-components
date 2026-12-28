// The steps of <bui-task-rows-plan> as the host gives them, their checks, and
// the status that follows from their states.

import { isBlank } from '../../internal/text.js';

export type PlanStepState = 'todo' | 'running' | 'done' | 'waiting' | 'stopped' | 'skipped';

/** One step of a plan, as the host gives it. */
export interface PlanStep {
	/** Identifies the step. Not empty, and used once in the list. */
	readonly id: string;
	/** What the step does. A blank one shows the `blankStep` label. */
	readonly title: string;
	/** Shimmers while the step runs. The title when left out. */
	readonly doing?: string;
	/** Shown beside the step once it is done. */
	readonly result?: string;
	/** The question of a step that needs approval. */
	readonly ask?: string;
	/** `todo` when left out. */
	readonly state?: PlanStepState;
}

/** A step in the detail of an event. */
export interface PlanStepDetail {
	id: string;
	title: string;
	doing: string;
	result: string;
	/** Left out for a step that needs no approval. */
	ask?: string;
}

/** What the whole plan is doing. It follows from the states of its steps. */
export type PlanStatus = 'proposed' | 'running' | 'waiting' | 'done' | 'stopped';

/** A step as the element keeps it. */
export interface ParsedStep {
	readonly id: string;
	readonly title: string;
	readonly doing: string;
	readonly result: string;
	readonly ask: string | undefined;
	readonly state: PlanStepState;
}

const states: readonly unknown[] = ['todo', 'running', 'done', 'waiting', 'stopped', 'skipped'] satisfies PlanStepState[];

function isState(value: unknown): value is PlanStepState {
	return states.includes(value);
}

function isOptionalString(value: unknown): value is string | undefined {
	return value === undefined || typeof value === 'string';
}

/** Throws a TypeError unless `steps` is an array of steps with no holes and no empty or repeated id. Returns copies. */
export function parseSteps(steps: unknown): ParsedStep[] {
	if (!Array.isArray(steps)) {
		throw new TypeError('setSteps() expects an array of steps.');
	}
	const ids = new Set<string>();
	// Array.from() visits the holes of a sparse array too.
	return Array.from(steps, (step: unknown, index) => {
		if (typeof step !== 'object' || step === null) {
			throw new TypeError(`setSteps() expects step ${index} to be an object.`);
		}
		const { id, title, doing, result, ask, state = 'todo' } = step as Record<string, unknown>;
		if (typeof id !== 'string' || id === '') {
			throw new TypeError(`setSteps() expects the id of step ${index} to be a string that is not empty.`);
		}
		if (ids.has(id)) {
			throw new TypeError(`setSteps() expects every id once, and "${id}" is repeated.`);
		}
		ids.add(id);
		if (typeof title !== 'string' || !isOptionalString(doing) || !isOptionalString(result) || !isOptionalString(ask)) {
			throw new TypeError(`setSteps() expects step ${index} to have a string title and, if any, a string doing, result and ask.`);
		}
		if (!isState(state)) {
			throw new TypeError(`setSteps() expects the state of step ${index}, if any, to be one of ${states.join(', ')}.`);
		}
		// A question that shows nothing is no question.
		const question = ask === undefined || isBlank(ask) ? undefined : ask;
		if (state === 'waiting' && question === undefined) {
			throw new TypeError(`setSteps() expects step ${index}, which is waiting, to have an ask.`);
		}
		return { id, title, doing: doing ?? title, result: result ?? '', ask: question, state };
	});
}

/** The step under another title. It takes that as its `doing`, and as a question if it needs approval. */
export function renamed(step: ParsedStep, title: string): ParsedStep {
	return { ...step, title, doing: title, ask: step.ask === undefined ? undefined : `${title.trim()}?` };
}

export function statusOf(steps: readonly ParsedStep[]): PlanStatus {
	const has = (state: PlanStepState): boolean => steps.some((step) => step.state === state);
	if (has('waiting')) {
		return 'waiting';
	}
	if (has('running')) {
		return 'running';
	}
	if (has('stopped')) {
		return 'stopped';
	}
	if (steps.every(({ state }) => state === 'todo')) {
		return 'proposed';
	}
	return has('todo') ? 'running' : 'done';
}

/** New objects for the detail of an event. */
export function detailOf(steps: readonly ParsedStep[]): PlanStepDetail[] {
	return steps.map(({ id, title, doing, result, ask }) => ask === undefined ? { id, title, doing, result } : { id, title, doing, result, ask });
}
