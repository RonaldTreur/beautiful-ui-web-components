# 0007 · ApprovalCard port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-21
- **Issue:** #7
- **Kind:** decision, with fixes and documented differences

## Context

Plan P02 and P04. Upstream's [ApprovalCard](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/ApprovalCard.tsx) asks questions one at a time. It takes `questions`, `labels`, `onSubmitted(answers)`, `onAnswerChange(questionIndex, answer)`, `resettable` and an unused `variant`. It renders [GlideMenu](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/GlideMenu.tsx) for each question's options and the [Button](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/atoms/Button.tsx) atom for Skip and Continue. The host contract is the provisional one in issue #7. This record triages every reference behavior as match, fix or drop, and records the choices the issue leaves open.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. The route logs upstream's two callbacks in the port's event shape, so `scenarios.spec.ts` checks the change events of both sides, counts included. Where the sides differ, `expected.ts` keeps the observed reference result beside the approved expectation, and the test checks each side against its own value. `reference.spec.ts` keeps the reference-only observations below true.

## Decision

### Host contract

- `setQuestions(questions: ApprovalQuestion[])` supplies at least one question, in upstream's shape `{ q, type: 'radio' | 'check', options: string[] }`. The element keeps a copy. Before the first call it shows nothing.
- Replacing the questions starts over: every answer and typed text is cleared, a pending radio advance is canceled, the counter shows 1 of the new count, and the first question shows without sliding. The same call shows the card again after it was sent or dismissed. No event fires.
- **Focus on replacement:** if focus was anywhere inside the element, it moves to the first question, which is a group named by its text and focusable from script. Otherwise focus stays where it is. Focus moves before the old nodes are hidden, so it never falls to the page.
- `setLabels(labels: Partial<ApprovalCardLabels>)` overrides any visible string or accessible name: upstream's `skip`, `continue`, `send`, `customPlaceholder` and `sentMessage`, and the strings upstream hard-codes, as `dismissLabel` ("Dismiss"), `previousLabel` ("Previous question"), `nextLabel` ("Next question"), `customLabel` ("Custom answer") and `stepSeparator`. Each call starts from the defaults, so a label left out reverts. Focus and typed text stay. No event fires.
- `stepSeparator` defaults to `/`. Upstream writes `` `${qi + 1} / ${n}` `` with one span per character in an inline flex box, where the spaces collapse, so it shows `1/3`. The port's default shows the same, and a space in a custom separator is kept, so `' of '` reads `1 of 3`.
- Both methods throw a `TypeError` for input of the wrong shape, including an empty array, an option that is not a string, an option label that shows no text (only white space and characters that render as nothing, as decision 0005 defines blank), an array with holes, an unknown type or an unknown label name, and keep the state they had. Each label names its option's button, so a blank one would make an unnamed control. Both work before or after connection, once the element is defined.
- `answer-change` carries `{ questionIndex, answer }`, the indexes of the question's selected options in the order the user picked them. It fires once each time the user changes the selection: by choosing an option, or by typing into a radio question's field, which clears its choice. Choosing the option already selected changes nothing and fires nothing.
- `submitted` carries `{ answers, customAnswers }` and fires exactly once. `answers` keeps upstream's shape, question index to selected option indexes, and has every question, `[]` for one without a selected option. `customAnswers` maps the index of each question whose field holds more than white space to its text as typed. It carries the latest selection of every question, however it is sent: Send, Enter in the field on the last question, or the radio timer on the last question.
- `dismissed`, with detail `null`, is new. It fires when the user closes the card with its close button or with Skip on the last question, which is upstream's own way to close it. Nothing is sent. The element then shows nothing until `setQuestions()` is called again. Upstream tells its host nothing when the card closes, so a host could not know.
- All three bubble, are composed and cannot be canceled. The details are new objects, so a listener cannot change the element's state through them. State and DOM are settled before each event is dispatched, so a listener that replaces the questions or removes the element sees a settled element, and a timer it cancels stays canceled.
- `addEventListener()` and `removeEventListener()` have overloads that give each event its detail type. `ApprovalCardEventMap` lists them.

