# 0011 · ThinkingState port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-22
- **Issue:** #27
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [ThinkingState](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/ThinkingState.tsx) shows what an agent is doing as an expandable trace in four variants: a list of steps, prose reasoning, a web search and a tool trace. It runs a fixed timeline of its own: closed, open after 800ms, two rows at 1400ms, every row and settled at 3200ms, closed at 5800ms. It takes `variant`, `rows`, `active`, `done`, `icon` and `onSettled`. The host contract is the provisional one in issue #27, which moves the timeline out of the element. This record triages every reference behavior as match, fix or drop, and records the choices the issue leaves open.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. The route logs `onSettled` as a `settled` entry in the port's shape, so `scenarios.spec.ts` checks the events of both sides, counts included. Where the sides differ, `expected.ts` keeps the observed reference result beside the approved expectation, and the test checks each side against its own value. `reference.spec.ts` keeps the reference-only observations below true.

## Decision

### Host contract

- `variant`, an attribute reflected by the `variant` property: `steps`, `reasoning`, `search` or `coding`. Left out, or with any other value, it is `steps`, as upstream falls back to `Steps`. Rows are plain in `steps` and `reasoning`, links in `search` and toggle buttons in `coding`.
- `working`, a boolean attribute reflected by the `working` property, says the trace is still running. While it is set the header shows the active label with the shimmer, the trace is open, and in `steps` the last row shows a spinner. Removing it shows the done label and fires `settled`.
- `setRows(rows: ThinkingRow[])` takes upstream's `{ primary, secondary?, mono?, add?, del?, href? }`. `add` and `del` are whole numbers of 0 or more. In `search`, only an absolute `http:` or `https:` `href` becomes a link; any other value, relative URLs included, shows the row as text.
- `query`, an attribute reflected by the `query` property: the query line of the `search` variant. Left out or blank, the line is not shown.
- `setLabels(labels: Partial<ThinkingStateLabels>)` overrides `active`, `done`, `more` and `blankRowLabel`. Each call starts from the defaults. `more` is the line below the rows of the `search` variant and has no default: left out, the line is not shown.
- The defaults are `active` "Thinking", `done` "Finished thinking" and `blankRowLabel` "Untitled entry". Upstream's defaults, such as "Thought for 4 seconds" and "Ran 3 tools", state a duration and a count its demo made up, which would misreport a host's trace. There are no default rows either.
- The `icon` slot replaces the sparkle in the header. It takes the header's ink through `currentColor`, muted while working and subtle after, as upstream's `icon` prop does.
- Both methods throw a `TypeError` for input of the wrong shape and keep the state they had: a row that is not an object, a field of the wrong type, a negative or fractional count, an unknown label name, or a label that shows no text. A label names a control, so a blank one would make an unnamed control. Rows are data: a row whose text is blank shows as it is, named by `blankRowLabel`. A blank row that is a link or a button takes it as its accessible name. One that is plain has no role and cannot take a name, so it shows the label as its text. The element keeps copies of what it is given. Both methods work before or after connection, once the element is defined, and neither fires an event.
- Events, both bubbling, composed and not cancelable:
  - `settled`, detail `null`, fires once for each time the trace stops working. It is dispatched inside the change that removes `working`, after the DOM shows the done label. The host makes that change, so it is never surprised by the event, and a listener sees a settled element. When `working` is removed while the element is detached, the event fires as the element connects again. An element that never worked fires nothing.
  - `row-toggled` carries `{ index, pressed }`: the row of the `coding` variant the user pressed and whether it is pressed now. One row is pressed at a time. Pressing another row releases the first and reports the new row only. The detail is a new object, so a listener cannot change the element through it.
  - `ThinkingStateEventMap` types `addEventListener()` and `removeEventListener()`, as ApprovalCard's does.
- The element keeps upstream's measure, `w-full max-w-95` and a minimum height of 176px while it works or is open, as SearchList and ApprovalCard keep theirs.

### Expansion

- The trace is open while `working` is set, stays open for 2600ms after it settles, and then closes by itself. The 2600ms is upstream's fourth stage. A trace that never worked is closed.
- A press on the header opens or closes the trace. From then on only the header does, for the life of the element, as upstream's `manualExpanded` overrides its timeline for good.
- Setting `working` again before the 2600ms end cancels the close. The next settle starts it again.
- There is no event for opening and closing (not promised by the issue).

