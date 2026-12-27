# 0022 · FilterTable port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-26
- **Issue:** #55
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [FilterTable](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/FilterTable.tsx) is a task table with four columns and four status chips that filter it. It takes `rows`, `labels.columns` and an unused `variant`, and reports nothing. The host contract is the one accepted in issue #55.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. Where the sides differ, `expected.ts` keeps the observed reference result beside the approved one. `reference.spec.ts` keeps the reference-only observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiFilterTable` and the catalog page state it. Three details:

- The `filter` property reads the attribute as it is, as `status` of ApprovalExpired does (decision 0013). For an unknown value the table shows every row and "All" is the selected chip, so a press on "All" fires nothing.
- The event fires after the element shows the change.
- The scrolling region is a landmark. Two tables on one page need different `tableLabel`s, or the automated check reports `landmark-unique`. The catalog names each of its examples.

### Identity

- **Rows** are matched by index. A row keeps its node while the list has a row at its index, a longer list adds rows at the end, and a shorter one removes only those past its end. An added row is put in the document in its final state, so nothing of it animates.
- **Chips, header cells** and the four cells of a row are static nodes.

### Collapsed rows and table roles

Upstream's structure stays: each row sits in a grid box whose one track goes from `1fr` to `0fr`. The box of a row the filter leaves out is `inert`, as ToolChips' closed run is (decision 0014), and the stylesheet draws an inert box collapsed, so one attribute holds the state. The roles `table`, `row`, `columnheader` and `cell` are written on that structure. A native `<tr>` cannot collapse this way.

A test reads Chromium's own accessibility tree: it holds the table, the header row, the rows that show and their cells, and no collapsed row. In Firefox and WebKit the tests find the same roles through Playwright, which works them out from the markup, and check that each collapsed row is inert. Those two engines' own accessibility trees were not read, because Playwright gives no access to them: a check with a screen reader is still open.

### Triage of reference behaviors

| Behavior | Upstream (read) | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| Counts on the chips | Fixed at 5, 2, 2, 1, lines 18–23 | As read, also without rows | Counted from the rows | fix | FILTER-02; `reference.spec.ts` |
| Texts of chips and pills | Fixed, lines 20–22, 38–40 | As read | Labels, with upstream's texts as defaults | fix | Port test for labels |
| Default rows, and "Advisor" for the owner column | `ROWS`, `LABELS` | Demo content | No default rows; "Owner" | drop | Port test for defaults |
| Rows keyed by `task` | line 105 | Two rows of one task both show at first. After the rows are replaced, one of the two stays behind, so six rows show for five | By index | fix | FILTER-04; port test for nodes; `reference.spec.ts` |
| A status outside the three | `PILLS[row.status]`, lines 102, 127 | The render throws, and the component is gone | `TypeError` from `setRows()`, which keeps its state | fix | Port test for refusals; `reference.spec.ts` |
| A row the filter leaves out | `0fr` and opacity 0, lines 104–113 | Still in the accessibility tree | `inert` | fix | Port test for the accessibility tree; `reference.spec.ts` |
| Its motion | 300ms, `cubic-bezier(0.23, 1, 0.32, 1)` | As read | Same | match | `motion.spec.ts` |
| A row whose status changes animates in or out; an added row does not | Same transition | As read | Same | match | `motion.spec.ts` |
| Table semantics | None, lines 93–139 | No table, row or cell | ARIA roles on upstream's structure | fix | FILTER-01; port test for semantics |
| Chips are four buttons with `aria-pressed` | lines 63–67 | As read | Same | match | FILTER-01 |
| The set of chips has no name | line 56 | As read | A group named by `filtersLabel` | fix | Port test for semantics |
| Replacing the rows keeps the filter, the focus and the scroll position | State in the component | As read | Same | match | FILTER-03, FILTER-06 |
| The region is named, and a tab stop also when nothing scrolls | lines 86–92 | As read | Same, named by `tableLabel` | match | FILTER-05 |
| The table is at least 420px wide in a component of at most 420px; both strips hide their scrollbar | lines 54, 58, 91, 93 | As read | Same | match | FILTER-06; `visual.spec.ts` |
| A row lightens under the pointer, although it is not a control | line 116 | As read | Same | match | `visual.spec.ts` |
| Without a matching row, the header row shows alone | No message | As read | Same | match | FILTER-03; `visual.spec.ts` |
| A long task and owner are cut short | `truncate`, lines 119, 133 | As read | Same | match | FILTER-04 |
| Pill text in 92% of its hue, 86% in the dark theme | `app/globals.css` lines 1414–1444 | Contrast 2.2 to 2.8 in the light theme and 3.5 to 3.9 in the dark one. The automated check refuses all of them | The default ink: 13.1 or more, and 7.1 or more | fix | axe; `visual.spec.ts` |
| Count on a chip that is not selected in `text-ink-3` | lines 74–76 | Contrast 2.4 in the light theme and 3.3 in the dark one, at 10.5px. The automated check passes over a text of one character, which upstream's counts always are | The muted ink, upstream's own ink for the selected chip's count: counts of a real list reach two digits, where the check does refuse the subtle ink | fix | axe, with counts of two digits; `visual.spec.ts` |
| A press reports nothing, and a host cannot set the filter | No callback, `useState` | As read | `filter-selected` and `filter` | fix | Port tests for the event and the attribute |
| `variant` | Accepted and unused, line 49 | Nothing | Not in the element | drop | None |
| Reduced motion | `app/globals.css` lines 1549–1557 | Transitions of 0.01ms | The foundation's same rule | match | Port test for reduced motion; `reference.spec.ts` |

