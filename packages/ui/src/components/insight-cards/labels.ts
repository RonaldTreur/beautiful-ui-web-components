// The texts <bui-insight-cards> owns.

import { isBlank } from '../../internal/text.js';

/** Every string the element owns. */
export interface InsightCardsLabels {
	/** The heading, before the number of pages. */
	title: string;
	/** The name of the button that goes back a page. */
	previous: string;
	/** The name of the button that goes on a page. */
	next: string;
	/** The name of an allocation's bar. */
	segments: string;
	/** The name of a segment in the bar. `{label}` and `{percent}` stand for the segment's own. */
	segment: string;
	/** The name of a chart and of its table. `{names}` stands for the names of its lines. */
	chart: string;
	/** Stands for the name of a series, a metric or a segment that shows nothing. */
	blankName: string;
}

export const defaultInsightCardsLabels: Readonly<InsightCardsLabels> = Object.freeze({
	title: 'Insights',
	previous: 'Previous insight',
	next: 'Next insight',
	segments: 'Allocation segments',
	segment: '{label}: {percent}%',
	chart: 'Chart of {names}',
	blankName: 'Untitled',
});

const labelKeys = Object.keys(defaultInsightCardsLabels);

function isLabelKey(key: string): key is keyof InsightCardsLabels {
	return labelKeys.includes(key);
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
export function parseLabels(labels: unknown): InsightCardsLabels {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: InsightCardsLabels = { ...defaultInsightCardsLabels };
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

/** `label` with each `{name}` that `values` has replaced by its value. */
export function fillLabel(label: string, values: Readonly<Record<string, string>>): string {
	return label.replace(/\{(\w+)\}/g, (placeholder, name: string) => Object.hasOwn(values, name) ? values[name] : placeholder);
}
