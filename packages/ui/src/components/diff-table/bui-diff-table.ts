// <bui-diff-table>: a proposed edit as a small table with removed and added
// rows. Each changed row includes or excludes that change, and one button
// applies the included ones.
// Ported from Beautiful UI at d89776f, components/primitives/DiffTable.tsx,
// with the Button atom it renders. MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0026-diff-table.md.

import { AttributeType, BaseComponentElement, bind, bindAttribute, bindTemplateElement, customElement } from '../../base/base-component.js';
import { orderChildren } from '../../internal/keyed-list.js';
import { isBlank, setText } from '../../internal/text.js';
import template from './bui-diff-table.html?raw';
import style from './bui-diff-table.css?inline';

export type DiffRowChange = 'removed' | 'added';

export type DiffRowTone = 'accent' | 'neutral' | 'warning' | 'success';

/** One row. A blank text shows as it is. */
export interface DiffRow {
	/** Identifies the row. Not empty, and used once in the list. */
	readonly key: string;
	/** What the edit does to the row. An unchanged row has none. */
	readonly change?: DiffRowChange;
	/** The text of the first column. */
	readonly name: string;
	/** The text in the pill of the second column. */
	readonly category: string;
	/** The color of the pill's dot. Without it the dot has none. */
	readonly categoryTone?: DiffRowTone;
	/** The text of the third column. */
	readonly detail: string;
	/** Whether a changed row starts included. True when left out. Read only when the row is new to the list. */
	readonly included?: boolean;
}

/** How much of the edit shows. */
export type DiffTableStage = 'plain' | 'removals' | 'complete';

/**
 * Every string the element owns. `{count}` stands for a number and `{name}`
 * for a row's name. A "One" form is for a count of 1.
 */
export interface DiffTableLabels {
	/** The line in the bar while rows can be toggled. */
	hint: string;
	columnName: string;
	columnCategory: string;
	columnDetail: string;
	removalOne: string;
	removalOther: string;
	additionOne: string;
	additionOther: string;
	/** The button. */
	applyOne: string;
	applyOther: string;
	/** The message that takes the button's place once the changes are applied. */
	appliedOne: string;
	appliedOther: string;
	/** Accessible name of the checkbox of a removed row. */
	includeRemoval: string;
	/** Accessible name of the checkbox of an added row. */
	includeAddition: string;
	/** Stands for a blank `name` in those two. */
	blankRowLabel: string;
}

export const defaultDiffTableLabels: Readonly<DiffTableLabels> = Object.freeze({
	hint: 'Click changed rows to toggle',
	columnName: 'Name',
	columnCategory: 'Category',
	columnDetail: 'Details',
	removalOne: '{count} removal',
	removalOther: '{count} removals',
	additionOne: '{count} addition',
	additionOther: '{count} additions',
	applyOne: 'Apply {count} change',
	applyOther: 'Apply {count} changes',
	appliedOne: '{count} edit applied',
	appliedOther: '{count} edits applied',
	includeRemoval: 'Include removing {name}',
	includeAddition: 'Include adding {name}',
	blankRowLabel: 'Untitled row',
});

/** Detail of `row-toggled`: the row's key, its place in the list and whether its change is included now. */
export interface DiffTableRowToggledDetail {
	key: string;
	index: number;
	included: boolean;
}

/** Detail of `changes-applied`: the keys of the included rows, in the order of the list. */
export interface DiffTableChangesAppliedDetail {
	removed: string[];
	added: string[];
}

/** The events the element dispatches. Each bubbles, crosses shadow roots and cannot be canceled. */
export interface DiffTableEventMap {
	'row-toggled': CustomEvent<DiffTableRowToggledDetail>;
	'changes-applied': CustomEvent<DiffTableChangesAppliedDetail>;
}

const tones: readonly unknown[] = ['accent', 'neutral', 'warning', 'success'] satisfies DiffRowTone[];

const labelKeys = Object.keys(defaultDiffTableLabels);