### Identity, focus and update model

- `render()` builds the static structure once: the header, the trace, its line, the query line and the line below the rows. Later changes go through `setRows()`, `setLabels()` and the `variant`, `working` and `query` attributes, each of which updates only what it changes.
- **Identity rule.** The element has one list, the rows, matched by index. A row keeps its node while the list has a row at its index. A longer list adds nodes at the end, and only those animate in, each with the delay of its place in upstream's stagger, 120ms a row. A shorter list removes only the nodes past its end. The list is never cleared and filled again. Changing `variant` releases the pressed row. When both variants have the same kind of row, as `steps` and `reasoning` do, every row keeps its node. Otherwise a node cannot stay, since a link cannot become a button: each row's element is replaced in its place by one of the new kind, which takes over the row's content nodes and has no entrance, and the row that had focus takes it back if its new kind can take focus. The pressed row is remembered by index too. Upstream keys rows and the pressed row by `primary`, so two rows with the same text collide: pressing one "Read" presses both.
- **Text nodes.** An update writes a text only when it changes, so a selection in a row survives an update that leaves its text as it is.
- **Reachability.** Upstream closes the trace with a grid row of `0fr` and opacity 0 only, so Tab reaches the links and buttons of a closed trace. The port makes the closed trace `inert`, and the header names it with `aria-controls`.
- **Focus.** When an update is about to take away the row that has focus, focus first moves to the header: the trace closing by itself, a shorter list, a source that stops being a link, and another variant whose row at that index cannot take focus. Focus elsewhere stays where it is.
- **The line beside the rows** is measured, as upstream measures it: 2px shorter than the rows are tall. The port measures in the same step as each change, as upstream's layout effect does, and a `ResizeObserver` follows what changes the rows' height from outside, such as a narrower container. Upstream's line goes stale there.
- **Detaching** stops the timer that closes the trace and the observer, and removes the listeners. Reconnecting starts the 2600ms again from the start and gives one event per press.
- **Reduced motion.** The shared foundation ends every animation and transition at once, and the rows lose their stagger, so each state shows without waiting. The 2600ms before the trace closes is time to read, not motion, and stays. Upstream's `globals.css` does the same to its animations, and keeps its timeline.

### Triage of reference behaviors

