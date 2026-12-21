# 0010 · StreamingText port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-21
- **Issue:** #26
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [StreamingText](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/StreamingText.tsx) reveals a list of tokens one word at a time. A `cite` token shows an inline source chip. Once every token shows, an action row, a sources toggle with an expandable list, and follow-up prompts become usable. It takes `content`, `sources`, `followUps`, `labels`, `loop`, `fill`, `onDone` and `onFollowUp`, and an unused `variant`. The host contract is the provisional one in issue #26. This record triages every reference behavior as match, fix or drop, and records the choices the issue leaves open.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. The route logs `onDone` and `onFollowUp` as `stream-finished` and `follow-up-selected` entries in the port's shape, so `scenarios.spec.ts` checks the events of both sides, counts included. Where the sides differ, `expected.ts` keeps the observed reference result beside the approved expectation, and the test checks each side against its own value. `reference.spec.ts` keeps the reference-only observations below true.

## Decision

### Host contract

- `setContent(tokens: StreamingToken[])` replaces the text and reveals it from the first token. A token is `{ text, cite?, source? }`. A `cite` token shows the chip of source index `source`, default 0, and its `text` is not shown. The element keeps a copy. Before the first call to `setContent()` or `appendTokens()` it shows nothing.
- `appendTokens(tokens)` adds tokens to the end. The reveal continues where it was. An empty array changes nothing. Called before `setContent()`, it starts the stream.
- The reveal shows one token every 55ms, as upstream's `WORD_MS`.
- `streaming`, a boolean attribute reflected by the `streaming` property, says more tokens may come. The stream is finished when `streaming` is absent and every token shows. Only then are the actions, the sources toggle, the sources list and the follow-ups usable. Setting `streaming`, or appending tokens, after the stream finished makes it unfinished again until it finishes again.
- `setSources(sources: StreamingSource[])` takes upstream's `{ name, domain, href, image }`. Only an absolute `http:` or `https:` `href` becomes a link. Any other value, relative URLs included, shows the source and its chips as text. `image` loads only if it resolves, against the document, to an `http:` or `https:` URL, relative ones included, or is an image `data:` URL. Any other value, such as `mailto:` or `javascript:`, leaves the image out (plan section 5: validate supported link and image schemes). A chip whose source index has no source shows nothing until that source exists, as upstream's `SourceChip` renders nothing for a missing source.
- `setFollowUps(texts: string[])`.
- `setLabels(labels: Partial<StreamingTextLabels>)` overrides upstream's `sources` and `followUps`, the names of the four actions (`copyTextLabel` "Copy", `retryLabel` "Retry", `likeLabel` "Like", `dislikeLabel` "Dislike"), and the fallback names for blank data, `blankSourceLabel` "Untitled source" and `blankFollowUpLabel` "Blank follow-up". Each call starts from the defaults. Left out, `sources` states the count: "1 source", "3 sources".
- Every method throws a `TypeError` for input of the wrong shape and keeps the state it had: a token or source field of the wrong type, a negative or fractional source index, an array with holes, an unknown label name, or a label that shows no text. A label names a control or a heading, so a blank one would make an unnamed control. Data is different. A source or follow-up whose text is blank shows as it is, named by its fallback label. A blank source that is not a link has no role and cannot take a name, so it shows the fallback label as its text. All methods work before or after connection, once the element is defined.
- Events, all bubbling, composed and not cancelable:
  - `stream-finished`, detail `null`, fires each time the stream becomes finished. It is dispatched from the element's own timer, never inside a host call, after the DOM shows the finished state.
  - `follow-up-selected` carries `{ text, index }`, the follow-up as supplied and its index.
  - `action-selected` carries `{ action }`, one of `copy-text`, `retry`, `like` and `dislike`. The element copies nothing itself.
  - Details are new objects, so a listener cannot change the element through them. `StreamingTextEventMap` types `addEventListener()` and `removeEventListener()`, as ApprovalCard's does.
