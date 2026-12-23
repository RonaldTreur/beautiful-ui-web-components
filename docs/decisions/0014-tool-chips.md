# 0014 · ToolChips port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-23
- **Issue:** #30
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [ToolChips](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/ToolChips.tsx) shows an agent run as compact rows of tool calls. A row opens to show what the call did. Below the rows, a chip for each changed file shows a preview of its diff while the pointer is on it or it has focus. Upstream runs a timeline of its own: one more row every 700ms, and the chips 700ms after the last row. It takes `steps`, `diffs`, `diffLines`, `labels`, `onOpenChange` and `onToggleRow`. The host contract is the provisional one in issue #30, which moves the timeline out of the element.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. The route logs upstream's two callbacks in the port's event shape, so `scenarios.spec.ts` checks the events of both sides, counts included. Where the sides differ, `expected.ts` keeps the observed reference result beside the approved expectation, and the test checks each side against its own value. `reference.spec.ts` keeps the reference-only observations below true.

## Decision

### Host contract

The element has no attributes of its own.

- `setSteps(steps: ToolStep[])` takes upstream's `{ icon, label, chip, mono, detailMono, detail }`, where `detail` is a list of `{ text, tone? }` and the tone `add` marks an added line. `icon` is `think`, `write`, `run` or `read`. Any other value shows no icon, as upstream's lookup in its icon table shows none.
- `setDiffs(diffs: ToolDiff[])` takes `{ file, add, del, lines? }`, where `lines` is the preview, `{ text, tone }` each with the tone `add`, `del` or `ctx`. `add` and `del` are whole numbers of 0 or more. Upstream takes the lines as a separate map keyed by file name; the reference adapter splits the dataset's diffs into that map. The chips show once the list holds at least one diff.
- `setLabels(labels: Partial<ToolChipsLabels>)` overrides `header`, `more`, `diffLabel`, `blankRowLabel` and `blankFileLabel`. Each call starts from the defaults, so a label left out reverts. `more` is the control after the chips and has no default: left out, the control is not shown. It is not shown without chips either, since it follows them.
- The defaults are `header` "Tool calls", `diffLabel` "Show diff for {file}", `blankRowLabel` "Untitled entry" and `blankFileLabel` "Untitled file". Upstream's defaults, "4 tool calls, 2 messages" and "+2 more", count its demo's own run and would misreport a host's. There are no default steps or diffs either.
- `diffLabel` is a template: `{file}` stands for the file's name and the counts the chip shows, so the default names a chip "Show diff for menu.ts +8 −2". See the triage for why the counts are in the name.
- All three throw a `TypeError` for input of the wrong shape and keep the state they had: a list that is not an array, an entry that is not an object, a field of the wrong type, a negative or fractional count, a tone the list does not have, an unknown label name, or a label that shows no text. A label names a control, so a blank one would make an unnamed control. Steps and diffs are data: an entry whose text is blank shows as it is. A row whose label and chip both show nothing takes `blankRowLabel` as its accessible name, and a chip for a file whose name shows nothing is named with `blankFileLabel`. The element keeps copies of what it is given. The methods work before or after the element connects, once it is defined, and none fires an event.
- Events, all bubbling, composed and not cancelable, each fired once per press and after the DOM shows the change:
  - `open-changed` carries `{ open }`: the header was pressed, and the rows and chips show or not.
  - `row-toggled` carries `{ index, label, open }`: the row that was pressed and whether its detail shows now. Any number of rows may be open, as upstream allows.
  - `more-requested`, detail `null`: the control after the chips was pressed. The element does nothing else; the host decides what "more" shows.
  - Each detail is a new object, so a listener cannot change the element through it. `ToolChipsEventMap` types `addEventListener()` and `removeEventListener()`, as ApprovalCard's does.
- The element keeps upstream's measure, `w-full max-w-80` and a minimum height of 220px.

### The preview