function isLabelKey(key: string): key is keyof DiffTableLabels {
	return labelKeys.includes(key);
}

function isOptionalTone(value: unknown): value is DiffRowTone | undefined {
	return value === undefined || tones.includes(value);
}

/** The stage a value names: `complete` for a value that names none. */
function parseStage(value: string): DiffTableStage {
	return value === 'plain' || value === 'removals' ? value : 'complete';
}

/** Throws a TypeError unless `rows` is an array of rows with no holes and no repeated key. Returns copies. */
function parseRows(rows: unknown): DiffRow[] {
	if (!Array.isArray(rows)) {
		throw new TypeError('setRows() expects an array of rows.');
	}
	const keys = new Set<string>();
	// Array.from() visits the holes of a sparse array too.
	return Array.from(rows, (row: unknown, index) => {
		if (typeof row !== 'object' || row === null) {
			throw new TypeError(`setRows() expects row ${index} to be an object.`);
		}
		const { key, change, name, category, categoryTone, detail, included } = row as Record<string, unknown>;
		if (typeof key !== 'string' || key === '') {
			throw new TypeError(`setRows() expects the key of row ${index} to be a string that is not empty.`);
		}
		if (keys.has(key)) {
			throw new TypeError(`setRows() expects every key once, and "${key}" is repeated.`);
		}
		keys.add(key);
		if (change !== undefined && change !== 'removed' && change !== 'added') {
			throw new TypeError(`setRows() expects the change of row ${index}, if any, to be "removed" or "added".`);
		}
		if (typeof name !== 'string' || typeof category !== 'string' || typeof detail !== 'string') {
			throw new TypeError(`setRows() expects the name, category and detail of row ${index} to be strings.`);
		}
		if (!isOptionalTone(categoryTone)) {
			throw new TypeError(`setRows() expects the categoryTone of row ${index}, if any, to be one of ${tones.join(', ')}.`);
		}
		if (included !== undefined && typeof included !== 'boolean') {
			throw new TypeError(`setRows() expects included of row ${index}, if any, to be a boolean.`);
		}
		return { key, change, name, category, categoryTone, detail, included };
	});
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): DiffTableLabels {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: DiffTableLabels = { ...defaultDiffTableLabels };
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
		throw new Error(`<bui-diff-table> is missing "${selector}" in its template.`);
	}
	return found;
}

/** A row with its state: whether its change is included. */
interface RowState extends DiffRow {
	readonly included: boolean;
}

/** The control of a changed row. */
interface IncludeView {
	/** The box around the checkbox and its mark. */
	readonly node: HTMLElement;
	readonly checkbox: HTMLInputElement;
}

/** One row's nodes. */
interface RowView {
	readonly change: DiffRowChange | undefined;
	/** The table row. */
	readonly node: HTMLElement;
	/** The box that takes the row's look: the table row, or the grid inside an added one. */
	readonly row: HTMLElement;
	readonly name: HTMLElement;
	readonly dot: HTMLElement;
	readonly category: HTMLElement;
	readonly detail: HTMLElement;
	/** The box an added row folds away in. */
	readonly fold: HTMLElement | null;
	/** An unchanged row has none. */
	readonly include: IncludeView | null;
}