- The element fills its container's width. Upstream's gallery measure, `min-h-[15.5rem] max-w-95`, moves to the catalog's stage, which is how the reference route renders it without `fill`.

### Identity, focus and update model

- `render()` builds the static structure once: the text, the caret, the action row, the toggle, the sources list's frame and the follow-ups' section. Later changes go through `setContent()`, `appendTokens()`, `setSources()`, `setFollowUps()`, `setLabels()` and the `streaming` attribute, each of which updates only what it changes.
- **Identity rules.** Tokens are matched by position: a reveal appends a node per new token, and only `setContent()` removes token nodes. Sources and follow-ups are matched by index. Replacing a list updates each existing node in place, adds nodes past the old end and removes only nodes past the new end, so a list is never cleared and filled again. Upstream keys follow-ups by text and sources by domain, so two equal follow-ups, or two sources from one domain, collide. The port keys neither by content: two sources from `parlour.example` are two rows, and two equal follow-ups are two buttons, each reported by its own index.
- **Text nodes.** An update writes a text only when it changes, so a label update or a replacement with the same text leaves the text nodes, and a selection in them, as they are.
- **Reachability.** Upstream hides unfinished controls with opacity 0 and `pointer-events: none` only, so Tab reaches four invisible actions, the toggle and the links of the collapsed sources list. The port makes the action row and the follow-ups `inert` until the stream is finished, and the sources list `inert` unless the stream is finished and the list open.
- **Focus.** When an update is about to remove, hide or make inert the control that has focus, focus first moves to the text, which is focusable from script only. This covers `setContent()` and `streaming` with focus in the actions, sources or follow-ups, `setFollowUps()` with fewer entries, and `setSources()` that removes a focused source or makes it stop being a link. Focus elsewhere stays where it is.
- **Open state.** Whether the sources list is open is the user's, and survives every update. While the stream is unfinished the list shows closed, as upstream's does, and it opens again when the stream finishes.
- **Detaching** cancels the reveal's timer and removes the listeners. Reconnecting continues the reveal where it was.
- **Reduced motion.** With reduced motion, every given token shows at once, and the stream finishes in the next task. Upstream keeps its 55ms pace with reduced motion, so a user who asked for less motion still watches the words arrive. The follow-ups' 90ms stagger also goes. `base.css` caps every other motion at 0.01ms.

### Triage

