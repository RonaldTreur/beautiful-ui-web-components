// <bui-task-rows>: a list of agent tasks. Each row shows a status badge, a
// label, an amount and a status pill, and opens to show its detail lines.
// Ported from Beautiful UI at d89776f, components/primitives/TaskRows.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0027-task-rows.md.

import { BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { resizeChildren } from '../../internal/indexed-list.js';
import { orderChildren } from '../../internal/keyed-list.js';
import { isBlank, setText } from '../../internal/text.js';
import template from './bui-task-rows.html?raw';
import style from './bui-task-rows.css?inline';

export type TaskStatus = 'pending' | 'running' | 'failed' | 'done';

/** One line of an open row. A blank text shows as it is. */
export interface TaskDetail {
	readonly label: string;
	/** Shown at the end of the line. */
	readonly meta?: string;
}

/** One task. */
export interface TaskRow {
	/** Identifies the row. Not empty, and used once in the list. */
	readonly key: string;
	readonly label: string;
	/** Shown after the label. */
	readonly amount?: string;
	readonly status: TaskStatus;
	/** Whether a failed task is being tried again. Shows a turning icon in the pill. */
	readonly retrying?: boolean;
	/** The number in the ring of a pending or running task. A whole number of 0 or more. */
	readonly step?: number;
	/** Whether the row is open. Applies until the user presses the row. */
	readonly open?: boolean;
	/** What the open row shows. */
	readonly details?: readonly TaskDetail[];
}

/** Separate capsules, or one card with dividers. */
export type TaskRowsVariant = 'capsules' | 'list';

/** Every string the element owns. */
export interface TaskRowsLabels {
	/** The pill of a task that is done. */
	completed: string;
	/** The pill of a task that failed. */
	failed: string;
	/** The status of a running task, in its accessible name only. */
	running: string;
	/** The status of a pending task, in its accessible name only. */
	pending: string;
	/** Stands for a blank `label` in the accessible name of a row. */
	blankRowLabel: string;
}

export const defaultTaskRowsLabels: Readonly<TaskRowsLabels> = Object.freeze({
	completed: 'Completed',
	failed: 'Failed',
	running: 'Running',
	pending: 'Pending',
	blankRowLabel: 'Untitled task',
});

/** Detail of `row-toggled`: the row's key, its place in the list and whether it is open now. */
export interface TaskRowsRowToggledDetail {
	key: string;
	index: number;
	open: boolean;
}

/** The events the element dispatches. Each bubbles, crosses shadow roots and cannot be canceled. */
export interface TaskRowsEventMap {
	'row-toggled': CustomEvent<TaskRowsRowToggledDetail>;
}

/** Upstream's entrances, in milliseconds: each new row 80 after the one above it, and the lines of a row that opens from 120 on, 100 apart. */
const rowStagger = 80;
const firstLineDelay = 120;
const lineStagger = 100;

const statuses: readonly unknown[] = ['pending', 'running', 'failed', 'done'] satisfies TaskStatus[];

const labelKeys = Object.keys(defaultTaskRowsLabels);

function isStatus(value: unknown): value is TaskStatus {
	return statuses.includes(value);
}

function isLabelKey(key: string): key is keyof TaskRowsLabels {
	return labelKeys.includes(key);
}

function isOptionalString(value: unknown): value is string | undefined {
	return value === undefined || typeof value === 'string';
}

function isOptionalBoolean(value: unknown): value is boolean | undefined {
	return value === undefined || typeof value === 'boolean';
}

function isOptionalStep(value: unknown): value is number | undefined {
	return value === undefined || (typeof value === 'number' && Number.isInteger(value) && value >= 0);
}

/** Throws a TypeError unless `details` is left out or an array of lines with no holes. Returns copies. */
function parseDetails(details: unknown, row: number): TaskDetail[] {
	if (details === undefined) {
		return [];
	}
	if (!Array.isArray(details)) {
		throw new TypeError(`setRows() expects the details of row ${row}, if any, to be an array.`);
	}
	// Array.from() visits the holes of a sparse array too.
	return Array.from(details, (line: unknown, index) => {
		if (typeof line !== 'object' || line === null) {
			throw new TypeError(`setRows() expects detail ${index} of row ${row} to be an object.`);
		}
		const { label, meta } = line as Record<string, unknown>;
		if (typeof label !== 'string' || !isOptionalString(meta)) {
			throw new TypeError(`setRows() expects detail ${index} of row ${row} to have a string label and, if any, a string meta.`);
		}
		return { label, meta };
	});
}

/** A row as the element keeps it. */
interface ParsedRow extends TaskRow {
	readonly details: readonly TaskDetail[];
}

/** Throws a TypeError unless `rows` is an array of rows with no holes and no repeated key. Returns copies. */
function parseRows(rows: unknown): ParsedRow[] {
	if (!Array.isArray(rows)) {
		throw new TypeError('setRows() expects an array of rows.');
	}
	const keys = new Set<string>();
	return Array.from(rows, (row: unknown, index) => {
		if (typeof row !== 'object' || row === null) {
			throw new TypeError(`setRows() expects row ${index} to be an object.`);
		}
		const { key, label, amount, status, retrying, step, open, details } = row as Record<string, unknown>;
		if (typeof key !== 'string' || key === '') {
			throw new TypeError(`setRows() expects the key of row ${index} to be a string that is not empty.`);
		}
		if (keys.has(key)) {
			throw new TypeError(`setRows() expects every key once, and "${key}" is repeated.`);
		}
		keys.add(key);
		if (typeof label !== 'string' || !isOptionalString(amount)) {
			throw new TypeError(`setRows() expects row ${index} to have a string label and, if any, a string amount.`);
		}
		if (!isStatus(status)) {
			throw new TypeError(`setRows() expects the status of row ${index} to be one of ${statuses.join(', ')}.`);
		}
		if (!isOptionalBoolean(retrying) || !isOptionalBoolean(open)) {
			throw new TypeError(`setRows() expects retrying and open of row ${index}, if any, to be booleans.`);
		}
		if (!isOptionalStep(step)) {
			throw new TypeError(`setRows() expects the step of row ${index}, if any, to be a whole number of 0 or more.`);
		}
		return { key, label, amount, status, retrying, step, open, details: parseDetails(details, index) };
	});
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): TaskRowsLabels {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: TaskRowsLabels = { ...defaultTaskRowsLabels };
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

/** The part of the element's own markup that matches `selector`. */
function part<Part extends HTMLElement = HTMLElement>(node: ParentNode, selector: string): Part {
	const found = node.querySelector<Part>(selector);
	if (!found) {
		throw new Error(`<bui-task-rows> is missing "${selector}" in its template.`);
	}
	return found;
}

/**
 * Runs `move`, which may move nodes inside `list`. Moving a node detaches it
 * for a moment, which starts every CSS animation inside it again. Each one
 * goes on from where it stood, so an entrance that ended does not show twice.
 * No element here has more than one animation. An ended one is told to end
 * again: Firefox rounds the time it reports, so that may lie before the end.
 */
function keepAnimationTimes(list: HTMLElement, move: () => void): void {
	const read = (): Array<[target: Element | null, animation: Animation]> => list.getAnimations({ subtree: true })
		.filter((animation) => animation instanceof CSSAnimation)
		.map((animation) => [animation.effect instanceof KeyframeEffect ? animation.effect.target : null, animation]);
	const before = new Map(read().map(([target, animation]) => [target, { animation, time: animation.currentTime, ended: animation.playState === 'finished' }]));
	move();
	for (const [target, animation] of read()) {
		const earlier = before.get(target);
		if (!earlier || earlier.animation === animation) {
			continue;
		}
		if (earlier.ended) {
			animation.finish();
		} else {
			animation.currentTime = earlier.time;
		}
	}
}

/** One row's nodes. */
interface RowView {
	readonly node: HTMLElement;
	readonly toggle: HTMLButtonElement;
	readonly step: HTMLElement;
	readonly label: HTMLElement;
	/** The fallback for a blank label, for assistive technology only. */
	readonly blankLabel: HTMLElement;
	readonly amount: HTMLElement;
	readonly failed: HTMLElement;
	readonly completed: HTMLElement;
	/** The status of a row without a pill, for assistive technology only. */
	readonly ringStatus: HTMLElement;
	readonly lines: HTMLElement;
}

/**
 * A list of agent tasks. Each row shows a badge for its status, a label, an
 * amount and, once the task failed or is done, a pill that says so. A press on
 * a row opens or closes its detail lines.
 *
 * Host contract:
 * - The `variant` attribute and property: `capsules`, the default and what any
 *   other value shows, or `list`, one card with dividers.
 * - `setRows(rows)` supplies the tasks, in order. Each has a `key`, not empty
 *   and used once, a `label` and a `status`, and optionally `amount`,
 *   `retrying`, `step`, `open` and `details`.
 * - `setLabels(labels)` overrides labels, starting from the defaults, so a
 *   label left out reverts.
 * - Both methods throw a TypeError for input of the wrong shape and keep the
 *   state they had. They work before or after the element connects, once it is
 *   defined. The element keeps copies.
 * - `row-toggled` fires with `{ key, index, open }` when the user presses a
 *   row, after the change shows, with a detail of its own. It does not fire
 *   for an `open` the host set.
 *
 * Identity: a row is its `key`. While that stays in the list the row keeps its
 * node, its focus and whether the user opened or closed it, which wins over the
 * `open` of every later list. Detail lines are matched by position.
 *
 * Focus: when the row that has focus goes, focus first moves to the row that
 * takes its place, or to the last row.
 *
 * The element sets no timer: the host sets each status as it happens. A change
 * of status is not announced to assistive technology.
 *
 * `addEventListener()` knows the detail type of every event.
 */
@customElement('bui-task-rows')
export class BuiTaskRows extends BaseComponentElement<TaskRowsEventMap> {
	/** How the rows are drawn. Reflects the `variant` attribute. */
	@bindAttribute<TaskRowsVariant>('variant')
	accessor variant: TaskRowsVariant = 'capsules';

	@bindTemplateElement('.rows')
	private rowList: HTMLElement | null = null;

	private rows: readonly ParsedRow[] = [];

	private labels: Readonly<TaskRowsLabels> = defaultTaskRowsLabels;

	/** Whether each row the user pressed is open, by key. It wins over the row's `open`. */
	private readonly userOpen = new Map<string, boolean>();

	/** The nodes of the rows by key. */
	private readonly views = new Map<string, RowView>();

	/** How many rows were made. Numbers the ids of their details. */
	private created = 0;

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	/** Supplies the rows. A row that stays keeps whether the user opened it. The element keeps a copy. */
	setRows(rows: readonly TaskRow[]): void {
		this.rows = parseRows(rows);
		const keys = new Set(this.rows.map(({ key }) => key));
		for (const key of this.userOpen.keys()) {
			if (!keys.has(key)) {
				this.userOpen.delete(key);
			}
		}
		if (this.live) {
			this.updateRows();
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<TaskRowsLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateRows();
		}
	}

	/** Runs on connection and whenever `variant` changes while connected. */
	protected render(): void {
		if (this.rowList) {
			this.rowList.dataset.variant = this.variant === 'list' ? 'list' : 'capsules';
		}
		if (!this.live) {
			this.live = true;
			this.updateRows();
		}
	}

	protected onConnected(): void {
		this.rowList?.addEventListener('click', this.onClick);
	}

	protected onDisconnected(): void {
		this.live = false;
		this.rowList?.removeEventListener('click', this.onClick);
	}

	private isOpen({ key, open }: ParsedRow): boolean {
		return this.userOpen.get(key) ?? open ?? false;
	}

	@bind
	private onClick({ target }: MouseEvent): void {
		const index = this.rows.findIndex(({ key }) => target instanceof Node && this.views.get(key)?.toggle.contains(target));
		if (index < 0) {
			return;
		}
		const row = this.rows[index];
		const open = !this.isOpen(row);
		this.userOpen.set(row.key, open);
		this.updateOpen(row);
		this.emitEvent('row-toggled', { key: row.key, index, open });
	}

	// DOM updates

	private updateRows(): void {
		const { rowList, rows, views } = this;
		if (!rowList) {
			return;
		}
		const nodes = rows.map((row, index) => {
			const view = views.get(row.key) ?? this.createRow(index);
			views.set(row.key, view);
			this.updateRow(view, row);
			this.updateOpen(row);
			return view.node;
		});
		this.keepFocus(rowList, nodes);
		const keys = new Set(rows.map(({ key }) => key));
		for (const [key, { node }] of views) {
			if (!keys.has(key)) {
				node.remove();
				views.delete(key);
			}
		}
		keepAnimationTimes(rowList, () => orderChildren(rowList, nodes, null, this.contentRoot.activeElement));
	}

	/**
	 * When the row that has focus is not among the new `nodes`, moves focus to
	 * the one that takes its place, or to the last. The row that goes is still
	 * there, so focus never falls to the page.
	 */
	private keepFocus(rowList: HTMLElement, nodes: readonly HTMLElement[]): void {
		const focused = this.contentRoot.activeElement;
		const place = [...rowList.children].findIndex((node) => node.contains(focused));
		const leaving = rowList.children[place];
		const next = nodes.at(Math.min(place, nodes.length - 1));
		if (!focused || !leaving || !next || nodes.some((node) => node === leaving)) {
			return;
		}
		if (next.parentNode !== rowList) {
			leaving.before(next);
		}
		part(next, '.toggle').focus({ preventScroll: true });
	}

	/** A copy of the one element inside a template. */
	private copyTemplate(selector: string): HTMLElement {
		const node = part<HTMLTemplateElement>(this.contentRoot, selector).content.firstElementChild?.cloneNode(true);
		if (!(node instanceof HTMLElement)) {
			throw new Error(`<bui-task-rows> has nothing in "${selector}".`);
		}
		return node;
	}

	private createRow(index: number): RowView {
		const node = this.copyTemplate('.row-template');
		node.style.animationDelay = `${index * rowStagger}ms`;
		const toggle = part<HTMLButtonElement>(node, '.toggle');
		const detail = part(node, '.detail');
		detail.id = `detail-${this.created++}`;
		toggle.setAttribute('aria-controls', detail.id);
		return {
			node,
			toggle,
			step: part(node, '.step'),
			label: part(node, '.label'),
			blankLabel: part(node, '.blank-label'),
			amount: part(node, '.amount'),
			failed: part(node, '.failed-text'),
			completed: part(node, '.pill-done'),
			ringStatus: part(node, '.ring-status'),
			lines: part(node, '.lines'),
		};
	}

	private updateRow(view: RowView, row: ParsedRow): void {
		const { labels } = this;
		// The stylesheet shows the badge and the pill of the status. One that starts to show plays its entrance.
		view.node.dataset.status = row.status;
		view.node.toggleAttribute('data-retrying', row.retrying === true);
		setText(view.step, String(row.step ?? ''));
		setText(view.label, row.label);
		setText(view.blankLabel, isBlank(row.label) ? labels.blankRowLabel : '');
		setText(view.amount, row.amount ?? '');
		view.amount.hidden = row.amount === undefined;
		setText(view.failed, labels.failed);
		setText(view.completed, labels.completed);
		setText(view.ringStatus, row.status === 'running' ? labels.running : labels.pending);
		resizeChildren(view.lines, row.details.length, () => this.copyTemplate('.line-template')).forEach((line, at) => {
			const { label, meta = '' } = row.details[at];
			line.style.animationDelay = `${firstLineDelay + at * lineStagger}ms`;
			setText(part(line, '.line-label'), label);
			setText(part(line, '.line-meta'), meta);
		});
	}

	private updateOpen(row: ParsedRow): void {
		const view = this.views.get(row.key);
		const open = this.isOpen(row);
		view?.node.toggleAttribute('data-open', open);
		view?.toggle.setAttribute('aria-expanded', String(open));
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-task-rows': BuiTaskRows;
	}
}
