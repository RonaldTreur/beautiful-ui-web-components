# 0016 · ChatComposer port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-23
- **Issue:** #32
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [ChatComposer](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/ChatComposer.tsx) is a compact chat panel: a header with context tabs and three icon buttons, the last prompt as a bubble with up to two replies below it, and a one-line field with a send button. It is a demo that answers itself. After each send it removes its replies and shows its two fixed ones again on timers. Its tabs and header buttons report nothing.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. The route logs upstream's `onSend` callback in the port's event shape, so `scenarios.spec.ts` checks the events of both sides, counts included. Where the sides differ, `expected.ts` keeps the observed reference result beside the approved expectation, and the test checks each side against its own value.

## Decision

### Host contract

- Attributes, both reflected by properties of the same meaning:
  - `active-tab` (`activeTab`) holds the text of the selected tab. Without the attribute the first tab is selected. With a text no tab has, none is.
  - `prompt` (`prompt`) holds the text in the user bubble. Without it, or with white space alone, the bubble does not show.
- `setSuggestions(texts)` supplies the tabs, an array of strings.
- `setReplies(replies)` supplies the replies, `{ label, sub, time, body, resolving? }` each, in upstream's shape. `resolving: true` shows the reply in upstream's resolving state until a later list gives it without. The element shows the whole list in the scrolling conversation, and never changes it.
- `setLabels(labels)` overrides `placeholder`, `field`, `send`, `new`, `history`, `more`, `conversation`, `replyTime` and `blankReply`. Each call starts from the defaults, so a label left out reverts. `replyTime` is a pattern in which `{time}` stands for the reply's `time`; its default, `for {time}`, is upstream's text.
- Every method throws a `TypeError` for input of the wrong shape and keeps the state it had. Tabs and labels are options the host writes itself: a tab text that shows nothing is refused, as it names the tab's button, and so is a label that shows nothing. A repeated tab text is refused too, since the selected tab is known by its text. Replies are data: a reply whose label shows nothing is shown under the `blankReply` label, "Untitled reply", and its other texts stay as given.
- The methods work before or after the element connects, once it is defined. The element keeps copies of what it is given. Texts are shown as text, never as markup.
- Events, all bubbling, composed and not cancelable, each fired once per action and after the element shows the change:
  - `prompt-sent` carries `{ text }`, the draft without the white space around it. Enter in the field sends, unless an input method is composing text, and so does the send button. Before the event fires the element empties the field and sets `prompt`. While the trimmed draft is empty the send button is disabled and Enter sends nothing.
  - `tab-selected` carries `{ text, index }`, when the person presses a tab that is not the selected one. The element sets `active-tab` first.
  - `header-action` carries `{ action }`, where `action` is `new`, `history` or `more`, for the three header buttons in order. The element does nothing else.
  - Each detail is a new object. `ChatComposerEventMap` types `addEventListener()` and `removeEventListener()`, as ApprovalCard's does.
- A host that sets an attribute or calls a method gets no event.
- The element starts no replies and has no timer. A host that wants a prompt's replies gone when the next one is sent calls `setReplies([])` on `prompt-sent`.
- The panel is 288px tall and fills its container up to 380px, as upstream's does.

### Identity, focus and update model

- **Tabs** are addressed by index. A tab keeps its node while the list has a text at its index, so a tab with focus keeps it when the list changes around it. Which tab is selected is known by its text.
- **Replies** are addressed by index. A reply keeps its nodes while the list has a reply at its index. A longer list adds nodes at the end, and only a new reply runs the entrance. A reply that goes from resolving to settled, or back, is the same node, and so is one whose texts change.
- **The three header buttons, the bubble, the field and the send button** are single nodes, built once.
- **The draft** is the field's own value. No method and no attribute writes to the field, so the draft, the caret and a selection in it survive `setReplies()`, `setSuggestions()`, `setLabels()`, both attributes and a change of tab. Only a send empties it.
- A press anywhere on the composer box moves focus to the field, as upstream's does. A press on the send button is one too, by pointer or by keyboard, and focus moves before the button is disabled, so after a send the next prompt can be typed at once.
- When an update removes the tab that has focus, focus moves to the field before the tab goes.
- `render()` builds the tabs and replies once on connection. Each setter and each attribute then runs its own update: `reconcileTabs()`, `reconcileReplies()`, `updateLabels()`, `updateSelection()`, `updatePrompt()` and `updateSend()`. Each writes only what differs.
- The element listens on its own shadow nodes only. It has no timer, frame or observer, and detaching removes every listener.

### Triage of reference behaviors

