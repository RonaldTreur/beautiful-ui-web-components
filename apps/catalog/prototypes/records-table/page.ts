// Drives the prototype page: labels the stage from the shared dataset, gives
// a new table the dataset's rows as text before it first renders, puts it in
// the scrolling host, and removes it when asked. The page takes
// ?theme=light|dark and carries the gallery's navigation.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import { cellTexts, sixteenRows, stageLabels } from '../../../../tests/components/records-table/dataset.ts';
import '../../../../tests/components/records-table/stage.css';
import { galleryNav } from '../../src/gallery/nav.ts';
import { showTheme } from '../../src/gallery/theme.ts';
import { parseChoice, showProblem, themes } from '../../src/page.ts';
import { BuiRecordsTablePrototype, type PrototypeRow } from './bui-records-table-prototype.ts';

function stageElement(name: string): HTMLElement {
	const element = document.querySelector<HTMLElement>(`[data-stage="${name}"]`);
	if (!element) {
		throw new Error(`The prototype page has no [data-stage="${name}"] element.`);
	}
	return element;
}

function main(): void {
	const theme = parseChoice(window.location.search, 'theme', themes);
	if (theme instanceof Error) {
		showProblem(theme);
		return;
	}
	showTheme(theme);
	// Inside the stage's page, which is as tall as the viewport, so the stage stays in its corner.
	document.querySelector('.records-stage-page')?.prepend(galleryNav({ root: '../../' }));

	// The same text the reference shows in each cell.
	const rows: PrototypeRow[] = sixteenRows.rows.map((row) => ({ id: row.id, cells: cellTexts(row) }));

	stageElement('outside').setAttribute('aria-label', stageLabels.outside);
	stageElement('host').setAttribute('aria-label', stageLabels.host);
	const remove = stageElement('remove');
	remove.textContent = stageLabels.remove;

	const table = new BuiRecordsTablePrototype();
	table.setData({ label: sixteenRows.label, columns: sixteenRows.columns, rows });
	stageElement('tail').before(table);
	remove.addEventListener('click', () => table.remove());
}

main();
