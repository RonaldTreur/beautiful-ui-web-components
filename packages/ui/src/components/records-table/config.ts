// What the panel of a column in <bui-records-table> sets: the column's
// configuration, and the types, tools and settings it chooses from.

import { isLabel, isObject, oneOf, readIdentity, readList } from './input.js';

export const columnIcons = ['text', 'file', 'collection', 'single-select', 'multi-select', 'url', 'reference', 'json', 'file-splitter', 'date'] as const;
export type RecordsTableColumnIcon = typeof columnIcons[number];

const toolKinds = ['model', 'web', 'user'] as const;
export type RecordsTableToolKind = typeof toolKinds[number];

/** A piece of a prompt: text, or a mention of the column with this key. */
export type RecordsTablePromptPart = string | { readonly column: string };

export interface RecordsTableColumnConfig {
	/** The key of a column type. One that names none shows as its own text. */
	readonly type: string;
	/** The key of a tool. One that names none shows as its own text. */
	readonly tool: string;
	readonly grounding?: boolean;
	/** The keys of other columns. Those that name none are left out. */
	readonly inputs?: readonly string[];
	readonly prompt?: readonly RecordsTablePromptPart[];
	readonly pinned?: boolean;
	/** Which settings are on, by key. */
	readonly settings?: Readonly<Record<string, boolean>>;
}

export interface RecordsTableColumnType {
	/** Identifies the type. Used once. */
	readonly key: string;
	readonly label: string;
	readonly icon: RecordsTableColumnIcon;
}

export interface RecordsTableTool {
	/** Identifies the tool. Used once. */
	readonly key: string;
	readonly label: string;
	/** Picks the glyph. */
	readonly kind: RecordsTableToolKind;
	/** Whether the picker offers it. True when left out. */
	readonly selectable?: boolean;
}

export interface RecordsTableColumnSetting {
	/** Identifies the setting. Used once. */
	readonly key: string;
	readonly label: string;
}

export interface ParsedConfig {
	readonly type: string;
	readonly tool: string;
	readonly grounding: boolean;
	readonly inputs: readonly string[];
	readonly prompt: readonly RecordsTablePromptPart[];
	readonly pinned: boolean;
	/** A map, so that a key such as `__proto__` is plain data. */
	readonly settings: ReadonlyMap<string, boolean>;
}

/** The prompt with neighbouring texts joined and empty ones left out, so that equal prompts have equal parts. */
export function joinPrompt(parts: readonly RecordsTablePromptPart[]): readonly RecordsTablePromptPart[] {
	const joined: RecordsTablePromptPart[] = [];
	for (const part of parts) {
		const last = joined.at(-1);
		if (typeof part !== 'string') {
			joined.push(Object.freeze({ column: part.column }));
		} else if (typeof last === 'string') {
			joined[joined.length - 1] = last + part;
		} else if (part !== '') {
			joined.push(part);
		}
	}
	return Object.freeze(joined);
}

export function isSamePrompt(a: readonly RecordsTablePromptPart[], b: readonly RecordsTablePromptPart[]): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * A copy of the configuration of the column `key`. `keys` holds the key of
 * every column. `refuse` throws for a configuration the panel cannot show.
 */
export function parseConfig(config: unknown, key: string, keys: ReadonlySet<string>, refuse: (expected: string) => never): ParsedConfig {
	if (!isObject(config)) {
		return refuse('a config that is an object');
	}
	const { type, tool, inputs = [], prompt = [], settings = {} } = config;
	if (!isLabel(type) || !isLabel(tool)) {
		return refuse('a config with the key of a type and of a tool');
	}
	if (!Array.isArray(inputs)) {
		return refuse('a config whose inputs are an array of column keys');
	}
	if (!Array.isArray(prompt)) {
		return refuse('a config whose prompt is an array');
	}
	if (!isObject(settings)) {
		return refuse('a config whose settings are an object');
	}
	return Object.freeze({
		type,
		tool,
		grounding: config.grounding === true,
		inputs: Object.freeze([...new Set<unknown>(inputs)].filter((input): input is string => typeof input === 'string' && input !== key && keys.has(input))),
		prompt: joinPrompt(Array.from(prompt, (part: unknown) => {
			if (typeof part === 'string') {
				return part.replaceAll(/\r\n?/g, '\n');
			}
			return isObject(part) && typeof part.column === 'string' ? { column: part.column } : refuse('a config whose prompt holds strings and { column } parts');
		})),
		pinned: config.pinned === true,
		settings: new Map(Object.entries(settings).map(([setting, value]) => [setting, value === true])),
	});
}

/** A new object for an event, which its listeners may change. */
export function copyConfig({ type, tool, grounding, inputs, prompt, pinned, settings }: ParsedConfig): Required<RecordsTableColumnConfig> {
	return {
		type,
		tool,
		grounding,
		inputs: [...inputs],
		prompt: prompt.map((part) => typeof part === 'string' ? part : { column: part.column }),
		pinned,
		settings: Object.fromEntries(settings),
	};
}

/** The key and the label that every entry of the three lists has. */
function readEntry(method: string, { key: value, label }: Readonly<Record<string, unknown>>, keys: Set<string>): { key: string; label: string } {
	const key = readIdentity(method, 'key', value, keys);
	if (!isLabel(label)) {
		throw new TypeError(`${method} expects "${key}" to have a label with visible text.`);
	}
	return { key, label };
}

export function parseColumnTypes(types: unknown): readonly RecordsTableColumnType[] {
	const method = 'setColumnTypes()';
	const keys = new Set<string>();
	return Object.freeze(readList(method, types).map((entry) => {
		const { key, label } = readEntry(method, entry, keys);
		const icon = oneOf(columnIcons, entry.icon);
		if (icon === undefined) {
			throw new TypeError(`${method} expects "${key}" to have one of the icons ${columnIcons.join(', ')}.`);
		}
		return Object.freeze({ key, label, icon });
	}));
}

export function parseTools(tools: unknown): ReadonlyArray<Required<RecordsTableTool>> {
	const method = 'setTools()';
	const keys = new Set<string>();
	return Object.freeze(readList(method, tools).map((entry) => {
		const { key, label } = readEntry(method, entry, keys);
		const kind = oneOf(toolKinds, entry.kind);
		if (kind === undefined) {
			throw new TypeError(`${method} expects "${key}" to have one of the kinds ${toolKinds.join(', ')}.`);
		}
		return Object.freeze({ key, label, kind, selectable: entry.selectable !== false });
	}));
}

export function parseColumnSettings(settings: unknown): readonly RecordsTableColumnSetting[] {
	const method = 'setColumnSettings()';
	const keys = new Set<string>();
	return Object.freeze(readList(method, settings).map((entry) => Object.freeze(readEntry(method, entry, keys))));
}
