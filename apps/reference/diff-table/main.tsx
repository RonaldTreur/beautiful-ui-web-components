// DiffTable fixture: upstream's component with a dataset from the shared file.
// URL: /diff-table/?theme=light|dark&dataset=demo|mixed|long&frame=default|constrained
//
// Upstream walks its stages by itself from the moment it mounts: the removals
// after 180ms and the complete diff 260ms later.
//
// The adapter maps the custom element's shape to upstream's one prop:
// - a row that is not added becomes one of upstream's `rows`, with `name`,
//   `category` and `detail` as `id`, `dept` and `email`, and `removed` for
//   `change: 'removed'`;
// - added rows are left out. Upstream's one added row is fixed in its source,
//   and so are its title, its column headers and the colors of the dots.
//
// Upstream has no callbacks, so there is no event log. The host side of a
// scenario is window.diffTableFixture:
// - replay() renders a new instance, whose stages start from 0;
// - setRows(rows) renders the same instance with other rows.
// Each renders before the call returns, as with the custom element.

import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import DiffTable, { type DiffRow } from '@/components/primitives/DiffTable';
import { type Row, diffTableDatasetNames, diffTableDatasets } from '../../../tests/components/diff-table/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

declare global {
	interface Window {
		diffTableFixture?: {
			replay: () => void;
			setRows: (rows: readonly Row[]) => void;
		};
	}
}

function toUpstream(rows: readonly Row[]): DiffRow[] {
	return rows
		.filter(({ change }) => change !== 'added')
		.map(({ key, change, name, category, detail }) => ({ key, id: name, dept: category, email: detail, removed: change === 'removed' }));
}

function Fixture({ rows: initialRows }: { rows: readonly Row[] }) {
	const [rows, setRows] = useState(initialRows);
	// A new key renders a new instance.
	const [run, setRun] = useState(0);
	useEffect(() => {
		window.diffTableFixture = {
			replay: () => flushSync(() => setRun((current) => current + 1)),
			setRows: (next) => flushSync(() => setRows(next)),
		};
		return () => {
			delete window.diffTableFixture;
		};
	}, []);
	return <DiffTable key={run} rows={toUpstream(rows)} />;
}

const name = parseChoice(window.location.search, 'dataset', diffTableDatasetNames);
mountFixture('DiffTable', name instanceof Error ? name : <Fixture rows={diffTableDatasets[name].rows} />);
