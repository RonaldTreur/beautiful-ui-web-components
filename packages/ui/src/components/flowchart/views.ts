// The nodes of a flowchart's cards, condition rows and menu rows.

import { isBlank, setText } from '../../internal/text.js';
import { type FlowchartFieldName, type ParsedCondition, fieldNames } from './flow.js';

/** A chip that opens a menu. */
export interface ChipView {
	readonly button: HTMLElement;
	readonly text: HTMLElement;
}

/** A row of a condition card. */
export interface ConditionView {
	readonly node: HTMLElement;
	readonly lead: HTMLElement;
	readonly sourceText: HTMLElement;
	readonly operator: HTMLElement;
	readonly chips: Readonly<Record<FlowchartFieldName, ChipView>>;
}

/** A step. It holds a step card and a condition card, one of which is hidden. */
export interface StepView {
	readonly node: HTMLElement;
	readonly kind: HTMLElement;
	/** The step card. */
	readonly button: HTMLElement;
	readonly title: HTMLElement;
	readonly caption: HTMLElement;
	/** The condition card. */
	readonly conditions: HTMLElement;
	readonly move: HTMLElement;
}

export interface OptionView {
	readonly node: HTMLElement;
	readonly name: HTMLElement;
	readonly tag: HTMLElement;
}

/** The node inside `root` that matches `selector`. */
export function part<Part extends Element = HTMLElement>(root: ParentNode, selector: string): Part {
	const found = root.querySelector<Part>(selector);
	if (!found) {
		throw new Error(`<bui-flowchart> is missing "${selector}" in its template.`);
	}
	return found;
}

/** A copy of the one element a template of the element's own holds. */
function instantiate(source: HTMLTemplateElement): HTMLElement {
	const node = document.importNode(source.content, true).firstElementChild;
	if (!(node instanceof HTMLElement)) {
		throw new Error('<bui-flowchart> has an empty template.');
	}
	return node;
}

export function createStep(source: HTMLTemplateElement, id: string): StepView {
	const node = instantiate(source);
	part<HTMLSlotElement>(node, 'slot').name = `icon-${id}`;
	return {
		node,
		kind: part(node, '.kind'),
		button: part(node, '.step-card'),
		title: part(node, '.title'),
		caption: part(node, '.caption'),
		conditions: part(node, '.conditions'),
		move: part(node, '.move'),
	};
}

export function createCondition(source: HTMLTemplateElement, id: string): ConditionView {
	const node = instantiate(source);
	part<HTMLSlotElement>(node, 'slot').name = `source-icon-${id}`;
	const chip = (field: FlowchartFieldName): ChipView => {
		const button = part(node, `[data-field='${field}']`);
		return { button, text: part(button, '.chip-text') };
	};
	return {
		node,
		lead: part(node, '.lead'),
		sourceText: part(node, '.source-text'),
		operator: part(node, '.operator'),
		chips: { property: chip('property'), value: chip('value') },
	};
}

/** Shows the row. `unnamed` names a chip whose value shows nothing. */
export function updateCondition(view: ConditionView, row: ParsedCondition, unnamed: string): void {
	setText(view.lead, row.lead);
	setText(view.sourceText, row.source);
	setText(view.operator, row.operator);
	view.node.toggleAttribute('data-value-below', row.valueBelow);
	for (const field of fieldNames) {
		const { button, text } = view.chips[field];
		const { value } = row[field];
		setText(text, value);
		if (isBlank(value)) {
			button.setAttribute('aria-label', unnamed);
		} else {
			button.removeAttribute('aria-label');
		}
	}
}

export function createOption(source: HTMLTemplateElement): OptionView {
	const node = instantiate(source);
	return { node, name: part(node, '.option-name'), tag: part(node, '.option-tag') };
}

/** Removes the node of every key in `views` that is not in `keys`. */
export function dropViews(views: Map<string, { readonly node: Element }>, keys: ReadonlySet<string>): void {
	for (const [key, { node }] of views) {
		if (!keys.has(key)) {
			node.remove();
			views.delete(key);
		}
	}
}
