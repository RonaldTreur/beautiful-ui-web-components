# 0034 · SelectionActions port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-28
- **Issue:** #64
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [SelectionActions](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/SelectionActions.tsx) is a paragraph with one highlighted part and a pill-shaped bar under that part. The highlight is a styled span in a block that cannot be selected. The browser's selection is not used, so this component does not settle the plan's question about selections across shadow roots.

Each behavior was read from source and then exercised on the production build of the reference route. `scenarios.spec.ts`, `motion.spec.ts` and `reference.spec.ts` keep the observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiSelectionActions` and the catalog page state it. Details the issue does not spell out:

- **`setActions()` takes both groups.** `primary` and `more` are both required, and either can be empty. With neither, only the field is left.
- **Try again without an earlier request**, which a host causes by setting `result` itself, gives `{ id: null, prompt: null, retry: true }`.
- **The rewrite is emptied while detached too.** `status` is followed at once, so a rewrite given after a change of `status` is never the one that change empties.
- **A rewrite that grows in `result`** makes the bar busy again until the new characters show.
- **A `busyLabel` belongs to the current actions.** If the host takes the requested action away, the busy text is the `editing` label.
- **Reconnecting** plays the entrance again and continues the reveal.

### Focus

The rules of the issue, with one addition. While the bar is expanded the field is inert, so it cannot take focus. When `setActions()` takes the focused action away then, focus moves to the expand button. The same button takes focus when the bar collapses with focus on an extra action.

When `status` returns to `idle` with focus in the bar, an expanded bar collapses, so the field can take focus. A request has collapsed it already. This is for a host that changes `status` by itself.

A host that empties `selected` takes the whole bar away, and the focus in it. The element has nowhere to put it.

### Identity rules

- **Actions** are matched by `id` within their group. An action keeps its button while its `id` stays in its group, whatever its label or position. One that changes group gets a new button. The button with focus is never moved.
- The field, the other buttons and the three text parts are built once.

### Structure

- The reveal is in the component. StreamingText's reveals words with nodes of their own, and this one moves characters from a blurred tail to settled text, so the two share no DOM operation.
- The transform is written in the element's own pixels. Rectangles are measured in the viewport's, so they are divided by the scale of a transformed ancestor.
- There is no `resize` listener on `window`. The bar's place depends on the text's layout alone, and the text wraps anew only when the element's width changes, which the `ResizeObserver` reports. No test checks the observer by itself: SELECT-15 changes the width during a reveal, in which every tick places the bar as well, and `port.spec.ts` only checks that the element is observed while it is connected.

### Triage of reference behaviors

| | Behavior | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| S01 | The highlight is a styled span, and the passage cannot be selected | A drag and a double press select nothing | Same | match | SELECT-14 |
| S02 | A press starts a fixed timeline: 700ms, the stream, the result | As read | The host sets `status` and calls `setRewrite()`. The catalog page does so at upstream's times | drop | SELECT-03 |
| S03 | The bar appears 280ms after mounting | As read | Same | match | SELECT-01 |
| S04 | 2 characters every 9ms, with a blurred tail of 6 and a caret | As read | Same | match | SELECT-03; motion test |
| S05 | Reduced motion keeps the pace of the reveal | As read | Every character shows at once, as in decision 0010 | fix | `reference.spec.ts`; port test |
| S06 | Keep and Discard both show the original again and report nothing | As read | `rewrite-kept`, `rewrite-discarded` | fix: the answer is lost | SELECT-05, SELECT-06, with both results |
| S07 | `onAction` gives one string | A typed "Improve" is taken for the action | `{ id, prompt, retry }`, and the busy label goes by `id` | fix | `reference.spec.ts`; port test |
| S08 | An action without `action` does nothing | "Explain" does nothing, and the bar stays expanded | It reports, and the bar collapses | fix | SELECT-10, with both results |
| S09 | Enter in an empty field runs "Improve" | Also with only white space | Nothing | drop | SELECT-09, with both results |
| S10 | A composing Enter | The browser submits no form | Same, with the same `<form>` | match | SELECT-17, in Chromium |
| S11 | Controls are hidden by width and opacity | Tab reaches all of them, before the bar appears too. The hidden send button reports an empty string | `inert` | fix | SELECT-12, with both results; `reference.spec.ts`; port test |
| S12 | The pressed control is unmounted | Focus is on the page | Focus follows the bar | fix | SELECT-07, with both results; port test |
| S13 | The expand button shows without extra actions | As read | It does not | fix | `reference.spec.ts`; port test |
| S14 | The draft takes the place of the actions, in a bar that keeps its width | The width is read when typing starts, also in the middle of a transition | Same | match | SELECT-11 |
| S15 | The typed text stays in the field through a run, and Keep and Discard empty it | As read | Same | match | SELECT-07 |
| S16 | The bar is placed on a change of mode, on each tick and on a change of size | A new text of the same height leaves the bar where it was | It follows every new text | fix: it points at the wrong words | SELECT-16, with both results |
| S17 | The bar is centered on the highlight, 8px below its last line, and not kept in the viewport | As read | Same | match | SELECT-15 |
| S18 | Motion | Bar 220ms, 180ms and 320ms, regions and chevron 400ms, spinner 700ms, shimmer 1.8s | Same | match | Motion tests |
| S19 | Default texts and actions, and an unused `variant` | As read | None. The fixtures pass upstream's data | drop | None |

### What a narrow window and long labels do

As upstream, and not changed here:

- At 375px the bar is at most 327px wide. Its controls keep their widths and stay centered, so the bar cuts them off on both sides: at rest the start of the field and more than half of the expand button. Once expanded, the button that collapses the bar lies outside it, so there only the keyboard or a press on an action collapses it.
- The primary actions get 224px. The demo's fit. With the longer labels of the `long` dataset the second one is cut off, and so is the expand button, until the bar is expanded.
- The extra actions get 262px, and the whole set 462px.

### Inks

Contrast on the bar's surface. Below 4.5 fails for text.

| Text | Theme | Upstream, `text-ink-3` | Port, `--theme-bui-text-muted` |
|---|---|---|---|
| Placeholder and Try again | light | 2.7 | 5.9 |
| | dark | 3.1 | 6.5 |

These are the inks of decisions 0007 and 0017. The busy text shimmers between upstream's inks while `thinking`, as in the other components, and is in the muted ink otherwise.

The focus ring of the idle bar's buttons is drawn inside them. Outside, the regions that open and close cut it off.

### Tokens

New global tokens: the color `blue-626-on-white-14`, the sizes `size-unit-1-6`, `-145`, `-262`, `-460` and `-462`, `motion-duration-1000` and `motion-easing-in-out-strong`. One theme token is new, `surface-highlight`.

### Visual comparison

`visual.spec.ts` compares both sides within one Chromium run, in light and dark, at 375px and 1280px, in every state of its `states` list. All match pixel for pixel. Two things are drawn on the port as on the reference for the screenshot, and checked apart from it:

- **The inks above**, for contrast.
- **The light highlight.** The package's build folds the `color-mix()` into whole steps of 8 bits, and the reference's stays a fraction. The fill is the same color, and the edges of the letters on it differ by one step.

The focus ring inside the idle controls is not compared, because it is meant to differ.

## Regression check

`pnpm verify selection-actions`. The specs are in `tests/components/selection-actions/`, and `tests/consumer/types/selection-actions.ts` checks the declarations.
