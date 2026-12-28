// The strings <bui-task-rows-plan> owns.

import { isBlank } from '../../internal/text.js';

export interface TaskRowsPlanLabels {
	/** The number of steps beside the heading, and in the summary of a plan whose steps are all done. `{count}` stands for the number. */
	countOne: string;
	/** The same with more steps. */
	countMany: string;
	/** Starts editing. */
	edit: string;
	/** Ends editing. */
	finishEditing: string;
	run: string;
	stop: string;
	/** Asks for the plan from the start, once it is done or stopped. */
	reset: string;
	approve: string;
	skip: string;
	addStep: string;
	/** Stands in an empty title field. */
	placeholder: string;
	/** The accessible name of a title field. `{number}` stands for its place. */
	field: string;
	/** The accessible name of a handle. `{number}` stands for its place and `{title}` for its title. */
	move: string;
	/** The accessible name of the button that removes a step. Takes the same two. */
	remove: string;
	/** Announced after an arrow key moved a step. `{title}`, `{number}` and `{count}`. */
	moved: string;
	/** Stands for a blank title. */
	blankStep: string;
	/** The `result` of a step the person adds. */
	addedResult: string;
	/** The accessible texts of the marks. `waiting`, `stopped` and `running` are the tag in the header too. `done` is announced, and `skipped` stands beside its step. */
	todo: string;
	working: string;
	done: string;
	waiting: string;
	stopped: string;
	skipped: string;
	running: string;
	/** Announced when a step waits. `{title}` stands for its title. */
	waitingFor: string;
	/** The footer while a step runs. `{number}` and `{count}`. */
	progress: string;
	/** The footer while a step waits. `{number}` stands for its place. */
	paused: string;
	/** The footer of a stopped plan. `{done}` and `{count}`. */
	stoppedAfter: string;
	/** How much of a finished plan was done, when some was skipped. `{done}` and `{count}`. */
	summary: string;
	/** The footer of a finished plan. `{summary}` and `{time}`. */
	finished: string;
	/** The line a finished plan folds to. `{time}` and `{summary}`. */
	foldLine: string;
	/** The accessible name of the button that folds a finished plan. */
	fold: string;
}

export const defaultTaskRowsPlanLabels: Readonly<TaskRowsPlanLabels> = Object.freeze({
	countOne: '{count} step',
	countMany: '{count} steps',
	edit: 'Edit',
	finishEditing: 'Finish editing',
	run: 'Run plan',
	stop: 'Stop',
	reset: 'Start over',
	approve: 'Approve',
	skip: 'Skip',
	addStep: 'Add step',
	placeholder: 'Describe the step',
	field: 'Step {number}',
	move: 'Move step {number}: {title}. Use the up and down arrow keys',
	remove: 'Remove step {number}: {title}',
	moved: '{title}, now step {number} of {count}',
	blankStep: 'New step',
	addedResult: 'Done',
	todo: 'To do',
	working: 'Working',
	done: 'Done',
	waiting: 'Waiting for you',
	stopped: 'Stopped',
	skipped: 'Skipped',
	running: 'Running',
	waitingFor: 'Waiting for you: {title}',
	progress: 'Step {number} of {count}',
	paused: 'Paused on step {number}',
	stoppedAfter: 'Stopped after {done} of {count}',
	summary: '{done} of {count} steps',
	finished: '{summary} in {time}',
	foldLine: 'Plan finished in {time} · {summary}',
	fold: 'Fold the plan',
});

const labelKeys = Object.keys(defaultTaskRowsPlanLabels);

function isLabelKey(key: string): key is keyof TaskRowsPlanLabels {
	return labelKeys.includes(key);
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
export function parseLabels(labels: unknown): TaskRowsPlanLabels {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: TaskRowsPlanLabels = { ...defaultTaskRowsPlanLabels };
	for (const [key, value] of Object.entries(labels)) {
		if (!isLabelKey(key)) {
			throw new TypeError(`setLabels() does not know the label "${key}". Known labels: ${labelKeys.join(', ')}.`);
		}
		if (typeof value !== 'string') {
			throw new TypeError(`setLabels() expects a string for "${key}".`);
		}
		if (isBlank(value)) {
			throw new TypeError(`setLabels() expects "${key}" to have visible text.`);
		}
		parsed[key] = value;
	}
	return parsed;
}

/** `pattern` with each `{name}` of `values` replaced, in one pass, so a value that holds braces stays as it is. */
export function fillLabel(pattern: string, values: Readonly<Record<string, string | number>>): string {
	return pattern.replace(/\{(\w+)\}/g, (place, name: string) => Object.hasOwn(values, name) ? String(values[name]) : place);
}
