// The texts <bui-flowchart> owns.

import { isBlank } from '../../internal/text.js';

/** Every string the element owns. */
export interface FlowchartLabels {
	/** The name of the canvas. */
	canvas: string;
	/** The name of a card's move control. `{title}` stands for the card's name. */
	moveStep: string;
	/** The name of a chip's menu. */
	menu: string;
	/** Stands for a title that shows nothing. */
	blankStep: string;
}

export const defaultFlowchartLabels: Readonly<FlowchartLabels> = Object.freeze({
	canvas: 'Workflow',
	moveStep: 'Move {title}. Use the arrow keys',
	menu: 'Options',
	blankStep: 'Untitled step',
});

const labelKeys = Object.keys(defaultFlowchartLabels);

function isLabelKey(key: string): key is keyof FlowchartLabels {
	return labelKeys.includes(key);
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
export function parseLabels(labels: unknown): FlowchartLabels {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: FlowchartLabels = { ...defaultFlowchartLabels };
	for (const [key, value] of Object.entries(labels) as Array<[string, unknown]>) {
		if (!isLabelKey(key)) {
			throw new TypeError(`setLabels() does not know the label "${key}". Known labels: ${labelKeys.join(', ')}.`);
		}
		if (typeof value !== 'string' || isBlank(value)) {
			throw new TypeError(`setLabels() expects "${key}" to be a string with visible text.`);
		}
		parsed[key] = value;
	}
	return parsed;
}
