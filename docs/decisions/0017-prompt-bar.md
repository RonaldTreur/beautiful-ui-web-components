# 0017 · PromptBar port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-23
- **Issue:** #33
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [PromptBar](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/PromptBar.tsx) is a composer: a field that grows with its draft, chips for attached files, a plus button and an `@` menu of sources, a `/` menu of commands, a model picker, a dictation button and send. It is a demo. Its sources, commands and models are fixed in its source, it names the files it "attaches" itself, it connects a source by itself, its dictation is a timer that types a fixed sentence, and unless told otherwise it runs a walkthrough that types into the field. Selecting its first model plays a shader sweep on a canvas, drawn by the `glimm` package. It reports one thing, `onSend(text)`.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. The route logs `onSend` in the port's event shape, so `scenarios.spec.ts` checks the events of both sides, counts included. Where the sides differ, `expected.ts` keeps the observed reference result beside the approved expectation, and the test checks each side against its own value.

### The license of `glimm`

Upstream's file imports `glimm`, so the reference route cannot be built without it. Before it was added to the reference app's own dependencies its license was checked in the registry: `glimm@0.3.0` is MIT, "Copyright (c) 2026 Noman Ijaz", and its integrity hash is the one in upstream's lockfile. It is a dependency of `apps/reference` alone, at that exact version. Nothing of it is copied into this repository, and nothing of it reaches `packages/ui/`: the port has no canvas and no sweep.

## Decision

### Host contract

- Attributes, each reflected by a property of the same meaning:
  - `variant` is `rounded` or `pill`. Without it, or with another value, the bar is `rounded`.
  - `tall` (boolean) is upstream's multi-line layout: a field of at least 68px with the controls on a row below it.
  - `placeholder` replaces the `placeholder` label.
  - `model` holds the key of the selected model. Without it, or with a key no model has, the first model is selected.
  - `listening` (boolean) shows the dictation button as active and the `listening` label as the placeholder.
- `setSources(sources)` fills the `@` menu and the menu behind the plus button, `{ key, name, desc, attach?, connect?, connected? }` each. The host slots a source's icon as `source-icon-<key>`; the element ships no icon for a source.
- `setCommands(commands)` fills the `/` menu, `{ key, name, desc }` each. A command's name is written into the draft as it is, so the host includes the slash, as upstream's data does.
- `setModels(models)` fills the model menu, `{ key, name, tag }` each. Without models there is no model button, and `prompt-sent` carries `model: null`.
- `setAttachments(attachments)` shows a chip for each, `{ id, name }`.
- `insertText(text)` adds `text` at the end of the draft, after one space when there is a draft, and moves focus to the field, as upstream does when its dictated sentence lands. It leaves `listening` alone.
- `setLabels(labels)` overrides `placeholder`, `listening`, `field`, `add`, `model`, `startDictation`, `stopDictation`, `send`, `removeAttachment`, `connect`, `connected`, `noMatches`, `sourcesHint`, `commandsHint` and `blankAttachment`. Each call starts from the defaults, so a label left out reverts. `model`, `removeAttachment` and `noMatches` are patterns in which `{name}` or `{query}` stands for the model's name, the file's name or the typed word.
- Every method throws a `TypeError` for input of the wrong shape and keeps the state it had. Sources, commands, models and labels are options the host writes itself: an empty or repeated `key` is refused, and so is a name or label that shows nothing. Attachments are data: an empty or repeated `id` is refused, as the chip is known by it, and an attachment whose name shows nothing is shown under the `blankAttachment` label, "Untitled file".
- The methods work before or after the element connects, once it is defined. The element keeps copies of what it is given. Texts are shown as text, never as markup.
- Events, all bubbling, composed and not cancelable, each fired once per action and after the element shows the change:
  - `prompt-sent` carries `{ text, attachments, model }`: the draft without the white space around it, the ids of the attachments, and the key of the selected model or `null`. Enter in the field without Shift sends, and so does the send button. Before the event fires the element empties the draft and its attachments and closes the menus. While the trimmed draft is empty and there is no attachment, the send button is disabled and Enter sends nothing.
  - `model-selected` carries `{ key }`, when the person picks a model other than the selected one. The element sets `model` first.
  - `attach-requested` carries `null`, when the person picks a source marked `attach`. The element reads no file. The host answers with `setAttachments()`.
  - `attachment-removed` carries `{ id }`, when the person removes a chip. The element removes it from its list first.
  - `source-connect-requested` carries `{ key }`, when the person picks a source marked `connect` that is not `connected`. Nothing is written and the menu stays open. The host answers with `setSources()`.
  - `dictation-toggled` carries `{ listening }`, when the person presses the dictation button. The element sets or removes `listening` first. It records no sound: the host listens, calls `insertText()` and removes `listening`.
  - Each detail is a new object. `PromptBarEventMap` types `addEventListener()` and `removeEventListener()`, as ApprovalCard's does.
