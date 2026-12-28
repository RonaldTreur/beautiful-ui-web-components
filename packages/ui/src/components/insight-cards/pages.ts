// The pages of <bui-insight-cards>: their types, and the check of what a host
// gives setPages().

export type InsightTone = 'accent' | 'orange' | 'red' | 'green' | 'neutral' | 'subtle';

export type InsightSentiment = 'negative' | 'positive';

/** A piece of a page's prose: plain text, a named entity with a dot, strong text, or a figure in red or green. */
export type InsightRun =
	| string
	| { readonly text: string; readonly kind: 'entity'; readonly tone: InsightTone }
	| { readonly text: string; readonly kind: 'strong' | InsightSentiment };

/** A point of a line: the number that is drawn, and the text that is shown for it. */
export interface InsightPoint {
	readonly value: number;
	readonly label: string;
}

export interface InsightSeries {
	/** Identifies the series. Not empty, and used once in the card. */
	readonly key: string;
	readonly name: string;
	/** Two or more, and as many as the other series have. The label of the last is the series' figure. */
	readonly points: readonly InsightPoint[];
	/** The line under the figure. */
	readonly sub: string;
	/** Colors the figure and `sub`. */
	readonly sentiment: InsightSentiment;
	/** Colors the dot and the line. */
	readonly tone: InsightTone;
}

export interface InsightMetric {
	/** Identifies the metric. Not empty, and used once in the card. */
	readonly key: string;
	/** The metric's button. */
	readonly label: string;
	/** The text over the chart while no point is under the pointer. */
	readonly caption: string;
	/** Two or more. */
	readonly points: readonly InsightPoint[];
}

export interface InsightSegment {
	/** Identifies the segment. Not empty, and used once in the card. */
	readonly key: string;
	/** Its name in the legend. */
	readonly short: string;
	/** Its name for assistive technology and in the box under the legend. */
	readonly label: string;
	/** Its width in the bar. */
	readonly percent: number;
	/** The figure shown while it is selected. */
	readonly amount: string;
	readonly tone: InsightTone;
}

/** Several series in one chart, under a legend with their figures. */
export interface InsightCompareCard {
	readonly kind: 'compare';
	/** The text over the chart. */
	readonly caption: string;
	readonly badge?: string;
	readonly series: readonly InsightSeries[];
}

/** One metric in a chart, chosen with a toggle, over a summary line. */
export interface InsightAnomalyCard {
	readonly kind: 'anomaly';
	readonly title: string;
	/** An arrow before the title. */
	readonly arrow?: 'up' | 'down';
	readonly badge?: string;
	/** Colors the arrow and the line. */
	readonly tone: InsightTone;
	readonly metrics: readonly InsightMetric[];
	readonly summary: {
		readonly text: string;
		readonly sub?: string;
		/** Colors `sub`. */
		readonly sentiment?: InsightSentiment;
		readonly note?: string;
	};
}

/** A figure, a segmented bar, a legend and a note. */
export interface InsightAllocationCard {
	readonly kind: 'allocation';
	readonly title: string;
	/** A letter in a disc before the title. */
	readonly mark?: { readonly text: string; readonly tone: InsightTone };
	readonly segments: readonly InsightSegment[];
	/** The text of the box under the legend. */
	readonly note: string;
}

export type InsightCard = InsightCompareCard | InsightAnomalyCard | InsightAllocationCard;

export interface InsightPage {
	/** Identifies the page. Not empty, and used once in the list. */
	readonly key: string;
	readonly prose: readonly InsightRun[];
	readonly card: InsightCard;
	/** The button under the card. There is none without it, or when it shows nothing. */
	readonly followUp?: string;
}

const tones: readonly unknown[] = ['accent', 'orange', 'red', 'green', 'neutral', 'subtle'] satisfies InsightTone[];
const sentiments: readonly unknown[] = ['negative', 'positive'] satisfies InsightSentiment[];
const arrows: readonly unknown[] = ['up', 'down'];

function isTone(value: unknown): value is InsightTone {
	return tones.includes(value);
}

function isSentiment(value: unknown): value is InsightSentiment {
	return sentiments.includes(value);
}

function isArrow(value: unknown): value is 'up' | 'down' {
	return arrows.includes(value);
}

function refuse(where: string, expected: string): never {
	throw new TypeError(`setPages() expects ${where} to be ${expected}.`);
}

function readObject(value: unknown, where: string): Record<string, unknown> {
	return typeof value === 'object' && value !== null ? value as Record<string, unknown> : refuse(where, 'an object');
}

function readString(value: unknown, where: string): string {
	return typeof value === 'string' ? value : refuse(where, 'a string');
}

function readOptionalString(value: unknown, where: string): string | undefined {
	return value === undefined ? undefined : readString(value, where);
}

function readNumber(value: unknown, where: string): number {
	return typeof value === 'number' && Number.isFinite(value) ? value : refuse(where, 'a finite number');
}

function readTone(value: unknown, where: string): InsightTone {
	return isTone(value) ? value : refuse(where, `one of ${tones.join(', ')}`);
}

function readSentiment(value: unknown, where: string): InsightSentiment {
	return isSentiment(value) ? value : refuse(where, `one of ${sentiments.join(', ')}`);
}

/** Reads an array, holes included, with `read` for each item. */
function readList<Item>(value: unknown, where: string, read: (item: unknown, where: string) => Item): Item[] {
	return Array.isArray(value)
		? Array.from(value, (item: unknown, index) => read(item, `${where}[${index}]`))
		: refuse(where, 'an array');
}

