# 0033 · Flowchart port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-28
- **Issue:** #67
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [Flowchart](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/Flowchart.tsx) is a workflow on a dotted canvas: step cards and condition cards in rows, joined by connectors, that can be dragged. Its one prop is `steps`, and it reports nothing.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. `scenarios.spec.ts`, `motion.spec.ts` and `reference.spec.ts` keep the observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiFlowchart` and the catalog page state it. Details the issue does not spell out:

- A condition card shows no title. Its move control is named by its `title`, else by its `kind`, else by `blankStep`.
- A chip whose value shows nothing is named by the label `menu`. A `kind` that shows nothing draws no pill.
- A field without options does not open. An open menu whose options all go stays open and empty with focus on its chip, and focus goes back to an option when there are options again.
- When the control that has focus goes and no other card stays, focus moves to the first control of its own card. A card's first control is its step button or its first chip, and its move control when it has neither.
- Offsets the host gives are not limited. The limits hold for a drag and for the keyboard.

### Dragging

The pointer rules of decision 0029 apply, with these additions:

- The pointer is captured by the step button when the press is on it, and otherwise by the card's wrapper. The browser sends the click to the node that has the capture, so in upstream, which always captures on the wrapper, it never reaches the button.
- A press on a chip starts no drag, as upstream. A press on a source chip takes no focus, so an open menu stays.
- `step-moved` fires when the drag ends, and only if the card is not where the drag found it.
- There is no timer. A press remembers whether it went on to be a drag, and the click that ends it then selects nothing.

### Menus

One menu serves every chip. It is a manual popover in the top layer (decision 0008), placed by `internal/placement.ts` before each frame while it is open, with upstream's 6px gap and alignment and SidebarNav's 8px margin. `placeOverlay()` takes a preferred side and an edge to line up with for this. Without them it does what it did, so its other callers are unchanged. The keys are those of PromptBar's model menu (decision 0017), and Tab closes the menu too.

In WebKit, scrolling a box around the chart while a menu is open also scrolls the page back by as much, so the chip stays where it was on the screen. The menu stays at its chip. The cause is WebKit's scroll anchoring: a layout after the scroll of the inner box starts it, and moving the menu causes one. With `overflow-anchor: none` on the page's root it does not happen. A host can set that, and the element does not reach that far. Placing the menu with `translate` instead does not help.

### Identity

- **Steps** are matched by `id`, and a step that stays keeps its nodes and its offset.
- **Connectors** are matched by their two ends.
- **Condition rows** are matched by `id` in the whole chart, so a row keeps its nodes when it moves to another card.
- **Menu options** are matched by `name` within their field.
- All follow the order of the host's list with `orderChildren()`, which does not move the node that has focus.

### Triage of reference behaviors

| | Behavior | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| W01 | `steps` is the only prop. The edge, the condition rows, the icons and an unused `variant` are fixed | As read | Host data and slots | fix; `variant` drop | Port tests |
| W02 | Selection, picks and offsets are not reported | As read | Three events | fix | Port tests |
| W03 | The pill and the tile take separate hues | The demo gives both the same | One `hue` | drop | Screenshots |
| W04 | The dot of a value chip is a fixed amber | As read | Same, `--component-bui-flowchart-dot` | match | Screenshots |
| W05 | A press on a step card | Selects nothing in any engine: the click goes to the wrapper. The keyboard selects | Selects | fix | FLOW-06, FLOW-07 |
| W06 | A drag starts after 3px and stays 8px inside the canvas | As read | Same | match | FLOW-03, FLOW-04 |
| W07 | Any button starts a drag | The middle button does | The primary button only | fix | FLOW-12 |
| W08 | A drag ends on `pointerup` alone | After `pointercancel`, or after lost capture and a release elsewhere, the card follows a pointer that is not pressed | Both end it and keep the offset | fix | FLOW-11; `reference.spec.ts`; port tests |
| W09 | A 0ms timer keeps the click after a drag from selecting | Until it runs a key press does not select either | No timer | fix | FLOW-07; port cleanup test |
| W10 | Rows follow from measured heights, 64px apart with 24px around them. The first paint uses estimates | As read. A gap in the row numbers takes no space | Same, measured before the first paint | match; estimates drop | FLOW-01, FLOW-02, side by side |
| W11 | The observer watches the cards that exist at mount | As read | Cards are observed as they come and go | fix | Port test |
| W12 | Offsets are not limited again when the canvas narrows | From 1280px to 375px a card at the right edge hangs out by about 58px and is cut off. Back at 1280px the geometry is the same as before | Same | match | FLOW-05 |
| W13 | The connector and its accent color | As read | Same | match | FLOW-01 to FLOW-06, motion test |
| W14 | The dragged card's `z-index` is read while rendering | It is in front from the first move, and stays there after the release until the selection or the layout changes | Same | match | FLOW-13 |
| W15 | The menu is inside the canvas | Cut off when its card is near the top, or at the right edge | In the top layer, and below its chip without room above | fix | `reference.spec.ts`; port tests |
| W16 | The menu has no role and no keys, and focus stays on the chip | As read. After a pick with the keyboard focus is on the page | Roles, focus and keys | fix | `reference.spec.ts`; port tests |
| W17 | A press on a source chip leaves the menu open | As read | Same | match | FLOW-09 |
| W18 | The highlight starts on the checked row and shows under the mouse only | As read | It shows on the focused row too, so on the checked row at once | fix | Motion tests |
| W19 | The dots of a condition row are drawings | They drag the card | Same | match | FLOW-10 |
| W20 | No way to move a card by keyboard | As read | A move control per card | fix | Port test |
| W21 | The canvas can scroll sideways when focus goes to a chip it cuts off | As read | Same | match | None |
| W22 | Motion | Connector and card 150ms, chip 100ms, menu 180ms, highlight 220ms | Same | match | Motion tests |
| W23 | Reduced motion | The global cap of 0.01ms | Same, through the shared foundation | match | FLOW-14 |

### Inks

Contrast of the text on the surface it has. Below 4.5 fails.

| Text | Theme | Upstream | Port |
|---|---|---|---|
| A pill, 80% of its hue in the ink | light | 4.2 for the purple, 2.7 for the amber | 13.1 and 13.9, default ink |
| | dark | 5.0 and 7.1 | 13.7 and 12.6, default ink |
| A tag in a menu, `text-ink-3` | light | 2.5 to 2.7 | 5.4 to 5.8, muted ink |
| | dark | 2.8 to 3.1 | 5.9 to 6.5, muted ink |

A host can give any hue, so no mix with it is safe for the pill's text. The hue stays in the pill's background.

### Tokens

Four global tokens are new: `--global-bui-size-unit-1-25`, `--global-bui-size-unit-49`, `--global-bui-line-height-tight` and `--global-bui-shadow-selected-card`.

### Visual comparison

`visual.spec.ts` compares the fixture frame on both sides within one Chromium run, in light and dark, at 375px and 1280px, in every state of its `states` list. Without a menu every pixel matches, once the port's texts have taken the reference's inks. Chromium runs without LCD text there: on Linux it otherwise draws the text of the reference's menu with coloured edges, and that of the top layer in greys. The accepted differences:

- **The inks above.** Each text is first checked: its ink is the reference's, or one of those.
- **An open menu at 1280px: up to 12 pixels, by up to 6 per channel.** Chromium anti-aliases the corners of the highlight a shade apart in the top layer, as in decision 0031. Both menus get a layer of their own for the screenshot.
- **An open menu at 375px: its shadow, by up to 12 per channel.** The canvas cuts the shadow off in the reference, and the top layer draws it a shade apart. The menus get no layer there, because the cards are a fraction of a pixel wide and text in such a layer is drawn another way.
- **The 256px menu is compared at 1280px only.** At 375px the canvas cuts it off in the reference, and the port keeps it inside the viewport.

## Rationale

The layer that holds the cards has no height, and its width is the canvas's. Watching it, and not the canvas, keeps the height that the layout writes from calling for another layout.

The highlight is measured while the menu's entrance is held back, as the entrance draws the menu smaller than it is.

## Regression check

`pnpm verify flowchart`. The specs are in `tests/components/flowchart/`, `tests/components/records-table/placement.spec.ts` has the placement cases, and `tests/consumer/types/flowchart.ts` checks the declarations.
