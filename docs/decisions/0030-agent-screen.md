# 0030 · AgentScreen port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-28
- **Issue:** #63
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [AgentScreen](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/AgentScreen.tsx) is a card with an image or a video of an agent's screen. It opens into a viewer over the page, with a control that starts and ends a recording and a running timer. It is the first modal viewer in the package, so its focus, dismissal and scroll rules are written here for a later modal to follow.

Each behavior was read from source and then exercised on the production build of the reference route. `scenarios.spec.ts`, `motion.spec.ts` and `reference.spec.ts` keep the observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiAgentScreen` and the catalog page state it. Details the issue does not spell out:

- `setLabels()` starts from the defaults, as in the other components.
- The one address that failed last is remembered, with its type. It is not asked for again until another one replaces it.
- The viewer's media loads when the viewer opens and is dropped when it closes. The card's media stays, so a video plays in both while the viewer is open, as upstream.
- A blank `agent-name` shows as given.
- The badge is not a live region. It would be read out every second.

The element has no list, so there is no identity rule. The card, the viewer and their controls are built once.

### Rules of a modal viewer

1. It is a `<dialog>` in the shadow root, shown with `showModal()`. The top layer and the inert page come from the browser. The dialog fills the viewport and has no look of its own. A backdrop element inside it takes the press and the fade.
2. The attribute is the state. A press changes it, the render opens or closes the dialog, and then the event fires.
3. Escape is the dialog's `cancel` event. Nothing listens on `document`.
4. Opening moves focus to the control that closes the viewer. The wrapper inside the dialog has `tabindex="-1"`, so a press on something that is no control leaves focus in the viewer. WebKit gives a pressed button no focus, so the element sets it where it matters.
5. Closing moves focus to the control that opens the viewer, when focus was inside. That control is named and not remembered, because a host can open the viewer from anywhere.
6. A control that replaces another takes its focus before the other is hidden.
7. A held Enter presses once. Without that, the key that opens the viewer also presses the control that focus moves to.
8. Tab stays in the viewer. From the last control it goes to the first, and Shift+Tab goes back. A native dialog alone lets focus out to the browser's own controls at either end, so the element moves it there.
9. The page does not scroll. `overflow: hidden` goes on `<body>` when the first viewer opens. When the last one closes, the inline `overflow` found then comes back, with its priority, also when it is set by its longhands or holds a `var()`.
10. Disconnecting closes the viewer, without an event.

### Triage of reference behaviors

| | Behavior | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| A01 | `streamSrc` defaults to a capture in `public/` | Asks for `/agent-desktop.webp` | No default. The fixtures use a drawn image and clip | drop | `reference.spec.ts`; port test |
| A02 | No address | The card shows a drawn window, the viewer an image without a source | The drawn window in both, without the address and the letter that name a third-party site | fix | SCREEN-05, with both results |
| A03 | An address that fails | A broken image in both | The drawn window in both | fix | SCREEN-05, with both results; port test |
| A04 | The header comment promises a badge on the card | There is none | None | match | `reference.spec.ts` |
| A05 | The time counts interval ticks | One tick in a minute shows `00:01` | Read from the clock: `01:00` | fix: a wrong time | SCREEN-03, with both results |
| A06 | The count runs on while the viewer is closed, and starts over with each recording | As read | Same | match | SCREEN-01, SCREEN-02 |
| A07 | Nothing is reported | No callbacks | `open-changed`, `recording-changed` | fix | Port tests |
| A08 | The viewer is a portal with `role="dialog"` | Focus stays on the card's button behind it, and is not returned | Native modal dialog | fix | `reference.spec.ts`; port tests |
| A09 | Escape is a listener on `document` | Closes the viewer | The dialog's `cancel` | match in effect | SCREEN-04 |
| A10 | Closing empties `body.style.overflow` | A value the page had set is lost | It comes back | fix | SCREEN-08, with both results; port tests |
| A11 | "Teach a task" and "End" replace each other | The pressed one is unmounted and focus is on the page | Focus moves to the other | fix | `reference.spec.ts`; port test |
| A12 | The Open button shows only under the pointer | Invisible with keyboard focus | Shows then too | fix | `reference.spec.ts`; port test |
| A13 | The card is a `div` with a click handler | As read | Same. The Open button is the keyboard path | match | SCREEN-04 |
| A14 | The drawn pointer | Always, but not while loading | With `cursor` | fix: it shows a position the agent's pointer does not have | SCREEN-07; port test |
| A15 | The real pointer is hidden over the viewer's screen, also while loading | As read | Same, with `cursor` | match | SCREEN-07 |
| A16 | `alt=""`; a video is muted, loops, plays inline and by itself, and in both places | As read | Same | match | SCREEN-05 |
| A17 | The frame is 2964 by 1856 and the media covers it. In the viewer it is bounded by the viewport | As read. At 375px, `90vw` is wider than the panel, which cuts it off | Same | match | Screenshots |
| A18 | The viewer leaves without an animation | As read | Same | match | None |
| A19 | Motion | Card 380ms, backdrop 180ms, panel 240ms, hover 150ms, spinner and badge dot 1100ms | Same | match | Motion tests |
| A20 | Reduced motion | The global cap of 0.01ms | Same, through the shared foundation | match | SCREEN-10 |
| A21 | A `mounted` flag for server rendering | As read | None | drop | None |

### Inks

Contrast of the tokens on the surface each text has. Below 4.5 fails.

| Text | Theme | Upstream | Port |
|---|---|---|---|
| The time, `text-red` on `bg-red-tint` | light | 3.5 | 14.1, default ink |
| | dark | 4.0 | 11.8, default ink |
| "End", white on `bg-red` | light | 4.0 | 4.7, `--theme-bui-text-on-status` |
| | dark | 3.3 | 5.7, the same |
| "Open", white on `bg-accent` | light | 3.6 | 5.2, `--theme-bui-text-on-status` |
| | dark | 2.9 | 6.5, the same |
| "Open" under the pointer, white on `bg-accent-ink` | light | 4.8 | 4.8, `--theme-bui-accent-contrast` |
| | dark | 1.9 | 8.7, the same |

The mark in "End" and the icon in "Open" take the ink of their text, as upstream's do.

### Tokens

New global tokens: the colors `gray-187`, `gray-187-a18`, `black`, `black-a60`, `black-a75`, `white-a18` and `white-a70`, the sizes `size-unit-150`, `-340` and `-960`, `radius-16`, `motion-duration-240` and `shadow-pointer`. One theme token is new, `surface-backdrop`, which is darker in the dark theme. The connecting state, the layer over the card and the drawn pointer look the same in both themes, so the stylesheet reads their global tokens directly.

### Visual comparison

`visual.spec.ts` compares both sides within one Chromium run, in light and dark, at 375px and 1280px, in every state of its `states` list: the fixture frame, or the whole page with the viewer open. The cases without the viewer match pixel for pixel, once the port's texts have the reference's inks. The accepted differences:

- **The inks above**, for contrast. Each text is first checked: its ink is the reference's, or one of those.
- **The address and the letter in the reference's drawn window.** They are made transparent, because the port leaves them out.
- **The focus ring.** The port moves focus to a control when the viewer opens and the reference does not, so focus is taken off on both sides.
- **With the viewer open, up to 3 per channel.** Chromium rounds the translucent backdrop and the panel's shadow a step apart in the top layer, as in decision 0014. Nearly all of these pixels differ by 1.
- **With the viewer open at 375px, up to 60 pixels of the panel by up to 60 per channel.** The image's height puts the panel on a fraction of a pixel, and the curves of its bottom corners, of the screen's and of the buttons are anti-aliased apart. The largest seen was 52.
- **Three pixels of the viewer with the long name at 1280px, on Linux only.** In the light theme two at the end of the End button, x 1207 and y 122 to 123, by up to 6 per channel. In the dark theme one at the panel's bottom right corner, x 1252 and y 691, by up to 4. CI showed exactly those. Chromium anti-aliases a curve in the top layer a shade apart there, as in decision 0014. The allowance covers those pixels in that state and no others.

The viewer without media, and with media that fails, is not compared: upstream shows a broken image there.

## Rationale

The connecting state covers the visible screen and not the box that gives the screen its size, because at 375px that box is the wider of the two and the spinner would be off center.

The scroll lock counts open viewers. Two instances can be open at once, and each would otherwise put back what it found, which for the second is `hidden`.

## Regression check

`pnpm verify agent-screen`. The specs are in `tests/components/agent-screen/`, and `tests/consumer/types/agent-screen.ts` checks the declarations.
