# 0038 · RecordsTable port, part 1: host contract and triage

- **Status:** accepted
- **Date:** 2026-12-28
- **Issue:** #69
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [RecordsTable](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/RecordsTable.tsx) is a grid of records with a first column that stays in view, row selection, sorting, resizable columns and a summary row. It is ported in three parts. This part is the grid. Part 2 adds the column panel and the calculating cells, and part 3 the new-column menu and the table menu.

Each behavior was read from source and then exercised on the production build of the reference route. `scenarios.spec.ts`, `motion.spec.ts` and `reference.spec.ts` keep the observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiRecordsTable` and the catalog page state it. Details the issue does not spell out:

- Numbers sort before strings when a column has both. A `tags` cell without a `sortValue` sorts by its texts, and a blank cell by an empty text.
- A summary without text counts as no summary. `muted` shows in the muted ink, which is also the ink of the other summaries, because upstream's fainter one fails the contrast check there.
- `setColumnWidths()` with the column that is being dragged ends the drag without an event.
- A key press on a handle fires `columns-resized` also when the column is at its minimum already.
- While the element has no columns, `setColumnWidths()` keeps the widths for the columns to come.

### What decision 0008 left open

- **Reconciling.** Rows, columns, cells and tags are keyed lists, see Identity.
- **A keyboard alternative.** The handle is a focusable separator with `aria-valuenow` in pixels. The arrow keys move it.
- **WebKit's scrollbar zone.** The empty column after the last one keeps its handle 100px from the scrollbar at the end of the region. `resize.spec.ts` drags it there.

The pointer rules of decision 0029 apply to the drag: the primary button alone, one pointer at a time, and a move without the primary button ends it.

### Widths

The table first lays out at the width of the region, with the columns' widths on `<col>` elements. Before the first paint the element reads the width each header got and fixes it. One `ResizeObserver` watches an empty box as wide as the region, so an element without a width waits for one. It stops watching once the widths are fixed.

Upstream does the same and then sets its last column back to 100px, while the table keeps the total it measured. In a container wider than the columns the browser shares the difference between the columns once more, so a column is up to 2px wider than the width upstream has for it, and a drag moves an edge by slightly more than the pointer. The port keeps what it measured.

The same observer watches a hidden tag, whose size changes when the font of the tags arrives. The tags are measured again then. Upstream measures them when their cell changes size.

### Identity

- **Rows** are matched by `id`.
- **Columns**, with their header, `<col>` and summary cell, are matched by `key`.
- **Cells** are matched by their column's `key` within their row. A cell that changes its kind gets new content.
- **Tags** are matched by their position in their cell, so two tags of one text are two tags.

Rows, headers and cells follow their order with `orderChildren()`, which does not move the node that has focus, nor the header whose handle is dragged. The region has no scroll anchoring, which would scroll after a row that a sort moves.

### Triage of reference behaviors

| | Behavior | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| R01 | `rows` and `fill` are the only props that do something. Columns, tag colors, strength labels and summary figures are fixed, and `variant` is ignored | As read | Host data | fix; `variant` drop | Port tests |
| R02 | Rows start sorted by name, and no control brings that order back | As read | `sort-key` on the primary column, which can have a sort button | fix | RECORDS-01; port tests |
| R03 | "Last interaction" sorts by its text | As read: "15 days ago" comes before "2 months ago" | Same, and `sortValue` for a host that has better | match | RECORDS-01 |
| R04 | Equal rows keep the order given in both directions | As read | Same | match | RECORDS-01 |
| R05 | The sort control is a `span` with a button role inside the header's button | As read. A press sorts and does not open the panel | A button of its own, and `aria-sort` on the header | fix | Port tests |
| R06 | The arrow shows under the pointer or when its column sorts, and turns for descending | As read | Same, and it shows when it has focus | match | Motion tests; screenshots |
| R07 | Row numbers follow the order shown | As read | Same | match | RECORDS-01 |
| R08 | The box for all rows draws a dash for a partial selection, and its input says "not checked" | As read | The input is indeterminate | fix | Port tests |
| R09 | A row's checkbox is `display: none` until the pointer is on the row or it is selected | As read. The keyboard does not reach it | In the Tab order, and shown when it has focus | fix | Port tests |
| R10 | A name without a website is a link to `#` that does nothing | As read | Plain text | fix | Port tests |
| R11 | A name opens in the same tab, a link cell in a new one with `rel="noreferrer"` | As read | Same. The host passes the whole address | match | RECORDS-06 |
| R12 | Tags without room are in a `title` and in an `aria-label` on an element without a role | As read | A list with every tag. The "+2" is for the eye alone | fix | Port tests |
| R13 | How many tags show follows the width of the cell | As read. Room is kept for the widest count | Same | match | RECORDS-05 |
| R14 | Tags have a pointer cursor and do nothing | As read | The cursor of the row | fix | None |
| R15 | The widths are measured once and fixed | As read, with the difference above | Same, without it | match; the difference fix | RECORDS-08; port tests |
| R16 | A drag listens on `window` and styles `<body>` | As read | Decision 0008 | fix | `resize.spec.ts`; `reference.spec.ts` |
| R17 | Columns are at least 120px wide, and the first 180px | As read | The columns' `minWidth` | match | RECORDS-02 |
| R18 | Handles have no focus | As read | Focusable | fix | `resize.spec.ts` |
| R19 | A handle overhangs the next header by 6px | That half is behind the next header, and cannot be pressed | Same. With focus it moves inside its own header, so its ring shows whole | match | `reference.spec.ts`; screenshots |
| R20 | The scrolling region has a label and no role | As read | A named region | fix | axe; port tests |
| R21 | The header row, the first column and the summary row stay in view | In Chromium. In Firefox and WebKit the names in the rows scroll away sideways, because a cell that is a flex box is not a table cell and does not stick there | They stay in all three. What takes focus scrolls clear of them | fix | RECORDS-07; port tests |
| R22 | A rule turns row hover off for touch | It has no effect: a later rule of the same weight wins, so a tapped row stays tinted | Off, as the rule and the issue have it | fix | `reference.spec.ts`; port test |
| R23 | A header has a tint under the pointer | As read | None, as a header is no button until part 2 | drop until part 2 | None |
| R24 | The summary row: a count, a button without a handler, a dash, an average and a number of links | As read. Without rows the average is not a number | `setSummaries()` and `summary-requested` | fix | RECORDS-06; port tests |
| R25 | `data-sound-silent` | Belongs to upstream's site | None | drop | None |
| R26 | The two buttons of the last header cell | Open the menus | The cell is empty until part 3 | drop until part 3 | Screenshots |
| R27 | Motion: tint 120ms, handle 120 and 150ms, checkbox 140ms, arrow 120 and 160ms | As read | Same | match | Motion tests |
| R28 | Reduced motion | The global cap of 0.01ms | Same, through the shared foundation | match | RECORDS-10 |

