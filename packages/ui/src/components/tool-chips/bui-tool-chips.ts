// <bui-tool-chips>: an agent run as compact rows of tool calls that expand to
// show what each did, followed by chips for the changed files, each with a
// diff preview.
// Ported from Beautiful UI at d89776f, components/primitives/ToolChips.tsx.
// MIT, see THIRD_PARTY_NOTICES.md.
// Differences from upstream are recorded in docs/decisions/0014-tool-chips.md.

import { BaseComponentElement, bind, bindTemplateElement, customElement } from '../../base/base-component.js';
import { type PlacementOptions, placeOverlay } from '../../internal/placement.js';
import { isBlank, setText } from '../../internal/text.js';
import template from './bui-tool-chips.html?raw';
import style from './bui-tool-chips.css?inline';

/** One line of what a step did. `add` draws it as an added line. */
export interface ToolDetailLine {
	text: string;
	tone?: 'add';
}

/** One tool call, in upstream's shape. */
export interface ToolStep {
	/** `think`, `write`, `run` or `read`. Any other value shows no icon. */
	icon: string;
	label: string;
	/** Shown after the label, in a chip. */
	chip: string;
	/** Sets `chip` in the monospace face. */
	mono: boolean;
	/** Sets the detail lines in the monospace face. */
	detailMono: boolean;
	/** What the step did, shown while its row is open. */
	detail: readonly ToolDetailLine[];
}

/** One line of a diff preview: added, removed or context. */
export interface ToolDiffLine {
	text: string;
	tone: 'add' | 'del' | 'ctx';
}

/** One changed file. */
export interface ToolDiff {
	file: string;
	/** Lines added, shown as "+74". A whole number of 0 or more. */
	add: number;
	/** Lines removed, shown as "−41" when above 0. A whole number of 0 or more. */
	del: number;
	/** The preview. Left out, the preview shows the file's name and counts only. */
	lines?: readonly ToolDiffLine[];
}

/** Every visible string and accessible name the element owns. */
export interface ToolChipsLabels {
	/** The header's text. */
	header: string;
	/** The control after the chips, such as "+2 more". Left out, the control is not shown. */
	more: string;
	/** The name of each diff chip. `{file}` stands for the file's name and the counts the chip shows. */
	diffLabel: string;
	/** The name of a row whose text shows nothing. */
	blankRowLabel: string;
	/** What stands for the file's name in a chip's name when the file's name shows nothing. */
	blankFileLabel: string;
}

/** The defaults. `more` has none: left out, its control is not shown. */
export const defaultToolChipsLabels: Readonly<Omit<ToolChipsLabels, 'more'>> = Object.freeze({
	header: 'Tool calls',
	diffLabel: 'Show diff for {file}',
	blankRowLabel: 'Untitled entry',
	blankFileLabel: 'Untitled file',
});

/** Detail of `open-changed`: whether the rows and chips show now. */
export interface ToolChipsOpenChangedDetail {
	open: boolean;
}

/** Detail of `row-toggled`: the row's index and label, and whether it is open now. */
export interface ToolChipsRowToggledDetail {
	index: number;
	label: string;
	open: boolean;
}

/** The events the element dispatches. Each bubbles, crosses shadow roots and cannot be canceled. */
export interface ToolChipsEventMap {
	'open-changed': CustomEvent<ToolChipsOpenChangedDetail>;
	'row-toggled': CustomEvent<ToolChipsRowToggledDetail>;
	'more-requested': CustomEvent<null>;
}

