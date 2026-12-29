// The checks that <bui-records-table> makes of whatever its host passes in.

import { isBlank } from '../../internal/text.js';

export function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function oneOf<Value extends string>(values: readonly Value[], value: unknown): Value | undefined {
	return values.find((candidate) => candidate === value);
}

/** Whether `value` is a text that shows something. */
export function isLabel(value: unknown): value is string {
	return typeof value === 'string' && !isBlank(value);
}

/** The entries of `list` as objects. Throws a TypeError for anything else. */
export function readList(method: string, list: unknown): Array<Readonly<Record<string, unknown>>> {
	if (!Array.isArray(list)) {
		throw new TypeError(`${method} expects an array.`);
	}
	// Array.from() visits the holes of a sparse array too.
	return Array.from(list, (entry: unknown, index) => {
		if (!isObject(entry)) {
			throw new TypeError(`${method} expects entry ${index} to be an object.`);
		}
		return entry;
	});
}

/** An identity: a string that is not empty and not in `used` yet, which it joins. */
export function readIdentity(method: string, name: string, value: unknown, used: Set<string>): string {
	if (typeof value !== 'string' || value === '' || used.has(value)) {
		throw new TypeError(`${method} expects each ${name} to be a string that is not empty and is used once. Got ${JSON.stringify(value)}.`);
	}
	used.add(value);
	return value;
}
