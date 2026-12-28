// The strings <bui-agent-ask> owns.

import { isBlank } from '../../internal/text.js';

export interface AgentAskLabels {
	/** The button that dismisses the front ask. */
	notNow: string;
	/** The accessible name of the button that folds the card. */
	fold: string;
	/** The accessible name of the pill with one ask. `{count}` stands for the number. */
	showOne: string;
	/** The same with more asks. */
	showMany: string;
	/** The text of the pill with one ask. `{count}` stands for the number. */
	countOne: string;
	/** The same with more asks. */
	countMany: string;
	/** The accessible name of a waiting card. `{title}` stands for its title. */
	bringForward: string;
	/** The empty state. */
	empty: string;
	/** The button of the empty state. */
	restore: string;
	/** Stands for a blank `title`. */
	untitled: string;
	/** Stands for a blank `action`. */
	accept: string;
	/** Stands for a blank `workingText`. */
	working: string;
	/** Stands for a blank `doneText`. */
	done: string;
}

export const defaultAgentAskLabels: Readonly<AgentAskLabels> = Object.freeze({
	notNow: 'Not now',
	fold: 'Fold suggestions',
	showOne: 'Show {count} suggestion',
	showMany: 'Show {count} suggestions',
	countOne: '{count} suggestion',
	countMany: '{count} suggestions',
	bringForward: 'Bring forward: {title}',
	empty: 'No more suggestions for now',
	restore: 'Show them again',
	untitled: 'Untitled suggestion',
	accept: 'Accept',
	working: 'Working…',
	done: 'Done',
});

const labelKeys = Object.keys(defaultAgentAskLabels);

function isLabelKey(key: string): key is keyof AgentAskLabels {
	return labelKeys.includes(key);
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
export function parseLabels(labels: unknown): AgentAskLabels {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: AgentAskLabels = { ...defaultAgentAskLabels };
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

/** `label` with `value` in each place of `{name}`. */
export function fillLabel(label: string, name: string, value: string): string {
	return label.split(`{${name}}`).join(value);
}