/** Upstream's glyphs, as the paths of each. */
const glyphs: ReadonlyMap<string, readonly string[]> = new Map([
	['think', ['M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z']],
	['write', ['M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z']],
	['run', ['M4 17l6-5-6-5M12 19h8']],
	['read', ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6']],
]);

/** Each chip's entrance starts 80ms after that of the chip before it, as upstream's does. */
const chipStagger = 80;

/** Upstream's numbers: 6px from the chip, 12px from the viewport's edge. */
const previewPlacement: PlacementOptions = { gap: 6, margin: 12 };

/** What stands for the file's name and counts in the `diffLabel` label. */
const filePlaceholder = '{file}';

const signs: Record<ToolDiffLine['tone'], string> = { add: '+', del: '\u2212', ctx: ' ' };

const labelKeys = ['more', ...Object.keys(defaultToolChipsLabels)];

function isLabelKey(key: string): key is keyof ToolChipsLabels {
	return labelKeys.includes(key);
}

function isCount(value: unknown): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isTone(value: unknown): value is ToolDiffLine['tone'] {
	return value === 'add' || value === 'del' || value === 'ctx';
}

/** Throws a TypeError unless `steps` is an array of steps with no holes. Returns copies. */
function parseSteps(steps: unknown): ToolStep[] {
	if (!Array.isArray(steps)) {
		throw new TypeError('setSteps() expects an array of steps.');
	}
	const parsed: ToolStep[] = [];
	for (let index = 0; index < steps.length; index++) {
		const step: unknown = steps[index];
		if (typeof step !== 'object' || step === null) {
			throw new TypeError(`setSteps() expects step ${index} to be an object.`);
		}
		const { icon, label, chip, mono, detailMono, detail } = step as Record<string, unknown>;
		if (typeof icon !== 'string' || typeof label !== 'string' || typeof chip !== 'string') {
			throw new TypeError(`setSteps() expects the icon, label and chip of step ${index} to be strings.`);
		}
		if (typeof mono !== 'boolean' || typeof detailMono !== 'boolean') {
			throw new TypeError(`setSteps() expects the mono and detailMono of step ${index} to be booleans.`);
		}
		if (!Array.isArray(detail)) {
			throw new TypeError(`setSteps() expects the detail of step ${index} to be an array of lines.`);
		}
		const lines: ToolDetailLine[] = [];
		for (let at = 0; at < detail.length; at++) {
			const line: unknown = detail[at];
			if (typeof line !== 'object' || line === null) {
				throw new TypeError(`setSteps() expects detail line ${at} of step ${index} to be an object.`);
			}
			const { text, tone } = line as Record<string, unknown>;
			if (typeof text !== 'string' || (tone !== undefined && tone !== 'add')) {
				throw new TypeError(`setSteps() expects detail line ${at} of step ${index} to have a string text and, if any, the tone "add".`);
			}
			lines.push({ text, tone });
		}
		parsed.push({ icon, label, chip, mono, detailMono, detail: lines });
	}
	return parsed;
}

/** Throws a TypeError unless `diffs` is an array of diffs with no holes. Returns copies. */
function parseDiffs(diffs: unknown): ToolDiff[] {
	if (!Array.isArray(diffs)) {
		throw new TypeError('setDiffs() expects an array of diffs.');
	}
	const parsed: ToolDiff[] = [];
	for (let index = 0; index < diffs.length; index++) {
		const diff: unknown = diffs[index];
		if (typeof diff !== 'object' || diff === null) {
			throw new TypeError(`setDiffs() expects diff ${index} to be an object.`);
		}
		const { file, add, del, lines } = diff as Record<string, unknown>;
		if (typeof file !== 'string') {
			throw new TypeError(`setDiffs() expects diff ${index} to have a string file.`);
		}
		if (!isCount(add) || !isCount(del)) {
			throw new TypeError(`setDiffs() expects the add and del of diff ${index} to be whole numbers of 0 or more.`);
		}
		if (lines !== undefined && !Array.isArray(lines)) {
			throw new TypeError(`setDiffs() expects the lines of diff ${index} to be an array.`);
		}
		const preview: ToolDiffLine[] = [];
		for (let at = 0; at < (lines?.length ?? 0); at++) {
			const line: unknown = lines?.[at];
			if (typeof line !== 'object' || line === null) {
				throw new TypeError(`setDiffs() expects line ${at} of diff ${index} to be an object.`);
			}
			const { text, tone } = line as Record<string, unknown>;
			if (typeof text !== 'string' || !isTone(tone)) {
				throw new TypeError(`setDiffs() expects line ${at} of diff ${index} to have a string text and the tone "add", "del" or "ctx".`);
			}
			preview.push({ text, tone });
		}
		parsed.push({ file, add, del, lines: lines === undefined ? undefined : preview });
	}
	return parsed;
}

/** Throws a TypeError unless `labels` is an object of known label names with strings that show some text. */
function parseLabels(labels: unknown): Partial<ToolChipsLabels> {
	if (typeof labels !== 'object' || labels === null || Array.isArray(labels)) {
		throw new TypeError('setLabels() expects an object.');
	}
	const parsed: Partial<ToolChipsLabels> = {};
	for (const [key, value] of Object.entries(labels)) {
		if (!isLabelKey(key)) {
			throw new TypeError(`setLabels() does not know the label "${key}". Known labels: ${labelKeys.join(', ')}.`);
		}
		if (typeof value !== 'string') {
			throw new TypeError(`setLabels() expects a string for "${key}".`);
		}
		if (isBlank(value)) {
			// Each label names a control, so a blank one would leave it unnamed.
			throw new TypeError(`setLabels() expects "${key}" to have visible text.`);
		}
		parsed[key] = value;
	}
	return parsed;
}

/**
 * Writes a sign and a number as two text nodes, as React writes upstream's
 * `+{add}`. An engine may measure one text node a fraction of a pixel
 * narrower than two (decision 0013). Both nodes are made once.
 */
function setCount(element: HTMLElement, sign: string, count: number): void {
	if (element.childNodes.length !== 2) {
		element.replaceChildren(sign, '');
	}
	const [signNode, countNode] = element.childNodes;
	setText(signNode, sign);
	setText(countNode, String(count));
}

/**
 * Gives `parent` exactly `count` children, keeping those it has in their
 * place: it adds new ones at the end and removes only those past the end.
 */
function resizeChildren(parent: HTMLElement, count: number, create: () => HTMLElement): HTMLElement[] {
	while (parent.children.length > count) {
		parent.lastElementChild?.remove();
	}
	while (parent.children.length < count) {
		parent.append(create());
	}
	return [...parent.children] as HTMLElement[];
}

/** A copy of the one element a template of the element's own holds. */
function instantiate(source: HTMLTemplateElement | null): HTMLElement {
	const node = source?.content.firstElementChild?.cloneNode(true);
	if (!(node instanceof HTMLElement)) {
		throw new Error('<bui-tool-chips> is missing one of its templates.');
	}
	return node;
}

/** The part of a template's copy that matches `selector`. */
function part<Part extends Element>(node: HTMLElement, selector: string): Part {
	const found = node.querySelector<Part>(selector);
	if (!found) {
		throw new Error(`<bui-tool-chips> is missing "${selector}" in one of its templates.`);
	}
	return found;
}

/** One step's nodes. */
interface StepView {
	readonly node: HTMLElement;
	readonly toggle: HTMLButtonElement;
	readonly glyph: SVGElement;
	readonly label: HTMLElement;
	readonly chip: HTMLElement;
	readonly lines: HTMLElement;
	/** Whether the row shows its detail. */
	open: boolean;
}

/** One diff's nodes. `node` is the box the preview is placed against. */
interface DiffView {
	readonly node: HTMLElement;
	readonly chip: HTMLButtonElement;
	readonly file: HTMLElement;
	readonly added: HTMLElement;
	readonly removed: HTMLElement;
}

/**
 * An agent run as compact rows. The header opens and closes the run. Each row
 * is one tool call, and opens to show what the call did. Below the rows, one
 * chip for each changed file shows a preview of its diff while the pointer is
 * over it or it has focus.
 *
 * Host contract:
 * - `setSteps(steps)` supplies the tool calls, `{ icon, label, chip, mono,
 *   detailMono, detail }` each. `icon` is `think`, `write`, `run` or `read`;
 *   any other value shows no icon.
 * - `setDiffs(diffs)` supplies the changed files, `{ file, add, del, lines? }`
 *   each, where `lines` is the preview, `{ text, tone }` each with tone `add`,
 *   `del` or `ctx`. The chips show once it is called with at least one diff.
 * - `setLabels(labels)` overrides labels, starting from the defaults, so a
 *   label left out reverts. `header` is the header's text and `more` the
 *   control after the chips, which is not shown without it. `diffLabel` names
 *   each diff chip, with `{file}` for the file's name and the counts the chip
 *   shows.
 * - All three throw a TypeError for input of the wrong shape, and for a label
 *   that shows no text, and keep the state they had. They work before or after
 *   the element connects, once it is defined. The element keeps copies. None
 *   fires an event.
 * - `open-changed` fires with `{ open }` when the user presses the header.
 * - `row-toggled` fires with `{ index, label, open }` when the user presses a
 *   row.
 * - `more-requested` fires, with no detail, when the user presses the "more"
 *   control.
 * - Each event fires once per press, after the element shows the change. Each
 *   detail is a new object, so a listener cannot change the element's state
 *   through it.
 *
 * Identity: steps and diffs are addressed by their index, never by their
 * label or file name, which may repeat. A step or a diff keeps its nodes while
 * the list has an entry at its index: a longer list adds nodes at the end, and
 * only those animate in. An open row is remembered by index too, so it stays
 * open when steps are added. The lines of a step's detail and of the preview
 * are matched by index in the same way.
 *
 * The preview opens when the pointer enters a chip and when a chip takes
 * focus, and closes when the pointer leaves that chip, when it loses focus,
 * when its diff goes, when the run closes and when the element is detached.
 * The pointer cannot enter it, and no key closes it. It is a popover in the
 * top layer, placed once as it opens: 6px below its chip, or above it when it
 * does not fit below, and 12px inside the viewport's edges.
 *
 * Focus: the rows and chips of a closed run cannot be reached. When the run
 * closes, or an update removes the control that has focus, focus moves to the
 * header.
 *
 * Reduced motion: the chips appear without their stagger.
 *
 * `addEventListener()` knows the detail type of every event.
 */
@customElement('bui-tool-chips')
export class BuiToolChips extends BaseComponentElement {
	@bindTemplateElement('.run')
	private root: HTMLElement | null = null;

	@bindTemplateElement('.header')
	private header: HTMLButtonElement | null = null;

	@bindTemplateElement('.header-label')
	private headerLabel: HTMLElement | null = null;

	@bindTemplateElement('.body')
	private body: HTMLElement | null = null;

	@bindTemplateElement('.steps')
	private stepList: HTMLElement | null = null;

	@bindTemplateElement('.changes')
	private changes: HTMLElement | null = null;

	@bindTemplateElement('.more')
	private more: HTMLButtonElement | null = null;

	@bindTemplateElement('.preview')
	private preview: HTMLElement | null = null;

	@bindTemplateElement('.preview-file')
	private previewFile: HTMLElement | null = null;

	@bindTemplateElement('.preview-added')
	private previewAdded: HTMLElement | null = null;

	@bindTemplateElement('.preview-removed')
	private previewRemoved: HTMLElement | null = null;

	@bindTemplateElement('.preview-lines')
	private previewLines: HTMLElement | null = null;

	@bindTemplateElement('.step-template')
	private stepTemplate: HTMLTemplateElement | null = null;

	@bindTemplateElement('.diff-template')
	private diffTemplate: HTMLTemplateElement | null = null;

	@bindTemplateElement('.preview-line-template')
	private previewLineTemplate: HTMLTemplateElement | null = null;

	private steps: readonly ToolStep[] = [];

	private diffs: readonly ToolDiff[] = [];

	private labels: Readonly<Partial<ToolChipsLabels>> = {};

	/** Whether the rows and chips show. */
	private open = true;

	private stepViews: StepView[] = [];

	private diffViews: DiffView[] = [];

	/** The index of the diff whose preview shows. */
	private previewed: number | null = null;

	/** Whether the DOM shows the current state. False before the first render and while detached. */
	private live = false;

	constructor() {
		super(template, style);
	}

	addEventListener<K extends keyof ToolChipsEventMap>(type: K, listener: (this: BuiToolChips, event: ToolChipsEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BuiToolChips, event: HTMLElementEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
	addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void {
		super.addEventListener(type, listener, options);
	}

	removeEventListener<K extends keyof ToolChipsEventMap>(type: K, listener: (this: BuiToolChips, event: ToolChipsEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: BuiToolChips, event: HTMLElementEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void;
	removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void {
		super.removeEventListener(type, listener, options);
	}

	/** Supplies the steps. A step keeps its nodes, and its row stays open, while the list has a step at its index. The element keeps a copy. */
	setSteps(steps: readonly ToolStep[]): void {
		this.steps = parseSteps(steps);
		if (this.live) {
			this.reconcileSteps();
		}
	}

	/** Supplies the changed files. A diff keeps its nodes while the list has a diff at its index. The element keeps a copy. */
	setDiffs(diffs: readonly ToolDiff[]): void {
		this.diffs = parseDiffs(diffs);
		if (this.live) {
			this.reconcileDiffs();
		}
	}

	/** Overrides labels. Labels left out use their defaults. */
	setLabels(labels: Partial<ToolChipsLabels>): void {
		this.labels = parseLabels(labels);
		if (this.live) {
			this.updateLabels();
		}
	}

	/** Runs on connection. The element has no attributes of its own, so nothing renders it again. */
	protected render(): void {
		this.live = true;
		this.reconcileSteps();
		this.reconcileDiffs();
		this.updateLabels();
		this.updateOpen();
	}

	protected onConnected(): void {
		this.header?.addEventListener('click', this.onHeaderClick);
		this.stepList?.addEventListener('click', this.onStepClick);
		this.changes?.addEventListener('click', this.onChangesClick);
		this.changes?.addEventListener('mouseover', this.onChipEnter);
		this.changes?.addEventListener('focusin', this.onChipEnter);
		this.changes?.addEventListener('mouseout', this.onChipLeave);
		this.changes?.addEventListener('focusout', this.onChipLeave);
	}

	protected onDisconnected(): void {
		this.live = false;
		this.header?.removeEventListener('click', this.onHeaderClick);
		this.stepList?.removeEventListener('click', this.onStepClick);
		this.changes?.removeEventListener('click', this.onChangesClick);
		this.changes?.removeEventListener('mouseover', this.onChipEnter);
		this.changes?.removeEventListener('focusin', this.onChipEnter);
		this.changes?.removeEventListener('mouseout', this.onChipLeave);
		this.changes?.removeEventListener('focusout', this.onChipLeave);
		// Removal hides an open popover without an event. Clear the state it leaves.
		this.hidePreview();
	}

	// User actions

	@bind
	private onHeaderClick(): void {
		this.open = !this.open;
		this.updateOpen();
		this.emitEvent('open-changed', { open: this.open } satisfies ToolChipsOpenChangedDetail);
	}

	@bind
	private onStepClick(event: MouseEvent): void {
		const toggle = event.target instanceof Element ? event.target.closest('.step-toggle') : null;
		const index = this.stepViews.findIndex((view) => view.toggle === toggle);
		if (index < 0) {
			return;
		}
		const view = this.stepViews[index];
		view.open = !view.open;
		this.updateStepOpen(view);
		this.emitEvent('row-toggled', { index, label: this.steps[index].label, open: view.open } satisfies ToolChipsRowToggledDetail);
	}

	@bind
	private onChangesClick(event: MouseEvent): void {
		if (event.target instanceof Node && this.more?.contains(event.target)) {
			this.emitEvent('more-requested', null);
		}
	}

	/** The pointer entered a chip, or a chip took focus: its preview shows. */
	@bind
	private onChipEnter(event: MouseEvent | FocusEvent): void {
		const index = this.diffIndexAt(event);
		if (index !== null) {
			this.showPreview(index);
		}
	}

	/** The pointer left a chip, or a chip lost focus: its preview goes, if it is the one showing. */
	@bind
	private onChipLeave(event: MouseEvent | FocusEvent): void {
		if (this.diffIndexAt(event) === this.previewed) {
			this.hidePreview();
		}
	}

	/**
	 * The index of the chip an event enters or leaves. A pointer event that
	 * only moves between parts of one chip is neither, and gives null.
	 */
	private diffIndexAt({ type, target, relatedTarget }: MouseEvent | FocusEvent): number | null {
		const index = this.diffViews.findIndex((view) => target instanceof Node && view.node.contains(target));
		if (index < 0) {
			return null;
		}
		const within = type.startsWith('mouse') && relatedTarget instanceof Node && this.diffViews[index].node.contains(relatedTarget);
		return within ? null : index;
	}

	// Focus

	/**
	 * Moves focus to the header if the control that has it is about to go: one
	 * for which `losing` is true. It moves first, so focus never falls to the page.
	 */
	private keepFocus(losing: (focused: Element) => boolean): void {
		const focused = this.live ? this.contentRoot.activeElement : null;
		if (focused && focused !== this.header && losing(focused)) {
			this.header?.focus({ preventScroll: true });
		}
	}

	// DOM updates

	private updateOpen(): void {
		const { root, body, header, open } = this;
		root?.toggleAttribute('data-open', open);
		if (body) {
			if (!open) {
				this.keepFocus((focused) => body.contains(focused));
				this.hidePreview();
			}
			body.inert = !open;
		}
		header?.setAttribute('aria-expanded', String(open));
	}

	private label(key: Exclude<keyof ToolChipsLabels, 'more'>): string {
		return this.labels[key] ?? defaultToolChipsLabels[key];
	}

	private updateLabels(): void {
		const { more, headerLabel } = this;
		if (headerLabel) {
			setText(headerLabel, this.label('header'));
		}
		if (more) {
			const text = this.labels.more;
			if (text === undefined) {
				this.keepFocus((focused) => focused === more);
			}
			more.hidden = text === undefined;
			setText(more, text ?? '');
		}
		this.stepViews.forEach((view, index) => this.nameStep(view, this.steps[index]));
		this.diffViews.forEach((view, index) => this.nameDiff(view, this.diffs[index]));
	}

	/** A row is named by its texts. One whose texts show nothing takes the fallback label as its name. */
	private nameStep({ toggle }: StepView, step: ToolStep): void {
		if (isBlank(step.label + step.chip)) {
			toggle.setAttribute('aria-label', this.label('blankRowLabel'));
		} else {
			toggle.removeAttribute('aria-label');
		}
	}

	/**
	 * A chip is named by the `diffLabel` label, with the file's name, or the
	 * fallback for a name that shows nothing, and the counts the chip shows. A
	 * name without the counts would leave out text the control shows.
	 */
	private nameDiff({ chip }: DiffView, diff: ToolDiff): void {
		const file = isBlank(diff.file) ? this.label('blankFileLabel') : diff.file;
		const shown = `${file} +${diff.add}${diff.del > 0 ? ` \u2212${diff.del}` : ''}`;
		chip.setAttribute('aria-label', this.label('diffLabel').replaceAll(filePlaceholder, () => shown));
	}

	private updateStepOpen({ node, toggle, open }: StepView): void {
		node.toggleAttribute('data-open', open);
		toggle.setAttribute('aria-expanded', String(open));
	}

	// Steps. They are matched by index, and only nodes past the new end are
	// removed: the list is never cleared and filled again.

	private reconcileSteps(): void {
		const { stepList } = this;
		if (!stepList) {
			return;
		}
		this.keepFocus((focused) => this.stepViews.findIndex((view) => view.toggle === focused) >= this.steps.length);
		for (const view of this.stepViews.splice(this.steps.length)) {
			view.node.remove();
		}
		while (this.stepViews.length < this.steps.length) {
			const view = this.createStep();
			stepList.append(view.node);
			this.stepViews.push(view);
		}
		this.stepViews.forEach((view, index) => {
			const step = this.steps[index];
			const paths = glyphs.get(step.icon) ?? [];
			view.glyph.toggleAttribute('data-filled', step.icon === 'think');
			[...view.glyph.children].forEach((path, at) => {
				if (paths[at] === undefined) {
					path.removeAttribute('d');
				} else if (path.getAttribute('d') !== paths[at]) {
					path.setAttribute('d', paths[at]);
				}
			});
			setText(view.label, step.label);
			setText(view.chip, step.chip);
			view.chip.toggleAttribute('data-mono', step.mono);
			view.lines.toggleAttribute('data-mono', step.detailMono);
			resizeChildren(view.lines, step.detail.length, () => {
				const line = document.createElement('span');
				line.className = 'detail-line';
				return line;
			}).forEach((line, at) => {
				setText(line, step.detail[at].text);
				line.toggleAttribute('data-added', step.detail[at].tone === 'add');
			});
			this.nameStep(view, step);
		});
	}

	private createStep(): StepView {
		const node = instantiate(this.stepTemplate);
		return {
			node,
			toggle: part<HTMLButtonElement>(node, '.step-toggle'),
			glyph: part<SVGElement>(node, '.glyph'),
			label: part<HTMLElement>(node, '.step-label'),
			chip: part<HTMLElement>(node, '.step-chip'),
			lines: part<HTMLElement>(node, '.detail-lines'),
			open: false,
		};
	}

	// Diffs. Matched by index, as the steps are.

	private reconcileDiffs(): void {
		const { changes, more } = this;
		if (!changes || !more) {
			return;
		}
		const count = this.diffs.length;
		this.keepFocus((focused) => (count === 0 && focused === more) || this.diffViews.findIndex((view) => view.chip === focused) >= count);
		if (this.previewed !== null && this.previewed >= count) {
			this.hidePreview();
		}
		for (const view of this.diffViews.splice(count)) {
			view.node.remove();
		}
		while (this.diffViews.length < count) {
			const view = this.createDiff();
			view.chip.style.animationDelay = `${this.diffViews.length * chipStagger}ms`;
			changes.insertBefore(view.node, more);
			this.diffViews.push(view);
		}
		this.diffViews.forEach((view, index) => {
			const diff = this.diffs[index];
			setText(view.file, diff.file);
			setCount(view.added, '+', diff.add);
			setCount(view.removed, '\u2212', diff.del);
			view.removed.hidden = diff.del === 0;
			this.nameDiff(view, diff);
		});
		// Upstream's "more" control enters after the last chip.
		more.style.animationDelay = `${count * chipStagger}ms`;
		changes.hidden = count === 0;
		if (this.previewed !== null) {
			// The open preview shows what its diff holds now.
			this.showPreview(this.previewed);
		}
	}

	private createDiff(): DiffView {
		const node = instantiate(this.diffTemplate);
		return {
			node,
			chip: part<HTMLButtonElement>(node, '.diff-chip'),
			file: part<HTMLElement>(node, '.diff-file'),
			added: part<HTMLElement>(node, '.diff-added'),
			removed: part<HTMLElement>(node, '.diff-removed'),
		};
	}

	// Preview

	/** Shows the preview of the diff at `index`, or what that diff holds now if it already shows, and places it. */
	private showPreview(index: number): void {
		const { preview, previewFile, previewAdded, previewRemoved, previewLines } = this;
		const view = this.diffViews[index];
		if (!preview || !previewFile || !previewAdded || !previewRemoved || !previewLines || !view) {
			return;
		}
		if (this.previewed !== index) {
			this.diffViews[this.previewed ?? -1]?.chip.setAttribute('aria-expanded', 'false');
			this.previewed = index;
			view.chip.setAttribute('aria-expanded', 'true');
		}
		const { file, add, del, lines = [] } = this.diffs[index];
		setText(previewFile, file);
		setCount(previewAdded, '+', add);
		// Upstream writes the space inside the count, and it shows.
		setCount(previewRemoved, ' \u2212', del);
		previewRemoved.hidden = del === 0;
		resizeChildren(previewLines, lines.length, () => instantiate(this.previewLineTemplate)).forEach((line, at) => {
			const [sign, text] = line.children;
			line.dataset.tone = lines[at].tone;
			setText(sign, signs[lines[at].tone]);
			setText(text, lines[at].text);
		});
		if (!preview.matches(':popover-open')) {
			preview.showPopover();
		}
		// The used size, to the fraction of a pixel. The preview has no padding or
		// border, so that is its whole box, and the entrance's scale is not in it.
		const page = document.documentElement;
		const used = getComputedStyle(preview);
		const { top, left, side } = placeOverlay(
			view.node.getBoundingClientRect(),
			{ width: parseFloat(used.width), height: parseFloat(used.height) },
			{ width: page.clientWidth, height: page.clientHeight },
			previewPlacement,
		);
		preview.style.top = `${top}px`;
		preview.style.left = `${left}px`;
		preview.dataset.side = side;
	}

	/** Hides the preview and clears its state. Safe to call when it is hidden, and when the browser hid it on removal. */
	private hidePreview(): void {
		if (this.previewed === null) {
			return;
		}
		this.diffViews[this.previewed]?.chip.setAttribute('aria-expanded', 'false');
		this.previewed = null;
		if (this.preview?.matches(':popover-open')) {
			this.preview.hidePopover();
		}
	}
}

declare global {
	interface HTMLElementTagNameMap {
		'bui-tool-chips': BuiToolChips;
	}
}