| Behavior | Upstream (read) | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| Built-in timeline | `useSequence(STAGES)`, lines 16–26, 110 | 800, 1400, 3200, 5800ms | Not in the element. The host sets `working` and calls `setRows()`; the catalog fixture follows upstream's times | drop | THINK-01 to THINK-04 on both sides |
| Closed for the first 800ms while working | `autoExpanded = stage >= 1`, line 120 | Active label, closed | Open whenever `working` is set. Until the fixture's host sets it at 800ms, the element shows its done label, closed | drop | `headerBeforeOpening` in `expected.ts`; "closed while working" screenshot |
| Stays open 2600ms after settling, then closes | `STAGES[3]`, line 120 | As read | Same, as the element's own timer | match | THINK-01 to THINK-04 |
| Header press overrides for good | `manualExpanded`, lines 111, 121, 151 | As read | Same | match | THINK-05 |
| `onSettled` once per instance | `settledRef`, lines 131–136 | Once | `settled` each time the trace stops working; a host can run a trace again | fix | Port test for `settled`; `reference.spec.ts` |
| Default rows and labels | `VARIANTS`, lines 37–78 | Demo content | No default rows; generic default labels | drop | Port tests |
| Query | `VARIANTS.Search.query`, no prop, line 212 | Always the demo's query | `query` attribute; no line when blank | fix | Port test for the query |
| "+7 more" | Fixed text once settled, lines 290–294 | Shown whatever the sources are | `more` label; no line without it | fix | Port test; `reference.spec.ts` |
| Rows and pressed row keyed by `primary` | Lines 256, 269, 272, 285 | Two "Read" rows press together | By index | fix | THINK-07 |
| Pressed row reports nothing | Line 275 | No callback | `row-toggled` | fix | THINK-06, port tests |
| Header's accessible name | `role="status"` inside the button, line 164 | Chromium's accessibility tree: a button named "" | The button is named by its label through `aria-labelledby`; the status region stays | fix | Port test for names; `reference.spec.ts` |
| Rows of a closed trace | Grid `0fr` and opacity 0, lines 196–203 | Tab and Enter reach them | `inert`, with `aria-controls` | fix | Port tests for reachability; `reference.spec.ts` |
| Any `href` becomes a link | Line 257 | `ftp:` and relative links render | Only `http:` and `https:` | fix | Port test; `reference.spec.ts` |
| Blank rows | No fallback | A link with no name | `blankRowLabel` | fix | Port test; `reference.spec.ts` |
| Focus when the focused row goes | — | Falls to the page | Moves to the header | fix | Port test for focus |
| Line counts | Shown only when `add` is given, then `−{row.del}`, lines 242–247 | A row with only `add` shows "+4" and a bare "−"; one with only `del` shows nothing | Each count shows when given | fix | Port test; `reference.spec.ts` |
| Secondary text and "more" ink | `text-ink-3`, lines 238, 291 | axe: below 4.5:1 at 11.5px and 12px in both themes | `--theme-bui-text-muted`, upstream's `ink-2` | fix | axe in both themes; screenshots |
| Line count inks | `text-green`, `text-red`, lines 244–245 | axe: below 4.5:1 at 11px in the light theme | The ink in the light theme, green and red in the dark, through `--theme-bui-status-success-text` and the new `--theme-bui-status-danger-text` | fix | axe in both themes; screenshots |
| Active label ink | Transparent text over a gradient, lines 166–173 | axe cannot measure it | As upstream | match | Screenshots |
| Unknown variant | `VARIANTS[variant] ?? VARIANTS.Steps`, line 113 | Steps | Same | match | Port test |
| Changing `variant` | `key={variant}`, line 140: a new subtree, whose rows enter again | — | Rows keep their nodes; when their kind of element changes, only that element is replaced, in place, around the same content and without an entrance; focus follows; pressed row released | fix | Port test |
| Spinner on the last step while working | Lines 225–233 | As read | Same | match | Screenshots |
| Reasoning rows wrap | `whitespace-normal` beside `truncate`, line 234 | They wrap | Same | match | Screenshots |
| Source name underline | `.animated-underline`, clipped by `truncate`'s `overflow: hidden` | Not visible on hover | Same rule, clipped the same way | match | "hovered source" screenshot |
| Minimum height | 176px while working or open, 400ms, lines 142–145 | As read | Same | match | Screenshots; `motion.spec.ts` |
| Trace line | `offsetHeight - 2`, 500ms, lines 126–128, 209 | As read | Same, plus a `ResizeObserver` | match | `motion.spec.ts`; screenshots |
| Motion | Trace 400ms; chevron 300ms; rows `fade-up` 320ms, 120ms apart; query `fade-up` 300ms; done label `fade-in` 350ms; "more" `fade-in` 300ms; shimmer 1.4s; spinner 700ms | As read | Same | match | `motion.spec.ts` |
| Reduced motion | `globals.css` caps animations; the timeline stays | — | Same, and the rows lose their stagger | match | Reduced-motion test |
| `icon` prop | Lines 155–158 | As read | `icon` slot | match | Port test; "custom icon" screenshot |
| Detaching | Unmounting clears the stage timer | — | Timer, observer and listeners stop; the 2600ms starts again on reconnect | match | Detaching tests |
| Page text styles the element does not set | Inherited | — | Same as decision 0005 | match | THEME-01 |

The contrast fixes take colours of upstream's own palette, as decisions 0007 and 0010 did: `ink-2` in place of `ink-3`, and the ink in place of green and red where those fail. In the light theme the two counts then share one colour, and their signs tell them apart.

### Open choice for the owner

The issue lists five moments for each paired scenario, starting with "closed". Upstream is closed and working for its first 800ms. The contract says the trace opens while `working` is set, so the port cannot be both. The catalog's host therefore sets `working` at 800ms, and until then the port shows its done label where upstream shows the active one. From 800ms on the two sides agree at every boundary. If hosts need a working trace that starts closed, that is an addition to the contract, not something this port guesses at.

### Visual comparison

`visual.spec.ts` screenshots the fixture frame on the reference and the catalog in the same Chromium run, in light and dark, at 375px and 1280px, in 23 states: each of the four variants open without rows, with two rows, settled and closed; closed by the user while working; a custom icon; a pressed and a hovered tool row; a hovered source; and a hovered and a keyboard-focused header. Each state waits until no animation runs on either page, and then cancels the entrances that ended, so every row is drawn at rest (Chromium draws a shape on a fraction of a pixel differently from run to run while its ended entrance still holds it in a layer of its own).

