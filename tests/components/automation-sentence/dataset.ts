// The AutomationSentence dataset. `options` and `rules` hold the phrases and
// the rules that upstream's AutomationSentence has as constants
// (components/primitives/AutomationSentence.tsx at d89776f, OPTIONS and RULES),
// without the product logos. Upstream takes no data, so only the catalog page
// imports this file, and the reference shows the same phrases from its source.
// All of it is synthetic.

export type Kind = 'trigger' | 'filter' | 'action' | 'channel' | 'schedule';

export interface Option {
	readonly id: string;
	readonly kind: Kind;
	readonly label: string;
	readonly hint?: string;
}

export interface Rule {
	readonly kind: Kind;
	readonly after: RegExp;
	readonly min?: number;
}

export type Part = { readonly type: 'text'; readonly text: string } | { readonly type: 'token'; readonly optionId: string };

export const options: readonly Option[] = [
	{ id: 'review', kind: 'trigger', label: 'a review lands in Google Reviews', hint: 'Trigger' },
	{ id: 'ticket', kind: 'trigger', label: 'a ticket comes in on Zendesk', hint: 'Trigger' },
	{ id: 'order', kind: 'trigger', label: 'an order ships on Stripe', hint: 'Trigger' },
	{ id: 'freezer', kind: 'trigger', label: 'a freezer runs warm', hint: 'Trigger' },
	{ id: 'melted', kind: 'filter', label: 'melted', hint: 'Filter' },
	{ id: 'pistachio', kind: 'filter', label: 'pistachio', hint: 'Filter' },
	{ id: 'late', kind: 'filter', label: 'late delivery', hint: 'Filter' },
	{ id: 'sweet', kind: 'filter', label: 'too sweet', hint: 'Filter' },
	{ id: 'summarize', kind: 'action', label: 'summarize it', hint: 'Action' },
	{ id: 'reply', kind: 'action', label: 'draft a reply', hint: 'Action' },
	{ id: 'issue', kind: 'action', label: 'open a Linear issue', hint: 'Action' },
	{ id: 'notion', kind: 'action', label: 'log it in Notion', hint: 'Action' },
	{ id: 'shop-ops', kind: 'channel', label: '#shop-ops', hint: 'Slack · 42 people' },
	{ id: 'support', kind: 'channel', label: '#support-team', hint: 'Slack · 18 people' },
	{ id: 'flavor-lab', kind: 'channel', label: '#flavor-lab', hint: 'Slack · 6 people' },
	{ id: 'freezer-alerts', kind: 'channel', label: '#freezer-alerts', hint: 'Slack · 11 people' },
	{ id: 'weekdays', kind: 'schedule', label: 'every weekday at 9 am', hint: 'Monday to Friday' },
	{ id: 'daily', kind: 'schedule', label: 'every day at 8 am', hint: 'Daily' },
	{ id: 'monday', kind: 'schedule', label: 'every Monday at 9 am', hint: 'Weekly' },
	{ id: 'friday', kind: 'schedule', label: 'every Friday at 4 pm', hint: 'Weekly' },
	{ id: 'now', kind: 'schedule', label: 'right away', hint: 'As each one lands' },
];

export const rules: readonly Rule[] = [
	{ kind: 'trigger', after: /\bwhen\s+$/i },
	{ kind: 'filter', after: /\bmentioning\s+$/i },
	{ kind: 'action', after: /,\s+$/ },
	{ kind: 'channel', after: /(^|\s)$/ },
	{ kind: 'schedule', after: /(^|\s)$/, min: 3 },
];

/** A sentence that can be turned on, for examples and for tests of the port. */
export const ready: readonly Part[] = [
	{ type: 'text', text: 'When ' },
	{ type: 'token', optionId: 'freezer' },
	{ type: 'text', text: ', ' },
	{ type: 'token', optionId: 'issue' },
	{ type: 'text', text: ' ' },
	{ type: 'token', optionId: 'now' },
	{ type: 'text', text: '.' },
];
