# 0027 · TaskRows port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-27
- **Issue:** #60
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [TaskRows](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/TaskRows.tsx) lists the tasks of an agent, as capsules or as one card. A timeline of its own opens one row and takes another from pending to failed to completed. The host contract is the one accepted in issue #60, which moves the timeline out of the element.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. `scenarios.spec.ts`, `motion.spec.ts` and `reference.spec.ts` keep the observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiTaskRows` and the catalog page state it. Two details:

- Once a key leaves the list, what the user chose for it is forgotten. A row that comes back under that key follows its `open` again.
- `retrying` has no effect on a row that did not fail, and `step` none on one that failed or is done.

### Identity

- **Rows** are matched by `key`. A row that stays keeps its node, its open state and its focus, wherever it moves. The order follows the list, with `orderChildren()`, which never moves the row that has focus.
- **Detail lines** are matched by position within their row, with `resizeChildren()`.

Moving a node detaches it for a moment, and that starts every CSS animation inside it again. So the element reads how far each animation is before it moves rows, and sets those that started again to that time. An entrance that ended does not show twice, and one under way goes on.

### Triage of reference behaviors

| Behavior | Upstream (read) | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| The timeline | `TICKS`, lines 16–26, 149–151 | Changes at 1500, 3900 and 5300ms, and none at 600 or 7700ms. The ring does not sweep | In the fixture, which calls `setRows()` at those times | drop | TASK-01 |
| The row that opens by itself | The key `index`, line 193 | As read, wherever that key is | `open` | fix | TASK-01; `reference.spec.ts` |
| A press wins over the timeline for good | lines 193, 208–211 | As read | A press wins over `open` while the key stays | match | TASK-03; port test |
| The retry icon | Always in the failed pill, lines 175–177 | As read | With `retrying` | fix | TASK-01; port test |
| Detail lines keyed by label | line 251 | After an update, a line of two with one label stays behind | By position | fix | `reference.spec.ts`; port test |
| Status of a pending or running row | Only a ring, lines 28–50, 154–164 | Not in the name | In the name of every row, as text that is not shown where there is no pill | fix | `reference.spec.ts`; port test |
| A blank label | No fallback | A button without a name when the rest is blank too | `blankRowLabel` in the name | fix | `reference.spec.ts`; port test |
| A change of status | Not announced | As read | Same | match, recorded | None |
| `aria-expanded` without `aria-controls` | line 207 | As read | Both | fix | `reference.spec.ts`; port test |
| `onToggleRow(key, open)` | lines 208–211 | Once per press | `row-toggled` with `{ key, index, open }` | match | TASK-02 |
| The `className` prop | line 190 | As read | Not offered | drop | None |
| The focus outline of a row | The page's 2px outline, 2px outside the button | The row cuts it off, so keyboard focus hardly shows | That outline, inside the row | fix | `reference.spec.ts`; port test |
| A row without details opens | lines 245–266 | As read | Same | match | TASK-05 |
| Both variants, their sizes and the color under the pointer | lines 188–201 | As read | Same | match | Screenshots |
| Motion | lines 36, 57, 175–179, 202, 228–257 | As read, except as below | Same | match | Motion tests |
| From failed to done | One `Badge` and one pill in the same place, lines 154–182 | React keeps both nodes, so neither plays an entrance | Both enter | documented difference | Motion test |
| The pill of a row that is done from the start | No animation, lines 167–172 | As read | It fades in with its row | documented difference | Motion test |
| Reduced motion | The global cap of 0.01ms | The delays of the entrances stay | No delays | fix | TASK-07 |

The two documented differences follow the contract, which gives every new badge and pill its entrance. A host has one `done` status, where upstream has two ways to reach it.

### Inks

Contrast in the drawn colors. Below 4.5 fails.

| Text | Theme | Upstream | Port |
|---|---|---|---|
| The end of a detail line, `text-ink-3` | light | 2.7 | 5.8, muted ink |
| | dark | 3.1 | 6.5, muted ink |
| The failed pill, red on its tint | light | 3.5 | 14.1, default ink |
| | dark | 3.9 | 11.7, default ink |
| The completed pill, green on its tint | light | 3.2 | 14.4, default ink |
| | dark | 5.0 | the same green |

The completed pill uses `--theme-bui-status-success-text`. The failed one cannot use `--theme-bui-status-danger-text`, which is that red in the dark theme, so it takes the default ink, as in decision 0026. The retry icon keeps the red.

### Tokens

Five global tokens are new, each with its inventory row: the 196px and 440px sizes, and the 450ms, 1100ms and 1200ms durations. The `bui-spin` keyframes moved from ThinkingState to the shared foundation, as both now use them.

### Visual comparison

`visual.spec.ts` compares the fixture frame on both sides within one Chromium run, in both variants, in light and dark, at 375px and 1280px, in nine states: each step of the timeline, every row open, a row under the pointer, long texts, an empty list and the constrained frame. The accepted differences are the inks above. Each text is first checked: its ink is the reference's, or one of those. For the screenshot only, the port's texts then take the reference's inks, and every pixel must match. There is no other allowance.

`tests/components/task-rows/screenshots/` holds the reviewed pairs at 1280px, with the port's real inks. Two things have no pair: a failed row without the retry icon, whose pill has the layout of the completed one and is recorded in `every-status`, and the focus outline, which a port test checks.

## Rationale

A retry icon on a task that failed for good reports something that is not happening. The status is what the list is for, so it is in the name of every row.

The badges and pills are all in the row's markup and the stylesheet shows the one of its status. An entrance then plays exactly when a badge or a pill starts to show, and no script has to start it.

## Regression check

`pnpm verify task-rows`. The specs are in `tests/components/task-rows/`, and `tests/consumer/types/task-rows.ts` checks the declarations.
