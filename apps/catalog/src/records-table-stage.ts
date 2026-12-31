// The stage of the RecordsTable page, at ?view=stage: the table alone in a
// scrolling host inside a transformed ancestor, in the bottom-right corner of
// the viewport, with a control outside the table and one that removes it. The
// reference route has the same (apps/reference/records-table/main.tsx).

import { stageLabels } from '../../../tests/components/records-table/dataset.ts';
import '../../../tests/components/records-table/stage.css';

function box(className: string, ...content: Node[]): HTMLElement {
	const node = document.createElement('div');
	node.className = className;
	node.append(...content);
	return node;
}

/** Puts `table` on the stage, in place of everything else on the page. */
export function showStage(table: HTMLElement): void {
	const outside = document.createElement('input');
	outside.type = 'text';
	outside.setAttribute('aria-label', stageLabels.outside);
	const remove = document.createElement('button');
	remove.type = 'button';
	remove.textContent = stageLabels.remove;
	remove.addEventListener('click', () => table.remove());

	const host = box('records-stage-scroll', box('records-stage-lead'), table, box('records-stage-tail'));
	host.setAttribute('role', 'region');
	host.setAttribute('aria-label', stageLabels.host);
	host.tabIndex = 0;
	document.body.replaceChildren(box('records-stage-page', box('records-stage-controls', outside, remove), box('records-stage', host)));
}
