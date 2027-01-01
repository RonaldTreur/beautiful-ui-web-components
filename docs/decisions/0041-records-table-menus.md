# 0041 · RecordsTable port, part 3: the new-column menu and the table menu

- **Status:** accepted
- **Date:** 2027-01-01
- **Issue:** #71
- **Kind:** decision, with fixes and documented differences

## Context

The last header cell of upstream's [RecordsTable](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/RecordsTable.tsx) has two buttons (lines 668–703). A plus opens a menu of column types and a "more" button the menu of the table (lines 958–1049). Decision 0038 ports the grid and decision 0040 the column panel. With this part the port covers the whole component.

Each behavior was read from source and then exercised on the production build of the reference route. `scenarios.spec.ts`, `motion.spec.ts` and `reference.spec.ts` keep the observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiRecordsTable` and the catalog page state it. Details the issue does not spell out:

- The labels are `newColumn`, `tableOptions`, `addColumn`, `compactColumns`, `resetWidths` and `clearSelection`. The first two name a button and are the heading of its menu, as in upstream.
- The width a column was first fixed at is the one from the first layout, or from the first `setColumnWidths()` when the host calls that earlier. When that is before the first columns, it is the width each of them arrives with. A column that is taken out and comes back counts as added later.
- "Reset column widths" does not go below a `minWidth` that the host has raised since.
- When `setColumnTypes()` leaves no types while the table menu has focus on "Add property", that row goes and focus moves to the first row that is left.
- When it leaves none while the new-column menu is open, focus moves to the scrolling region only if it was in the menu or on its button. Focus anywhere else stays.

### The menus

`overlay.ts` holds what the panel of decision 0040 and the two menus share: the popover, the frame loop, Escape and the return of focus. It was part of the panel before, and the panel's behavior is the same. Each menu is a `popover="auto"`, so the browser closes one when another opens, the panel included. `internal/placement.ts` had the alignment with the anchor's right edge already, from Flowchart. `placement.spec.ts` now has the table menu's numbers too.

The rows are buttons in a dialog, as in SidebarNav's menu (decision 0015), so Tab moves through them as well.

### Identity

- **Rows of the new-column menu** are matched by the `key` of their type. A row keeps its node and its focus while the key stays.
- **Rows of the table menu** are fixed and built once.

### Triage of reference behaviors

| | Behavior | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| R54 | Both menus are `position: fixed` at their button's coordinates | As read. Inside a transformed ancestor they are far from it | The top layer, as decision 0008 has it | fix | `menus.spec.ts`; `reference.spec.ts` |
| R55 | They have no role, leave focus on the button and ignore Escape | As read | A named dialog, focus on the first row, arrow keys and Escape | fix | `menus.spec.ts`; `reference.spec.ts` |
| R56 | Scrolling the table closes them | As read | They follow their button | fix | `menus.spec.ts`; `reference.spec.ts` |
| R57 | The new-column menu is 260px wide and stays 16px from the right edge. The table menu is 220px wide, on its button's right edge and 8px from either side | As read | Same, and the same margins at the other edges | match | `menus.spec.ts`; `placement.spec.ts`; screenshots |
| R58 | The plus button has no `aria-expanded` | As read | Both buttons have it | fix | `menus.spec.ts`; `reference.spec.ts` |
| R59 | Every type adds the same text column, "Competitors", and opens its panel | As read | `column-add-requested` with the type. The fixture adds upstream's column and calls `openColumnPanel()` | drop to the host | RECORDS-15 |
| R60 | The table scrolls to its far right for the new column | As read | It scrolls no further than to show the column. Where the first column leaves less room than the new one needs, the start of the new one shows and its end does not | drop, as `openColumnPanel()` of part 2 does the scrolling | RECORDS-15 |
| R61 | The nine types are a fixed list | As read | `setColumnTypes()` | drop to data | RECORDS-15 |
| R62 | "Add property" opens the new-column menu where the table menu was | As read. Focus that was on the row is lost | At the "New property" button, with focus on the first row | fix | RECORDS-18; `menus.spec.ts`; `reference.spec.ts` |
| R63 | "Compact columns" writes six fixed widths | As read | `compactWidth` | drop to data | RECORDS-16 |
| R64 | "Reset column widths" restores the widths of the first layout, and 240px for the added column | As read | Same, with the column's `width` for one added later | match | RECORDS-16; `menus.spec.ts` |
| R65 | "Clear selection" empties the selection, below a separator | As read | Same, with the event | match | RECORDS-17; screenshots |
| R66 | One of the panel and the menus is open at a time | As read | Same | match | RECORDS-18; `menus.spec.ts` |
| R67 | The row highlight is GlideMenu's | As read | `internal/glide-highlight.ts` | match | Screenshots |
| R68 | Both pop in over 160ms, the table menu from its top right corner. Reduced motion ends that at once | As read | Same | match | Motion tests; `menus.spec.ts` |
| R69 | A `pointerdown` listener on `document` closes them | As read | The popover's own dismissal | drop | `menus.spec.ts` |
| R70 | At 375px the first column covers the two buttons, also with the table scrolled to its end | As read. The keyboard reaches them, and a pointer does once the first column is narrower | Same | match | Screenshots |

### Visual comparison

`visual.spec.ts` compares each menu, a row and a button under the pointer, and the two buttons in every other state, in light and dark, at 375px and 1280px, within one Chromium run. The two buttons are no longer hidden in the reference, so the difference that decision 0038 listed for them is gone. The accepted differences:

- **The headings of the menus** are in the muted ink. Upstream's `--ink-3` on the card has a contrast of 2.7 in the light theme and 3.1 in the dark one, as the headings of decision 0040 had. The muted ink has 5.9 and 6.5.
- **The place of the new-column menu after "Add property"** (R62). It is not compared, as the port puts it somewhere else on purpose.
- **Focus.** The port moves it into the menu and shows it. It is taken away on both sides before the screenshot.
- **Shades in the open menu**, as decision 0040 accepts for the panel and with the same limits: the menus are in the top layer too.

## Rationale

The element reports the type and adds nothing, because only the host knows what a column of that type holds. It keeps the first widths itself, because only it knows what the browser gave each column.

## Regression check

`pnpm verify records-table`. The specs are in `tests/components/records-table/`, and `tests/consumer/types/records-table.ts` checks the declarations.
