// ThinkingState fixture: upstream's component with a dataset from the shared file.
// URL: /thinking-state/?theme=light|dark&dataset=steps|reasoning|search|coding|repeated&frame=default|constrained&icon=default|custom
//
// Upstream runs its own timeline from the moment it mounts: it opens after
// 800ms, shows two rows at 1400ms, shows every row and settles at 3200ms, and
// closes at 5800ms. The fixture gives it every row from the start, as a host of
// upstream's component must.
//
// The adapter maps upstream's props and callback to the custom element's shape:
// - the dataset's `variant` becomes upstream's capitalised name;
// - its `labels.active` and `labels.done` become the `active` and `done` props;
// - onSettled() becomes `settled` with null, logged as the catalog page logs
//   the element's events. Each entry is written when the callback runs, so its
//   count and order are upstream's. The log is plain DOM outside React, so
//   logging cannot re-render the component.
// Upstream has no prop for the query or for its "+7 more" line, and no callback
// for a pressed row, so nothing maps to `query`, `labels.more` or `row-toggled`.
//
// The host side of a scenario is window.thinkingStateFixture:
// - replay() renders a new instance, whose timeline starts from 0;
// - setRows(rows) renders the same instance with the new `rows`;
// - setLabels(labels) renders the same instance with the new `active` and `done`.
// Each renders before the call returns, so a test sees the result at once, as
// with the custom element.

import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import ThinkingState from '@/components/primitives/ThinkingState';
import {
	type IconName,
	type ThinkingRow,
	type ThinkingStateDataset,
	type ThinkingVariant,
	customIconPath,
	iconNames,
	thinkingStateDatasetNames,
	thinkingStateDatasets,
} from '../../../tests/components/thinking-state/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

interface LabelsInput {
	readonly active?: string;
	readonly done?: string;
}

declare global {
	interface Window {
		thinkingStateFixture?: {
			replay: () => void;
			setRows: (rows: readonly ThinkingRow[]) => void;
			setLabels: (labels: LabelsInput) => void;
		};
	}
}

/** Upstream's names for the four variants. */
const upstreamVariants: Record<ThinkingVariant, string> = {
	steps: 'Steps',
	reasoning: 'Reasoning',
	search: 'Search',
	coding: 'Coding',
};

/** Upstream's props are mutable types, so it gets copies. */
const copyRows = (rows: readonly ThinkingRow[]) => rows.map((row) => ({ ...row }));

function log(type: string, detail: unknown): void {
	const list = document.querySelector('[role="log"] ol');
	if (list) {
		const entry = document.createElement('li');
		entry.textContent = `${type} ${JSON.stringify(detail)}`;
		list.append(entry);
	}
}

interface FixtureState {
	/** A new key renders a new instance, whose timeline starts from 0. */
	run: number;
	rows: ThinkingRow[];
	labels: LabelsInput;
}

function Fixture({ dataset, icon }: { dataset: ThinkingStateDataset; icon: IconName }) {
	const [state, setState] = useState<FixtureState>(() => ({
		run: 0,
		rows: copyRows(dataset.rows),
		labels: { active: dataset.labels.active, done: dataset.labels.done },
	}));
	useEffect(() => {
		// flushSync renders before the call returns, so a test sees the new
		// props as soon as its call is done, as with the custom element.
		const update = (change: (current: FixtureState) => FixtureState) => flushSync(() => setState(change));
		window.thinkingStateFixture = {
			replay: () => update((current) => ({ ...current, run: current.run + 1 })),
			setRows: (rows) => update((current) => ({ ...current, rows: copyRows(rows) })),
			setLabels: ({ active, done }) => update((current) => ({ ...current, labels: { active, done } })),
		};
		return () => {
			delete window.thinkingStateFixture;
		};
	}, []);
	return (
		<ThinkingState
			key={state.run}
			variant={upstreamVariants[dataset.variant]}
			rows={state.rows}
			active={state.labels.active}
			done={state.labels.done}
			icon={icon === 'custom' ? (
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
					<path d={customIconPath} />
				</svg>
			) : undefined}
			onSettled={() => log('settled', null)}
		/>
	);
}

const search = window.location.search;
const name = parseChoice(search, 'dataset', thinkingStateDatasetNames);
const icon = parseChoice(search, 'icon', iconNames);
mountFixture('ThinkingState', name instanceof Error
	? name
	: icon instanceof Error
		? icon
		: <Fixture dataset={thinkingStateDatasets[name]} icon={icon} />);
