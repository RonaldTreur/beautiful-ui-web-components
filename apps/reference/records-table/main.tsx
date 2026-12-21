// RecordsTable fixture: upstream's component with the sixteen-row dataset,
// inside the stage TABLE-01 and TABLE-02 use. The stage puts the table in a
// scrolling host inside a transformed ancestor, in the bottom-right corner of
// the viewport, with a control outside the table and one that removes it.
// URL: /records-table/?theme=light|dark. The stage replaces the shared frame,
// so there is no ?frame or ?dataset.

import { useState } from 'react';
import RecordsTable, { type RecordRow } from '@/components/primitives/RecordsTable';
import { sixteenRows, stageLabels } from '../../../tests/components/records-table/dataset.ts';
import '../../../tests/components/records-table/stage.css';
import { mountFixture } from '../src/fixture.tsx';

// Upstream's row type is mutable, so the fixture passes copies.
const rows: RecordRow[] = sixteenRows.rows.map((row) => ({ ...row, tags: [...row.tags] }));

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
					{present && <RecordsTable rows={rows} />}
					<div className="records-stage-tail" />
				</div>
			</div>
		</div>
	);
}

// Upstream measures and locks its column widths when it first lays out. The
// built page's module script can run before its stylesheets apply (WebKit
// does so), which would lock widths against an unstyled stage. Mount once the
// page has loaded, when the stage stylesheet applies.
if (document.readyState === 'complete') {
	mountFixture('RecordsTable', <Stage />, { framed: false });
} else {
	window.addEventListener('load', () => mountFixture('RecordsTable', <Stage />, { framed: false }), { once: true });
}