- It opens when the pointer enters a chip and when a chip takes focus. It closes when the pointer leaves that chip, when the chip loses focus, when its diff is removed, when the header closes the run and when the element is removed. A leave or blur closes it only when it belongs to the chip that was left, as upstream's `closePreview(file)` does, so the preview of a focused chip stays when the pointer leaves another.
- It is one element with `popover="manual"`, shown with `showPopover()`: it is in the top layer, so no ancestor's overflow clips it and no ancestor's transform moves it, and it stays in the element's shadow tree, so it takes the tokens of its own instance. Upstream renders a portal on `<body>`, which escapes both too but leaves the instance's styling context.
- It is placed by `placeOverlay()`, the pure function of decision 0008, with upstream's numbers: 6px from its chip and 12px from the viewport's edges. It is placed as it opens and again when its diff changes. It does not follow the chip while the page scrolls under a focused chip, and upstream's does not either.
- `placement.ts` moved from the table prototype to `packages/ui/src/internal/placement.ts`. Both callers fit its one contract: an anchor box, the overlay's size and the viewport's size, all in viewport coordinates, and a gap and a margin. The column menu's `{ gap: 6, margin: 16 }` moved out of the shared file into the prototype, and ToolChips passes `{ gap: 6, margin: 12 }`. Decision 0008 names the file at its old path; nothing else about it changed, and `tests/components/records-table/placement.spec.ts` still covers it.
- The pointer cannot enter the preview, it does not scroll, and Escape does not close it. All three are upstream's, and the issue does not promise otherwise. The automated accessibility check passes with the preview open, and the fix policy does not ask for Escape: the preview holds nothing a person can act on, it never takes focus, and moving the pointer or focus away closes it. So no key handling was added. The preview takes no pointer events, so a pointer that moves onto it has left the chip, as with upstream's.

### Identity, focus and update model

- `render()` builds nothing new: the template holds the static structure, and `setSteps()`, `setDiffs()` and `setLabels()` each update only what they change.
- **Identity rules.** The element has four lists, all matched by index:
  - **Steps.** A step keeps its row while the list has a step at its index. A longer list adds rows at the end, and only those animate in. A shorter list removes only the rows past its end. An open row is remembered with its row, so it stays open when steps are added, and when the step at its index changes its label. Upstream keys rows and open rows by label.
  - **Detail lines** of a step, matched by index within the step. Upstream keys them by their text.
  - **Diffs.** A diff keeps its chip while the list has a diff at its index, with the same rule for longer and shorter lists. Each new chip enters 80ms after the one before it, by its index, as upstream's does. Upstream keys chips by file name.
  - **Preview lines,** matched by index, as upstream keys them.
  - No list is ever cleared and filled again.
- **Text nodes.** An update writes a text only when it changes, so a selection in a row survives an update that leaves its text as it is.
- **Reachability.** Upstream closes the run with a grid row of `0fr` and opacity 0 only, so Tab reaches the rows and chips of a closed run, and a chip there shows its preview. The port makes the closed run `inert`, and the header names it with `aria-controls`, as decision 0011 does for ThinkingState's trace. A closed row's detail holds text only and stays as upstream has it.
- **Focus.** When an update is about to take away the control that has focus, focus first moves to the header: a row or a chip past the end of a shorter list, the control after the chips when its label or the last chip goes, and anything in the run when it closes while focus is inside it, which a pointer press on the header leaves so in WebKit. Focus elsewhere stays where it is, and a control that stays keeps its focus through every update.
- **No timers.** The element sets no timer, animation frame or observer. Detaching removes its listeners and clears the preview's state; the browser closes a popover that leaves the document. Reconnecting keeps what was open and gives one event per press.
- **Reduced motion.** The shared foundation ends every animation and transition at once, and the chips lose their stagger, so each state shows without waiting.

### Triage of reference behaviors

