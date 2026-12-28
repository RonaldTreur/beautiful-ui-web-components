// The chart a host gives <bui-flowchart>: its types, and the check of what
// `setFlow()` receives.

import { isBlank } from '../../internal/text.js';

/** A row of a chip's menu. */
export interface FlowchartOption {
	/** The text of the row. It identifies the option within its field. */
	readonly name: string;
	/** A short note at the end of the row. */
	readonly tag?: string;
}

/** A chip that opens a menu. */
export interface FlowchartField {
	/** The text of the chip. The option of that name, if there is one, is checked. */
	readonly value: string;
	readonly options: readonly FlowchartOption[];
	/** The width of the menu in CSS pixels. 144 when left out. */
	readonly menuWidth?: number;
	/** The side of the chip the menu lines up with. `left` when left out. */
	readonly menuAlign?: 'left' | 'right';
}

/** A row of a condition card, such as "If order flavor is Rocky Road". */
export interface FlowchartCondition {
	/** Identifies the row. Used once in the chart. */
	readonly id: string;
	/** The word before the chips, such as "If". */
	readonly lead: string;
	/** The text of the first chip, which opens nothing. */
	readonly source: string;
	readonly property: FlowchartField;
	/** The word between the property and the value, such as "is". */
	readonly operator: string;
	readonly value: FlowchartField;
	/** Puts the value on a line of its own. */
	readonly valueBelow?: boolean;
}

/** A card. With `conditions` it is a condition card, and otherwise a step card. */
export interface FlowchartStep {
	/** Identifies the step. Used once in the chart. */
	readonly id: string;
	/** The row the card is in, a whole number. */
	readonly row: number;
	/** The middle of the card, from 0 to 1 of the width of the canvas. */
	readonly x: number;
	/** The width of the card in CSS pixels. It takes at most 92% of the canvas. */
	readonly width: number;
	/** The text of the pill above the card. */
	readonly kind?: string;
	/** A CSS color for the pill and the icon's tile. The accent color when left out. */
	readonly hue?: string;
	/** On a condition card it shows nowhere, and names the move control. */
	readonly title?: string;
	readonly caption?: string;
	readonly conditions?: readonly FlowchartCondition[];
	/** The card's offset from its place in the row, in CSS pixels. Left out, the card keeps the offset it has. */
	readonly dx?: number;
	readonly dy?: number;
}

/** A connector from the bottom of one card to the top of another. */
export interface FlowchartEdge {
	readonly from: string;
	readonly to: string;
}

export interface FlowchartFlow {
	readonly steps: readonly FlowchartStep[];
	readonly edges: readonly FlowchartEdge[];
}

/** The two fields of a condition row. */
export type FlowchartFieldName = 'property' | 'value';

export const fieldNames: readonly FlowchartFieldName[] = ['property', 'value'];

export type ParsedField = Required<FlowchartField>;

export interface ParsedCondition extends Required<Omit<FlowchartCondition, FlowchartFieldName>> {
	readonly property: ParsedField;
	readonly value: ParsedField;
}

export interface ParsedStep extends Omit<FlowchartStep, 'conditions'> {
	/** Null on a step card. */
	readonly conditions: readonly ParsedCondition[] | null;
}

export interface ParsedFlow {
	readonly steps: readonly ParsedStep[];
	readonly edges: readonly FlowchartEdge[];
}

/** An object whose entries are read one by one. `path` names it in an error. */
interface Input {
	readonly path: string;
	readonly values: Readonly<Record<string, unknown>>;
}

function refuse(path: string, expected: string): never {
	throw new TypeError(`setFlow() expects ${path} to be ${expected}.`);
}

function readObject(path: string, value: unknown): Input {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		return refuse(path, 'an object');
	}
	return { path, values: value as Record<string, unknown> };
}

function readList({ path, values }: Input, key: string): Input[] {
	const list = values[key];
	if (!Array.isArray(list)) {
		return refuse(`${path}.${key}`, 'an array');
	}
	// Array.from() visits the holes of a sparse array too.
	return Array.from(list, (entry: unknown, index) => readObject(`${path}.${key}[${index}]`, entry));
}

function readText({ path, values }: Input, key: string): string {
	const value = values[key];
	return typeof value === 'string' ? value : refuse(`${path}.${key}`, 'a string');
}