### Inks

Contrast of the text on the surface it has. Below 4.5 fails.

| Text | Theme | Upstream | Port |
|---|---|---|---|
| A tag, 92% of its hue in the ink, or 86% with white in the dark theme | light | 1.9 to 3.5 | 12.9 or more, default ink |
| | dark | 3.2 to 4.2 | 6.4 or more, default ink |
| Row numbers, dashes, muted cells, the "+2", "Add calculation" and muted summaries, `--ink-3` | light | 2.5 to 2.7 | 5.4 to 5.9, muted ink |
| | dark | 2.8 to 3.2 | 5.9 to 6.9, muted ink |
| A link on a row that is hovered or selected | light | 4.4 | 5.0, with a tenth of the default ink |
| | dark | 7.3 | 7.7, the same mix |

### Tokens

New theme tokens are `--theme-bui-label-*`, the ten hues of the tags, `--theme-bui-surface-selected-row`, and `--theme-bui-surface-checkbox` and `--theme-bui-border-checkbox` with a `-hover` of each. Three of the hues have the name of one of FilterTable's `--theme-bui-tag-*` tokens and another value, so they are a set of their own. The mixes of a hue into the surface stay in each stylesheet: their shares differ in the light theme.

The hues are the same in both modes, as upstream's are. `tests/styles/tokens.spec.ts` expects fewer than a quarter of the theme tokens to be so, as a sign that the themes differ. It now leaves the hues of tags and labels out of that count. Its check that every token with two values switches still covers them all.

### Visual comparison

`visual.spec.ts` compares the fixture frame on both sides within one Chromium run, in light and dark, at 375px and 1280px, in every state of its `states` list. Chromium runs without LCD text there, as in decision 0033: on Linux it otherwise draws the initials of the port with coloured edges, and those of the reference in greys. Every cell is drawn again before a screenshot. The cells that stay in view have layers of their own, and it seems that a new ink draws only a part of such a layer again, a shade apart at its edge. This is not confirmed: drawing the cells again took such a difference away on macOS and one on Linux, and on Linux it brought the two-shade pixel below. The accepted differences:

- **The inks above.** Each text is first checked: its ink is the reference's, or one of those. Then the port's texts take the reference's inks.
- **The two buttons of the last header cell**, until part 3. They are hidden in the reference.
- **In the gutter of the first column, row numbers in the dark theme and check marks: one shade per channel.**
- **In the same gutter on Linux, up to four pixels at the corners of a check box: two shades per channel.** CI showed one: at a top corner of the hovered row's check box in the dark theme, two shades apart in one channel. The cause is not known. The flat colours are the same on both sides, only anti-aliased pixels differ, and which ones depends on what Chromium drew before the screenshot.
- **A frame wider than the columns is not compared**, because of the difference in widths above.

The gutter is checked as a strip, 60px wide and 168px in the constrained frame, which also holds the left part of each initial. Outside it every pixel matches.

## Rationale

The first column's cell stays a table cell with a flex box in it. Upstream makes the cell itself a flex box, which takes it out of the table's layout: that is why it does not stick in Firefox and WebKit (R21).

## Regression check

`pnpm verify records-table`. The specs are in `tests/components/records-table/`, and `tests/consumer/types/records-table.ts` checks the declarations. `prototype.spec.ts` stays until part 2 removes the prototype.