| Behavior | Upstream (read) | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| Built-in timeline | `STEP_MS`, lines 14, 152–158, 194, 253 | One row every 700ms, chips at 3500ms for four steps | Not in the element. The host calls `setSteps()` and `setDiffs()`; the catalog fixture follows upstream's times | drop | TOOL-01 on both sides |
| A longer `steps` prop runs the timer again and hides the chips meanwhile | `step >= total`, lines 152, 253 | Chips gone for 700ms | Rows are added at once and the chips stay | drop | TOOL-05 |
| Default steps, diffs and labels | `ROWS`, `DIFFS`, `DIFF_LINES`, `DEFAULT_LABELS` | Demo content; "4 tool calls, 2 messages" and "+2 more" without labels | None; generic default header, no default "more" | drop | Port test for defaults; `reference.spec.ts` |
| Rows keyed and remembered by label | lines 129, 160–166, 197 | Pressing one of two "Read file" rows opens both; a row under a new label closes | By index; `index` in the event | fix | TOOL-04; `reference.spec.ts` |
| `onToggleRow(label, open)` without the row | line 163 | As read | `row-toggled` with `{ index, label, open }` | fix | TOOL-03, TOOL-04 |
| `onOpenChange(open)` | lines 174–179 | Once per press | `open-changed` with `{ open }` | match | TOOL-02 |
| Rows open independently | `openRows` set | As read | Same | match | TOOL-03 |
| The "more" control has no callback | lines 281–289 | Nothing happens | `more-requested` | fix | TOOL-12 |
| The "more" control always shows | line 288 | As read | Only with a `more` label | fix | Port test for defaults |
| Chips keyed by file name; preview looked up by file name | lines 257, 264, 310–312, 316 | With two "index.ts": both chips say they are expanded, and the preview shows the first file's counts with the last file's lines | By index: one chip expanded, its own counts and lines | fix | TOOL-04; port test |
| Preview opens on hover and focus, closes on leave and blur of the same chip | lines 139–151, 260–261, 267–268 | As read | Same | match | TOOL-06, TOOL-07 |
| Preview stays when its chip is removed | `preview` state outlives the chip | The preview stays, with the name, a "+" without a number and no lines | Closes with its chip | fix | TOOL-10 |
| Preview is a body portal with fixed coordinates | lines 294–333 | As read | Popover in the top layer, in the shadow tree | match in effect | TOOL-09; port test for the overlay stage |
| Below the chip, at its left edge, 6px away | lines 140–148 | As read | Same | match | TOOL-06 |
| Above the chip when it does not fit below | `fitsBelow`, lines 141–147 | As read | Same | match | TOOL-08 |
| Fit is judged by an estimated height, `38 + 19` per line | line 141 | The preview is 37.5px and 19.8px per line | Judged by the measured size | fix in effect | TOOL-08 |
| When it fits on neither side it goes above, off the viewport | lines 145–147 | As read. In a 1280 × 200 viewport the preview of ChurnSchedule.tsx, 136.5px tall, has its top at −56.6px in all three engines, so its header and first lines cannot be seen | The side with more room, kept 12px inside | fix | Port test for the short viewport; `reference.spec.ts`; `placement.spec.ts` |
| Kept 12px from the right edge, by `window.innerWidth`, which counts a scrollbar | line 144 | As read | 12px from the right edge of the area that shows, without the scrollbar | match in effect | TOOL-09 |
| The pointer cannot enter the preview | lines 260–261 | Leaving the chip closes it | Same | match, recorded | TOOL-06 |
| Escape does not close the preview | No key handler | As read | Same | match, recorded | TOOL-07 |
| Header and rows carry `aria-expanded` | lines 173, 200 | As read | Same, and the header names the run with `aria-controls` | match | TOOL-02, TOOL-03 |
| Chips are named "Show diff for" and the file | lines 265–266 | The name leaves out the counts the chip shows, which fails axe's `label-content-name-mismatch` | "Show diff for", the file and the counts, from the `diffLabel` label | fix | Port test for names; `reference.spec.ts` |
| Chips carry `aria-expanded` for the preview | line 264 | As read | Same | match | TOOL-06 |
| The rows and chips of a closed run take focus and presses | Closed by grid row and opacity only | Tab reaches them; a chip shows its preview | `inert` while closed | fix | Port test for the closed run; `reference.spec.ts` |
| A press on the header lands on the chevron or the text inside it | lines 171–184 | As read. In WebKit on Linux, Tab then does not leave the header of a closed run: the engine does not move focus from a button in a shadow tree that was pressed on a part inside it when nothing after it in that tree takes focus. A bare shadow root with such a button shows the same | The parts inside the header take no pointer events, so the press lands on the button | fix | Port test for the closed run, which closes it with the pointer |
| A row or chip with blank text has no name | No fallback | A button without a name | Fallback labels | fix | Port test for names; `reference.spec.ts` |
| A long file name runs out of the run | The chip's wrapper has no width limit, so `max-w-full` and `truncate` never apply, lines 255–277 | The chip is wider than the run, and its counts are cut off with the name | The wrapper is at most as wide as the run, so the name is cut short and the counts show | fix | Port test for long names; `reference.spec.ts` |
| Text of the "more" control in `text-ink-3` | line 284 | Contrast 2.4 to 3.5 at 11.5px, both themes | `--theme-bui-text-muted`, upstream's own hover ink | fix | axe; visual spec's ink check |
| Counts and added detail lines in `text-green`, removed counts in `text-red` | lines 229, 275–276, 310–312 | Contrast 3.2 to 4.0 at 11px to 11.5px in the light theme | `--theme-bui-status-success-text` and `--theme-bui-status-danger-text`: the ink in the light theme, upstream's colors in the dark one (decision 0011) | fix | axe; visual spec's ink check |
| Removed count of a chip under the pointer in `text-red` on `bg-hover` | lines 271, 276 | Contrast 4.3 at 11.5px in the dark theme; the automated check refuses it in all three engines | `--theme-bui-text-default` while the pointer is on the chip | fix | axe, with the pointer on the chip |
| Added preview lines in `text-green` on `bg-green-tint` | lines 319–320 | Fails in the light theme | `--theme-bui-status-success-text` | fix | axe; visual spec's ink check |
| Removed preview lines in `text-red` on `bg-red-tint` | lines 321–322 | Fails in both themes, 3.9 in the dark one | `--theme-bui-text-default` on the same tint | fix | axe; visual spec's ink check |
| Sizes, spacing, radii, shadows, glyphs, the chevron that replaces a row's glyph, every duration, delay and easing | Throughout | As read | Copied | match | `visual.spec.ts`, `motion.spec.ts` |
| Chromium keeps 4px of a closed run, its clip box's padding; Firefox and WebKit keep none | `pb-1` in a `0fr` row | As read, on both sides | Same | match | TOOL-02 |

