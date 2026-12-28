// Expected outcomes for the AgentAsk dataset in dataset.ts, written out by
// hand. Where the reference behaves differently from the approved expectation,
// the observed result sits beside it as `reference`, and
// docs/decisions/0032-agent-ask.md records why.

/** An event as the catalog page logs it. Upstream reports nothing. */
export interface LoggedEvent {
	type: string;
	detail: unknown;
}

/** What has focus, in terms a scenario can compare across sides. */
export type FocusPlace = 'page' | `button ${string}` | `card ${string}` | `text ${string}`;

export const figma = { title: 'Let Scoop Ops read your Figma files', action: 'Connect Figma', workingText: 'Connecting Figma…', doneText: 'Figma connected' };
export const stripe = { title: 'Let Scoop Ops check shop payouts', action: 'Connect Stripe' };
export const linear = { title: 'Let Scoop Ops file freezer repairs', action: 'Connect Linear' };
export const calendar = { title: 'Let Scoop Ops see the shift calendar', action: 'Share the calendar' };
export const suppliers = { title: 'Let Scoop Ops email suppliers', action: 'Allow emails' };

export const accepted = (id: string): LoggedEvent => ({ type: 'ask-accepted', detail: { id } });
export const dismissed = (id: string): LoggedEvent => ({ type: 'ask-dismissed', detail: { id } });
export const broughtForward = (id: string): LoggedEvent => ({ type: 'ask-brought-forward', detail: { id } });
export const foldedChanged = (folded: boolean): LoggedEvent => ({ type: 'folded-changed', detail: { folded } });
export const restoreRequested: LoggedEvent = { type: 'restore-requested', detail: null };

/** Upstream's timing, in milliseconds. */
export const timing = { exit: 120, open: 280, fold: 180, working: 1500, result: 1200 } as const;