/**
 * A proposed edit as a small table of three columns. A removed or added row
 * holds a checkbox that includes or excludes that change, and a press anywhere
 * on the row toggles it. One button applies the included changes.
 *
 * Host contract:
 * - The `heading` attribute and property: the text in the bar above the table.
 *   No default.
 * - `setRows(rows)` supplies the rows, in order. Each has a `key`, not empty
 *   and used once, a `name`, a `category` and a `detail`, and optionally
 *   `change`, `categoryTone` and `included`.
 * - The `stage` attribute and property: `plain` shows every row as unchanged
 *   and folds the added ones away, `removals` also shows which rows go, and
 *   `complete`, the default and what any other value shows, is the whole diff
 *   with its controls. The element never changes it.
 * - The `applied` attribute and property: nothing can be toggled and the footer
 *   says what was applied. The element sets it when the user presses the
 *   button. A host removes it to make the rows editable again.
 * - `setLabels(labels)` overrides labels, starting from the defaults, so a
 *   label left out reverts.
 * - Both methods throw a TypeError for input of the wrong shape and keep the
 *   state they had. They work before or after the element connects, once it is
 *   defined. The element keeps copies.
 * - `row-toggled` fires with `{ key, index, included }` when the user toggles a
 *   row, and `changes-applied` with `{ removed, added }`, two lists of keys,
 *   when they press the button. Each fires after the change, with a detail of
 *   its own. None fires for a change the host makes.
 *
 * Identity: a row is its `key` with its `change`. While both stay in the list
 * the row keeps its node, its focus and whether it is included, and the
 * `included` of a new list is ignored for it. `stage` and `applied` stay as
 * they are when the rows are replaced.
 *
 * Focus: before an update hides, disables or removes what has focus, focus
 * moves to the card. After a press on the button it moves to the message that
 * takes the button's place.
 *
 * `addEventListener()` knows the detail type of every event.
 */
@customElement('bui-diff-table')
export class BuiDiffTable extends BaseComponentElement<DiffTableEventMap> {
	/** The text in the bar above the table. Reflects the `heading` attribute. */
	@bindAttribute('heading')
	accessor heading = '';

	/** How much of the edit shows. Reflects the `stage` attribute. */
	@bindAttribute<DiffTableStage>('stage')
	accessor stage: DiffTableStage = 'complete';

	/** Whether the changes are applied. Reflects the `applied` attribute. */
	@bindAttribute('applied', { type: AttributeType.Boolean })
	accessor applied = false;

	@bindTemplateElement('.card')
	private card: HTMLElement | null = null;

	@bindTemplateElement('.heading')
	private headingText: HTMLElement | null = null;

	@bindTemplateElement('.hint')
	private hint: HTMLElement | null = null;

	@bindTemplateElement('.rows')
	private rowList: HTMLElement | null = null;

	@bindTemplateElement('.footer')
	private footer: HTMLElement | null = null;

	@bindTemplateElement('.summary')
	private summary: HTMLElement | null = null;

	@bindTemplateElement('.action')
	private action: HTMLElement | null = null;

	@bindTemplateElement('.apply')
	private applyButton: HTMLButtonElement | null = null;

	@bindTemplateElement('.applied')
	private appliedMessage: HTMLElement | null = null;

	@bindTemplateElement('.applied-text')
	private appliedText: HTMLElement | null = null;

	private rows: readonly RowState[] = [];

	private labels: Readonly<DiffTableLabels> = defaultDiffTableLabels;

	/** The nodes of the rows by key. */
	private readonly views = new Map<string, RowView>();

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	/** Supplies the rows. A row that stays keeps whether it is included. The element keeps a copy. */
	setRows(rows: readonly DiffRow[]): void {
		const parsed = parseRows(rows);
		const before = new Map(this.rows.map((row) => [row.key, row]));
		this.rows = parsed.map((row) => {
			const known = before.get(row.key);
			return { ...row, included: known && known.change === row.change ? known.included : row.included ?? true };
		});
		if (this.live) {
			this.updateDiff();
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<DiffTableLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateLabels();
			this.updateDiff();
		}
	}

	/** Runs on connection and whenever an attribute changes while connected. */
	protected render(): void {
		if (!this.live) {
			this.live = true;
			this.updateLabels();
		}
		if (this.headingText) {
			setText(this.headingText, this.heading);
		}
		this.updateDiff();
	}

	protected onConnected(): void {
		this.rowList?.addEventListener('click', this.onRowClick);
		this.rowList?.addEventListener('change', this.onCheckboxChange);
		this.rowList?.addEventListener('keydown', this.onRowKeyDown);
		this.applyButton?.addEventListener('click', this.onApplyClick);
	}

