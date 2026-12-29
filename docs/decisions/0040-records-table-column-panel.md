# 0040 · RecordsTable port, part 2: the column panel and calculating cells

- **Status:** accepted
- **Date:** 2026-12-29
- **Issue:** #70
- **Kind:** decision, with fixes and documented differences

## Context

A header of upstream's [RecordsTable](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/RecordsTable.tsx) opens a panel (lines 340–432 and 746–956) that sets a column's type, tool, inputs and prompt and starts a calculation. Decision 0038 ports the grid without it, and decision 0008 settled the overlay in a prototype. Part 3 adds the two menus of the last header cell.

Each behavior was read from source and then exercised on the production build of the reference route. `scenarios.spec.ts`, `motion.spec.ts` and `reference.spec.ts` keep the observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiRecordsTable` and the catalog page state it. Details the issue does not spell out:

- A prompt the person changed is reported when the panel closes, whoever closes it: also for `closeColumnPanel()`, when the element is removed, and when `setColumns()` takes the column or its `config` away. It is the one event that a host's call can fire. `setColumns()` closes the panel before it takes the new columns, so the event has the old key and the whole edited `config`.
- When `setColumns()` closes the panel, focus moves to the region from any control of the element. Focus elsewhere on the page stays there.
- A `config` of the wrong shape, such as a prompt that is no list, is a `TypeError`. An unknown key is not.
- A mention of a column that is gone shows the key and stays in the prompt.
- Picking the type or tool that is checked already closes the picker without an event.
- A picker without options, such as one of tools that are all `selectable: false`, does not open.
- Tab in a picker closes it and returns focus to its row in the panel.
- "Go calculate" is off through `aria-disabled` and not `disabled`, which would take the focus from it when a calculation starts.
- In the first column a pending cell keeps the row's number and checkbox.
- `openColumnPanel()` does nothing while the element is not connected.

### The panel and the pickers

The panel is one `popover="auto"` in the shadow root, with the open header's button as its invoker, as decision 0008 has it. Its press is handled by the element, since the browser would only toggle the panel, also when it is open for another column.

A picker is a `popover="manual"` inside the panel. An `auto` one would close on a press in the panel, and a press on the row that opened it would close and reopen it. Being inside, it is no press outside the panel. `placeBeside()` in `internal/placement.ts` puts it 8px right of the panel with its top on its row's. Without room there it moves left, over the panel, up to 16px from the edge. It never opens on the left of the panel. The panel's frame loop places both, so a picker follows too.

When `setColumns()` reorders the columns, the header of the open column and the one with focus or a drag keep their nodes in place, and the others move around them. Only when these two headers change places with each other must one of them move. It is the open one, which has no focus or capture to lose, and its panel stays open. This departs from the issue, which says that neither is ever moved: two siblings cannot change places without a move of one.

### The prompt field

The field is `contenteditable="plaintext-only"`, so the browser turns what is pasted into text. This was tried in all three engines before it was chosen. It needs Firefox 136 or later. A mention is a chip with `contenteditable="false"`. Firefox takes no text right after a chip that ends the field, so a `<br>` follows it there, which is not read as a line break. The placeholder is `aria-placeholder`, drawn by the stylesheet.

### Identity

- **Types, tools and settings** are matched by `key`. A setting's switch and an option of the open picker keep their nodes while their key stays.
- **Options of the picker of inputs** are matched by their column's `key`. Another picker starts with new options, as its keys mean something else.
- **Pending cells** are matched by column key and row id. A row or column that goes takes them along.
- **The chips of the Inputs row** have no identity. Nothing in them takes focus, so they are written anew.
- **The parts of a prompt** have none either. The field is rewritten as a whole, and only when the host's prompt differs from what the field last showed or reported.

### Triage of reference behaviors

| | Behavior | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| R29 | The panel is `position: fixed`, ignores Escape, leaves focus on the header, closes when the table scrolls and stays behind when a host scrolls | As read | Decision 0008 | fix | TABLE-01 in `panel.spec.ts`; `reference.spec.ts` |
| R30 | A click on a header that is partly out of view | Chromium scrolls the header into view, and the panel closes on that scroll at once | The panel stays and follows | fix | `reference.spec.ts` |
| R31 | A `pointerdown` listener on `document` closes the panel | As read | The popover's own dismissal | drop | TABLE-01 |
| R32 | The Company header is a `div` with a click handler | The keyboard cannot open its panel | A button beside the checkbox | fix | RECORDS-11; `reference.spec.ts` |
| R33 | Types, tools, inputs, prompts and settings are fixed in the source | As read | Host data | drop | RECORDS-11 |
| R34 | A picker is 210 or 220px wide, right of the panel | It leaves the viewport when the panel is near the right edge | Over the panel there | fix | `column-config.spec.ts`; `placement.spec.ts` |
| R35 | A picker has `role="menu"` without a menu's keys | Focus stays on the row, and Escape and the arrow keys do nothing | Focus, arrow keys and Escape | fix | `column-config.spec.ts`; `reference.spec.ts` |
| R36 | A picker of type or tool closes on a pick, that of inputs stays open | As read | Same | match | RECORDS-12 |
| R37 | The Tool picker lists the models alone, while a column can have another tool | As read | `selectable` | fix | RECORDS-12 |
| R38 | Grounding and the settings are one state for all columns | As read | Each column has its own | fix | `column-config.spec.ts`; `reference.spec.ts` |
| R39 | "More settings" is closed again when a panel opens | As read | Same | match | RECORDS-12 |
| R40 | The help button toggles a `role="status"` box | As read. The box comes with its text | The box is always there and the text comes and goes, so that it is announced | match; the box fix | RECORDS-13 |
| R41 | Inputs come from a fixed list | The added column is never offered | Every other column | fix | RECORDS-12 |
| R42 | The Inputs row shows two chips and "+N" | As read | Same | match | RECORDS-12 |
| R43 | Nothing reads the prompt | Typed text is gone when the panel opens again | Kept and reported | fix | `column-config.spec.ts`; `reference.spec.ts` |
| R44 | The placeholder is text in the field | Typing adds to it | A placeholder that is no content. The fixture passes upstream's text, though no code handles its `@` | fix | `column-config.spec.ts`; `reference.spec.ts` |
| R45 | A calculation resolves one place in the order shown every 110ms | A sort meanwhile changes which rows are pending | The fixture does it, by row id | drop to the fixture; row ids fix | RECORDS-14; `column-config.spec.ts`; `reference.spec.ts` |
| R46 | "Go calculate" is off while a calculation runs, with one beat more than there are rows | As read | Off while a cell is pending, so on again a beat sooner | match; the beat drop | `column-config.spec.ts` |
| R47 | The Company column can be calculated | No cell of it shows so | Its cells show it | fix | `column-config.spec.ts`; `reference.spec.ts` |
| R48 | "Pin" changes itself alone | As read | Same, with the event | match | RECORDS-12 |
| R49 | "Hide from view" shows for the added column only | As read | `hideable` | drop to data | `column-config.spec.ts` |
| R50 | The open column is tinted, and a header has a tint under the pointer, which R23 left to this part | As read | Same | match | Screenshots |
| R51 | Starting a resize closes the panel | As read | Same, also from the keyboard | match | `panel.spec.ts` |
| R52 | Motion: panel 160ms, picker 140ms, "More settings" 160ms, switch 150ms, pulse 1.1s | As read | Same | match | Motion tests |
| R53 | Reduced motion ends them at once, the pulse included | As read | Same | match | `column-config.spec.ts` |

### Inks

Contrast of the text on the surface it has. Below 4.5 fails.

| Text | Theme | Upstream | Port |
|---|---|---|---|
| The labels of the panel's rows, the headings, "Select inputs", the placeholder and "Calculating…", `--ink-3` | light | 2.7 | 5.9, muted ink |
| | dark | 3.1 | 6.5, muted ink |
| A chip, the accent's ink on its tint | light | 4.3 | 4.9, with a tenth of the default ink |
| | dark | 6.3 | 6.7, the same mix |
| The label of the open header, the accent's ink on its tint | light | 4.4 | 5.0, the same mix |
| | dark | 7.2 | 7.6, the same mix |

### Visual comparison

`visual.spec.ts` compares the panel, the panel with its settings, each picker and calculating cells, in light and dark, at 375px and 1280px, within one Chromium run. With a panel open it compares the whole viewport. The accepted differences:

- **The inks above**, checked and then replaced as in decision 0038.
- **Focus.** The port moves focus into the panel and shows it. Focus is taken away on both sides before the screenshot.
- **The place of a picker at 375px**, where upstream's leaves the viewport (R34). It is moved to the port's place for the screenshot, after a check that it did leave.
- **Shades in the panel and its picker.** They are in the top layer, where Chromium rounds the colors of anti-aliased edges another way: one shade per channel, in the dark theme in most of the text, and two shades in up to 40 pixels. At the corners of a switch that is on, up to ten pixels are up to 12 shades apart. The flat colors match. Outside the panel and the gutter of decision 0038 every pixel matches.

### The prototype is retired

TABLE-01 and TABLE-02 pass on `<bui-records-table>`, so `apps/catalog/prototypes/records-table/` and its tests are removed. `panel.spec.ts` replaces the TABLE-01 cases and `resize.spec.ts` the TABLE-02 cases, on the stage at `/catalog/records-table.html?view=stage`. TABLE-01 scrolls the host by 100px and not 200px: the panel is as high as the viewport nearly allows at 375px, so further up it fits on neither side of its header. The gallery had support for pages of prototypes, which served this one alone, and that is removed with it.

Decision 0008 stands. Its overlay and resize rules are the ones the component follows, and ToolChips and SidebarNav rely on them.

## Rationale

One panel serves all columns, because only one can be open and its nodes then never move between headers. Its data stays in the element: the panel reads it when something changes, and asks the element to change it, so there is one copy of a configuration.

## Regression check

`pnpm verify records-table`. The specs are in `tests/components/records-table/`, and `tests/consumer/types/records-table.ts` checks the declarations.
