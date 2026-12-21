// Expected outcomes for the RecordsTable dataset in dataset.ts, written out by
// hand. Decision 0005 marks each observed reference behavior match, fix or
// drop; reference.spec.ts keeps the observations and prototype.spec.ts the
// approved behavior.

export const sixteenRowsExpected = {
	// The column with the menu, the last one, at the side of the scrolling
	// region. Upstream names the header button by its label.
	menuTriggerName: 'Links',
	// The column with the draggable edge, in the middle of the table, where the
	// edge is clear of any scrollbar. Upstream names the edge "Resize <label>
	// column".
	resizeColumnName: 'Connection strength',
	resizeHandleName: 'Resize Connection strength column',
	// The prototype's menu is a dialog named by its title, the column label.
	menuName: 'Links',
	pinName: 'Pin',
	unpinName: 'Unpin',
	// Upstream's menu has no role. Its prompt field identifies it.
	referencePromptName: 'Links calculation prompt',
	// A cell of the first row, the sticky Company column.
	firstCell: 'Aurora Scoops — Reykjavík',
	// The resized column's width in CSS pixels: the default and the narrowest a
	// drag reaches.
	startWidth: 210,
	minWidth: 120,
	// The menu sits this many CSS pixels from its trigger.
	menuGap: 6,
} as const;