- A host that sets an attribute or calls a method gets no event.
- The element has no canvas, no shader, no timer, and nothing of `glimm`.

### The menus

- Typing `@` or `/` at the start of the draft or after white space opens the sources or the commands, while the draft ends in that word: upstream's `parseToken`, with its pattern. A source matches when its name holds what follows the `@`. A command matches when its name, after its slash, starts with what follows the `/`.
- The arrow keys move through the rows and wrap, Enter or Tab picks the active row, and Escape dismisses the menu until the draft changes. The field keeps focus throughout.
- A picked source writes `@`, its name and a space in place of the typed word. A picked command writes its name and a space. A picked `attach` source removes the typed word and asks the host for files.
- The plus button opens the sources without a typed word, and moves focus to the field. It and the model menu close each other, and a press outside the element closes both.

### Identity, focus and update model

- **Sources, commands and models** are matched by `key`. A row keeps its node while a list holds its key, wherever it moves in the list. A row the typed word filters out is hidden, not removed.
- **Attachments** are matched by `id`. A chip keeps its node while the list holds its id, and only a new chip plays the entrance.
- **The field, the five buttons and the two menus** are single nodes, built once.
- **The draft** is the field's own value. Only typing, a pick, `insertText()` and a send write to it. So the draft, the caret, a selection and an open menu survive `setSources()`, `setCommands()`, `setModels()`, `setAttachments()`, `setLabels()` and every attribute.
- The active row is a position among the matching rows, as upstream's is. A new word, or a list too short for that position, starts from the first row.
- The model menu takes focus when it opens. When an update removes the model row that has focus, or a chip's remove button, focus moves to the field before the node goes. After a send with the send button and after a chip is removed, focus is in the field.
- `render()` builds the static structure once on connection. Each setter and each attribute then runs its own update: `reconcileSources()`, `reconcileCommands()`, `reconcileModels()`, `reconcileAttachments()`, `updateLabels()`, `updateMenu()`, `updateModelMenu()`, `updateModel()`, `updateListening()`, `updateSend()` and `updateDraft()`. Each writes only what differs.
- The field's layout is upstream's: a draft that no longer fits beside the controls, or that has a line break, moves the field above them, and the field grows with its lines up to 100px and then scrolls. Upstream measures this when the draft changes, and so does the element. It measures also when the models or the labels change, since the model button and the placeholder take part in the measure.
- The element listens on its own shadow nodes, and on the document for a press outside only while the plus menu or the model menu is open. It has no timer, frame or observer, and detaching removes every listener.

### Triage of reference behaviors