	protected onDisconnected(): void {
		this.live = false;
		this.rowList?.removeEventListener('click', this.onRowClick);
		this.rowList?.removeEventListener('change', this.onCheckboxChange);
		this.rowList?.removeEventListener('keydown', this.onRowKeyDown);
		this.applyButton?.removeEventListener('click', this.onApplyClick);
	}

	/** Whether the whole diff shows, with its controls. */
	private get complete(): boolean {
		return parseStage(this.stage) === 'complete';
	}

	/** Whether the user can toggle rows and apply the changes. */
	private get editable(): boolean {
		return this.complete && !this.applied;
	}

	private includedKeys(change: DiffRowChange): string[] {
		return this.rows.filter((row) => row.change === change && row.included).map(({ key }) => key);
	}

	// User actions. Each dispatches last, so a listener sees a settled element.

	/** A press on a row, its checkbox included, whose own toggle arrives as a change. */
	@bind
	private onRowClick(event: MouseEvent): void {
		const checkbox = this.checkboxAt(event);
		if (!checkbox || !this.editable) {
			return;
		}
		// As upstream's row does, and Safari does not focus a checkbox that is clicked.
		checkbox.focus({ preventScroll: true });
		if (event.target !== checkbox) {
			this.toggle(checkbox);
		}
	}

	/** Space, a press on the checkbox itself, or assistive technology. */
	@bind
	private onCheckboxChange(event: Event): void {
		const checkbox = this.checkboxAt(event);
		if (checkbox) {
			this.toggle(checkbox);
		}
	}

	/** Enter toggles too, as on upstream's rows. A native checkbox knows only Space. */
	@bind
	private onRowKeyDown(event: KeyboardEvent): void {
		const checkbox = this.checkboxAt(event);
		if (checkbox && event.key === 'Enter' && !event.repeat) {
			this.toggle(checkbox);
		}
	}

	@bind
	private onApplyClick(): void {
		const detail = { removed: this.includedKeys('removed'), added: this.includedKeys('added') };
		this.applied = true;
		this.appliedMessage?.focus({ preventScroll: true });
		this.emitEvent('changes-applied', detail);
	}

	/** The checkbox of the row an event happened in. Undefined for an unchanged row. */
	private checkboxAt({ target }: Event): HTMLInputElement | undefined {
		return [...this.views.values()].find(({ node }) => target instanceof Node && node.contains(target))?.include?.checkbox;
	}

	private toggle(checkbox: HTMLInputElement): void {
		const index = this.rows.findIndex(({ key }) => this.views.get(key)?.include?.checkbox === checkbox);
		const { key, included } = this.rows[index];
		this.rows = this.rows.map((row, at) => at === index ? { ...row, included: !included } : row);
		this.updateDiff();
		this.emitEvent('row-toggled', { key, index, included: !included });
	}

	// DOM updates

	private updateLabels(): void {
		if (this.hint) {
			setText(this.hint, this.labels.hint);
		}
		for (const column of this.contentRoot.querySelectorAll<HTMLElement>('.column')) {
			const key = column.dataset.label ?? '';
			if (isLabelKey(key)) {
				setText(column, this.labels[key]);
			}
		}
	}

	/** Shows the rows as they are now, and the counts and controls that follow from them. */
	private updateDiff(): void {
		this.keepFocus();
		this.updateRows();
		this.updateFooter();
		if (this.hint) {
			this.hint.hidden = !this.editable;
		}
	}

	/** Before an update: moves focus off what the update hides, disables or removes, so it never falls to the page. */
	private keepFocus(): void {
		const focused = this.contentRoot.activeElement;
		if (!focused || focused === this.card) {
			return;
		}
		let stays: boolean;
		if (focused === this.appliedMessage) {
			stays = this.complete && this.applied;
		} else if (focused === this.applyButton) {
			stays = this.editable && this.rows.some(({ change, included }) => change && included);
		} else {
			stays = this.editable && this.rows.some(({ key, change }) => {
				const view = this.views.get(key);
				return view?.include?.checkbox === focused && view.change === change;
			});
		}
		if (!stays) {
			this.card?.focus({ preventScroll: true });
		}
	}

