// TaskRows fixture: upstream's component with a dataset from the shared file.
// URL: /task-rows/?theme=light|dark&dataset=demo|long|empty&variant=capsules|list&frame=default|constrained
//
// Upstream runs a timeline of its own from the moment it mounts. It opens the
// row whose key is `index` at 1500ms and closes it at 3900ms, and takes every
// `sequence` row from pending to failed at 3900ms and to completed at 5300ms.
//
// The adapter maps the custom element's shape to upstream's props:
// - `variant` becomes upstream's `Capsules` or `List`;
// - a `pending` row becomes one of upstream's `sequence` rows, whose later
//   statuses cannot be set from outside. `running` and `done` stay;
// - `open` and `retrying` are left out, as upstream decides both;
// - onToggleRow(key, open) becomes `row-toggled` with { key, open }. Upstream
//   does not say where the row is, so there is no `index`.
// Each entry is written when the callback runs, so its count and order are
// upstream's. The log is plain DOM outside React, so logging cannot re-render
// the component.
//
// The host side of a scenario is window.taskRowsFixture:
// - replay() renders a new instance, whose timeline starts from 0;
// - setRows(rows) renders the same instance with other rows.
// Each renders before the call returns, as with the custom element.

import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import TaskRows, { type TaskRow } from '@/components/primitives/TaskRows';
import { type Row, type Variant, taskRowsDatasetNames, taskRowsDatasets, variants } from '../../../tests/components/task-rows/dataset.ts';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

declare global {
	interface Window {
		taskRowsFixture?: {
			replay: () => void;
			setRows: (rows: readonly Row[]) => void;
		};
	}
}

function toUpstream(rows: readonly Row[]): TaskRow[] {
	return rows.map(({ key, label, amount = '', status, step, details = [] }) => {
		if (status === 'failed') {
			throw new Error('Upstream has no prop for a failed row. Its timeline takes a pending one there.');
		}
		return {
			key,
			label,
			amount,
			status: status === 'pending' ? 'sequence' : status,
			step,
			details: details.map(({ label, meta = '' }) => ({ label, meta })),
		};
	});
}

function log(type: string, detail: unknown): void {
	const list = document.querySelector('[role="log"] ol');
	if (list) {
		const entry = document.createElement('li');
		entry.textContent = `${type} ${JSON.stringify(detail)}`;
		list.append(entry);
	}
}

function Fixture({ rows: initialRows, variant }: { rows: readonly Row[]; variant: Variant }) {
	const [rows, setRows] = useState(initialRows);
	// A new key renders a new instance.
	const [run, setRun] = useState(0);
	useEffect(() => {
		window.taskRowsFixture = {
			replay: () => flushSync(() => setRun((current) => current + 1)),
			setRows: (next) => flushSync(() => setRows(next)),
		};
		return () => {
			delete window.taskRowsFixture;
		};
	}, []);
	return (
		<TaskRows
			key={run}
			variant={variant === 'list' ? 'List' : 'Capsules'}
			rows={toUpstream(rows)}
			onToggleRow={(key, open) => log('row-toggled', { key, open })}
		/>
	);
}

const { search } = window.location;
const name = parseChoice(search, 'dataset', taskRowsDatasetNames);
const variant = parseChoice(search, 'variant', variants);
mountFixture('TaskRows', name instanceof Error
	? name
	: variant instanceof Error ? variant : <Fixture rows={taskRowsDatasets[name]} variant={variant} />);