| Behavior | Upstream (read) | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| Shader sweep on a canvas | `createShader` and `playSweep` from `glimm` when the first model is selected | Read, not exercised: a 570ms sweep with an 80ms outro, skipped with reduced motion. Observed: idle, the canvas paints nothing | No canvas and no sweep | drop | Port icon and canvas test; `reference.spec.ts` |
| Self-running walkthrough | `demo` defaults to true; `AUTO_STEPS` on timers | Types into the field, opens menus and picks rows by itself until the first key or press | None. The reference route turns it off | drop | `reference.spec.ts` |
| Demo layout | `demo` adds a fixed-height stage around the bar | Room above the bar for the menus | None: the bar is its own height, and the menus open above it | drop | Paired screenshots |
| Sources, commands and models fixed | `SOURCES`, `COMMANDS`, `MODELS` constants | Seven sources, five commands, three models | The host's, through the three setters; the catalog supplies upstream's | drop | PROMPT-01; port test without data |
| Icons of the sources | Inline glyphs, three of them the marks of products | As read | The `source-icon-<key>` slot. The catalog slots upstream's four glyphs and a neutral glyph for the three products | drop | Port icon test |
| Starts empty with the second model | `useState("vanilla-1")` | Empty field, disabled send, "Vanilla 1" on the model button, no menu | Same, with the model from the `model` attribute | match | PROMPT-01 |
| Enter sends the trimmed draft; Shift+Enter adds a line | `submit()` in `onKeyDown` | As read; `onSend` once; the field is emptied and keeps focus | Same, as `prompt-sent` | match | PROMPT-02 |
| `onSend` carries the text alone | `onSend?.(text)` | Attachments and the model are dropped: a prompt of files alone reports an empty text | `prompt-sent` carries `{ text, attachments, model }` | fix | PROMPT-02, PROMPT-06, PROMPT-07 |
| A send empties the chips and closes the menus | `setFiles([])`, `setPlusOpen(false)` | As read | Same | match | PROMPT-07 |
| Send with the button | `onClick={submit}` | The button is disabled while it has focus: focus stays on it or falls to the page, by browser, and the next key is lost | Focus moves to the field | fix | PROMPT-02; `reference.spec.ts` |
| Send needs a draft or a file | `canSend` | Disabled send, and Enter does nothing, without either | Same | match | PROMPT-01, PROMPT-07 |
| `@` and `/` words | `parseToken`: `/(^|\s)([@/])([\w-]*)$/` | Opens at the start or after white space, while the draft ends in the word; "a@b" and a word in the middle open nothing | Same pattern | match | PROMPT-03, PROMPT-05 |
| Sources filter | `name.toLowerCase().includes(query)` | Whatever the case | Same | match | PROMPT-03 |
| Commands filter | `name.slice(1).startsWith(query)` on a lowered query | A command with a capital in its name could never match | Compares in lower case, and takes a name with or without its slash | fix | Port labels and data tests |
| No matches | "No matches for “query”" | As read | Same, from the `noMatches` label | match | PROMPT-03 |
| Arrow keys, Enter, Tab, Escape | `onKeyDown` | Arrows wrap, Enter and Tab pick, Escape dismisses until the draft changes; the highlight shows once a key or the pointer has engaged | Same | match | PROMPT-03, PROMPT-05 |
| Enter picks a row while an input method composes | The pick branch tests `event.key === "Enter"` alone | With rows showing, the Enter that confirms a composition picks the active row | Left to the input method: no row is picked | fix | Port composing test; `reference.spec.ts` |
| Enter does not send while an input method composes | The send branch tests `!event.nativeEvent.isComposing` | With a plain draft and no menu, a composing Enter leaves the draft and reports nothing; the next Enter sends it | Same | match | PROMPT-02 |
| A pick writes the name | `@${name} ` or the command | The typed word is replaced, and what is before it stays | Same | match | PROMPT-03, PROMPT-05 |
| The attach row | `addFile()` names a file from a fixed list | A chip appears; the typed word is removed | `attach-requested`; the host calls `setAttachments()`. The catalog fixture names the same files as a host | drop | PROMPT-07 |
| Chip remove | Removes the file; no callback | The removed button had focus, which falls to the page; the host is told nothing | `attachment-removed` with `{ id }`; focus moves to the field | fix | PROMPT-07 |
| Chips keyed by name and index | `key={f + i}` | A chip after a removed one is rebuilt | Keyed by `id`: a chip keeps its node, and only a new one plays the entrance | fix | Port chips test |
| A source that needs a connection | A "Connect" button inside the row's button, toggling `connected` state; the row itself writes `@Gmail ` | A button nested in a button, which the accessibility check refuses; a press switches the connection on and off by itself; the row can be mentioned unconnected | One control. Picking the row asks the host with `source-connect-requested`, writes nothing and leaves the menu open. "Connect" and "Connected" are text in the row. Once `connected`, the row is picked like any other | fix | PROMPT-04; `reference.spec.ts` |
| Plus button | Toggles the sources; focus to the field | As read; open, it keeps its subtle ink on a tinted ground | Same | match | PROMPT-06; screenshot "plus menu" |
| Model menu | A list of buttons above the model button; no keys | Focus stays on the button, the rows come before the composer in the tab order, and neither the arrows nor Escape do anything | The menu takes focus on the selected model's row; the arrows move and wrap, Enter or Space selects, and Escape closes it and returns focus to the button | fix | Port model menu test; `reference.spec.ts` |
| Model button name | `aria-label="Choose model"` over the model's name | The accessibility check refuses a name without the text it shows | "Choose model: {name}", from the `model` label; the selected row has `aria-current` | fix | axe in both themes; `reference.spec.ts` |
| Choosing a model | `setModel`; no callback | The button shows it; the host is told nothing | `model` is set, and `model-selected` fires with `{ key }` | fix | PROMPT-06 |
| Press outside | `pointerdown` on the document | Closes the plus menu and the model menu | Same | match | PROMPT-06 |
| Dictation | A 2200ms timer, then a fixed sentence at the end of the draft | "Listening…" as the placeholder, three bouncing bars; the sentence lands after one space and focus goes to the field | No timer and no sound. The button toggles `listening` and fires `dictation-toggled`; the host calls `insertText()`. The catalog fixture waits 2200ms as a host | drop | PROMPT-09 |
| Field grows and moves | A layout effect on the draft | A draft that no longer fits moves above the controls; lines add 18px up to 100px, then it scrolls | Same | match | PROMPT-08 |
| Field height not measured again | The effect depends on the draft alone | At 375px the placeholder wraps and the field is 46px; it stays 46px while "Listening…" takes one line | Same: the element measures when the draft changes | match | Screenshots "listening" and "another model" at 375px; `reference.spec.ts` |
| Variant, tall and placeholder | Props | As read | Attributes | match | PROMPT-10 |
| Ink of descriptions, tags, hints and "no matches" | `text-ink-3` | Fails the contrast check in both themes | `--theme-bui-text-muted`, upstream's `ink-2`, as decisions 0007, 0010, 0011, 0014, 0015 and 0016 do | fix | axe in both themes; the ink check in `visual.spec.ts`; `reference.spec.ts` |
| Ink of "Connected" | The accent green | Fails the contrast check in the light theme | `--theme-bui-status-success-text`, which is the default ink in the light theme (decision 0007) and upstream's green in the dark one | fix | Same |
| Names of rows | Adjacent spans without space | A row reads "Scoop DataSales & churn metrics" | White space between the parts, which changes no pixel | fix | Shared driver, which finds rows by name |
| Motion | Menus `pop-in` 180ms, chip 200ms, highlight 220ms and 150ms, equalizer 900ms | As read. The highlight keeps its place while its menu is closed, so in a menu that opens it glides, unseen, from where it was | Same | match | `motion.spec.ts` |
| Reduced motion | `globals.css` caps every duration; no sweep | Each step shows at once | Same, from the foundation | match | `motion.spec.ts` |