The secondary text, the line below the sources and, in the light theme, the line counts are drawn in other inks on purpose (see the triage). Each side is first checked for its own computed colour. Then, for the screenshot only, those texts alone are drawn on the port in the reference's ink, so every other pixel must still match. With that, the cases match pixel for pixel, with one accepted difference: a rectangle of the frame, a number of pixels and a channel limit. Every other pixel must match exactly:

| Cases | Rectangle | Allowed | Reason |
|---|---|---|---|
| The search variant with sources, both themes, 375px | The column of source dots | 32 pixels, 40 channel units | The dots sit on a fraction of a pixel. Both sides compute the same box for each dot and its glyph, at the same place in the frame, but at 375px Chromium anti-aliases the edge and the glyph of the second dot up to 36 units apart over at most 29 pixels |

The first 800ms are not compared, since the sides differ there on purpose.

### Fixtures and tests

- The reference route `thinking-state/` renders upstream's component with the dataset from `tests/components/thinking-state/dataset.ts`. Its adapter maps the port's shape to upstream's props: the variant's name is capitalised, the rows and the `active` and `done` labels become props, `?icon=custom` passes an icon, and `onSettled` logs `settled`. `window.thinkingStateFixture` takes `replay()`, which remounts the component, and `setRows()` and `setLabels()`, which re-render it, each with `flushSync`, as a host would. Upstream has no prop for the query or the "more" line and no callback for a pressed row, so nothing maps to them.
- `apps/catalog/thinking-state.html` is the demo, the fixture and the documentation example. Its fixture is a host that follows upstream's timeline with timers of its own; "Replay" runs it again with a new element. That host code is on the page, not in the element.
- `tests/drivers/thinking-state.ts` opens either side with the same options. Assertions use roles and accessible names. Playwright's clock stands in for the page's timers, so each boundary is checked to the millisecond.
- Helpers that StreamingText's tests had for themselves and ThinkingState's need too moved to `tests/support/fixture.ts` and `tests/support/animations.ts`. In the package, the text and link helpers both components use moved to `src/internal/`, and the `fade-in` keyframes to the shared `keyframes.css`.

## Rationale

A fixed timeline inside the element would report a trace that has nothing to do with the host's agent, so the host drives it and the element keeps only the pause that lets a person read the result. Keying by text loses rows that repeat, which tool traces do, so rows are matched by index. A header without a name, rows that keyboard users reach inside a closed trace, links built from any scheme and text below the contrast bar fail the accessibility and safety bar in plan section 5, step 6. Demo text as defaults would state a duration and a tool count that are not the host's. Everything else, including each timing, is copied as it is.

`settled` could have been deferred to a task, as StreamingText's `stream-finished` is. There the element's own timer decides when the stream is finished. Here the host removes `working`, so firing inside that change keeps the order plain: the label changes, then the event fires, then the host's next line runs.

## Regression check

- `tests/components/thinking-state/scenarios.spec.ts`: THINK-01 to THINK-09 on both sides, with each side's events and counts, and refusal of unknown fixture options.
- `tests/components/thinking-state/motion.spec.ts`: opening, the rows' entrance, the settle and closing, the same on both sides, and each row's place and opacity halfway through its entrance.
- `tests/components/thinking-state/port.spec.ts`: axe in both themes; accessible names; the closed trace, by keyboard and pointer; keyboard order; when `settled` fires; `row-toggled` and its snapshot; refusal of bad input; copies; text never parsed as markup; changing the variant; the query and the "more" line; line counts; unsafe links and blank rows; labels; stable nodes without a second entrance; focus; the icon slot; width; THEME-01; cleanup on detaching and one event per press after reconnecting; and reduced motion.
- `tests/components/thinking-state/reference.spec.ts`: the reference-only observations above.
- `tests/components/thinking-state/visual.spec.ts`: the 92 paired screenshots in Chromium.
- `tests/consumer/types/thinking-state.ts`, compiled by `tests/tooling/declarations.spec.ts`: typed event details without casts.
- `pnpm verify thinking-state` runs all of these with the type check, lint, build and the rest of the suite.
