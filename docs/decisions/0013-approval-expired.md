# 0013 · ApprovalExpired port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-22
- **Issue:** #29
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [ApprovalExpired](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/ApprovalExpired.tsx) is one approval request that can lapse. A strip above the card says why it was asked, the footer counts down, and Decline and Approve answer it. Expired, timed out or failed, the strip says what became of it and the footer has one button. Approved or declined, the card folds to one line with Undo. Its question, amounts and every label are fixed in its source. It takes one prop, `variant`, and has one callback, `onVariantChange`. The host contract is the provisional one in issue #29. This record triages every reference behavior as match, fix or drop, and records the choices the issue leaves open.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. Where the sides differ, `expected.ts` keeps the observed reference result beside the approved expectation, and the test checks each side against its own value. `reference.spec.ts` keeps the reference-only observations below true.

## Decision

### Host contract

- `status`, an attribute reflected by the `status` property: `waiting`, `sending`, `expired`, `timed-out`, `failed`, `approved` or `declined`. The host may set it at any time. That shows the state at once and fires no event.
- The element sets `status` itself on these actions and then fires one event for each:

  | Action | New `status` | Event | Detail |
  |---|---|---|---|
  | Approve, or Enter, while `waiting` | `sending` | `approve-requested` | `null` |
  | Decline, or Escape, while `waiting` | `declined` | `decline-requested` | `null` |
  | The one action while `expired` or `timed-out` | `waiting` | `recovery-requested` | `{ from }` |
  | The one action while `failed` | `sending` | `recovery-requested` | `{ from }` |
  | Undo | `waiting` | `undo-requested` | `{ from }` |
  | The countdown reaches zero | `expired` | `countdown-ended` | `null` |

  It never leaves `sending` by itself: the host sets `approved` or `failed`.
- `heading`, an attribute reflected by the `heading` property: the question, shown as text.
- The `detail` slot is the line below the question, and the `icon` slot the glyph in the tile beside them.
- `expires-at`, an attribute reflected by the `expiresAt` property: a time in milliseconds since the epoch. While the card waits, the footer counts down to it as `m:ss` and turns urgent in the last 5 seconds. Without it no countdown shows and nothing expires by itself. `expiresAt` then reads `NaN`, as `valueAsNumber` does for an empty field.
- `setLabels(labels: Partial<ApprovalExpiredLabels>)` overrides every other visible string and accessible name: the label and text of the four strips, the three recovery actions, Approve, Decline, Undo, the text before the countdown, the sending text, the "asked at" line, the two folded lines and the card's name. Each call starts from the defaults. It throws a `TypeError` for anything but an object, an unknown label name, a value that is not a string or a label that shows no text, and keeps the labels it had. It works before or after connection, once the element is defined.
- Events bubble, cross shadow roots and cannot be canceled. Each detail is a new object. The status and the DOM are settled before an event is dispatched, so a listener that reads `status` sees the new one. The types are declared as ApprovalCard's are: `ApprovalExpiredEventMap` with typed `addEventListener()` and `removeEventListener()` overloads.
- The element is as wide as its container, up to 380px, as upstream's root is.

### Choices the issue leaves open

