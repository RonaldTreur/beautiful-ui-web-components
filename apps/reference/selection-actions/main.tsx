// SelectionActions fixture: upstream's component with a dataset from the shared file.
// URL: /selection-actions/?theme=light|dark&dataset=demo|long&frame=default|constrained
//
// Upstream runs its own timeline from a press: 700ms of thinking, then the
// rewrite streams, then the result shows when the stream ends.
//
// The adapter maps the custom element's shape to upstream's props and callback:
// - `before`, `selected` and the dataset's `rewrite` become the `text` prop.
//   Upstream has no text after the highlighted part;
// - an action's `label` becomes upstream's `id`, which upstream shows, and its
//   `action` is the string upstream reports;
// - onAction(string) becomes `action-requested` with { id, prompt, retry }. A
//   string that an action has gives that action's id, any other is a prompt.
//   Upstream does not say that a request is a retry, so `retry` is false.
// Upstream does not report Keep and Discard, so nothing logs them. The log is
// plain DOM outside React, so logging cannot re-render the component.
//
// The host side of a scenario is window.selectionActionsFixture:
// setPassage(passage), setActions(actions) and setLabels(labels) render the
// same instance with the new props, before the call returns.

import { type ReactNode, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { ChatBubbleQuestion, EmojiSatisfied, Scissor, Spark, TextBox } from 'iconoir-react';
import SelectionActions, { type SelectionAction, type SelectionActionsLabels } from '@/components/primitives/SelectionActions';
import {
	type DemoAction,
	type DemoIcon,
	type SelectionActionsDataset,
	selectionActionsDatasetNames,
	selectionActionsDatasets,
} from '../../../tests/components/selection-actions/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

type Passage = Pick<SelectionActionsDataset, 'before' | 'selected'>;
type Actions = Pick<SelectionActionsDataset, 'primary' | 'more'>;
type Labels = Partial<SelectionActionsLabels>;

declare global {
	interface Window {
		selectionActionsFixture?: {
			setPassage: (passage: Passage) => void;
			setActions: (actions: Actions) => void;
			setLabels: (labels: Labels) => void;
		};
	}
}

// Upstream's own `iconProps`, which it does not export.
const iconProps = { 'width': 14, 'height': 14, 'strokeWidth': 1.8, 'aria-hidden': true } as const;

const icons: Record<DemoIcon, ReactNode> = {
	question: <ChatBubbleQuestion {...iconProps} />,
	spark: <Spark {...iconProps} />,
	scissor: <Scissor {...iconProps} />,
	smile: <EmojiSatisfied {...iconProps} />,
	text: <TextBox {...iconProps} />,
};

const toUpstream = ({ label, busyLabel, icon, action }: DemoAction): SelectionAction => ({ id: label, busyLabel, action, icon: icons[icon] });

function log(type: string, detail: unknown): void {
	const list = document.querySelector('[role="log"] ol');
	if (list) {
		const entry = document.createElement('li');
		entry.textContent = `${type} ${JSON.stringify(detail)}`;
		list.append(entry);
	}
}

function Fixture({ dataset }: { dataset: SelectionActionsDataset }) {
	const [state, setState] = useState<SelectionActionsDataset & { labels: Labels }>(() => ({ ...dataset, labels: {} }));
	useEffect(() => {
		const update = (change: Partial<SelectionActionsDataset & { labels: Labels }>) => flushSync(() => setState((current) => ({ ...current, ...change })));
		window.selectionActionsFixture = {
			setPassage: ({ before, selected }) => update({ before, selected }),
			setActions: ({ primary, more }) => update({ primary, more }),
			setLabels: (labels) => update({ labels }),
		};
		return () => {
			delete window.selectionActionsFixture;
		};
	}, []);
	const { before, selected, rewrite, primary, more, labels } = state;
	return (
		<SelectionActions
			text={{ lead: before, original: selected, rewrite }}
			actions={{ primary: primary.map(toUpstream), more: more.map(toUpstream) }}
			labels={labels}
			onAction={(text) => {
				const id = [...primary, ...more].find(({ action }) => action === text)?.id ?? null;
				log('action-requested', { id, prompt: id === null ? text : null, retry: false });
			}}
		/>
	);
}

const name = parseChoice(window.location.search, 'dataset', selectionActionsDatasetNames);
mountFixture('SelectionActions', name instanceof Error ? name : <Fixture dataset={selectionActionsDatasets[name]} />);