| Behavior | Upstream at d89776f | Reference, observed | Port | Mark | Check |
|---|---|---|---|---|---|
| One token every 55ms | `WORD_MS`, line 11; `setTimeout`, line 128 | After 5 steps, "Pistachio is your fastest-growing flavor"; nothing new at 54ms more | Same | match | STREAM-01 |
| Finishing | `done` when every token shows, line 121; `onDone` in an effect, line 125 | One `stream-finished` | Same, once `streaming` is absent too | match | STREAM-01 |
| Appending while revealing | New `content` continues from `count` | Every token once, in order; one finish | Same | match | STREAM-02 |
| Appending after the finish | The effect runs again | A second `stream-finished` after the new tokens show | Same | match | Reference spec; port spec |
| Replacing mid-reveal | The demo remounts with a new key | Starts over; one finish | `setContent()` starts over; one finish | match | STREAM-03 |
| Follow-up chosen | `onFollowUp(text, i)`, line 231 | `{"text":"Compare gelato and soft serve margins","index":1}` | Same detail | match | STREAM-04 |
| Every citation shows the first source | `<SourceChip source={sources[0]} />`, line 141 | Three chips, all `parlour.example/sales` | Each chip shows its token's `source` | fix | STREAM-05 |
| Sources keyed by domain | `key={source.domain}`, lines 183, 206 | Replacing the citations dataset's three sources with one leaves a stale "Parlour Ledger" row beside the new one | Matched by index; the list shows only the new source | fix | STREAM-05; stable-nodes test |
| Follow-ups keyed by text | `key={text}`, line 230 | Two "Compare cones" buttons; the second reports index 1. Replacing them with "Compare cups" leaves a stale "Compare cones" button beside it | Matched by index; each reports its own index; the replacement shows only "Compare cups" | fix | STREAM-04; repeated follow-ups test |
| Default sources label | `"10 sources"`, line 87 | "10 sources" for three sources | States the count | fix | STREAM-06 |
| Actions all named "Action", no callbacks | `aria-label="Action"`, line 165 | Four buttons named "Action"; clicks report nothing | Named by labels; `action-selected` | fix | Reference spec; port spec |
| Unfinished controls reachable | Opacity 0 and `pointer-events: none`, lines 159, 198, 224 | Tab reaches the four actions, the toggle and the closed list's three links while all are invisible (WebKit on macOS skips the links; on Linux it reaches them) | `inert` until finished; the list also until open | fix | Reference spec; keyboard and pointer test |
| Toggle's relation to the list | `aria-expanded` only, line 176 | — | Also `aria-controls` | fix | Accessible names test |
| Any `href` becomes a link | `href={source.href}`, lines 58, 207 | — | Only absolute `http:` and `https:` | fix | Unsafe links test |
| Blank source or follow-up | Rendered as given | — | Shown as given, named by the fallback label; a blank source that is not a link shows the label as its text | fix | Blank entries test; axe |
| Image URLs | `src={sourceImage(source)}`, lines 66, 184, 212 | — | Only `http:`, `https:` and image `data:` URLs load | fix | Blank entries test |
| Missing cited source | `if (!source) return null`, line 55 | No chip | Same, and the chip shows once the source exists | match | Missing source test |
| Text of a `cite` token | Not rendered | — | Same | match | STREAM-05 |
| `loop`, on by default | `loop = true`, line 96; restarts after `HOLD_MS` 3400ms, line 128 | With the prop left out: holds 3400ms, starts again; `onDone` never runs | Dropped; the host replays with `setContent()` | drop | Reference spec |
| `onDone` only without `loop` | Line 124 | As read | `stream-finished` always | drop | Reference spec |
| `fill` | Switches the gallery measure and full width, line 137 | Left out: the text is 380px wide in a 456px host; with `fill`: 456px | Always fills; the catalog's stage keeps the measure | drop | Reference spec; port spec; screenshots |
| Default content, sources and follow-ups | Lines 17–48 | The demo | Nothing until the host supplies it | drop | Port spec |
| `variant` prop | Accepted and unused, line 101 | No effect | Not ported | drop | — |
| Reduced motion | No reveal change; `globals.css` caps animations | 55ms pace | Every token at once; finish in the next task | fix | Reduced-motion tests |
| Caret | 150ms `fade-in`, line 151, while not done | As read | Same, hidden once finished | match | Streaming screenshots |
| Chip entrance | `pop-in` 250ms, line 64 | As read | Same keyframes from `keyframes.css` | match | `motion.spec.ts` |
| Actions and follow-ups appear | Opacity 400ms; follow-ups `fade-up` 350ms, 90ms apart, lines 158, 237 | As read | Same | match | `motion.spec.ts` |
| Sources list opens | `grid-template-rows` and opacity, 300ms, line 195 | As read | Same | match | `motion.spec.ts`; screenshots |
| Source domain ink | `text-ink-3` on the inset surface, line 214 | axe: below 4.5:1 for 10.5px in both themes | `--theme-bui-text-muted`, the source name's ink | fix | axe in both themes; screenshots |
| Word and space as two text nodes | `{token.text}{" "}`, line 144 | — | Same; one text node shapes the words a fraction of a pixel differently | match | Screenshots |
| Detaching mid-reveal | Unmounting clears the timer | — | Timer and listeners stop; the reveal continues on reconnect | match | Detaching test |
| Page text styles the element does not set | Inherited | — | Same as decision 0005 | match | THEME-01 |

The contrast fix takes a colour of upstream's own palette: the ink upstream uses for the source's name beside it.

### Visual comparison