- **A value that is not a status** shows `waiting`, as a missing one does. The attribute keeps what the host wrote. An attribute cannot refuse a value.
- **A time that has passed.** `expires-at` in the past ends the countdown at the next turn of the clock, not while the attribute is set, so `countdown-ended` never fires before the host that set it can listen. The same holds for a card that returns to `waiting` with a time that passed meanwhile, by the host's hand, by Undo or by a recovery action: the event of that action comes first, so a host that gives the card more time in its listener keeps it waiting.
- **Each time ends once.** After `countdown-ended`, that `expires-at` is spent. A card that waits again, after Ask again or Undo or by the host's hand, shows no countdown and does not expire until the host sets another time. Otherwise the recovery action would send the card straight back to `expired`. A host that wants upstream's 12 seconds again sets a new time in its `recovery-requested` listener, as the catalog fixture does.
- **The countdown runs only while the card waits.** Time that passes in another state is not held back: a card that waits again shows what the clock leaves.
- **The time left** is rounded up to the whole second, so the footer reads `0:01` until the moment it expires and never shows `0:00` for a second, as upstream's last tick does not. Minutes show from 60 seconds, as `1:05`. More than an hour is not promised.
- **Default labels** are generic: "Why · This needs your approval", "Expired · Nobody answered in time", "Timed out · The request was put on hold", "Failed · The approval could not be sent", "Ask again", "Resume", "Retry", "Approve", "Decline", "Undo", "Expires in", "Sending…", "Asked earlier", "Approved", "Declined", and "Approval request" for the card's name. The fixture passes upstream's text.
- **The "asked at" line** is one label, since the host knows the time and how to write it. Upstream sets the figures of its "2:41" in the mono face. The port does that for each run of figures in the label, so a host's "Asked at 2:41 PM" looks as upstream's does.
- **Without slotted content** the tile, or the detail line, takes no room.
- **Where focus goes when the card folds:** to the folded line, not to Undo. A person who pressed Enter or Space to answer would otherwise have their finger on the button that takes the answer back.

### Identity, focus and update model

- `render()` builds nothing: the template holds the whole structure. The four strip lines, the two footer texts, the two sets of buttons and the folded line are all there, and a state shows and hides them. Showing a part again starts its entrance again, as mounting it does upstream. Later changes go through `updateStatus()`, `updateStatusLabels()`, `updateLabels()`, `updateHeading()`, `updateSlots()`, `updateCountdown()` and `syncHeight()`, each of which writes only what it changes.
- **Identity rule.** The element has no list of data. Every node stays for the element's life: the card, each button and each text keep their nodes through every state and every `setLabels()`. The one exception is the inside of the "asked at" line, which is rebuilt when that label changes. It holds no control.
- **Focus.** Before a state hides or disables the control that has focus, focus moves to the card, or to the folded line when the card folds. It moves first, so it never falls to the page. Focus on a control that stays, on slotted content while the card shows, or outside the element is left alone.
- **A held key** is ignored. This follows from the focus fix: after Undo by a held Enter, focus is on the card, where the repeating key would approve at once.
- **One timer.** The countdown sets one timeout for the next whole second and reads the clock when it runs. A change of `status` or `expires-at` clears it.
- **Detaching** clears the timer, disconnects the resize observer and removes the listeners. A detached element fires nothing. Reconnecting counts down to the same time, and a time that passed meanwhile ends then, once.
- **Reduced motion.** The height does not ease and the entrances only fade, in the capped duration, as upstream's own rules have it. The disc does not wait its 60ms.

### Triage