### Tokens

Four global tokens are new, each with its inventory row: the 22px and 220px sizes, and the line heights 1.6 and 1.8 of the detail and preview lines. Every other value was in the token files, and ToolChips is now among the consumers of each.

### Visual comparison

`visual.spec.ts` screenshots the fixture frame on the reference and the catalog in the same Chromium run, in light and dark, at 375px and 1280px, in fifteen states: the header alone, two rows, four rows, the finished run, two open rows, the closed run, the header, a row and the "more" control under the pointer, a row with keyboard focus, the preview below a chip under the pointer and below a chip with keyboard focus, the preview above its chip, the run with repeated labels and names, and the run in the constrained frame. The clock is stopped and every entrance has ended.

The comparison is of the component, so three things about the two pages are made the same first:

- Both pages show the frame alone, 32px from the top, on a flat grey. The reference page centres its frame and the catalog page has a heading above it and documentation below. A centred frame sits on a fraction of a pixel when a run is taller than the frame's minimum, and Chromium anti-aliases a rounded corner or a glyph a shade apart depending on where it lies on the tiles the page is drawn in, which follow the page's size.
- In the three preview states the entrances are taken away before the preview opens, so it shows where it rests at once. Chromium keeps what it drew of a preview during its entrance and draws a part again when that part changes, which put the edge of one line a pixel apart between screenshots. `motion.spec.ts` covers the entrance.
- The screenshot is of the page, cut to the frame, and reaches 120px further down where a preview hangs below it. A screenshot of the frame's element would first scroll it into view, which closes a preview.

The inks of the triage are different on purpose. Each side is first checked for its own computed value. Then, for the screenshot only, those texts alone are drawn on the port in the reference's ink. With the "more" control under the pointer, upstream draws it in the ink the port always gives it, and the check expects that.

With that, the 48 cases without a preview match pixel for pixel. Two differences are accepted, both inside the preview, which the port shows in the top layer and upstream in the page:

