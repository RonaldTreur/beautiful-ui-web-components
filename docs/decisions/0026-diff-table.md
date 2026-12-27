# 0026 · DiffTable port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-27
- **Issue:** #59
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [DiffTable](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/DiffTable.tsx) shows a proposed edit as removed and added rows of a small table. Each changed row includes or excludes that change, and one button applies the included ones. The host contract is the one accepted in issue #59.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. `scenarios.spec.ts`, `motion.spec.ts` and `reference.spec.ts` keep the observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiDiffTable` and the catalog page state it. Three details:

- A press on a row also puts focus on its checkbox, as a press focuses upstream's row. Safari does not focus a checkbox that is clicked.
- A held Enter is one press, and toggles once. The browser repeats the key while it is held, and upstream toggles on each repeat (observed on the reference).
- When the host's rows leave nothing to apply while Apply has focus, the button is disabled, so focus moves to the card. The same happens when the host removes `applied` while the message has focus.

### Identity

**Rows** are matched by `key` and `change`. A row that keeps both keeps its node, its focus and whether it is included, wherever it moves. The order follows the list, with `orderChildren()`, which never moves the row that has focus. A key that left the list and returns is new. The columns are fixed.

### Triage of reference behaviors

| Behavior | Upstream (read) | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| Included states and counts | Three fixed keys, lines 74–77 | With other keys the footer counts two removals that are not in the table. A removed row starts as excluded. A press then tints and marks it, and the counts do not follow | From the rows | fix | DIFF-03; `reference.spec.ts` |
| The added row | Fixed in the source, lines 158–205 | As read | Any row with `change: 'added'`, anywhere | fix | DIFF-03 |
| Toggling and applying | No callbacks, lines 80, 235–237 | As read | Two events | fix | Port tests |
| A removed row's control | A `tr` with `tabIndex` and `aria-selected`, lines 110–120 | A selected row, with no name for its action | One named native checkbox | fix | `reference.spec.ts`; port test |
| The added row's control | A `div` with `role="checkbox"`, lines 169–173 | One checkbox, whose name replaces the row's three texts | The same checkbox as in a removed row. The texts are exposed beside it | fix | `reference.spec.ts`; port test |
| The added row as one cell | `colSpan` 3 with a grid inside, lines 158–200 | A row with one cell | Same: one cell that holds the three texts and the checkbox | match | Port test |
| Controls after applying | The added row keeps its role with `tabIndex` −1, removed rows lose theirs, lines 112, 171 | As read | The checkboxes are disabled | fix | `reference.spec.ts`; port test |
| Focus after applying | The button is removed, lines 215–244 | On `<body>` | On the applied message | fix | `reference.spec.ts`; port test |
| The folded row | Hidden by a `0fr` row and opacity 0, lines 161–165 | Tab reaches it, and Space toggles it | `inert` until `complete` | fix | `reference.spec.ts`; port test |
| The focus ring of a row | A 1px inset ring, lines 121, 181 | The ring takes the color of `--inset` and hardly shows. What shows is the page's 2px accent outline, 2px outside the row, cut off by the card's sides | That outline, inside the row | fix | `reference.spec.ts`; port test |
| The stages | Two timers, lines 13–23, 69–72 | 180ms and 440ms | The `stage` attribute. The fixture sets it at those times | fix | DIFF-01 |
| The title, headers and other texts | Fixed, lines 86, 87, 98, 173, 223, 228, 240 | As read | `heading` and `setLabels()` | fix | Port tests |
| Header cells without `scope` | line 99 | Exposed as column headers | Same | match | Port test |
| The third text | 12.5px, and 13px in the added row. Cut off with an ellipsis | As read | Same | match | DIFF-05; screenshots |
| Apply in a narrow card | Fixed height, line 230 | At 240px its text wraps and does not fit the button's height | Same | match | Screenshots |
| Tints, line through and dimming under the pointer | lines 122–147, 182 | As read | Same, with the inks below | match | Screenshots |
| Motion | 150ms to 200ms, lines 49, 121–142, 161–165, 213, 218 | As read | Same, except that no pill fades | match | Motion tests |
| The `variant` prop | Ignored, line 67 | As read | Not offered | drop | None |
| Reduced motion | The global cap of 0.01ms | As read | Same | match | DIFF-06 |

### Inks

Contrast in the drawn colors. Below 4.5 fails.

| Text | Theme | Upstream | Port |
|---|---|---|---|
| Hint, column headers, summary and an excluded added row, `text-ink-3` | light | 2.7 | 5.8, muted ink |
| | dark | 3.1 | 6.5, muted ink |
| An included removed row, red on its tint | light | 3.5 | 14.1, default ink |
| | dark | 3.9 | 11.7, default ink |
| An included added row and the applied message, green on its tint | light | 3.2 | 14.4, default ink |
| | dark | 5.0 | the same green |
| The pill of an included removed row, at 55% opacity | light | 2.3 | 5.5, not faded |
| | dark | 3.1 | 6.8, not faded |
| White on Apply | light | 3.6 | 5.2 |
| | dark | 2.9 | 6.5 |
| White on Apply under the pointer | light | 4.8 | the same white |
| | dark | 1.9 | 8.7 |

- Green uses `--theme-bui-status-success-text`, which keeps the hue where it passes. There is no such token for danger, as in decision 0025. The tint, the line through the text and the mark keep the red.
- Apply uses `--theme-bui-text-on-status`, and `--theme-bui-accent-contrast` under the pointer, as the accent button of decision 0025 does.

No token is new.

### One line that upstream does not need

Upstream's added row is always last. When a row that is not added follows an added one, the port draws a line between them. A port test checks it.

### Visual comparison

`visual.spec.ts` compares the fixture frame on both sides within one Chromium run, in light and dark, at 375px and 1280px, in fourteen states: each stage, one and all changes excluded, applied with and without the addition, each kind of row and the button under the pointer, the button with keyboard focus, long texts and the constrained frame.

The accepted differences are:

- the inks and the pill above, for contrast. Each text is first checked: its ink is the reference's, or one of those;
- the text nodes of the footer. React writes a count and the word after it as nodes of their own, and Chromium shapes them a fraction of a pixel apart. A label is one text in the port;
- the focus outline of a row, which has no paired screenshot. A port test checks it.

For the screenshot only, the port's texts take the reference's inks, fading and text nodes, and then every pixel must match. There is no other allowance.

`tests/components/diff-table/screenshots/` holds the reviewed pairs at 1280px, with the port's real inks.

## Rationale

Counts that do not match the rows misreport what the button is about to do, which is what this table is for.

The checkbox sits on the mark, and the row passes presses on to it. A label around the row is not possible in a table, and a role on the row would take the cells away from assistive technology, as it does in upstream's added row.

## Regression check

`pnpm verify diff-table`. The specs are in `tests/components/diff-table/`, and `tests/consumer/types/diff-table.ts` checks the declarations.