| Behavior | Upstream at d89776f | Reference, observed | Port | Mark | Check |
|---|---|---|---|---|---|
| States | `waiting`, `sending`, `expired`, `timedout`, `failed`, `approved`, `declined`, line 25 | As read | The same seven; `timed-out` as an attribute value | match | EXPIRED-01; port spec |
| What the host is told | One callback with the name of the tab shown, lines 31–39, 133–138. Five tabs for seven states | Decline logs "Approved". Approve logs nothing, as sending is the "Waiting" tab. Retry logs "Waiting". The host's own changes are logged back | Five events that say what the person asked for, with the state it was asked in. Nothing for the host's own changes | fix | EXPIRED-01, EXPIRED-02; port spec |
| Callback on mount | The effect runs at mount, lines 135–138 | `variant-change {"variant":"Waiting"}` | No event without an action | drop | Reference spec; port spec |
| Host sets the state | The `variant` prop, followed in an effect, lines 139–145; no way to `sending` or `declined` | As read | `status`, all seven, shown at once | fix | Port spec |
| Self-running script | Plays nine steps until the first pointer or key event, lines 55–65, 157–172, with a pressed look on the button it "presses" | Expired after 3.2s, back to waiting after 2.8s more; stops at a pointer event | Not ported: a demo of the gallery | drop | Reference spec |
| Countdown length | Always 12 seconds, line 28, again on each entry to `waiting`, line 128 | `0:12` after each Ask again, Resume and Undo | To the time in `expires-at`. The fixture's page sets 12 seconds each time | match, host-supplied | EXPIRED-01, EXPIRED-03 |
| What the countdown counts | The ticks of a one-second interval, lines 148–152 | When the clock jumps 5 seconds and one tick runs: `0:11` | The clock, read each second: a late timer shows the right time | fix | Reference spec; port spec |
| Countdown format | `0:` and two digits, line 304 | `0:12` to `0:01` | `m:ss`, the same below a minute | match | EXPIRED-03; port spec |
| Urgent | `left <= 5`: the time and the clock glyph turn orange, line 206 | From `0:05` | Same | match | EXPIRED-03; screenshots |
| The countdown ends | `left === 0` goes to `expired`, lines 153–155 | Expired at the twelfth second | Same, with `countdown-ended` | match | EXPIRED-01 |
| Approve | `sending`: both buttons disabled, "Sending order…" shimmers, lines 175–179 | As read | Same, with `approve-requested` | match | EXPIRED-02, EXPIRED-04 |
| Approval by itself | `approved` 900ms after Approve, line 178 | As read | Never. The host sets `approved` or `failed`. The fixture's page does it after 900ms | drop | Reference spec; port spec |
| Decline | Folds to the declined line, lines 180–183 | As read | Same, with `decline-requested` | match | EXPIRED-02 |
| Undo | Back to `waiting`, line 253 | As read | Same, with `undo-requested { from }` | match | EXPIRED-01, EXPIRED-02 |
| The one action | From `failed` it sends again; otherwise back to `waiting`, lines 184–188 | As read | Same, with `recovery-requested { from }` | match | EXPIRED-01 |
| Enter and Escape | Only while waiting. Enter approves unless on a button other than Approve; Escape declines, lines 190–202 | Enter on the card approves, Enter on Decline declines, neither key answers while sending | Same. Upstream has nothing else in the card to press Enter on. In the port a host can slot a link into the detail: Enter there is the link's own | match | EXPIRED-02, EXPIRED-04; port spec |
| Focus when its control goes | Nothing | On the page after Approve, Decline, Undo and each recovery action. It stays on the card after Enter on the card, until the card folds | To the card, or to the folded line | fix | EXPIRED-01, EXPIRED-02; reference spec; port spec |
| A held key | No check of `repeat` | Focus is lost, so a repeat reaches nothing | Ignored, since focus now stays in the card | fix | Port spec |
| The card | `role="group"`, named, in the tab order, `aria-keyshortcuts="Enter Escape"` only while waiting; Approve has `aria-keyshortcuts="Enter"`, lines 274–277, 334 | As read | Same; the name is a label | match | Port spec |
| Live region | `aria-live="polite"` around everything, the countdown included, line 236 | As read | Same. What assistive technology should hear of a countdown is a separate question | match | — |
| Tile | A fixed truck glyph, hidden from assistive technology, lines 81–92 | As read | The `icon` slot, hidden the same way. The fixture slots upstream's glyph | match, host-supplied | Screenshots |
| Texts | Fixed in the source | As read | `heading`, the `detail` slot and labels. Generic defaults | drop | Port spec |
| Strip, card, footer, folded line | Lines 238–347 | As read | Same sizes, radii, shadows and spacing | match | Screenshots |
| Height | Eases 260ms `cubic-bezier(0.23,1,0.32,1)` to the measured height, line 233 | As read | Same | match | `motion.spec.ts` |
| Entrances | 220ms on the strip's line, the footer's two halves, the card and the folded line; the disc lands in 280ms after 60ms, lines 212–222 | As read | Same | match | `motion.spec.ts` |
| Clipping | `overflow: hidden` on the frame, line 233 | — | `overflow: clip`. It paints the same, and moving focus cannot scroll the frame while its height eases | match | Screenshots |
| Reduced motion | No height transition; entrances fade, lines 223–228 | The folded line is in place without easing | Same | match | `motion.spec.ts`; port spec |
| Detail, "Expires in", "Asked at" ink | `text-ink-3` at 12px | 2.71:1 in light, 3.08:1 in dark | The muted ink | fix | Port spec, axe; reference spec |
| Folded line and Undo ink | `text-ink-3` at 12.5px | 2.42:1 in light, 3.34:1 in dark | The muted ink | fix | Port spec, axe; reference spec |
| Strip text | `opacity-90` | 4.41:1 for "why" and 3.96:1 for "timed out" in light | Not dimmed | fix | Port spec, axe |
| Expired strip ink | `text-orange` on `bg-orange-tint` | 2.66:1 and 2.43:1 in light; passes in dark | `--theme-bui-status-warning-text`: the ink in light, orange in dark | fix | Port spec, axe |
| Failed strip ink | `text-red` on `bg-red-tint` | 3.48:1 and 3.11:1 in light, 4.27:1 and 3.75:1 in dark | The ink in both themes | fix | Port spec, axe |
| Urgent time ink | `text-orange` on the card | 2.96:1 in light; passes in dark | `--theme-bui-status-warning-text` | fix | Port spec, axe; EXPIRED-03 |
| Sending text ink | Transparent text over a gradient | axe cannot measure it | As upstream, and as LoadingState's label (decision 0012) | match | Screenshots |

