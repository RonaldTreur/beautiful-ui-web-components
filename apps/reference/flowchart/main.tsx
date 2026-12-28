// Flowchart fixture: upstream's component with the steps of a dataset from the
// shared file.
// URL: /flowchart/?theme=light|dark&dataset=demo|rows&frame=default|constrained
//
// The adapter maps a step of the custom element to upstream's `steps` prop:
// - `width` becomes `w`;
// - `kind` and `hue` become `kind: { label, hue }`, and `hue` is passed too;
// - a step with `conditions` becomes one with `condition: true`. What the
//   condition card shows is fixed in upstream's source, and so is the edge.
//
// Upstream has no callbacks, so there is nothing to log.

import Flowchart, { type StepNode } from '@/components/primitives/Flowchart';
import { type Step, flowchartDatasetNames, flowchartDatasets } from '../../../tests/components/flowchart/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

function toStepNode({ id, row, x, width, kind, hue, title, caption, conditions }: Step): StepNode {
	return {
		id,
		row,
		x,
		w: width,
		kind: kind !== undefined && hue !== undefined ? { label: kind, hue } : undefined,
		hue,
		title,
		caption,
		condition: conditions !== undefined,
	};
}

const name = parseChoice(window.location.search, 'dataset', flowchartDatasetNames);
mountFixture('Flowchart', name instanceof Error ? name : <Flowchart steps={flowchartDatasets[name].steps.map(toStepNode)} />);