	private updateRows(): void {
		if (!this.rowList) {
			return;
		}
		const changes = new Map(this.rows.map(({ key, change }) => [key, change]));
		for (const [key, { node, change }] of this.views) {
			if (!changes.has(key) || changes.get(key) !== change) {
				node.remove();
				this.views.delete(key);
			}
		}
		const nodes = this.rows.map((row) => {
			const view = this.views.get(row.key) ?? this.createRow(row.change);
			this.views.set(row.key, view);
			this.updateRow(view, row);
			return view.node;
		});
		orderChildren(this.rowList, nodes, null, this.contentRoot.activeElement);
	}

	/** A copy of the one element inside a template. */
	private copyTemplate(selector: string): HTMLElement {
		const node = part<HTMLTemplateElement>(this.contentRoot, selector).content.firstElementChild?.cloneNode(true);
		if (!(node instanceof HTMLElement)) {
			throw new Error(`<bui-diff-table> has nothing in "${selector}".`);
		}
		return node;
	}

	private createRow(change: DiffRowChange | undefined): RowView {
		const node = this.copyTemplate(change === 'added' ? '.added-row-template' : '.row-template');
		let include: IncludeView | null = null;
		if (change) {
			const box = this.copyTemplate('.include-template');
			include = { node: box, checkbox: part<HTMLInputElement>(box, '.checkbox') };
			part(node, '.detail-content').append(box);
		}
		const row = change === 'added' ? part(node, '.row') : node;
		row.dataset.change = change ?? 'none';
		return {
			change,
			node,
			row,
			name: part(node, '.name'),
			dot: part(node, '.dot'),
			category: part(node, '.category'),
			detail: part(node, '.detail-text'),
			fold: change === 'added' ? part(node, '.fold') : null,
			include,
		};
	}

	private updateRow(view: RowView, row: RowState): void {
		const { labels, complete } = this;
		setText(view.name, row.name);
		setText(view.category, row.category);
		setText(view.detail, row.detail);
		view.dot.dataset.tone = row.categoryTone ?? 'none';
		if (!view.include) {
			return;
		}
		const { node, checkbox } = view.include;
		const label = row.change === 'added' ? labels.includeAddition : labels.includeRemoval;
		checkbox.setAttribute('aria-label', label.replaceAll('{name}', () => isBlank(row.name) ? labels.blankRowLabel : row.name));
		checkbox.checked = row.included;
		checkbox.disabled = !this.editable;
		// A removed row looks removed from the second stage on. An added one is folded away until the last.
		view.row.toggleAttribute('data-included', row.included && (view.fold !== null || parseStage(this.stage) !== 'plain'));
		if (view.fold) {
			view.fold.inert = !complete;
		} else {
			node.hidden = !complete;
		}
	}

	private updateFooter(): void {
		const { footer, summary, action, applyButton, appliedMessage, appliedText, applied } = this;
		if (!footer || !summary || !action || !applyButton || !appliedMessage || !appliedText) {
			return;
		}
		const removals = this.includedKeys('removed').length;
		const additions = this.includedKeys('added').length;
		const total = removals + additions;
		setText(summary, `${this.countLabel('removal', removals)} · ${this.countLabel('addition', additions)}`);
		setText(applyButton, this.countLabel('apply', total));
		setText(appliedText, this.countLabel('applied', total));
		applyButton.disabled = total === 0;
		summary.hidden = applied;
		action.hidden = applied;
		appliedMessage.hidden = !applied;
		footer.hidden = !this.complete;
	}

	private countLabel(label: 'removal' | 'addition' | 'apply' | 'applied', count: number): string {
		return this.labels[`${label}${count === 1 ? 'One' : 'Other'}`].replaceAll('{count}', String(count));
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-diff-table': BuiDiffTable;
	}
}