### Tokens

Eight global tokens and one theme token are new, each with its inventory row: the 13px, 17px, 36px and 47px sizes, the 60ms delay and the 1800ms shimmer, the 60% and 90% opacities, and `--theme-bui-status-warning-text`, which follows `--theme-bui-status-danger-text` (decision 0011): the ink in the light theme, upstream's orange in the dark one. `--theme-bui-status-warning-tint` and `--theme-bui-status-danger-tint` existed without a consumer and now have one. The two keyframes are the component's own, `bui-approval-expired-in` and `bui-approval-expired-land`; the shimmer uses the shared `bui-shimmer-text`. The buttons restate upstream's Button atom in the component's stylesheet, as ApprovalCard's do.

### Visual comparison

`visual.spec.ts` screenshots the fixture frame on the reference and the catalog in the same Chromium run, in light and dark, at 375px and 1280px, in eight states: waiting at `0:12`, waiting and urgent at `0:05`, sending, expired, timed out, failed, approved and declined. The clock is stopped, every entrance has ended, and the sending text is paused 300ms into its sweep.

For a screenshot the catalog page holds the fixture's card alone, as the reference page does: the comparison takes the page's other cards out first. One of them is the Sending example, whose text shimmers for as long as the page is open. With it on the page, Chromium on Linux draws text that is dimmed with `opacity` without subpixel rendering, anywhere on the page, and with it gone it draws that text as the reference page does. On macOS the comparison passes either way. The component is not involved: a dimmed text in the page itself is drawn the same way.

The inks of the triage are different on purpose. Each side is first checked for its own computed value. Then, for the screenshot only, those texts alone are drawn on the port as the reference draws them: the detail, the countdown's label, the "asked at" line, the folded line and Undo in upstream's subtle ink; the strip's text at 90% opacity; the expired strip in orange and the failed strip in red; and the urgent time in orange. With that, all 32 cases match pixel for pixel, with one accepted difference:

| Cases | Rectangle | Allowed | Reason |
|---|---|---|---|
| Waiting at `0:12`, both themes, both widths | The 20px before the countdown's label | 144 pixels, 64 channel units | The clock glyph has no text to find it by. It takes the footer's ink, which the port darkened (the fix above). In the urgent state both sides draw it orange and it matches |

### Fixtures and tests

