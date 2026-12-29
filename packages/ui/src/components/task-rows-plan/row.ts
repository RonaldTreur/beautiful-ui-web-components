// The row of one step in <bui-task-rows-plan>: its nodes, and what they say.
// It has both faces of a step, and the stylesheet shows the one in use: the
// mark, the title and the result, or the handle, the field and the button that
// removes it.

import { isBlank, setText } from '../../internal/text.js';
import { type TaskRowsPlanLabels, fillLabel } from './labels.js';
import type { ParsedStep, PlanStepState } from './steps.js';

/** The nodes of one step. */
export interface RowView {
	readonly node: HTMLElement;
	readonly handle: HTMLButtonElement;
	/** The hidden text of each mark. */
	readonly marks: Readonly<Record<PlanStepState, HTMLElement>>;
	readonly field: HTMLInputElement;
	readonly title: HTMLElement;
	readonly doing: HTMLElement;
	readonly shimmer: HTMLElement;
	readonly remove: HTMLButtonElement;
	readonly result: HTMLElement;
	readonly skipped: HTMLElement;
	readonly ask: HTMLElement;
	readonly question: HTMLElement;
	readonly approve: HTMLButtonElement;
	readonly skip: HTMLButtonElement;
	/** The motion of a step the person added. */
	growing?: Animation;
}

/** The part of the element's own markup that matches `selector`. */
export function templatePart<Part extends HTMLElement = HTMLElement>(node: ParentNode, selector: string): Part {
	const found = node.querySelector<Part>(selector);
	if (!found) {
		throw new Error(`<bui-task-rows-plan> is missing "${selector}" in its template.`);
	}
	return found;
}

/** Writes an attribute only when it differs. */
export function setAttribute(element: Element, name: string, value: string): void {
	if (element.getAttribute(name) !== value) {
		element.setAttribute(name, value);
	}
}

export function createRow(template: HTMLTemplateElement): RowView {
	const content = document.importNode(template.content, true);
	const mark = (state: PlanStepState): HTMLElement => templatePart(content, `.mark-${state} .mark-text`);
	return {
		node: templatePart(content, '.row'),
		handle: templatePart<HTMLButtonElement>(content, '.handle'),
		marks: { todo: mark('todo'), running: mark('running'), done: mark('done'), waiting: mark('waiting'), stopped: mark('stopped'), skipped: mark('skipped') },
		field: templatePart<HTMLInputElement>(content, '.field'),
		title: templatePart(content, '.title-text'),
		doing: templatePart(content, '.doing'),
		shimmer: templatePart(content, '.shimmer'),
		remove: templatePart<HTMLButtonElement>(content, '.remove'),
		result: templatePart(content, '.result'),
		skipped: templatePart(content, '.skipped'),
		ask: templatePart(content, '.ask'),
		question: templatePart(content, '.question'),
		approve: templatePart<HTMLButtonElement>(content, '.approve'),
		skip: templatePart<HTMLButtonElement>(content, '.skip'),
	};
}

/** Shows `step`, whose place in the list is `number`, from 1. */
export function writeRow(view: RowView, step: ParsedStep, number: number, labels: Readonly<TaskRowsPlanLabels>): void {
	const title = isBlank(step.title) ? labels.blankStep : step.title;
	const running = step.state === 'running';
	setAttribute(view.node, 'data-state', step.state);

	setText(view.title, title);
	setText(view.shimmer, isBlank(step.doing) ? title : step.doing);
	setAttribute(view.title, 'aria-hidden', String(running));
	setAttribute(view.doing, 'aria-hidden', String(!running));
	setText(view.marks.todo, labels.todo);
	setText(view.marks.running, labels.working);
	setText(view.marks.done, labels.done);
	setText(view.marks.waiting, labels.waiting);
	setText(view.marks.stopped, labels.stopped);
	setText(view.marks.skipped, labels.skipped);
	setText(view.result, step.result);
	setText(view.skipped, labels.skipped);

	if (view.field.value !== step.title) {
		view.field.value = step.title;
	}
	setAttribute(view.field, 'placeholder', labels.placeholder);
	setAttribute(view.field, 'aria-label', fillLabel(labels.field, { number }));
	setAttribute(view.handle, 'aria-label', fillLabel(labels.move, { number, title }));
	setAttribute(view.remove, 'aria-label', fillLabel(labels.remove, { number, title }));

	view.ask.hidden = step.ask === undefined;
	setText(view.question, step.ask ?? '');
	setText(view.approve, labels.approve);
	setText(view.skip, labels.skip);
}