Not ported, as the issue lists: the shader effect and any canvas, reading or uploading files, recording sound, mention chips inside the field, menus whose rows load lazily, and right-to-left layout.

### Tokens

Eight global tokens are new, each with its inventory row: the sizes 2.5px, 30px, 68px, 100px and 144px, the radii 22px and 24px, and the 900ms duration of the equalizer. Every other value was in the token files, and PromptBar is now among the consumers of each.

`orderChildren`, which puts the nodes of a keyed list in order without moving a node that is in place, moved from SidebarNav's file to `packages/ui/src/internal/keyed-list.ts`, so both components use one copy.

### Visual comparison

`visual.spec.ts` screenshots the fixture frame on the reference and the catalog in the same Chromium run, in light and dark, at 375px and 1280px, in 35 states: at rest, focus, drafts, each menu with rows active, filtered and under the pointer, a connected source, attachments, wrapped and scrolling drafts, dictation, controls under the pointer and with keyboard focus, a custom placeholder, the pill and tall layouts, and the constrained frame. The reference's walkthrough is off, and no state selects the model that plays the sweep.

Both pages show the frame alone, 32px from the top, on a flat grey, as in decision 0014. Three differences are accepted:

- **Upstream's canvas.** Idle it paints nothing, but it is a layer of its own behind the controls, and Chromium then smooths the glyphs of the controls above it differently: 36 pixels at their edges, by a few levels of one channel, on macOS, and about a thousand pixels on the Linux of CI. The port has no canvas, so the reference is photographed with its canvas hidden. Those are differences of rendering, not of paint, and `reference.spec.ts` keeps the two apart. It checks that the idle canvas's bitmap is transparent in every pixel. It then compares the bar with and without the canvas while the controls are hidden, so that nothing lies above the canvas to be smoothed: the two images match to the pixel on any platform, and a tint put on the canvas for the test shows through wherever the controls were.
- **The icons of three sources.** Upstream draws the marks of three products. The catalog slots a neutral glyph for each, as a library must not ship them and a host brings its own. The 22px icon box of those three rows is left out of the comparison, and nothing else of the row.
- **The inks that fail the contrast check.** Each side is first checked for its own computed color. Then, for the screenshot only, the port's descriptions, tags, hints, "no matches" text and "Connected" are drawn as upstream's. Every other pixel must match.