- The reference route `approval-expired/` renders upstream's component. Its adapter maps the port's shape to upstream's: a status becomes the `variant` prop by upstream's tab name, and `onVariantChange` is logged as `variant-change {"variant"}`. Upstream has no way to `sending` or `declined` from outside, so tests reach those by a press. The route follows the callback with its `variant`, as upstream's own page does, and stops upstream's script with a pointer event at mount unless `?script=demo` asks for it.
- The catalog page plays the host of upstream's demo: it sets `expires-at` to 12 seconds from now each time the card starts to wait, and sets `approved` 900ms after `approve-requested` or a retry. Both timings are in the shared dataset. `window.approvalExpiredFixture.setStatus()` takes the host's side on both pages.
- The fixture's detail is the host's own markup. It writes the space before the amount as a text node of its own, as upstream's JSX does. In one node with the text, Chromium sets the amount 1/64px further left.
- The port writes the countdown's time as two text nodes, the minutes with the colon and the seconds, as React writes upstream's `0:{seconds}`. In one node, Chromium on Linux measures the time 1/64px narrower. Nothing shows at 1280px. At 375px the footer is too narrow for the countdown, and the clock glyph is squeezed from 12px to under 11px by an amount that follows the countdown's width. At about one width in eight that difference made the glyph 1/64px wider on the port, and its edges were drawn a few shades off: on CI, in the urgent state, where no accepted difference covers the glyph. `visual.spec.ts` now also checks that the countdown and its time are as wide on both sides.
- WebKit on macOS does not focus a button it clicks. Steps that check focus press the button from the keyboard, with focus on it, so they are the same in every engine.
- Two things take longer on CI's Linux than a test may assume, in WebKit most of all. Each is waited for, and none changes an expected value:
  - Upstream disables the button that was pressed, and the browser moves focus off it when it next updates the page: some 80ms later in WebKit on Linux. A scenario waits until focus is at the expected place. The port moves focus itself, in the step that hides the control, and its own focus tests read it at once.
  - WebKit on Linux can take 100ms or more between two frames. A 220ms entrance can end before a test that waits for a frame reads it, so the motion test holds each animation in the step that starts it. Upstream also measures its card a frame after the fonts arrive, half a pixel taller, and eases to that height: the motion test waits for that to end before it makes its change, and does not count what ran before the change.
- In WebKit on Linux a click on upstream's Undo sometimes did nothing while its card eased to the folded height: focus was on Undo, and the card stayed folded. Why was not found; a button that moves under the pointer is the likely cause. EXPIRED-04 waits for the card to rest before each of its two clicks.
- Upstream follows a new `variant` over two renders. A second one set before the last render has run is lost, so the driver waits for each state to show before it sets the next.
- `apps/catalog/approval-expired.html` is the demo, the fixture and the documentation example. It shows a card in each state.

## Rationale

Upstream is a demo: it knows its own question, approves itself and reports only which tab to highlight. A host needs the opposite. It supplies the content and the deadline, hears what the person asked for, and decides what becomes of an approval that is sent, so the 900ms and the 12 seconds move to the fixture. Reporting a declined approval as "Approved" misreports what the host needs, and focus falling to the page loses the person's place, so both are fixed. The inks are changed only where the automated check fails, each to a colour already in the palette. Everything else, each size and timing included, is copied as it is.

## Regression check

- `tests/components/approval-expired/scenarios.spec.ts`: EXPIRED-01 to EXPIRED-04 on both sides, with each side's value where they differ, and refusal of an unknown dataset.
- `tests/components/approval-expired/port.spec.ts`: each row of the contract with its status, its one event and its detail; host-set status from every state to every state; the countdown with a controlled clock, with its urgent change, its end, a time that has passed, a spent time, a time that passed while the card was answered, and a time that is set, changed and removed; focus after each change that removes the focused control; labels and their refusals; heading and slots; stable nodes; event details; axe in both themes with every state; THEME-01; cleanup on detaching and one event per press after reconnecting; and reduced motion.
- `tests/components/approval-expired/motion.spec.ts`: what each change of state moves, held at 130ms, the same on both sides; and reduced motion.
- `tests/components/approval-expired/reference.spec.ts`: the reference-only observations above.
- `tests/components/approval-expired/visual.spec.ts`: the 32 paired screenshots in Chromium.
- `tests/consumer/types/approval-expired.ts`, compiled by `tests/tooling/declarations.spec.ts`.
- `pnpm verify approval-expired` runs all of these with the type check, lint, build and the rest of the suite.
