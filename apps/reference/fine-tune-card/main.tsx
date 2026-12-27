// FineTuneCard fixture: upstream's component with a dataset from the shared file.
// URL: /fine-tune-card/?theme=light|dark&dataset=demo|mixed&frame=default|constrained
//
// The adapter maps upstream's props and callback to the custom element's shape:
// - the dataset's `heading` becomes `labels.title`;
// - the options become the `options` prop, which takes their texts alone;
// - onChange(state) becomes `fine-tune-changed` with { layout, values, option }.
//   `segment` is an index and becomes the layout's name. `type` is a text and
//   becomes the key of the option with that text. A text no option has, such as
//   the placeholder upstream reports before a choice, stays as it is.
// Each entry is written when the callback runs, so its count and order are
// upstream's. The log is plain DOM outside React, so logging cannot re-render
// the component.
//
// The host side of a scenario is window.fineTuneCardFixture: setFields(fields),
// setOptions(options) and setLabels(labels) render the same instance with the
// new props. Each renders before the call returns.

import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import FineTuneCard, { type FineTuneState } from '@/components/primitives/FineTuneCard';
import {
	type Field,
	type FineTuneCardDataset,
	type Option,
	fineTuneCardDatasetNames,
	fineTuneCardDatasets,
} from '../../../tests/components/fine-tune-card/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

interface LabelsInput {
	readonly placeholder?: string;
}

declare global {
	interface Window {
		fineTuneCardFixture?: {
			setFields: (fields: readonly Field[]) => void;
			setOptions: (options: readonly Option[]) => void;
			setLabels: (labels: LabelsInput) => void;
		};
	}
}

const layouts = ['row', 'col', 'grid'];

function log(type: string, detail: unknown): void {
	const entry = document.createElement('li');
	entry.textContent = `${type} ${JSON.stringify(detail)}`;
	document.querySelector('[role="log"] ol')?.append(entry);
}

function Fixture({ dataset }: { dataset: FineTuneCardDataset }) {
	const [{ fields, options, labels }, setState] = useState<{ fields: readonly Field[]; options: readonly Option[]; labels: LabelsInput }>(
		() => ({ fields: dataset.fields, options: dataset.options, labels: {} }),
	);
	useEffect(() => {
		window.fineTuneCardFixture = {
			setFields: (fields) => flushSync(() => setState((current) => ({ ...current, fields }))),
			setOptions: (options) => flushSync(() => setState((current) => ({ ...current, options }))),
			setLabels: (labels) => flushSync(() => setState((current) => ({ ...current, labels }))),
		};
		return () => {
			delete window.fineTuneCardFixture;
		};
	}, []);
	const onChange = ({ segment, values, type }: FineTuneState): void => log('fine-tune-changed', {
		layout: layouts[segment],
		values,
		option: options.find(({ label }) => label === type)?.key ?? type,
	});
	return (
		<FineTuneCard
			fields={fields.map((field) => ({ ...field }))}
			options={options.map(({ label }) => label)}
			labels={{ ...labels, title: dataset.heading }}
			onChange={onChange}
		/>
	);
}

const name = parseChoice(window.location.search, 'dataset', fineTuneCardDatasetNames);
mountFixture('FineTuneCard', name instanceof Error ? name : <Fixture dataset={fineTuneCardDatasets[name]} />);
