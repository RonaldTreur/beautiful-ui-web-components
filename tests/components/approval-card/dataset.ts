// The ApprovalCard datasets. The React reference route and the catalog page both
// import this file, so each side renders exactly the same input.
//
// The three questions and the labels are the demo values upstream's ApprovalCard
// ships as its defaults (components/primitives/ApprovalCard.tsx at d89776f). The
// replacement questions are made up for the scenarios. All are synthetic.
// Questions keep upstream's shape: `q` is the question, `type` is `radio` or
// `check`, and `options` are the option labels, addressed by index.

export interface ApprovalQuestion {
	readonly q: string;
	readonly type: 'radio' | 'check';
	readonly options: readonly string[];
}

/** The labels upstream's `labels` prop takes. */
export interface ApprovalLabels {
	readonly skip: string;
	readonly continue: string;
	readonly send: string;
	readonly customPlaceholder: string;
	readonly sentMessage: string;
}

export interface ApprovalCardDataset {
	readonly questions: readonly ApprovalQuestion[];
	readonly labels: ApprovalLabels;
}

const labels: ApprovalLabels = {
	skip: 'Skip',
	continue: 'Continue',
	send: 'Send',
	customPlaceholder: 'Something else…',
	sentMessage: 'Answers sent',
};

/** Upstream's demo: a radio question, a checkbox question and a radio question. */
export const threeQuestions: ApprovalCardDataset = {
	questions: [
		{
			q: 'How many flavors should we launch?',
			type: 'radio',
			options: ['Three (core line)', 'Five (full case)', 'Just one hero'],
		},
		{
			q: 'Which mix-ins should we stock?',
			type: 'check',
			options: ['Chocolate chips', 'Waffle bits', 'Sprinkles'],
		},
		{
			q: 'Which market do we enter first?',
			type: 'radio',
			options: ['Food trucks', 'Grocery freezers', 'Scoop shops'],
		},
	],
	labels,
};

/** The datasets a fixture URL can name with ?dataset=. The first is the default. */
export const approvalCardDatasets = {
	three: threeQuestions,
} as const satisfies Record<string, ApprovalCardDataset>;

export type ApprovalCardDatasetName = keyof typeof approvalCardDatasets;

export const approvalCardDatasetNames: readonly ApprovalCardDatasetName[] = ['three'];

/** Questions a host supplies in place of the dataset's while the user is busy. */
export const replacementQuestions = {
	/** APPROVE-05: two questions, so an old index can point past the end. The first is a checkbox question, so nothing advances on its own. */
	twoQuestions: [
		{
			q: 'Which toppings come free?',
			type: 'check',
			options: ['Hot fudge', 'Whipped cream', 'Cherries', 'Crushed nuts'],
		},
		{
			q: 'Which size should the first run be?',
			type: 'radio',
			options: ['Pints', 'Quarts'],
		},
	],
} as const satisfies Record<string, readonly ApprovalQuestion[]>;

/** Port only: questions for cases the reference has no counterpart for. */
export const unusualQuestions = {
	/** A question with a long text that wraps, and a question with no options, only the typed answer. */
	wrapping: [
		{
			q: 'Which of these seasonal flavors should go to the tasting panel before the summer menu is printed?',
			type: 'radio',
			options: ['Lemon sorbet', 'Peach melba'],
		},
		{
			q: 'Anything else for the panel?',
			type: 'check',
			options: [],
		},
	],
	/** The same option text twice: each is its own option, addressed by its index. */
	repeated: [
		{
			q: 'Which cones should we order?',
			type: 'check',
			options: ['Waffle cone', 'Sugar cone', 'Waffle cone'],
		},
	],
} as const satisfies Record<string, readonly ApprovalQuestion[]>;
