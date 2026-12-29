// What the host of the RecordsTable fixture does with the events of a column's
// panel: it keeps the configurations, takes a column out, and stands in for a
// calculation with upstream's beat (RecordsTable.tsx at d89776f, lines
// 501–510). Every 110ms one more row has its value, in the order shown when
// the calculation started.

import type { BuiRecordsTable, RecordsTableCell } from '../../../packages/ui/src/components/records-table/index.ts';
import type { RecordsTableInput } from './inputs.ts';

const beat = 110;

function sortValue(cell: RecordsTableCell | undefined): string | number {
	return cell?.sortValue ?? (cell && 'text' in cell ? cell.text : '');
}

/** The ids of the rows in the order that `table` shows. */
function shownOrder({ rows }: RecordsTableInput, { sortKey, sortDirection }: BuiRecordsTable): string[] {
	const sign = sortDirection === 'descending' ? -1 : 1;
	return rows
		.map(({ id, cells }) => ({ id, value: sortValue(cells[sortKey]) }))
		.sort(({ value: a }, { value: b }) => sign * (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b))))
		.map(({ id }) => id);
}

/** Answers the events of `table`, which shows `input`. */
export function actAsHost(table: BuiRecordsTable, input: RecordsTableInput): void {
	let { columns } = input;
	table.addEventListener('column-config-changed', ({ detail: { key, config } }) => {
		columns = columns.map((column) => column.key === key ? { ...column, config } : column);
	});
	table.addEventListener('column-hide-requested', ({ detail: { key } }) => {
		columns = columns.filter((column) => column.key !== key);
		table.setColumns(columns);
	});
	table.addEventListener('calculate-requested', ({ detail: { key } }) => {
		let waiting = shownOrder(input, table);
		const show = (): void => {
			table.setPendingCells(key, waiting);
			if (waiting.length > 0) {
				waiting = waiting.slice(1);
				setTimeout(show, beat);
			}
		};
		show();
	});
}
