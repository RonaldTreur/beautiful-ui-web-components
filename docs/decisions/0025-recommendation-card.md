# 0025 · RecommendationCard port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-27
- **Issue:** #58
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [RecommendationCard](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/RecommendationCard.tsx) shows one recommended option with a confidence meter and a primary button, and a drawer with the alternatives. The host contract is the one accepted in issue #58.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. `scenarios.spec.ts`, `motion.spec.ts` and `reference.spec.ts` keep the observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiRecommendationCard` and the catalog page state it. Three details:

- "The selected option" of the replacement rule is the option that shows, also when it shows because `selected` names no option. When a new list keeps it but another would show, the element sets `selected` to its key. So an option that arrives under the key in `selected` does not take over an acceptance. A host that wants to show it sets `selected` after `setOptions()`.
- Attributes set before any options arrive are kept, so `selected` and `accepted` in markup apply to the first list.
- When fewer than two options are left and the control with focus goes or is disabled, focus moves to the card itself, which takes focus from script only. Alternatives is disabled then.

### Identity

- **Drawer entries** are matched by `key`. An entry keeps its node while its option is in the list and is not the one shown. The order follows the list, with `orderChildren()`, which never moves the entry that has focus.
- **Body parts** are matched by position. A part keeps its node while the type at its position stays.
- The three **bars** of each meter are fixed.

### Triage of reference behaviors

| Behavior | Upstream (read) | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| A replaced list | The selection is an index, line 136 | Another option shows, and it reads "Accepted" | Selection by `key` | fix | `reference.spec.ts`; port test |
| Picking, accepting and opening | No callbacks, lines 176–179, 203, 211 | As read | Three events | fix | Port tests |
| Picking clears "Accepted" and leaves the drawer open | lines 176–179 | As read | Same | match | RECOMMEND-01 |
| Focus after a pick | The pressed entry is removed, lines 141, 172–174 | On `<body>` | On Alternatives. A held Enter does nothing there, as in decision 0013 | fix | `reference.spec.ts`; port test |
| The closed drawer | Hidden by a `0fr` row and opacity 0, lines 159–166 | Tab reaches its entries | `inert`, and Alternatives has `aria-controls` | fix | `reference.spec.ts`; port test |
| One option | lines 141, 169–187 | The drawer opens on its heading alone | Alternatives is disabled and the drawer closed | fix | `reference.spec.ts`; port test |
| No options | `options[selected]` is read unchecked, lines 140, 150 | It throws and the page is emptied | An empty card with both buttons disabled | fix | `reference.spec.ts`; port test |
| The primary button after accepting | Stays enabled, line 211 | As read | Same look. Another press fires nothing | match | RECOMMEND-01; port test |
| The primary button's looks | Any of six variants, line 23 | The demo uses two | `primary` and `accent` | drop | Port test |
| The button's text | Fades in over 180ms. Its box eases over 200ms to the text's width and 1px, lines 103–125 | As read | Same | match | RECOMMEND-04; motion test |
| A font that arrives after the measurement | Measured only when the text changes, lines 106–109 | The box keeps the width of the fallback font until the next text | Same | match | RECOMMEND-05 |
| A text measured inside a hidden container | The same | The box is left 1px wide until the next text | The box takes the text's own width | fix | `reference.spec.ts`; port test |
| The body | Keyed by the option, fades in over 180ms, at least 48px high, lines 149–153 | As read. It does not fade when only its text changes | Same | match | Motion tests |
| The drawer and the bars | 300ms, lines 93, 160–164 | As read | Same | match | Motion tests |
| The meter | Three spans without text, lines 87–99 | Not exposed. The label is | Same, and hidden from assistive technology | match | Port test |
| The title | A `span`, lines 146–148 | Plain text, not a heading | Same | match | Port test |
| The monogram | `name.charAt(0)`, `EntityChip.tsx` line 42 | Half of a character outside the basic plane | The first code point | fix | `reference.spec.ts`; port test |
| The `variant` prop | Ignored, line 133 | As read | Not offered | drop | None |
| Reduced motion | The global cap of 0.01ms | As read | Same | match | RECOMMEND-07 |

### Inks

Contrast in the drawn colors. Below 4.5 fails.

| Text | Theme | Upstream | Port |
|---|---|---|---|
| "Other options" and entry labels, `text-ink-3` | light | 2.7 | muted ink |
| | dark | 3.1 | muted ink |
| Green, orange, red and accent pills | light | 3.2, 2.7, 3.5, 4.3 | default ink |
| Red pill | dark | 3.9 | default ink |
| White on the monogram's disc | both | 2.7 | 7.0 |
| White on the accent button | light | 3.6 | 5.2 |
| | dark | 2.9 | 6.5 |
| White on the accepted button | light | 3.6 | 5.2 |
| | dark | 2.5 | 7.6 |

- The green and orange pills use `--theme-bui-status-success-text` and `-warning-text`, which keep the hue where it passes. There is no such token for danger, and none is needed for the one place.
- The monogram and the two buttons take `--theme-bui-text-on-status`, as ContextCards' badges do (decision 0024). Under the pointer the accent button darkens in the light theme, where that ink reaches 3.9 only, so it takes `--theme-bui-accent-contrast` there.

axe does not measure a text of one character. The accessibility tests therefore also show a monogram of two.

### Tokens

New: the 48px size, the 9px font size, and `--theme-bui-surface-monogram` for upstream's `#e08a3c`, the same in both themes.

### Visual comparison

`visual.spec.ts` compares the fixture frame on both sides within one Chromium run, in light and dark, at 375px and 1280px, in fifteen states: closed, open, each alternative picked, accepted, every control under the pointer, an entry with keyboard focus, every body part, long texts and the constrained frame.

The accepted differences are the inks above, for contrast. Each text is first checked: its ink is the reference's, or one of those. Then, for the screenshot only, the port's texts take the reference's inks, and every pixel must match. There is no other allowance.

Whether a page has its font when the button is first measured is a matter of timing, on both sides. So each state gives the button another text and back before it is reached.

`tests/components/recommendation-card/screenshots/` holds the reviewed pairs at 1280px, with the port's real inks.

## Rationale

An "Accepted" on an option nobody accepted misreports the person's decision, which is what this card is for. Focus after a pick goes to Alternatives and not to the primary button, because a person who pressed Enter to pick would have a finger on the button that accepts.

The box that keeps the width of a fallback font is upstream's timing quirk and is copied. Its width of 1px in a hidden container is not a quirk of timing: it would leave a button whose text cannot be read.

## Regression check

`pnpm verify recommendation-card`. The specs are in `tests/components/recommendation-card/`, and `tests/consumer/types/recommendation-card.ts` checks the declarations.
