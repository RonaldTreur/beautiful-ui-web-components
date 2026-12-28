// Outcomes the TaskRowsPlan tests expect, for the plan both fixtures show.

import { taskRowsPlanDatasets } from './dataset.ts';

/** Upstream's timing, in milliseconds: how long a row glides to its place, and how often the clock is read. */
export const timing = { glide: 180, tick: 250 } as const;

/** Upstream's motion of a row that grows, shrinks or glides. */
export const move = 'cubic-bezier(0.2, 0, 0, 1)';
/** Of everything else in the card. */
export const strong = 'cubic-bezier(0.23, 1, 0.32, 1)';

export type FocusPlace = 'page' | `${'button' | 'field'} ${string}`;

export interface LoggedEvent {
	type: string;
	detail: unknown;
}

/** A step in the detail of an event. */
export interface DetailStep {
	id: string;
	title: string;
	doing: string;
	result: string;
	ask?: string;
}

/** Upstream's steps, as a detail has them. */
export const [sales, weekends, draft, send, post]: DetailStep[] = taskRowsPlanDatasets.demo
	.map(({ id, title, doing = title, result = '', ask }) => ask === undefined ? { id, title, doing, result } : { id, title, doing, result, ask });

export const titles = [sales, weekends, draft, send, post].map(({ title }) => title);

/** A step the person added, once it has a title. */
export const added = (id: string, title = ''): DetailStep => ({ id, title, doing: title, result: 'Done' });

/** A step under another title. */
export function reworded(step: DetailStep, title: string): DetailStep {
	const { ask, ...rest } = step;
	return ask === undefined ? { ...rest, title, doing: title } : { ...rest, title, doing: title, ask: `${title.trim()}?` };
}

export const edited = (...steps: DetailStep[]): LoggedEvent => ({ type: 'plan-edited', detail: { steps } });
export const runRequested = (...steps: DetailStep[]): LoggedEvent => ({ type: 'plan-run-requested', detail: { steps } });
export const approved = (id: string): LoggedEvent => ({ type: 'step-approved', detail: { id } });
export const skipped = (id: string): LoggedEvent => ({ type: 'step-skipped', detail: { id } });
export const stopRequested: LoggedEvent = { type: 'plan-stop-requested', detail: null };
export const resetRequested: LoggedEvent = { type: 'plan-reset-requested', detail: null };

/** What a step says in each state. */
export const said = {
	todo: ({ title }: DetailStep): string => `To do | ${title}`,
	working: ({ doing }: DetailStep): string => `Working | ${doing}`,
	done: ({ title, result }: DetailStep): string => `Done | ${title} | ${result}`,
	waiting: ({ title, ask }: DetailStep): string => `Waiting for you | ${title} | ${ask} | Approve | Skip`,
	stopped: ({ title }: DetailStep): string => `Stopped | ${title}`,
	skipped: ({ title }: DetailStep): string => `Skipped | ${title} | Skipped`,
};