function readNumber({ path, values }: Input, key: string): number {
	const value = values[key];
	return typeof value === 'number' && Number.isFinite(value) ? value : refuse(`${path}.${key}`, 'a finite number');
}

function readWidth(input: Input, key: string): number {
	const width = readNumber(input, key);
	return width > 0 ? width : refuse(`${input.path}.${key}`, 'above 0');
}

/** Reads an entry that may be left out. */
function optional<Value>(input: Input, key: string, read: (input: Input, key: string) => Value): Value | undefined {
	return input.values[key] === undefined ? undefined : read(input, key);
}

/** A text that is not empty and not in `used` yet, which it joins. */
function readId(input: Input, key: string, used: Set<string>): string {
	const id = readText(input, key);
	if (id === '' || used.has(id)) {
		return refuse(`${input.path}.${key}`, 'a string that is not empty and is used once');
	}
	used.add(id);
	return id;
}

function parseField(input: Input): ParsedField {
	const { menuAlign = 'left' } = input.values;
	if (menuAlign !== 'left' && menuAlign !== 'right') {
		return refuse(`${input.path}.menuAlign`, 'left or right');
	}
	const names = new Set<string>();
	return {
		value: readText(input, 'value'),
		options: readList(input, 'options').map((option) => {
			const name = readId(option, 'name', names);
			return isBlank(name) ? refuse(`${option.path}.name`, 'a string with visible text') : { name, tag: optional(option, 'tag', readText) };
		}),
		menuWidth: optional(input, 'menuWidth', readWidth) ?? 144,
		menuAlign,
	};
}

function parseCondition(input: Input, ids: Set<string>): ParsedCondition {
	const { path, values: { property, value, valueBelow = false } } = input;
	if (typeof valueBelow !== 'boolean') {
		return refuse(`${path}.valueBelow`, 'a boolean');
	}
	return {
		id: readId(input, 'id', ids),
		lead: readText(input, 'lead'),
		source: readText(input, 'source'),
		property: parseField(readObject(`${path}.property`, property)),
		operator: readText(input, 'operator'),
		value: parseField(readObject(`${path}.value`, value)),
		valueBelow,
	};
}

/** A copy of the chart. Throws a TypeError for anything else. */
export function parseFlow(flow: unknown): ParsedFlow {
	const input = readObject('flow', flow);
	const stepIds = new Set<string>();
	const rowIds = new Set<string>();
	const steps = readList(input, 'steps').map((step): ParsedStep => {
		const row = readNumber(step, 'row');
		const x = readNumber(step, 'x');
		if (!Number.isInteger(row)) {
			return refuse(`${step.path}.row`, 'a whole number');
		}
		if (x < 0 || x > 1) {
			return refuse(`${step.path}.x`, 'from 0 to 1');
		}
		return {
			id: readId(step, 'id', stepIds),
			row,
			x,
			width: readWidth(step, 'width'),
			kind: optional(step, 'kind', readText),
			hue: optional(step, 'hue', readText),
			title: optional(step, 'title', readText),
			caption: optional(step, 'caption', readText),
			conditions: optional(step, 'conditions', readList)?.map((condition) => parseCondition(condition, rowIds)) ?? null,
			dx: optional(step, 'dx', readNumber),
			dy: optional(step, 'dy', readNumber),
		};
	});
	const pairs = new Set<string>();
	const edges = readList(input, 'edges').map((edge) => {
		const from = readText(edge, 'from');
		const to = readText(edge, 'to');
		if (!stepIds.has(from) || !stepIds.has(to)) {
			return refuse(edge.path, 'a pair of ids of steps');
		}
		const key = edgeKey({ from, to });
		if (pairs.has(key)) {
			return refuse(edge.path, 'a pair that is used once');
		}
		pairs.add(key);
		return { from, to };
	});
	return { steps, edges };
}

/** Identifies a connector by its two ends. */
export function edgeKey({ from, to }: FlowchartEdge): string {
	return JSON.stringify([from, to]);
}

/** The chart with another value in one field. */
export function withValue({ steps, edges }: ParsedFlow, rowId: string, field: FlowchartFieldName, value: string): ParsedFlow {
	return {
		steps: steps.map((step) => ({
			...step,
			conditions: step.conditions?.map((row) => row.id === rowId ? { ...row, [field]: { ...row[field], value } } : row) ?? null,
		})),
		edges,
	};
}