/** Reads a list whose items each have a `key` that is not empty and occurs once. */
function readKeyedList<Item>(value: unknown, where: string, read: (fields: Record<string, unknown>, key: string, where: string) => Item): Item[] {
	const keys = new Set<string>();
	return readList(value, where, (item, at) => {
		const fields = readObject(item, at);
		const key = readString(fields.key, `${at}.key`);
		if (key === '' || keys.has(key)) {
			refuse(`${at}.key`, 'a string that is not empty and occurs once in its list');
		}
		keys.add(key);
		return read(fields, key, at);
	});
}

function readPoints(value: unknown, where: string): InsightPoint[] {
	const points = readList(value, where, (item, at) => {
		const { value, label } = readObject(item, at);
		return { value: readNumber(value, `${at}.value`), label: readString(label, `${at}.label`) };
	});
	return points.length < 2 ? refuse(where, 'a list of two or more points') : points;
}

/** Refuses an empty list. */
function filled<Item>(list: Item[], where: string): Item[] {
	return list.length === 0 ? refuse(where, 'a list with at least one item') : list;
}

function readRun(value: unknown, where: string): InsightRun {
	if (typeof value === 'string') {
		return value;
	}
	const { text: rawText, kind, tone } = readObject(value, where);
	const text = readString(rawText, `${where}.text`);
	if (kind === 'entity') {
		return { text, kind, tone: readTone(tone, `${where}.tone`) };
	}
	return kind === 'strong' || isSentiment(kind) ? { text, kind } : refuse(`${where}.kind`, 'one of entity, strong, negative, positive');
}

function readCompareCard({ caption, badge, series: rawSeries }: Record<string, unknown>, where: string): InsightCompareCard {
	const at = `${where}.series`;
	const series = filled(readKeyedList(rawSeries, at, ({ name, points, sub, sentiment, tone }, key, at) => ({
		key,
		name: readString(name, `${at}.name`),
		points: readPoints(points, `${at}.points`),
		sub: readString(sub, `${at}.sub`),
		sentiment: readSentiment(sentiment, `${at}.sentiment`),
		tone: readTone(tone, `${at}.tone`),
	})), at);
	if (series.some(({ points }) => points.length !== series[0].points.length)) {
		refuse(at, 'a list of series with the same number of points');
	}
	return {
		kind: 'compare',
		caption: readString(caption, `${where}.caption`),
		badge: readOptionalString(badge, `${where}.badge`),
		series,
	};
}

function readAnomalyCard({ title, arrow, badge, tone, metrics, summary: rawSummary }: Record<string, unknown>, where: string): InsightAnomalyCard {
	const { text, sub, sentiment, note } = readObject(rawSummary, `${where}.summary`);
	return {
		kind: 'anomaly',
		title: readString(title, `${where}.title`),
		arrow: arrow === undefined || isArrow(arrow) ? arrow : refuse(`${where}.arrow`, `one of ${arrows.join(', ')}`),
		badge: readOptionalString(badge, `${where}.badge`),
		tone: readTone(tone, `${where}.tone`),
		metrics: filled(readKeyedList(metrics, `${where}.metrics`, ({ label, caption, points }, key, at) => ({
			key,
			label: readString(label, `${at}.label`),
			caption: readString(caption, `${at}.caption`),
			points: readPoints(points, `${at}.points`),
		})), `${where}.metrics`),
		summary: {
			text: readString(text, `${where}.summary.text`),
			sub: readOptionalString(sub, `${where}.summary.sub`),
			sentiment: sentiment === undefined ? undefined : readSentiment(sentiment, `${where}.summary.sentiment`),
			note: readOptionalString(note, `${where}.summary.note`),
		},
	};
}

function readMark(value: unknown, where: string): InsightAllocationCard['mark'] {
	const { text, tone } = readObject(value, where);
	return { text: readString(text, `${where}.text`), tone: readTone(tone, `${where}.tone`) };
}

function readAllocationCard({ title, mark, segments, note }: Record<string, unknown>, where: string): InsightAllocationCard {
	return {
		kind: 'allocation',
		title: readString(title, `${where}.title`),
		mark: mark === undefined ? undefined : readMark(mark, `${where}.mark`),
		segments: filled(readKeyedList(segments, `${where}.segments`, ({ short, label, percent: rawPercent, amount, tone }, key, at) => {
			const percent = readNumber(rawPercent, `${at}.percent`);
			return {
				key,
				short: readString(short, `${at}.short`),
				label: readString(label, `${at}.label`),
				percent: percent < 0 ? refuse(`${at}.percent`, 'zero or more') : percent,
				amount: readString(amount, `${at}.amount`),
				tone: readTone(tone, `${at}.tone`),
			};
		}), `${where}.segments`),
		note: readString(note, `${where}.note`),
	};
}

function readCard(value: unknown, where: string): InsightCard {
	const fields = readObject(value, where);
	switch (fields.kind) {
		case 'compare':
			return readCompareCard(fields, where);
		case 'anomaly':
			return readAnomalyCard(fields, where);
		case 'allocation':
			return readAllocationCard(fields, where);
		default:
			return refuse(`${where}.kind`, 'one of compare, anomaly, allocation');
	}
}

/** Throws a TypeError unless `pages` is a list of pages as the contract describes them. Returns copies. */
export function parsePages(pages: unknown): InsightPage[] {
	return readKeyedList(pages, 'pages', ({ prose, card, followUp }, key, where) => ({
		key,
		prose: readList(prose, `${where}.prose`, readRun),
		card: readCard(card, `${where}.card`),
		followUp: readOptionalString(followUp, `${where}.followUp`),
	}));
}
