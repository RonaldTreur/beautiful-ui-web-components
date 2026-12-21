// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not, which proves the detail types are
// not `any`.

import 'beautiful-ui-web-components/components/approval-card';
import type { ApprovalQuestion, BuiApprovalCard } from 'beautiful-ui-web-components/components/approval-card';

const questions: ApprovalQuestion[] = [
	{ q: 'Ship when?', type: 'radio', options: ['Now', 'Monday'] },
	{ q: 'Who reviews?', type: 'check', options: ['Design', 'Legal'] },
];

const card = document.querySelector('bui-approval-card');
if (card) {
	card.setQuestions(questions);
	card.setLabels({ send: 'Approve', dismissLabel: 'Close the review' });

	card.addEventListener('answer-change', (event) => {
		const questionIndex: number = event.detail.questionIndex;
		const answer: number[] = event.detail.answer;
		// @ts-expect-error answer-change has no answers.
		console.log(questionIndex, answer, event.detail.answers);
	});
	card.addEventListener('submitted', (event) => {
		const answers: Record<number, number[]> = event.detail.answers;
		const typed: Record<number, string> = event.detail.customAnswers;
		// @ts-expect-error submitted has no answer.
		console.log(answers, typed, event.detail.answer);
	});
	const onDismissed = (event: CustomEvent<null>): void => {
		console.log(event.detail);
	};
	card.addEventListener('dismissed', onDismissed);
	card.removeEventListener('dismissed', onDismissed);

	// Native events keep their own types.
	card.addEventListener('keydown', (event) => console.log(event.key));
}

const created: BuiApprovalCard = document.createElement('bui-approval-card');
// @ts-expect-error a question's type is radio or check.
created.setQuestions([{ q: 'Which?', type: 'select', options: [] }]);
// @ts-expect-error labels are known names.
created.setLabels({ sned: 'Typo' });
