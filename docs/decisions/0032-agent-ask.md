# 0032 · AgentAsk port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-28
- **Issue:** #66
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [AgentAsk](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/AgentAsk.tsx) is a card in which an agent asks for one thing. The asks that wait are a stack behind it, and the card folds into a pill. It ignores its one prop and reports nothing: its three asks are constants, it answers its own primary button, and a script plays through its states until the person takes over.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. `scenarios.spec.ts`, `motion.spec.ts` and `reference.spec.ts` keep the observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiAgentAsk` and the catalog page state it. Details the issue does not spell out:

- A user's action changes the element's state and fires its event at the press. The motion follows. So a listener reads the new state, and an interrupted transition loses nothing.
- The empty state shows whatever `folded` says, as in upstream, where the pill cannot be reached without an ask. Asks that arrive while `folded` is set show the pill.
- A waiting ask can be `working` or `done` too. It shows that when it is in front.
- `setLabels()` starts from the defaults, as in the other components.
- A mark that does not load counts as no mark.
- Asks that follow the empty state enter as upstream's do after "Show them again".

### Identity

- **Asks:** by `id`. The front card and each waiting card keep their nodes while their ask stays in that place. A waiting ask that moves between the two places behind keeps its node. An ask that moves between the front and the back gets a new card, as in upstream.
- **Evidence rows and the pill's marks:** by position. Neither holds focus or state.

### Transitions

The model is always ahead of the view. A transition (`exit`, `lift` or `morph`) holds one function that brings the view up to date, and `settle()` cancels the motion and calls it. New data, `bringForward()`, a fold and removal all settle first.

### Triage of reference behaviors

| | Behavior | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| K01 | Fixed asks, nothing reported | As read | Host data and five events | fix | Port tests |
| K02 | A script plays through the states until the first pointer or key event | As read | None | drop | `reference.spec.ts` |
| K03 | A product's logo per ask | As read | `mark`, an image address | drop | Screenshots |
| K04 | Connect: 1500 ms working, 1200 ms result, then the card leaves | As read | The host sets each step. The catalog page plays upstream's timing | drop to the fixture | ASK-01 |
| K05 | Focus after the primary button, "Not now" and "Show them again" | On the page | On the card, the next primary button, or the restore button or text | fix: focus is lost | ASK-01; port tests |
| K06 | Focus after a waiting card pressed with the pointer | On the page. After the keyboard it is on the primary button | On the primary button | fix: focus is lost | ASK-02 |
| K07 | Exit 120 ms, entrance 280 ms with the chip 160 ms after it, only after an exit | As read. Unfolding such a card plays its entrance a second time when the morph ends | Same, the second entrance too | match | Motion tests |
| K08 | The waiting cards play the chip's entrance and fade their buttons too | The front card covers both | Not there | drop: it cannot be seen | Motion tests |
| K09 | Flip: 140 ms lift, 240 ms drop. The two trade places | As read | Same | match | ASK-02; motion tests |
| K10 | Fan: opens within 12px of the top edge, closes beyond 24px or when the pointer leaves | As read | Same | match | ASK-04 |
| K11 | Fan by keyboard: opens on focus, closes on blur | It stays open after a card comes forward by keyboard, until the pointer moves | Same | match | ASK-05, ASK-06 |
| K12 | A tap on a waiting card | It comes forward, and the fan is left open | Same | match | ASK-09 |
| K13 | Two waiting cards, three marks in the pill, the full count | As read | Same | match | Port test |
| K14 | Cover buttons come before the front card in the tab order | As read | Same | match | ASK-05 |
| K15 | The focus ring of a waiting card | The ring takes the color of `--inset` and hardly shows, and the card cuts off the page's accent outline | An accent ring | fix, as in decision 0026 | `reference.spec.ts` |
| K16 | Fold 180 ms, unfold 280 ms, one surface | As read. `border-radius` is in the transition list, but it changes before the list applies, so it jumps | Same | match | ASK-03; motion test |
| K17 | Escape folds, also while working | As read | Same | match | ASK-03; port test |
| K18 | `aria-live` on the row of buttons | As read | Same | match | None |
| K19 | The evidence is hidden from assistive technology, and under 400px | As read | Same | match | ASK-07 |
| K20 | Accent rows for one ask, a literal `#` | As read | `accent` and `sourcePrefix` | drop | Screenshots |
| K21 | A held Enter | Focus was on the page after the first press, so it did nothing more | It counts once. Without that it would answer the next ask, which now has focus | fix that K05 needs | Port test |
| K22 | Reduced motion | Flips swap at once. The exit still takes 120 ms and the fold 160 ms | Nothing waits | fix: the issue asks for it | ASK-08; motion test |
| K23 | The lift and the drop outlive the component | Read from source | Canceled | fix | Port tests |
| K24 | The primary button's text | 13px: the size's own class wins from `text-[12.5px]` | 13px | match | Screenshots |

### Inks

Some of upstream's texts are below the 4.5 contrast that the accessibility check asks for:

- White on the accent color: the primary button takes `--theme-bui-text-on-status`, and `--theme-bui-accent-contrast` under the pointer.
- Green on its tint: the result takes `--theme-bui-status-success-text`.
- `text-ink-3`: the prefix and the time in the evidence and the text of the empty state take the muted ink. The fold icon keeps `text-ink-3`: it is not text.
- The accent rows take `--theme-bui-accent-text` in the light theme.

The evidence is hidden from assistive technology, but the check measures what is seen.

### Tokens

Five global tokens are new: `--global-bui-size-unit-60`, `--global-bui-size-unit-132`, `--global-bui-size-unit-480`, `--global-bui-radius-18` and `--global-bui-line-height-snug`.

### Visual comparison

`visual.spec.ts` compares the fixture frame on both sides within one Chromium run, in light and dark, at 375px and 1280px, in every state of its `states` list, with no pixel allowed to differ. The accepted differences are put aside for the screenshot only:

- **The inks above.** Each text is first checked against the list of accepted pairs. Then the port's texts take the reference's inks.
- **The logos.** Each mark has the box of the logo it stands for, which is checked. Then both sides leave them out.
- **The focus ring of a waiting card** (K15). Neither side draws it.
- **The pill's text and the time in the evidence.** React has the space after the number, and the "· " before the time, in text nodes of their own. That moves a letter by a fraction of a pixel, the second one only on Linux. The port's texts are split there.

## Rationale

`imageSrc()` moves from StreamingText to `internal/image.ts`, because both components load images from the same addresses.

The card of an ask is one template for the front and the back, as in upstream, so both look the same while they trade places. The card is a landmark named by its title, also as in upstream. Two elements on a page need different titles there.

## Regression check

`pnpm verify agent-ask`. The specs are in `tests/components/agent-ask/`, and `tests/consumer/types/agent-ask.ts` checks the declarations.