| Behavior | Upstream (read) | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| Starts finished | `useState("done")` | Prompt and both replies show; the replies rise in as the page opens | Shows what the host has supplied | match | CHAT-01 |
| Tabs, prompt, replies and placeholder default to the demo's | `SUGGESTIONS`, `MESSAGES`, `initialPrompt`, `placeholder` defaults | "Flavors", "Suppliers", "Compare mint chip to last summer", two replies, "Prompt or tag a flavor with @" | No default tabs, prompt or replies; the default placeholder is "Write a prompt". The catalog supplies upstream's | drop | Port test without data; `reference.spec.ts` |
| Reply sequence in the component | `setTimeout` 500, 1400 and 1200 in the `useEffect` on `phase` | Replies go at the send; the first is back at 500ms, the second at 1900ms, resolving until 3100ms | No sequence. `setReplies()` shows what the host gives; the catalog fixture follows upstream's sequence as a host | drop | CHAT-02 on both sides |
| A send restarts the sequence, except while the first reply is awaited | `setPhase("sent")` changes the phase, and so clears the timer, from every phase but `sent` | A send once the first reply shows removes the replies and starts again. A send before then keeps the 500ms deadline of the send before it | The host's concern; the catalog fixture does the same | drop | CHAT-05, CHAT-15 |
| At most two messages show | `messages[0]`, `messages[1]` | A third message never shows | Every reply shows, and the conversation scrolls | fix | CHAT-11; port test with four replies |
| Enter sends the trimmed draft; `onSend` once | `submit()` | As read; focus stays in the field | Same, as `prompt-sent` with `{ text }` | match | CHAT-02 |
| Empty or white-space draft | `if (!text) return`, `disabled={!draft.trim()}` | Sends nothing; the button is disabled | Same | match | CHAT-04 |
| Enter while an input method composes | `e.key === "Enter"` alone | Sends the unfinished text | Left to the input method: nothing is sent | fix | CHAT-10 |
| Send button moves focus to the field | The box's `onClick` focuses the input | By pointer and by keyboard, focus ends in the field | Same; focus moves before the button is disabled | match | CHAT-03 |
| A press on the composer box focuses the field | Same `onClick` | As read | Same | match | CHAT-06 |
| Tabs select, and tell nobody | `useState(suggestions[0])`, no callback | `aria-pressed` follows the press; the host cannot read or set it | `active-tab` and `tab-selected`; a press on the selected tab reports nothing | fix | CHAT-07; port attribute and event tests; `reference.spec.ts` |
| Selected tab matched by text | `tab === s` | Two tabs with one text are both selected | A repeated text is refused with a `TypeError` | fix | Port refusals test; `reference.spec.ts` |
| A new list of tabs keeps the selected text | state holds the text | Without the selected text no tab is selected; untouched, upstream still holds the first text it started with | Same once the person or the host has selected; while `active-tab` is absent the first tab of any list is selected | match, with the documented start | CHAT-13 |
| Blank tab text | none | A button without a name | Refused with a `TypeError` | fix | Port refusals test; `reference.spec.ts` |
| Header buttons | Three buttons, `aria-label="Action"`, no handler | All named "Action"; a press does nothing | Named "New chat", "History" and "More actions" from labels; `header-action` with `new`, `history` or `more` | fix | CHAT-08; port names test |
| Unselected tab at half opacity | `opacity-50`, `hover:opacity-75` | 3.19:1 in the light theme: fails the contrast check | `--theme-bui-text-muted`, upstream's `ink-2`, at full opacity, as decisions 0007, 0010, 0011, 0014 and 0015 do. Under the pointer it is upstream's, which passes | fix | axe in both themes; the ink check in `visual.spec.ts`; `reference.spec.ts` |
| Conversation scrolls without taking focus | `overflow-y-auto` on a `div` | With long texts it scrolls and the keyboard cannot reach it; the accessibility check refuses it | A group named "Conversation" that takes focus, with the foundation's focus outline drawn inside its edge | fix | Port scrolling test; `reference.spec.ts` |
| No scrolling to a new reply | none | `scrollTop` stays 0 through a sequence | Same | match | CHAT-12 |
| Resolving reply: blur, with opacity and scale that never show | inline `opacity: 0.55`, `scale(0.985)`, `blur(0.5px)` under `fade-up … both` | The entrance fills forwards with opacity 1 and its own transform, so only the blur shows; it clears over 400ms | Same, by the same cascade | match | CHAT-02; `motion.spec.ts`; screenshot "second reply resolving" |
| Bubble's idle style | `phase === "idle"` gives opacity 0 and a 10px offset | Never reached: the component starts finished | The style of the bubble while `prompt` shows nothing | match | Port attribute test |
| Reply rises in over 400ms | `animate-[fade-up_400ms_var(--ease-out-strong)_both]` | As read; a reply that was there does not move again | Same | match | `motion.spec.ts` |
| "for" before a reply's time | literal in `Message` | "for 4s" | The `replyTime` label, `for {time}` | match | CHAT-01; port labels test |
| Field and send button names | `aria-label="Chat prompt"`, `aria-label="Send"` | As read | Same, from `field` and `send` | match | Shared driver |
| Blank reply label | none | An empty line | Shown as "Untitled reply" | fix | Port blank-reply test |
| Reduced motion | `globals.css` caps every duration | Each step shows at once | Same, from the foundation | match | `motion.spec.ts` |

