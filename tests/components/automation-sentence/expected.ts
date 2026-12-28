// Expected outcomes for the AutomationSentence dataset in dataset.ts, written
// out by hand and not derived from it. The sentence is written as the driver
// reads it: each tag as its label in brackets, and the caret is not shown.

/** SENTENCE-01 · Upstream's own sentence, typed on the keyboard. `ghost` is the faint text before Tab, and `rows` the list. */
export const upstreamSentence = [
	{ keys: 'When a r', ghost: 'eview lands in Google Reviews', rows: [], sentence: 'When [a review lands in Google Reviews] ' },
	{ keys: 'mentioning mel', ghost: 'ted', rows: [], sentence: 'When [a review lands in Google Reviews] mentioning [melted] ' },
	// The comma takes the place of the space after the tag.
	{ keys: ', sum', ghost: 'marize it', rows: [], sentence: 'When [a review lands in Google Reviews] mentioning [melted], [summarize it] ' },
	{ keys: 'and post to #sh', ghost: 'op-ops', rows: [], sentence: 'When [a review lands in Google Reviews] mentioning [melted], [summarize it] and post to [#shop-ops] ' },
	{
		keys: 'every',
		ghost: ' weekday at 9 am',
		rows: ['every weekday at 9 am', 'every day at 8 am', 'every Monday at 9 am', 'every Friday at 4 pm'],
		sentence: 'When [a review lands in Google Reviews] mentioning [melted], [summarize it] and post to [#shop-ops] [every weekday at 9 am] ',
	},
] as const;

/** SENTENCE-01 · The sentence at the end, as the driver reads it and as the port's events report it. */
export const finished = {
	shown: 'When [a review lands in Google Reviews] mentioning [melted], [summarize it] and post to [#shop-ops] [every weekday at 9 am].',
	text: 'When a review lands in Google Reviews mentioning melted, summarize it and post to #shop-ops every weekday at 9 am.',
	parts: [
		{ type: 'text', text: 'When ' },
		{ type: 'token', optionId: 'review', kind: 'trigger', label: 'a review lands in Google Reviews' },
		{ type: 'text', text: ' mentioning ' },
		{ type: 'token', optionId: 'melted', kind: 'filter', label: 'melted' },
		{ type: 'text', text: ', ' },
		{ type: 'token', optionId: 'summarize', kind: 'action', label: 'summarize it' },
		{ type: 'text', text: ' and post to ' },
		{ type: 'token', optionId: 'shop-ops', kind: 'channel', label: '#shop-ops' },
		{ type: 'text', text: ' ' },
		{ type: 'token', optionId: 'weekdays', kind: 'schedule', label: 'every weekday at 9 am' },
		{ type: 'text', text: '.' },
	],
} as const;

/** SENTENCE-02 · What is typed into an empty sentence, and the completion it gets. No `ghost` means none. */
export const completions = [
	{ name: 'the first of the phrases that match', keys: 'When a', ghost: ' review lands in Google Reviews', rows: ['a review lands in Google Reviews', 'a ticket comes in on Zendesk', 'an order ships on Stripe', 'a freezer runs warm'] },
	{ name: 'without regard to case', keys: 'when AN O', ghost: 'rder ships on Stripe', rows: [] },
	{ name: 'nothing before its rule applies', keys: 'If a r', rows: [] },
	{ name: 'nothing inside a word', keys: 'x#sh', rows: [] },
	{ name: 'nothing with fewer characters than the rule asks', keys: 'ev', rows: [] },
	{ name: 'a phrase of its own at the start', keys: 'righ', ghost: 't away', rows: [] },
	{ name: 'a single space at its end', keys: 'When ', rows: [] },
] as const;
