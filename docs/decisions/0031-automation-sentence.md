# 0031 · AutomationSentence port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-28
- **Issue:** #65
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [AutomationSentence](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/AutomationSentence.tsx) is a card in which a person writes an automation as a sentence. A field completes the phrases it knows, and a completed phrase becomes a tag with a menu. It uses no props and reports nothing: its phrases and its rules are constants, and a script writes a sentence until the person takes over.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. `scenarios.spec.ts`, `motion.spec.ts` and `reference.spec.ts` keep the observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiAutomationSentence` and the catalog page state it. Details the issue does not spell out:

- `setSentence()` takes the parts, and also the object `getSentence()` returns. Texts next to each other become one, and an empty text is left out.
- A tag whose option has left the list stays. `getSentence()` still reports its `optionId`, and `setSentence()` refuses that id, as the issue has it for every id without an option.
- Picking the option a tag already has changes nothing, so no event fires.
- `min` is a whole number above 0.
- `{kind}` in `changeKind` is in lower case, as in upstream's text.
- `setLabels()` starts from the defaults, as in the other components.
- When the control that has focus goes, focus moves to the one in its place: from "Turn on" to the switch, from the switch to "Turn on", or to the field when "Turn on" is disabled.
- Removing the element closes the menu and keeps the sentence and the draft.

### Identity

- **Tags** have a key from the element. A tag keeps its node while it is in the sentence, also when its option changes: then only the node of its words is new, which plays their entrance again, as upstream's does.
- **Texts** between tags are matched by position: the n-th text has the n-th node.
- **Suggestions** and **menu rows** are matched by option `id`. In the menu the active row is kept by `id` too, and when its option goes, the first row is active. In the list of suggestions, the row that an arrow key or the pointer chose is kept by `id` until the person types again. While that option is not in the list, or when none was chosen, the first row is active, so another order of the options can then make another phrase the active one.
- All follow the order of their data with `orderChildren()`. The field never moves.

### The menu

One menu serves every tag. It is a manual popover in the top layer (decision 0008), placed by `internal/placement.ts` before each frame while it is open, with upstream's 6px gap and SidebarNav's 8px margin (decision 0015). It is manual because a press on another tag moves it there, where an automatic one would close first. The document has one listener while it is open, for a press outside.

The highlights do not use `internal/glide-highlight.ts`. That one follows the pointer and the focus, and hides when both leave. Here the highlight is the active row: the arrow keys move it while focus stays on the field or on the menu, and it stays when the pointer leaves. So the element writes its place, as PromptBar's lists do.

### Triage of reference behaviors

| | Behavior | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| A01 | Fixed phrases and rules, nothing reported | As read | Host data and two events | fix | Port tests |
| A02 | A script types a sentence until the first pointer or key event, with a drawn caret | It stops there and leaves what it typed | None | drop | `reference.spec.ts` |
| A03 | A product's logo for some phrases | As read | The icon of the kind | drop | Screenshots |
| A04 | Completion: the longest phrase from a word start, at most five options, in any case. Finished words settle | As read | Same | match | SENTENCE-01, SENTENCE-02 |
| A05 | Typing away from the end settles nothing and hides the faint text | As read | Same | match | CARET-02 |
| A06 | Punctuation takes the place of the space after a tag | As read | Same | match | CARET-03 |
| A07 | The keys in the field, among them Tab, which does not leave the field while there is a completion | As read | Same | match | SENTENCE-01 to SENTENCE-06, CARET-01, CARET-02, KEYS-01 |
| A08 | Finished words settle while an input method composes | The field gets a new value in the middle of it: "ni hao", composed to "你好", ends as "ni hni hani hao你好" | Nothing settles until it is done | fix: typed text is garbled | KEYS-02, with both results; port test |
| A09 | The faint text and the list need focus, and the list two options | As read | Same | match | SENTENCE-02, SENTENCE-04 |
| A10 | The field is as wide as its text | Measured when the text changes. A word longer than the line runs out of the card | The width comes from CSS, so it follows a font that loads late. The field ends with the line and scrolls | fix: what is typed cannot be seen | WIDTH-01; port test |
| A11 | A press on the empty part of the line goes to the end of the field | As read | Same | match | CARET-03 |
| A12 | The menu lies in the line, and is kept inside it | As read | In the top layer, and kept inside the viewport | fix: a clipping ancestor cuts it off | Port tests |
| A13 | The menu's keys and focus | As read | Same | match | MENU-01, MENU-02 |
| A14 | The menu's active row is only a highlight | No attribute names it | `aria-activedescendant` | fix: a control without a name | `reference.spec.ts`; port test |
| A15 | Focus when a press on a tag closes its own menu | On the page | On the tag | fix: focus is lost | `reference.spec.ts`; port test |
| A16 | "Remove" joins the text around a tag | One doubled space goes. "When [tag], …" becomes "When , …" | Same | match | MENU-02, MENU-03 |
| A17 | The field's `aria-controls` names a list that exists only while it shows | As read | The list is always there, hidden | fix | `reference.spec.ts`; accessibility check |
| A18 | No attribute names the active suggestion for the field | As read | Same. `aria-selected` marks the row, and the faint text is the active phrase | match, recorded | None |
| A19 | Focus on "Turn on" after a press | On the page | On the switch | fix: focus is lost | FOCUS-01 |
| A20 | The switch stays on when the sentence loses its trigger, and Enter turns it on again from off | As read | Same | match | SENTENCE-06 |
| A21 | A held Enter | It takes a phrase and goes on to turn the automation on | It counts once | fix: a change the person did not ask for | `reference.spec.ts`; port test |
| A22 | Motion: a tag 200ms with a sheen of 520ms, words 220ms, list 160ms, menu 180ms, highlights 220ms, switch 200ms | As read | Same | match | Motion tests |
| A23 | Reduced motion | Fades, no sheen, and the global cap of 0.01ms | Same, through the shared foundation | match | Motion test |
| A24 | A tag does not wrap | One wider than the card runs past its edge | Same | match | `reference.spec.ts`; the constrained screenshots |
| A25 | 340px of height and 24px above the card, for the menu and the list | As read | As tall as the card | drop | Screenshots |
| A26 | Backspace at the start of the field takes one UTF-16 unit | Read from source: an emoji at the end of the text would be cut in half. A person cannot get there in the reference, where settled text always ends in a space | It takes one character as a person sees it. A sentence from the host can end in an emoji | fix: broken text is reported | Port test |

### Inks

`text-ink-3` is below the 4.5 contrast that the accessibility check asks for in both themes. The title, the hints in the list, the heading of the menu, "Tab to complete" and the faint text take the muted ink. The faint text is hidden from assistive technology, but the check measures what is seen.

### Tokens

Six global tokens are new: `--global-bui-size-unit-64`, `--global-bui-size-unit-232`, `--global-bui-size-unit-460`, `--global-bui-motion-duration-80`, `--global-bui-motion-duration-520` and `--global-bui-shadow-knob`.

The switch and the button are built here with local styles. A second port that uses the same switch can move it to shared styles.

### Visual comparison

`visual.spec.ts` compares the fixture frame, and the room below it for an open menu, on both sides within one Chromium run, in light and dark, at 375px and 1280px, in every state of its `states` list. The accepted differences:

- **The inks above.** Each text is first checked: its ink is the reference's, or the muted ink where that has `text-ink-3`. For the screenshot only, the port's texts then take the reference's inks.
- **The logos.** Where the reference shows one, both sides draw no icon. No channel in upstream's data goes without a logo, so the icon of a channel is not compared.
- **The room for the menu and the list.** The reference loses it for the comparison.
- **An open menu: up to 17 pixels, by up to 6 per channel.** Chromium anti-aliases the corners of the highlight a shade apart in the top layer, as in decision 0015. Both menus get a layer of their own for the screenshot (`will-change: transform`). Without that, Chromium also draws the shadow and the focus ring of the port's a shade apart: about 5,000 pixels, by up to 7. The computed shadows and rings are the same.
- **The last tag, turned on, at 375px: 4 pixels of its right edge, by up to 4 per channel.** The boxes are the same on both sides.

Upstream keeps the menu inside the line and the port inside the viewport. For a tag near the end of the line the two lie apart, so the menu is compared at a tag that starts the line.

## Rationale

The logic of the sentence is in a file of its own, `sentence.ts`, without DOM. It is upstream's reducer, and the element draws what it returns.

The field's width comes from a hidden copy of the draft that lies under the input. Upstream measures such a copy and writes a width, which stays wrong when the web font arrives after the measurement.

## Regression check

`pnpm verify automation-sentence`. The specs are in `tests/components/automation-sentence/`, and `tests/consumer/types/automation-sentence.ts` checks the declarations.