Not ported, as the issue lists: a multi-line field, attachments, a history of earlier prompts, markdown in replies, scrolling to the newest reply beyond what the reference does, and right-to-left layout.

### Tokens

Nine global tokens are new, each with its inventory row: the opacities 0.55 and 0.75, the sizes 0.5px and 56px, the 12px radius, the line heights 1.3 and 1.4, and the composer box's two shadows. The shadows also have theme tokens, `--theme-bui-shadow-field` and `--theme-bui-shadow-field-focus`, so a host can restyle them. Every other value was in the token files, and ChatComposer is now among the consumers of each.

The send button is drawn in `--theme-bui-text-default` with `--theme-bui-surface-card` as its ink, as upstream draws it in `ink` and `card`.

### Visual comparison

`visual.spec.ts` screenshots the fixture frame on the reference and the catalog in the same Chromium run, in light and dark, at 375px and 1280px, in fourteen states: finished, the focused field, a typed draft, just sent, the first reply, the second reply resolving, the second tab selected, a tab under the pointer, a header button under the pointer, a tab with keyboard focus, the send button with keyboard focus, long texts, long texts scrolled to the end, and the constrained frame.

Both pages show the frame alone, 32px from the top, on a flat grey, as in decision 0014. One difference is accepted:

- **The ink of an unselected tab.** Upstream draws it in the default ink at half opacity and the port in the muted ink, for contrast. Each side is first checked for its own computed color and opacity. Then, for the screenshot only, the port's unselected tabs are drawn as upstream's. A tab under the pointer is the same on both sides and is left alone.

With that, all 56 cases match pixel for pixel. `tests/components/chat-composer/screenshots/` holds the reviewed pairs at 1280px, the port's in its real inks.

The conversation's focus outline has no counterpart upstream, which cannot focus it, so no pair shows it.

### Fixtures and tests

- The reference route `chat-composer/` renders upstream's component with the shared dataset: `suggestions`, `messages`, and the prompt and placeholder as `labels`. It logs `onSend` as `prompt-sent {"text"}`. `window.chatComposerFixture` takes the host's side: `setSuggestions()`, `setReplies()` and `setLabels({ placeholder })`.
- The catalog page's fixture is a host that follows upstream's sequence from the same dataset: on `prompt-sent` it calls `setReplies([])`, and gives the first reply 500ms later, the second one resolving 1400ms after that, and both settled 1200ms after that. The delays are in `dataset.ts`, once. The shared driver moves Playwright's clock to each boundary on both sides.
- `apps/catalog/chat-composer.html` is the demo, the fixture and the documentation example.

## Rationale

Upstream is a demo of one conversation. A host has its own tabs and its own answers, which arrive when they arrive, so the fixed data becomes input and the timers leave the element. Timers that restart on every send would also show a reply the host never gave. A tab that reports nothing and buttons that do nothing cannot be acted on, and three buttons with one name cannot be told apart: each loses what the host or the person needs. Showing two replies of a longer list misreports the list. Enter that sends an unfinished composition loses the text the person was writing.

Replies stay with the host on a send, and are not cleared by the element, so there is one owner of the list: an element that removed them would hold a list other than the one it was last given.

The first tab is selected while `active-tab` is absent, as the issue's contract states. Upstream instead remembers the text it started with, which a host of the port sets through the attribute when it wants that.

The quirk of the resolving state is copied as it is, a visual and timing quirk and not a loss: the blur shows and clears, and the node stays.

## Regression check

- `tests/components/chat-composer/scenarios.spec.ts`: CHAT-01 to CHAT-15 on both sides, with each side's value where they differ, and refusal of an unknown dataset or frame.
- `tests/components/chat-composer/port.spec.ts`: axe in both themes at rest, with a draft and a tab under the pointer, and with a conversation that scrolls; every control's name and the Tab order; labels, their defaults and refusals; the element without data; the blank reply; four replies with the last resolving; refusals that keep the state; copies; text never as markup; data before connection; each event once per action with its detail, after the change, as a snapshot; no event for a host's change; replies left alone on a send; stable tab nodes and focus through new lists; a reply's node from resolving to settled; THEME-01 in both themes; and detaching, which leaves no timer, frame, observer or listener, with one event per action after reconnecting twice.
- `tests/components/chat-composer/motion.spec.ts`: what a new reply, the settling, a draft, the focused box and a change of tab start, the same on both sides except for the tab's ink; a reply's place and opacity 100ms into its entrance, the same on both sides; and reduced motion on each side.
- `tests/components/chat-composer/reference.spec.ts`: the reference-only observations above.
- `tests/components/chat-composer/visual.spec.ts`: the 56 paired screenshots in Chromium.
- `tests/consumer/types/chat-composer.ts`, compiled by `tests/tooling/declarations.spec.ts`.
