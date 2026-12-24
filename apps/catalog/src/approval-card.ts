// The ApprovalCard catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark, ?dataset=three and
// ?frame=default|constrained.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/approval-card';
import type { BuiApprovalCard } from 'beautiful-ui-web-components/components/approval-card';
import {
	type ApprovalCardDataset,
	approvalCardDatasetNames,
	approvalCardDatasets,
	replacementQuestions,
	threeQuestions,
	unusualQuestions,
} from '../../../tests/components/approval-card/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

function examples(name: string): BuiApprovalCard[] {
	return [...document.querySelectorAll<BuiApprovalCard>(`bui-approval-card[data-example="${name}"]`)];
}

function setUpFixture(fixture: BuiApprovalCard, { questions, labels }: ApprovalCardDataset): void {
	fixture.setLabels(labels);
	fixture.setQuestions(questions);

	const log = document.querySelector('[role="log"] ol');
	const record = (event: Event): void => {
		if (log && event instanceof CustomEvent) {
			const entry = document.createElement('li');
			entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
			log.append(entry);
		}
	};
	fixture.addEventListener('answer-change', record);
	fixture.addEventListener('submitted', record);
	fixture.addEventListener('dismissed', record);
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());

	const status = document.querySelector('[data-host-status]');
	const say = (message: string): void => {
		if (status) {
			status.textContent = message;
		}
	};
	fixture.addEventListener('submitted', () => say('The card sent its answers. Start over to answer again.'));
	fixture.addEventListener('dismissed', () => say('The card was dismissed. Start over to show it again.'));

	document.querySelector('[data-action="start-over"]')?.addEventListener('click', () => {
		fixture.setQuestions(questions);
		say('Started over with the dataset\'s questions.');
	});

	// Replaces the questions from inside the next answer-change listener, while
	// the radio answer that caused it is still waiting to move on.
	let armed = false;
	fixture.addEventListener('answer-change', () => {
		if (armed) {
			armed = false;
			fixture.setQuestions(replacementQuestions.twoQuestions);
			say('Replaced the questions while the answer was waiting to move on.');
		}
	});
	document.querySelector('[data-action="replace-on-answer"]')?.addEventListener('click', () => {
		armed = true;
		say('The questions will be replaced at the next answer. Choose an option in the card now.');
	});
}

async function main(): Promise<void> {
	const search = window.location.search;
	const theme = parseChoice(search, 'theme', themes);
	const frame = parseChoice(search, 'frame', frames);
	const dataset = parseChoice(search, 'dataset', approvalCardDatasetNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error) {
		const [problem] = [theme, frame, dataset].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'approval-card',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: approvalCardDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-approval-card');
	const [fixture] = examples('fixture');
	setUpFixture(fixture, approvalCardDatasets[dataset]);

	for (const element of examples('labels')) {
		element.setLabels({
			skip: 'Later',
			continue: 'Next',
			send: 'Approve',
			customPlaceholder: 'Or write your own…',
			sentMessage: 'Plan approved',
			dismissLabel: 'Close the review',
			previousLabel: 'Back one question',
			nextLabel: 'Forward one question',
			customLabel: 'Your own answer',
			stepSeparator: ' of ',
		});
		element.setQuestions(threeQuestions.questions);
	}
	for (const element of examples('wrapping')) {
		element.setQuestions(unusualQuestions.wrapping);
	}
	for (const element of examples('theme')) {
		element.setQuestions(threeQuestions.questions.slice(0, 1));
	}
	document.body.dataset.ready = '';
}

void main();