- **The preview in the dark theme, up to 2 per channel, inside the preview's box.** The tinted lines and the edges of glyphs differ by one or two steps of a channel: a removed line's tint is `rgb(64 44 47)` on the port and `rgb(64 43 47)` on the reference. The computed colors are the same on both sides. Chromium rounds a translucent color over the dark surface differently in the top layer than for an element of the page: the port's value becomes the reference's when the preview is given a compositing layer of its own, which the port does not do for a screenshot's sake.
- **Six pixels of the preview in the light theme, on Linux only, up to 5 per channel.** On Linux, where CI runs, Chromium anti-aliases the rounded hairline around the preview a shade apart in the top layer, in the three pixels where each top corner's curve meets the straight side: the first and the last column of the preview, 8px to 10px below its top. CI showed exactly those six, by 5, 4 and 2 per channel. The allowance covers those six pixels and no others, and does not apply on macOS, where the corners match. Giving both previews a compositing layer of their own does not remove it: the same six pixels then differ on macOS too, in some runs and not in others.

Every other pixel must match exactly. On macOS the six light-theme cases with a preview match pixel for pixel.

`tests/components/tool-chips/screenshots/` holds the reviewed pairs at 1280px.

### Fixtures and tests

- The reference route `tool-chips/` renders upstream's component with the shared dataset. Its adapter splits each diff's `lines` off into upstream's `diffLines` map and logs `onOpenChange` and `onToggleRow` as `open-changed {"open"}` and `row-toggled {"label","open"}`. `window.toolChipsFixture` takes the host's side: `replay()` renders a new instance and `setSteps()`, `setDiffs()` and `setLabels()` re-render the same one.
- The catalog page plays the host of upstream's demo: it gives the fixture one more step every 700ms and the diffs 700ms after the last. "Replay" does it again with a new element, as each of upstream's runs is a new instance.
- The preview has no role on either side, so the driver finds it by a line of text it shows and reads the fixed box around that line. Port-only tests read the element's open popover.
- The port writes each count as two text nodes, the sign and the number, as React writes upstream's `+{add}` (decision 0013).
- A pointer test waits for the run to finish opening before it moves to a chip. Chromium and Firefox send pointer events to what slides under a resting pointer, so a pointer placed while the chips still move ends on another chip.
- `apps/catalog/tool-chips.html` is the demo, the fixture and the documentation example. It also holds an instance in a scrolling box inside a transformed one, for the preview.

## Rationale

Upstream is a demo: it reveals its own run on a timer and names its rows, chips and preview by their texts. A host has a real run, in which two calls often share a label and two files a name, and it learns of each call as it happens. So the timeline moves to the fixture and identity moves to position. A press that opens two rows, a preview that shows one file's counts with another's lines, a preview for a file that is gone and counts that are cut off all misreport what the host gave, so they are fixed, and so are the controls a closed run leaves reachable, the names the automated check refuses and the inks that fail its contrast rule, each to a color already in the palette. Everything else, each size and timing included, is copied as it is.

## Regression check

- `tests/components/tool-chips/scenarios.spec.ts`: TOOL-01 to TOOL-12 on both sides, with each side's value where they differ, and refusal of an unknown dataset. The preview is checked below and above its chip, at the right edge of a 375px viewport, and inside a transformed and a scrolled container.
- `tests/components/tool-chips/port.spec.ts`: axe in both themes with rows and a preview open; every control's name; the closed run and the Tab order; each event once per press with its detail, after the change, as a snapshot; refusals; copies; text never as markup; defaults and the "more" control; unusual data; repeated file names; stable nodes without repeated entrances; focus through every update; every way the preview closes; the preview in a scrolling box inside a transformed one and in a viewport too short for it; the element's measure; methods before connection; THEME-01, the preview included; cleanup on detaching and one event per press after reconnecting; and reduced motion.
- `tests/components/tool-chips/motion.spec.ts`: what each step of the timeline and each press starts, and the preview's entrance from each side, the same on both sides.
- `tests/components/tool-chips/reference.spec.ts`: the reference-only observations above.
- `tests/components/tool-chips/visual.spec.ts`: the 60 paired screenshots in Chromium.
- `tests/components/records-table/placement.spec.ts`: the placement function at its new path.
- `tests/consumer/types/tool-chips.ts`, compiled by `tests/tooling/declarations.spec.ts`.