`visual.spec.ts` screenshots the fixture frame on the reference and the catalog in the same Chromium run, in light and dark, at 375px and 1280px, in six states: streaming, past the chip; finished; sources open; a hovered source; a hovered follow-up; and a keyboard-focused follow-up. Each state waits until no animation runs on either page.

The source domains are drawn in another ink on purpose (see the triage). Each side is first checked for its own computed colour. Then, for the screenshot only, the port's domains alone are drawn in the reference's ink, so every other pixel must still match. With that, the cases match pixel for pixel, with these accepted differences. Each is a rectangle of the frame, a number of pixels and a channel limit; every other pixel must match exactly:

| Cases | Rectangle | Allowed | Reason |
|---|---|---|---|
| Sources open and hovered source, both themes and widths | The column of source images | 4 pixels, 2 channel units | The images sit on a half pixel. Both sides compute the same size, radius, ring and frame-relative position, but the two pages put the frame at different page offsets, so Chromium rasterises one corner pixel of the last image 1 unit apart |
| Sources open and hovered source, both themes, 1280px | The frame's two bottom corners, 16px square each | 24 pixels each, 16 channel units | The open list makes the frame 6px taller. The reference page centres its frame and moves it up 3px; the catalog page does not. Chromium then anti-aliases the frame's rounded corners, which belong to the page and not to the element, up to 14 units apart |

### Fixtures and tests

- The reference route `streaming-text/` renders upstream's component with the dataset from `tests/components/streaming-text/dataset.ts`, with `loop` off unless `?loop=true`, or left out with `?loop=default`, and `fill` left out unless `?fill=true` or `false`. Its adapter, `window.streamingTextFixture`, applies `setContent()` by remounting with a new key and the other calls by re-rendering, each with `flushSync`, as a host would.
- `apps/catalog/streaming-text.html` is the demo, the fixture and the documentation example. Its stage keeps upstream's gallery measure. Its "Replay" and "Stream in chunks" controls are host code on the page, not part of the element.
- `tests/drivers/streaming-text.ts` opens either side with the same options. Assertions use roles and accessible names. Playwright's clock stands in for the page's timers, so each 55ms step is counted.

## Rationale

The host needs each citation to point to the source it cites, so every chip showing the first source misreports data, and the port fixes it. Keying by content loses entries that repeat, which hosts produce, so lists are matched by index. Controls that keyboard users can reach while sighted users cannot see them, actions without names, and links built from any scheme fail the accessibility and safety bar in plan section 5, step 6. The demo's loop decides when to replay, which is the host's decision. Reduced motion is meant to spare the user motion, and the word-by-word reveal is the component's main motion.

## Regression check

- `tests/components/streaming-text/scenarios.spec.ts`: STREAM-01 to STREAM-06 on both sides, with each side's events and counts, and refusal of unknown fixture options.
- `tests/components/streaming-text/motion.spec.ts`: the chip's entrance, the finish and the sources list's opening, the same on both sides; and reduced motion.
- `tests/components/streaming-text/port.spec.ts`: axe in both themes, streaming and with the sources open; accessible names; unreachable controls before the finish, by keyboard and pointer; keyboard order; events and snapshots; when `stream-finished` fires; the `streaming` attribute; refusal of bad input; copies; text never parsed as markup; filling its container; data before connection; unsafe links and blank entries; repeated follow-ups; labels; stable nodes, focus and open state through updates; focus rescue; missing sources; cleanup on detaching and one event per action after reconnecting; reduced motion; THEME-01.
- `tests/components/streaming-text/reference.spec.ts`: the reference-only observations above, including the default loop and both `fill` states.
- `tests/components/streaming-text/visual.spec.ts`: the 24 paired screenshots in Chromium.
- `tests/consumer/types/streaming-text.ts`, compiled by `tests/tooling/declarations.spec.ts`: typed event details without casts.
- `pnpm verify streaming-text` runs all of these with the type check, lint, build and the rest of the suite.