With that, all 140 cases match pixel for pixel. `tests/components/prompt-bar/screenshots/` holds the reviewed pairs at 1280px, the port's in its real inks.

The model menu with keyboard focus on a row has no counterpart upstream, which never moves focus there, so the model menu pairs are taken with the pointer.

### Fixtures and tests

- The reference route `prompt-bar/` renders upstream's component with `demo` off unless `walkthrough=on`, and logs `onSend` as `prompt-sent {"text"}`. `window.promptBarFixture` takes the host's side: `setVariant()`, `setTall()` and `setPlaceholder()`.
- The catalog page's fixture is a host that does what upstream's demo does inside the component, from the same dataset: on `attach-requested` it adds the next of upstream's three file names, on `source-connect-requested` it marks the source connected, and on `dictation-toggled` it inserts upstream's sentence 2200ms later. The delay is in `dataset.ts`, once. The shared driver moves Playwright's clock on both sides.
- `apps/catalog/prompt-bar.html` is the demo, the fixture and the documentation example.

## Rationale

Upstream is a demo of one conversation's composer. A host has its own sources, commands and models, attaches its own files, connects its own accounts and does its own listening, so the fixed data becomes input and each thing the demo did for itself becomes a request to the host. A send that reports the text alone loses the files and the model the person chose. A chip removal and a model choice that tell nobody leave the host with a list and a model other than the ones on screen. Focus that falls to the page after a send or a removal makes the next key go nowhere.

The row that needs a connection is one control because a button inside a button has no defined behavior for a keyboard or a screen reader, and because connecting is the host's to do: the element cannot know whether it succeeded. The menu stays open so the person sees the row change when the host answers.

The model menu takes focus because upstream's cannot be reached in order by keyboard: its rows come before the composer in the tab order, and no key moves through them. The `@` and `/` menus keep upstream's model, in which the field keeps focus and the keys work the menu from there, which is what a person typing expects.

The shader sweep is dropped as the issue decides. It would bring a canvas, a frame loop and a third-party package into the published library for a decoration.

The stale field height is copied as it is, a visual and timing quirk and not a loss: no text is hidden by it, and the next change of the draft measures again. An observer that followed the element's width would also have been a difference from the reference in every paired screenshot at 375px.

Events fire after the element shows the change, as every port in this repository does, so a listener that reads the element sees the state the event describes.

## Regression check

- `tests/components/prompt-bar/scenarios.spec.ts`: PROMPT-01 to PROMPT-10 on both sides, with each side's value where they differ, and refusal of an unknown option.
- `tests/components/prompt-bar/port.spec.ts`: axe in both themes at rest and with each menu, a chip and dictation; every control's name and the Tab order; the model menu's keys; labels, their defaults and refusals; the element without data; refusals that keep the state; copies; text never as markup; data before connection; each event once per action with its detail, after the change, as a snapshot; no event for a host's change; the draft, the caret, focus and the open menu through every setter, with stable row nodes; stable chips, of which only a new one plays the entrance; the model menu through new models; composing keys; the icon slot and the absence of a canvas; THEME-01 in both themes; and detaching, which leaves no timer, frame, observer or listener, with one event per action after reconnecting.
- `tests/components/prompt-bar/motion.spec.ts`: what each menu, the highlight, a chip, the send button and dictation start, the same on both sides; and reduced motion on each side.
- `tests/components/prompt-bar/reference.spec.ts`: the reference-only observations above.
- `tests/components/prompt-bar/visual.spec.ts`: the 140 paired screenshots in Chromium.
- `tests/consumer/types/prompt-bar.ts`, compiled by `tests/tooling/declarations.spec.ts`.