The contrast ratios are computed from the color values. The automated check confirms which side of 4.5:1 each lies on, except for upstream's counts of one character, which it passes over.

### Tokens

New global tokens: the three hues `orange-757`, `cyan-671` and `green-652`, and the sizes 23px and 420px. The dots' hex values and the pills' OKLCH hues are the same three colors, in Chromium to the pixel, so each hue is one token.

The hues reach the component through three theme tokens, `--theme-bui-tag-orange`, `-cyan` and `-green`, the same in both modes. The names are of hues and not of statuses, because RecordsTable's tags use the same derivation. The mix of a hue into the surface is in this component's stylesheet until RecordsTable is ported.

### Visual comparison

`visual.spec.ts` compares the fixture frame on both sides within one Chromium run, in light and dark, at 375px and 1280px, in twelve states: each filter, no matching row, a chip and a row under the pointer, a chip and the region with keyboard focus, the `unusual` rows, and the constrained frame at both ends of its scroll.

Three differences are accepted, each a fix above: the ink of the pills, the ink of the counts on chips that are not selected, and the counts themselves where the rows are not upstream's. Each side is first checked for its own inks. Then, for the screenshot only, the port shows the reference's inks and counts, and every pixel must match.

Both sides are drawn afresh for the screenshot: the whole page, and the contents of a scrolling box in a layer made for it. Chromium otherwise draws only the part of a page that changed, and anti-aliases a glyph or a corner at the edge of that part a shade apart, depending on what was drawn before.

`tests/components/filter-table/screenshots/` holds the reviewed pairs at 1280px, with the port's real inks and counts.

## Rationale

Counts that do not follow the rows, rows left behind and rows read out although the filter removed them all misreport the host's data. The roles, the group's name and the two inks are what assistive technology and the automated check need, each ink from the palette. The rest is copied as it is.

A darker shade of each hue for the pill text was considered. It would add three colors in each theme that upstream does not have, and the fill and border already carry the hue.

## Regression check

`pnpm verify filter-table`. The specs are in `tests/components/filter-table/`, and `tests/consumer/types/filter-table.ts` checks the declarations.
