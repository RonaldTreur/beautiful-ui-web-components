// ApprovalCard fixture: upstream's component with a dataset from the shared file.
// URL: /approval-card/?theme=light|dark&dataset=three&frame=default|constrained&resettable=false|true
//
// The adapter maps upstream's callbacks to the custom element's event shape and
// logs them, as the catalog page logs the element's events:
// - onAnswerChange(questionIndex, answer) becomes `answer-change` with
//   { questionIndex, answer };
// - onSubmitted(answers) becomes `submitted` with { answers }. Upstream passes
//   no typed text, so the entry has no `customAnswers`.
// Each entry is written when the callback runs, so its count and order are
// upstream's. The log is plain DOM outside React, so logging cannot re-render
// the component.
//
// The host side of a scenario is window.approvalCardFixture.setQuestions(questions),
// which renders the same component instance with new questions, as a host
// re-rendering it would.
//
// `resettable` is upstream's prop. It defaults to false here, so the done row
// shows no "Start over" button, as the port's does (decision 0007). Upstream's
// own default is true; reference-only tests open the route with
// ?resettable=true to observe that button.

import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import ApprovalCard, { type ApprovalQuestion } from '@/components/primitives/ApprovalCard';
import {
	type ApprovalCardDataset,
	approvalCardDatasetNames,
	approvalCardDatasets,
} from '../../../tests/components/approval-card/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

declare global {
	interface Window {
		approvalCardFixture?: { setQuestions: (questions: readonly ApprovalQuestionInput[]) => void };
	}
}

type ApprovalQuestionInput = {
	readonly q: string;
	readonly type: 'radio' | 'check';
	readonly options: readonly string[];
};

/** Upstream's props are mutable types, so it gets copies. */
function copyQuestions(questions: readonly ApprovalQuestionInput[]): ApprovalQuestion[] {
	return questions.map(({ q, type, options }) => ({ q, type, options: [...options] }));
}

function log(type: string, detail: unknown): void {
	const list = document.querySelector('[role="log"] ol');
	if (list) {
		const entry = document.createElement('li');
		entry.textContent = `${type} ${JSON.stringify(detail)}`;
		list.append(entry);
	}
}

function Fixture({ dataset, resettable }: { dataset: ApprovalCardDataset; resettable: boolean }) {
	const [questions, setQuestions] = useState(() => copyQuestions(dataset.questions));
	useEffect(() => {
		// flushSync renders before the call returns, so a test sees the new
		// questions as soon as its call is done, as with the custom element.
		window.approvalCardFixture = { setQuestions: (next) => flushSync(() => setQuestions(copyQuestions(next))) };
		return () => {
			delete window.approvalCardFixture;
		};
	}, []);
	return (
		<ApprovalCard
			questions={questions}
			labels={{ ...dataset.labels }}
			resettable={resettable}
			onAnswerChange={(questionIndex, answer) => log('answer-change', { questionIndex, answer })}
			onSubmitted={(answers) => log('submitted', { answers })}
		/>
	);
}

const search = window.location.search;
const name = parseChoice(search, 'dataset', approvalCardDatasetNames);
const resettable = parseChoice(search, 'resettable', ['false', 'true'] as const);
mountFixture('ApprovalCard', name instanceof Error
	? name
	: resettable instanceof Error
		? resettable
		: <Fixture dataset={approvalCardDatasets[name]} resettable={resettable === 'true'} />);
