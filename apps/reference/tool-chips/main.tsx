// ToolChips fixture: upstream's component with a dataset from the shared file.
// URL: /tool-chips/?theme=light|dark&dataset=run|repeated&frame=default|constrained
//
// Upstream runs its own timeline from the moment it mounts: it shows one more
// row every 700ms, and the diff chips 700ms after the last row. The fixture
// gives it every step and diff from the start, as a host of upstream's
// component must.
//
// The adapter maps upstream's props and callbacks to the custom element's shape:
// - the dataset's `steps` become the `steps` prop;
// - each diff's `file`, `add` and `del` go to the `diffs` prop, and its `lines`
//   to the `diffLines` map under the file's name, where upstream looks them up.
//   Two diffs with one name therefore share the lines of the last;
// - `labels.header` and `labels.more` become the `labels` prop;
// - onOpenChange(open) becomes `open-changed` with { open };
// - onToggleRow(label, open) becomes `row-toggled` with { label, open }.
//   Upstream does not say which row, so there is no `index`.
// Each entry is written when the callback runs, so its count and order are
// upstream's. The log is plain DOM outside React, so logging cannot re-render
// the component. Upstream's "more" control has no callback, so nothing maps to
// `more-requested`.
//
// The host side of a scenario is window.toolChipsFixture:
// - replay() renders a new instance, whose timeline starts from 0;
// - setSteps(steps), setDiffs(diffs) and setLabels(labels) render the same
//   instance with the new props.
// Each renders before the call returns, so a test sees the result at once, as
// with the custom element.

import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import ToolChips, { type ToolDiffLine } from '@/components/primitives/ToolChips';
import {
	type ToolChipsDataset,
	type ToolDiff,
	type ToolStep,
	toolChipsDatasetNames,
	toolChipsDatasets,
} from '../../../tests/components/tool-chips/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

interface LabelsInput {
	readonly header?: string;
	readonly more?: string;
}

declare global {
	interface Window {
		toolChipsFixture?: {
			replay: () => void;
			setSteps: (steps: readonly ToolStep[]) => void;
			setDiffs: (diffs: readonly ToolDiff[]) => void;
			setLabels: (labels: LabelsInput) => void;
		};
	}
}

/** Upstream's props are mutable types, so it gets copies. */
const copySteps = (steps: readonly ToolStep[]) => steps.map((step) => ({ ...step, detail: step.detail.map((line) => ({ ...line })) }));

/** The preview lines as upstream takes them: a map keyed by file name. */
function linesByFile(diffs: readonly ToolDiff[]): Record<string, ToolDiffLine[]> {
	const map: Record<string, ToolDiffLine[]> = {};
	for (const { file, lines } of diffs) {
		if (lines) {
			map[file] = lines.map((line) => ({ ...line }));
		}
	}
	return map;
}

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
	steps: readonly ToolStep[];
	diffs: readonly ToolDiff[];
	labels: LabelsInput;
}

function Fixture({ dataset }: { dataset: ToolChipsDataset }) {
	const [state, setState] = useState<FixtureState>(() => ({
		run: 0,
		steps: dataset.steps,
		diffs: dataset.diffs,
		labels: dataset.labels,
	}));
	useEffect(() => {
		// flushSync renders before the call returns, so a test sees the new
		// props as soon as its call is done, as with the custom element.
		const update = (change: (current: FixtureState) => FixtureState) => flushSync(() => setState(change));
		window.toolChipsFixture = {
			replay: () => update((current) => ({ ...current, run: current.run + 1 })),
			setSteps: (steps) => update((current) => ({ ...current, steps })),
			setDiffs: (diffs) => update((current) => ({ ...current, diffs })),
			// A label left out is not passed, so upstream falls back to its own default.
			setLabels: ({ header, more }) => update((current) => ({
				...current,
				labels: { ...(header === undefined ? {} : { header }), ...(more === undefined ? {} : { more }) },
			})),
		};
		return () => {
			delete window.toolChipsFixture;
		};
	}, []);
	return (
		<ToolChips
			key={state.run}
			steps={copySteps(state.steps)}
			diffs={state.diffs.map(({ file, add, del }) => ({ file, add, del }))}
			diffLines={linesByFile(state.diffs)}
			labels={state.labels}
			onOpenChange={(open) => log('open-changed', { open })}
			onToggleRow={(label, open) => log('row-toggled', { label, open })}
		/>
	);
}

const name = parseChoice(window.location.search, 'dataset', toolChipsDatasetNames);
mountFixture('ToolChips', name instanceof Error ? name : <Fixture dataset={toolChipsDatasets[name]} />);
