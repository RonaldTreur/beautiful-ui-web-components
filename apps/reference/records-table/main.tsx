// RecordsTable fixture: upstream's component with the sixteen-row dataset,
// inside the stage TABLE-01 and TABLE-02 use. The stage puts the table in a
// scrolling host inside a transformed ancestor, in the bottom-right corner of
// the viewport, with a control outside the table and one that removes it.
// URL: /records-table/?theme=light|dark
//
// With ?view=framed the table is in the shared frame instead, for screenshots
// and the scenarios it shares with <bui-records-table>:
// /records-table/?view=framed&theme=light|dark&dataset=sixteen|sixty&frame=default|constrained&width=default|wide&fill=false|true
//
// Upstream takes `rows` and `fill` alone. Its columns, labels and summaries are
// fixed in its source, and tests/components/records-table/inputs.ts copies
// them for the port. It has no callbacks, so there is nothing to log.

import { useState } from 'react';
import RecordsTable, { type RecordRow } from '@/components/primitives/RecordsTable';
import { type RecordsRow, recordsTableWidths, sixteenRows, stageLabels } from '../../../tests/components/records-table/dataset.ts';
import { furtherRows } from '../../../tests/components/records-table/sixty-rows.ts';
import '../../../tests/components/records-table/frame.css';
import '../../../tests/components/records-table/stage.css';
import { mountFixture, parseChoice } from '../src/fixture.tsx';

// Upstream's row type is mutable, so the fixture passes copies.
const toRows = (rows: readonly RecordsRow[]): RecordRow[] => rows.map((row) => ({ ...row, tags: [...row.tags] }));

const datasets = {
	sixteen: toRows(sixteenRows.rows),
	sixty: toRows([...sixteenRows.rows, ...furtherRows]),
};

function Stage() {
	const [present, setPresent] = useState(true);
	return (
		<div className="records-stage-page">
			<div className="records-stage-controls">
				<input type="text" aria-label={stageLabels.outside} />
				<button type="button" onClick={() => setPresent(false)}>{stageLabels.remove}</button>
			</div>
			<div className="records-stage">
				<div className="records-stage-scroll" role="region" aria-label={stageLabels.host} tabIndex={0}>
					<div className="records-stage-lead" />
					{present && <RecordsTable rows={datasets.sixteen} />}
					<div className="records-stage-tail" />
				</div>
			</div>
		</div>
	);
}

function mount(): void {
	const { search } = window.location;
	const view = parseChoice(search, 'view', ['stage', 'framed']);
	if (view === 'stage') {
		mountFixture('RecordsTable', <Stage />, { framed: false });
		return;
	}
	const dataset = parseChoice(search, 'dataset', ['sixteen', 'sixty']);
	const width = parseChoice(search, 'width', recordsTableWidths);
	const fill = parseChoice(search, 'fill', ['false', 'true']);
	if (view instanceof Error || dataset instanceof Error || width instanceof Error || fill instanceof Error) {
		const [problem] = [view, dataset, width, fill].filter((value) => value instanceof Error);
		mountFixture('RecordsTable', problem);
		return;
	}
	document.documentElement.dataset.fixtureWidth = width;
	const table = <RecordsTable rows={datasets[dataset]} fill={fill === 'true'} />;
	mountFixture('RecordsTable', fill === 'true' ? <div style={{ height: '20rem' }}>{table}</div> : table);
}

// Upstream measures and locks its column widths when it first lays out. The
// built page's module script can run before its stylesheets apply (WebKit
// does so), which would lock widths against an unstyled page. Mount once the
// page has loaded, when the stylesheets apply.
if (document.readyState === 'complete') {
	mount();
} else {
	window.addEventListener('load', mount, { once: true });
}
