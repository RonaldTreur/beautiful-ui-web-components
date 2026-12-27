# 0029 · FineTuneCard port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-27
- **Issue:** #62
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [FineTuneCard](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/FineTuneCard.tsx) is a compact inspector: a three-way layout control, number fields that are dragged, typed in or moved with the arrow keys, and a menu. It is the first port with a value that is dragged, so its pointer rules are written here for RecordsTable, TaskRowsPlan and Flowchart to follow.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. `scenarios.spec.ts`, `motion.spec.ts` and `reference.spec.ts` keep the observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiFineTuneCard` and the catalog page state it. Details the issue does not spell out:

- `value`, `min` and `max` are meant as whole numbers. A value is rounded, then kept between the limits.
- `suffix` is a string. Anything else is refused.
- `setLabels()` starts from the defaults, as in the other components, and refuses a blank label. Several of them name a control.
- When `setOptions()` takes the last option away while the menu or its button has focus, focus moves to the first layout button, as the whole row goes.
- A draft is read with `Number()`, so "1e2" is 100 and "12px" is not a number.
- The menu's button closes the menu too, and has focus afterwards. The element sets it, as WebKit gives a pressed button no focus.
- Removing the element discards a draft. Chromium first takes focus from the input, while the element is still connected, so there the draft is committed and the event fires. Firefox and WebKit send nothing. The two cannot be told apart from inside the element.

### Pointer rules of a drag

These extend decision 0008. RecordsTable, TaskRowsPlan and Flowchart are to follow them.

1. Only the primary button starts a drag (`button === 0`), and a second pointer does not join one.
2. The handle captures the pointer. The listeners are on the list around the handles, added on connection and removed on disconnection. Nothing is added to `window` or `document`, and no document style is written.
3. A value is worked out from where the drag began, never from the last move. A pointer that goes past a limit and comes back meets the value where it left it.
4. `pointerup`, `pointercancel` and `lostpointercapture` end the drag, and so does a move without the primary button: a mouse sends no `pointerup` while another of its buttons is down. The value the drag reached stays.
5. Disconnecting ends the drag. So does a host write to the thing that is dragged. Any other host write leaves it going.
6. The handle has `touch-action: none` and `user-select: none`, and the press is canceled, as in decision 0008. Without that WebKit starts a text selection on the handle. When a drag ends before the release, as by a host write, the selection grows over what the pointer passes, and on Linux an input there took focus.
7. A handle that can be focused takes focus on the press, before the drag starts, so that an edit elsewhere is committed first. It shows no focus ring for it.
8. An event fires for each new value, not for each move.

### Identity

- **Fields** are matched by `key`. A field that stays keeps its label and its input, and with them focus and the caret, wherever it moves.
- **Options** are matched by `key`, and an option that stays keeps its row.
- Both follow the order of the host's list with `orderChildren()`, which never moves the node that has focus.
- The three layout buttons are fixed.

### Triage of reference behaviors

| | Behavior | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| F01 | Typing is parsed, limited and written back at every keystroke | From 324 with a minimum of 40: "120" gives 40, 402, 999. "5000" and "412.7" end at 999. An emptied field and "abc" give 40. The point is dropped | A draft until Enter or leaving. 120, 999, 413, and 324 for the last two | fix: values cannot be typed | TUNE-03, with both results |
| F02 | Any button starts a drag | The right and the middle button do | The primary button only | fix | TUNE-07 |
| F03 | A drag ends on `pointerup` alone | After `pointercancel`, or after lost capture and a release elsewhere, the value follows a pointer that is not pressed | See the rules above | fix | TUNE-05, TUNE-06; port tests |
| F04 | Capture on the label, no listener on `window` or `document`, no document style | As read | Same, with the listeners on the list | match | Port tests |
| F05 | 2px of travel is one step, from where the drag began | As read | Same | match | TUNE-04 |
| F06 | `onChange` inside a state updater | One call per edit in the production build, in every engine | One event | match | TUNE-01 |
| F07 | `onChange` when nothing changed | For the shown layout, the selected option, an arrow key at a limit and a move within a step | No event | fix | TUNE-01, TUNE-02, TUNE-04, with both results |
| F08 | The type before a choice | The placeholder's text. Another placeholder makes the old one count as a choice, and "Edited" shows | `null` | fix | `reference.spec.ts`; TUNE-01 |
| F09 | Options are keyed by their text | Of two with one text, one row stays after the list drops it | `key` | fix | `reference.spec.ts`; port test |
| F10 | Focus after a press or a drag on a label | On the label while pressed. After a click, on the input in every engine. After a drag, on the input in Chromium and WebKit and on the label in Firefox | On the label. It is outside the input's `<label>` | fix: focus that moves by itself | TUNE-08 |
| F11 | The slider's keys and value | The four arrow keys. `aria-valuenow` without the suffix | Same | match | TUNE-01, TUNE-09 |
| F12 | The menu's focus and keys | It takes no focus, has no Escape, arrow keys or outside press. After a choice focus is on the page | As in the issue, as PromptBar's model menu (decision 0017) | fix | `reference.spec.ts`; port tests |
| F13 | The selected option | Told by its background | `aria-current` too | fix | `reference.spec.ts`; port test |
| F14 | The chosen layout | `aria-pressed` | Same | match | TUNE-02 |
| F15 | The menu's place and highlight | Above its button, inside the card, with GlideMenu | Same, with `internal/glide-highlight.ts` | match | Screenshots; motion test |
| F16 | Motion | "Edited" 250ms, shimmer 1400ms, thumb 300ms, tint 200ms, chevron 200ms, menu 200ms from its bottom right corner, highlight 220ms | Same | match | Motion tests |
| F17 | Reduced motion | The global cap of 0.01ms | Same, through the shared foundation | match | TUNE-10 |
| F18 | New `fields` props | Old values stay, and a new field shows none | `setFields()` starts over | fix | `reference.spec.ts`; port test |
| F19 | Default title, fields and options, and an unused `variant` | As read | In the fixture | drop | None |

The highlight is on the focused row as soon as the port's menu opens, because the menu takes focus. In the reference it shows once a row is focused or under the pointer.

### Inks

Contrast of the tokens on the surface each text has. Below 4.5 fails.

| Text | Theme | Upstream | Port |
|---|---|---|---|
| A field's label, the suffix, "Type", the placeholder, `text-ink-3` | light | 2.4 to 2.7 | 5.2 to 5.8, muted ink |
| | dark | 2.4 to 3.1 | 5.1 to 6.5, muted ink |
| A focused label, `text-accent-ink` | light | 4.3 | 14.4, default ink |
| | dark | 6.3 to 7.2 | 11.0 to 12.6, default ink |
| "Edited", `text-green` | light | 3.6 | 16.1, default ink |
| | dark | 6.3 | the same green |

"Edited" uses `--theme-bui-status-success-text`, and its check mark keeps the green. The shimmer of "Adjust" keeps upstream's colors, as in the other ported components.

### Tokens

Four global tokens are new: `--global-bui-size-unit-120`, `--global-bui-size-unit-240`, `--global-bui-radius-2` and `--global-bui-border-width-1-2`.

### Visual comparison

`visual.spec.ts` compares the fixture frame on both sides within one Chromium run, in light and dark, at 375px and 1280px, in every state of its `states` list. The accepted differences are the inks above. Each text is first checked: its ink is the reference's, or one of those. For the screenshot only, the port's texts then take the reference's inks, and every pixel must match. Nothing is masked.

The comparison holds three things still that change from run to run. The shimmer is paused 300ms in. Every text is repainted on both sides, as a new ink changes how Chromium anti-aliases the corners near it. The reference's row is focused once its menu stands still, because upstream measures it at the size it is drawn.

## Rationale

The label is outside the `<label>` of the input, and not inside with its click canceled, so there is no default to undo. The padding around the input stays inside the `<label>`, so a press there still goes to the input.

The document has one listener while the menu is open, for a press outside. It goes when the menu closes or the element is removed. A drag has none.

## Regression check

`pnpm verify fine-tune-card`. The specs are in `tests/components/fine-tune-card/`, and `tests/consumer/types/fine-tune-card.ts` checks the declarations.
