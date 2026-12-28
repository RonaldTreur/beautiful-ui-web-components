// The asks of <bui-agent-ask> as the host gives them, and their checks.

/** One line of an ask's evidence. */
export interface AskEvidenceRow {
	readonly text: string;
	/** Shows the line in the accent color, as a link would be. */
	readonly accent?: boolean;
}

/** What made the agent ask: a few lines from the place it saw them. */
export interface AskEvidence {
	/** The name of the place, such as a channel. */
	readonly source: string;
	/** Shown before the name, such as `#`. */
	readonly sourcePrefix?: string;
	/** When it was, such as "this month". */
	readonly when: string;
	/** The well has room for two. */
	readonly rows: readonly AskEvidenceRow[];
	/** The line below, such as "3 questions". */
	readonly note: string;
}

/** One thing the agent asks for. */
export interface Ask {
	/** Identifies the ask. Not empty, and used once in the list. */
	readonly id: string;
	/** What it would let the agent do. A blank one shows the `untitled` label. */
	readonly title: string;
	readonly reason: string;
	/** The text of the primary button. A blank one shows the `accept` label. */
	readonly action: string;
	/** Shown while the ask is `working`. A blank one shows the `working` label. */
	readonly workingText: string;
	/** Shown when the ask is `done`. A blank one shows the `done` label. */
	readonly doneText: string;
	/** The address of a small square image. */
	readonly mark?: string;
	readonly evidence?: AskEvidence;
}

export type AskStatus = 'idle' | 'working' | 'done';

const statuses: readonly unknown[] = ['idle', 'working', 'done'] satisfies AskStatus[];

export function isAskStatus(value: unknown): value is AskStatus {
	return statuses.includes(value);
}

function isOptionalString(value: unknown): value is string | undefined {
	return value === undefined || typeof value === 'string';
}

/** The fields of `value`. Throws a TypeError unless it is an object. */
function fieldsOf(value: unknown, what: string): Record<string, unknown> {
	if (typeof value !== 'object' || value === null) {
		throw new TypeError(`setAsks() expects ${what} to be an object.`);
	}
	return value as Record<string, unknown>;
}

function parseEvidence(evidence: unknown, ask: number): AskEvidence {
	const what = `the evidence of ask ${ask}`;
	const { source, sourcePrefix, when, rows, note } = fieldsOf(evidence, what);
	if (typeof source !== 'string' || typeof when !== 'string' || typeof note !== 'string' || !isOptionalString(sourcePrefix)) {
		throw new TypeError(`setAsks() expects ${what} to have a string source, when and note and, if any, a string sourcePrefix.`);
	}
	if (!Array.isArray(rows)) {
		throw new TypeError(`setAsks() expects the rows of ${what} to be an array.`);
	}
	return {
		source,
		sourcePrefix,
		when,
		note,
		// Array.from() visits the holes of a sparse array too.
		rows: Array.from(rows, (row: unknown, index) => {
			const { text, accent } = fieldsOf(row, `row ${index} of ${what}`);
			if (typeof text !== 'string' || (accent !== undefined && typeof accent !== 'boolean')) {
				throw new TypeError(`setAsks() expects row ${index} of ${what} to have a string text and, if any, a boolean accent.`);
			}
			return { text, accent };
		}),
	};
}

/** Throws a TypeError unless `asks` is an array of asks with no holes and no empty or repeated id. Returns copies. */
export function parseAsks(asks: unknown): Ask[] {
	if (!Array.isArray(asks)) {
		throw new TypeError('setAsks() expects an array of asks.');
	}
	const ids = new Set<string>();
	return Array.from(asks, (ask: unknown, index) => {
		const { id, title, reason, action, workingText, doneText, mark, evidence } = fieldsOf(ask, `ask ${index}`);
		if (typeof id !== 'string' || id === '') {
			throw new TypeError(`setAsks() expects the id of ask ${index} to be a string that is not empty.`);
		}
		if (ids.has(id)) {
			throw new TypeError(`setAsks() expects every id once, and "${id}" is repeated.`);
		}
		ids.add(id);
		if (typeof title !== 'string' || typeof reason !== 'string' || typeof action !== 'string' || typeof workingText !== 'string' || typeof doneText !== 'string') {
			throw new TypeError(`setAsks() expects ask ${index} to have a string title, reason, action, workingText and doneText.`);
		}
		if (!isOptionalString(mark)) {
			throw new TypeError(`setAsks() expects the mark of ask ${index}, if any, to be a string.`);
		}
		return {
			id,
			title,
			reason,
			action,
			workingText,
			doneText,
			mark,
			evidence: evidence === undefined ? undefined : parseEvidence(evidence, index),
		};
	});
}
