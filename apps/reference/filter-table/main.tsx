// FilterTable fixture: upstream's component with a dataset from the shared file.
// URL: /filter-table/?theme=light|dark&dataset=demo|distribution|unusual&frame=default|constrained
//
// The dataset's rows become the `rows` prop, and its labels the four texts of
// `labels.columns`, with upstream's own text for one left out. Upstream's chip
// and pill texts and its counts are fixed in its source. It has no callbacks,
// so the route has no "Events" log.
//
// The host side of a scenario is window.filterTableFixture: setRows(rows)
// renders the same instance with other rows before the call returns, as with
// the custom element.

import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import FilterTable from '@/components/primitives/FilterTable';
import {
	type FilterTableDataset,
	type FilterTableRow,
	filterTableDatasetNames,
	filterTableDatasets,
} from '../../../tests/components/filter-table/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

declare global {
	interface Window {
		filterTableFixture?: { setRows: (rows: readonly FilterTableRow[]) => void };
	}
}

function Fixture({ dataset }: { dataset: FilterTableDataset }) {
	const [rows, setRows] = useState(dataset.rows);
	useEffect(() => {
		window.filterTableFixture = { setRows: (next) => flushSync(() => setRows(next)) };
		return () => {
			delete window.filterTableFixture;
		};
	}, []);
	const { taskColumn = 'Task name', dateColumn = 'Date', statusColumn = 'Status', ownerColumn = 'Advisor' } = dataset.labels;
	return (
		<FilterTable
			rows={rows.map((row) => ({ ...row }))}
			labels={{ columns: { task: taskColumn, date: dateColumn, status: statusColumn, owner: ownerColumn } }}
		/>
	);
}

const name = parseChoice(window.location.search, 'dataset', filterTableDatasetNames);
mountFixture('FilterTable', name instanceof Error ? name : <Fixture dataset={filterTableDatasets[name]} />);