### Demo controls

Upstream's card has two buttons that belong to its demo page, not to a host:

- **"Open approval"** replaces the card after Dismiss, and shows it again with its state. A host decides whether a dismissed approval comes back, so the port drops the button and fires `dismissed`. The host shows the card again with `setQuestions()`, which starts over.
- **"Start over"**, shown after sending when `resettable` is true (upstream's default), clears every answer and shows the first question. Whether an approval can be answered again is the host's decision, so the port drops the button and the `resettable` prop. `setQuestions()` does the same.

The catalog page shows both through the host API: a "Start over" page button calls `setQuestions()`, and the page says when the card was sent or dismissed. The reference route sets `resettable` to false by default, so both sides show the same sent row; `?resettable=true` shows upstream's button.

### Identity, focus and update model

- **Identity:** questions are addressed by index, and so are the options of a question, as upstream addresses answers. A question keeps its node while the questions have one at its index, and so does each option. Replacing the questions with more or fewer removes or adds nodes only past the old ends; the track and the option lists are never cleared.
- **Inactive questions** are `inert` and `aria-hidden`, so neither the keyboard nor a screen reader reaches them. Upstream gives their controls `tabIndex={-1}` and the question `aria-hidden`, which leaves a focused control focused inside a hidden question.
- **Focus on navigation:** when the question shown changes, focus on a control of the old question, or on a footer button that the new question disables, moves to the new question, which a screen reader announces by its text. Focus elsewhere stays. Upstream leaves focus on the old, now hidden, control.
- **Focus on sending:** focus inside the card moves to the sent message, a row focusable from script. Upstream unmounts the card and focus falls to the page.
- **Focus on dismissal:** focus inside the card leaves the element. The host decides where it goes, as it decides what replaces the card.
- **Update model:** the template is cloned once. `render()` reconciles the question nodes and applies labels, questions and phase. Later changes go through `reconcileQuestions()`, `updateQuestions()`, `updateOptions()`, `updateFooter()`, `updateLabels()`, `updatePhase()` and `syncSlide()`. A field's value is written only when it differs, so typing never loses its caret.
- **Slide:** as upstream's `sync()`, the viewport takes the active question's `offsetHeight` and the track moves by its `offsetTop`. The transitions apply once the user has moved between questions, and not under reduced motion, as upstream's `animate` state. A `ResizeObserver` on the questions syncs again when one changes size, such as when a narrower host wraps its text. Upstream measures only after its own state changes, so a resize leaves its viewport cut off until the next answer.
- **Viewport clipping:** `overflow: clip` instead of upstream's `overflow-hidden`. It paints the same, but focus cannot scroll it. In Firefox, Tab from the last option to the field of the third question scrolls upstream's viewport by 32px, so the question slides partly out of view; `fill()` in any engine does the same and empties the card.
- **Step counter:** one span per character, as upstream's RollingDigits. A changed character becomes a one-character window over a column of the old and new one, which shifts two frames later and settles after 400ms: up when the step grows, down when it shrinks. That roll runs only when motion is allowed: under reduced motion the new text shows at once. The outgoing character is `aria-hidden`, so the counter reads `2 / 3` and not upstream's `1 2 / 3` while it rolls.
- **Detaching** cancels a pending radio advance, the counter's frames and timer, the `ResizeObserver` and every listener. The advance stays due: reconnecting starts it again with its full 480ms, so a detached element sends nothing and a reconnected one moves on once.

### Gliding row highlight

GlideMenu now has two callers. Its contract is the same in both: one `aria-hidden` element per menu, moved to the row under the pointer (`mouseover`) or with focus (`focusin`), and hidden by `mouseleave` and by `focusout` to outside the menu. So it moved from SearchList to `packages/ui/src/internal/glide-highlight.ts` as `GlideHighlight(menu, highlight, rowSelector)`, with `connect()`, `disconnect()` and `reset()`. Each component keeps the highlight's CSS, because upstream gives each caller its own inset and radius. SearchList's behavior is unchanged, and its tests pass unchanged. In ApprovalCard the typed-answer row is a row too, as upstream marks it `data-menu-row`.

### Triage

| Behavior | Upstream at d89776f | Reference, observed | Port | Mark | Check |
|---|---|---|---|---|---|
| A radio answer moves on after 480ms | `setTimeout(…, 480)`, line 234 | Five, then the second question | Same | match | APPROVE-01 |
| Checkbox answers wait for Continue | No timer for `check`, line 233 | Chocolate chips, Sprinkles: stays, Continue enabled | Same | match | APPROVE-01 |
| Change events for APPROVE-01 | `onAnswerChange` in the state updater, line 228 | `{0,[1]}`, `{1,[0]}`, `{1,[0,2]}`: 3 | Same 3 | match | APPROVE-01 |
| Back, revise and send | `goTo` clears the timer, line 204; Send reads current state | Latest selection of every question, 6 changes, one payload | Same, plus `customAnswers: {}` | match | APPROVE-02 |
| Typed answer on the last question, sent with Enter | `onSubmitted(answers)` only, line 211 | 2 changes; `{"answers":{"0":[1],"1":[2],"2":[]}}`, no typed text | 2 changes; same `answers`, `customAnswers: {"2":"Farmers markets"}` | fix | APPROVE-03 |
| Radio answer on the last question, sent by the timer | The timer's `send()` closes over the render before the click, line 235 | 3 changes; `{"answers":{"0":[1],"1":[2]}}`, the last answer missing | 3 changes; `answers` includes `"2":[2]` | fix | APPROVE-04 |
| Questions never touched | Absent from `answers` | `{}` when nothing was chosen | Every question, `[]` if none | fix | Payload test |
| Host replaces the questions while an answer waits | Answers keyed by index survive; the timer survives | The new first question shows "Whipped cream" pressed; Continue enabled; the old timer moves to the new second question; focus on the page | Answers reset, timer canceled, stays on the first question, focus on it | fix | APPROVE-05 |
| Choosing the selected radio option again | `onAnswerChange` on every click | Two identical events | One; the timer restarts, as upstream's | fix | Port and reference specs |
| Typing into a radio question | Clears the choice without `onAnswerChange`, line 360; the timer stays | The choice clears silently, then the timer moves on or sends while the user types; on the last question it sends `{}` | Fires `answer-change` with `[]` and cancels the advance | fix | Port and reference specs |
| A radio choice clears the typed answer | `setCustom(…"")`, line 232 | As read | Same | match | Port spec |
| `hasAnswer`: an option or non-blank text | Line 176 | As read | Same | match | Payload test |
| Enter in the field advances once there is an answer | Line 363 | As read | Same, and not while an input method composes | fix | Keyboard and composition tests |
| Skip | Next question; on the last, closes the card, line 408 | As read; nothing sent | Same, and fires `dismissed` | fix | Dismissal test |
| Dismiss | `setOpen(false)`, line 282 | Only "Open approval" remains; focus on the page | Shows nothing, fires `dismissed`, focus leaves the element | fix | Dismissal test |
| "Open approval" | Demo control, line 252 | Shows the card again with its state | Dropped; the host calls `setQuestions()` | drop | Reference spec |
| "Start over" | `resettable` (default true), line 267 | Clears answers, first question | Dropped; the host calls `setQuestions()` | drop | Reference spec |
| Inactive questions | `aria-hidden`, `tabIndex={-1}`, `pointer-events: none`, opacity 0 | Focus stays on a hidden option after a radio advance | `inert` and `aria-hidden`, opacity 0 | fix | Focus test |
| Focus after the question changes | Not handled | Stays on the hidden control | Moves to the new question | fix | APPROVE-01, focus test |
| Focus after sending | Card unmounts | Falls to the page | Moves to the sent message | fix | APPROVE-02 |
| Question has no name | A `div` with the question text | No group | A group named by its text | fix | Accessible names test |
| Focus in the typed-answer field | `outline-none`; only GlideMenu's highlight shows it, and `mouseleave` hides that while the field keeps focus | Tab into the field, then move the pointer over and off the menu: the focused field shows nothing | The row takes the highlight's colour while its field has keyboard focus | fix | Focus-indicator test; screenshots |
| Viewport scrolled by focus | `overflow-hidden` | Firefox: Tab into the third question's field scrolls it by 32px | `overflow: clip` | fix | Scroll test |
| Resize after layout changes | Measures only on state changes | — | `ResizeObserver` | fix | Narrowing test |
| Counter text while rolling | Both characters in the tree | `1 2 / 3` | `2 / 3`, outgoing hidden | fix | Scenarios read `2 / 3` on both after settling |
| Counter separator spaces | `' / '`, collapsed in inline flex | `1/3` | Default `/`, same look; custom spaces kept | match | Screenshots |
| Hard-coded names | Dismiss, Previous question, Next question, Custom answer | As read | Labels, same defaults | fix | Labels test |
| Default questions | `questions = QUESTIONS`, line 143 | The three demo questions | Nothing until `setQuestions()` | drop | Port spec |
| `variant` prop | Accepted and unused, line 154 | No effect | Not ported | drop | — |
| Slide | 360ms `cubic-bezier(0.22, 1, 0.36, 1)` on height, transform and opacity, line 57 | Starts after the first state change; off under reduced motion | Same timing; starts at the first question change | match | `motion.spec.ts` |
| Counter roll | 350ms `cubic-bezier(0.4, 0, 0.2, 1)`, two frames, 400ms, lines 56–95 | As read | Same, when motion is allowed | match | Screenshots after settling |
| Counter under reduced motion | RollingDigits does not read the motion preference, lines 68–95 | With a paused clock, right after Next the counter reads `12 / 3`: the old digit stays until the roll's frames and 400ms timer run | No roll: `2/3` at once | fix | Reduced-motion counter test in `port.spec.ts` |
| Card entrance and sent row | `fade-up` 380ms, `pop-in` 260ms | As read | Same keyframes from `keyframes.css` | match | Screenshots |
| Highlight | GlideMenu, 220ms and 150ms | As read | Shared `GlideHighlight` | match | Hovered and focused screenshots |
| Continue and Send text, dark theme | `text-white` on `--accent` | axe: 2.89:1, below AA's 4.5:1 for 13px | `--theme-bui-accent-contrast`, now `--canvas` in dark | fix | axe in both themes; screenshots |
| Sent message, light theme | `text-green` on `--green-tint` | axe: 3.24:1, below 4.5:1 for 12.5px | New `--theme-bui-status-success-text`: `--ink` in light, `--green` in dark | fix | axe in both themes; screenshots |
| Reduced motion, slide | Upstream's `sync()` skips the slide | — | Same, and `base.css` caps every other motion at 0.01ms | match | Reduced-motion tests |
| Detaching while an answer waits | Unmounting clears the timer and the state | — | Timers, frames, observer and listeners stop; the advance restarts on reconnect | fix | Detaching test |
| Page text styles the element does not set | Inherited | — | Same as decision 0005: family and size are set, `font-style` and others inherit | match | THEME-01 |

The contrast fixes, the focus fixes and the counter's reading are improvements under plan section 5, step 6, not data fixes. The issue requires the catalog to pass an automated accessibility check with every control named, which upstream's two inks fail. Each takes a colour of upstream's own palette: the canvas, which upstream already uses for text on the ink, and the ink.

`--theme-bui-accent-contrast` existed already in the inventory, for Button's `accent` variant, and was white in both modes. Its dark value is now the canvas. No component read it before this one.

### Visual comparison

`visual.spec.ts` screenshots the fixture frame on the reference and the catalog in the same Chromium run, in light and dark, at 375px and 1280px, in six states: the first question, two checkboxes selected, a typed answer, sent, a hovered option and a keyboard-focused option. Each state waits for the slide and the counter's roll to end.

Two texts are drawn in other inks on purpose: Continue and Send in the dark theme, and the sent message in the light theme. Each side is first checked for its own computed colour. Then, for the screenshot only, the port's located text alone is drawn in the reference's ink, so every other pixel must still match. With that, the cases match pixel for pixel, with two accepted differences. Each is a rectangle of the frame, a number of pixels and a channel limit; every other pixel must match exactly:

| Cases | Rectangle | Allowed | Reason |
|---|---|---|---|
| Typed answer, both themes and widths | The typed-answer row: the field's box with the row's padding | 80 pixels, 4 channel units | The port paints the row in the highlight's colour while its field has keyboard focus, so focus stays visible when the pointer leaves (see the triage). Over the highlight, which has the same colour and corners, the rounded edges blend a little differently: about 47 pixels by up to 3 units |
| Focused option, both themes and widths | The focused option's box, grown by 4px: its focus ring | 8 pixels, 80 channel units | In one full run of the suite in all three browsers, Chromium anti-aliased the four top corner pixels of the ring differently, by up to 68 units, while every other pixel of the ring matched. The case passed 60 of 60 runs alone. Both sides set the same ring, radius and offset, so this is rasterisation, not geometry. The cause was not found |

The typed-answer state focuses the field from script without scrolling and types, on both sides. Playwright's `fill()` and `click()` scroll the field into view, which scrolls upstream's viewport and empties its card (see the triage). Each state waits until no animation runs on either page before its screenshot.

### Fixtures and tests

- The reference route `approval-card/` renders upstream's component with the dataset from `tests/components/approval-card/dataset.ts`. Its adapter logs `onAnswerChange` and `onSubmitted` as `answer-change` and `submitted` entries in the port's shape, in plain DOM outside React, so the counts are upstream's. `window.approvalCardFixture.setQuestions()` re-renders the same instance with `flushSync`, as a host would.
- Upstream's Button atom needs `class-variance-authority` 0.7.1 (Apache-2.0), `clsx` 2.1.1 and `tailwind-merge` 3.6.0 (both MIT), the versions upstream's lockfile pins. They are dependencies of the reference app only and never reach the package. The reference app's tsconfig turns off `verbatimModuleSyntax`, because that atom imports a type without `import type` and upstream is frozen.
- `apps/catalog/approval-card.html` is the demo, the fixture and the documentation example. Its theming examples override the text tokens with the surface, so each overridden card keeps its contrast in both themes and the whole page passes axe.
- `tests/drivers/approval-card.ts` opens either side with the same options. Assertions use roles and accessible names. Playwright's clock stands in for the page's timers where a step must fall inside 480ms.

## Rationale

The host needs every answer the user gave, so a payload that drops the last radio answer, or the typed text, misreports data the host needs, and the port fixes both. Upstream's stale answers on replacement, and its timer moving the new questions on, would show a user answers they never gave, so replacement starts over. A host also needs to know when the user closes the card, so dismissal is an event. The demo buttons decide what happens after an approval, which is the host's decision, so they become the host's calls.

Event counts follow real changes, because a host that logs or syncs each `answer-change` should not see changes that did not happen. Typing into a radio question does change its selection, so it now fires.

## Regression check

- `tests/components/approval-card/scenarios.spec.ts`: APPROVE-01 to APPROVE-05 on both sides, with each side's events, counts and focus, and refusal of unknown options.
- `tests/components/approval-card/motion.spec.ts`: the slide paused at 180ms of 360ms, with the same geometry on both sides; its normal end; and reduced motion reaching the settled state at once.
- `tests/components/approval-card/port.spec.ts`: axe in both themes, asking and sent; accessible names; labels; refusal of bad input; copies; data before connection; event rules and snapshots; exactly one submission; dismissal; focus rules and keyboard order; Enter during composition; following the question's height when narrowed; the counter's new step at once under reduced motion; stable nodes through every update; repeated option labels; wrapping questions; no scroll from focus; cleanup on detaching and one event per action after reconnecting; reduced motion; THEME-01.
- `tests/components/approval-card/reference.spec.ts`: the reference-only observations above.
- `tests/components/approval-card/visual.spec.ts`: the 24 paired screenshots in Chromium.
- `tests/consumer/types/approval-card.ts`, compiled by `tests/tooling/declarations.spec.ts`: typed event details without casts.
- `pnpm verify approval-card` runs all of these with the type check, lint, build and the rest of the suite.
