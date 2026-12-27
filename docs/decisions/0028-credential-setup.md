# 0028 · CredentialSetup port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-27
- **Issue:** #61
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [CredentialSetup](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/CredentialSetup.tsx) connects one fixed service with two fixed fields, a fake check and a storyboard that plays by itself. The host contract is the sketch in `credential-setup-api.md` with the owner's answers in decision 0009, restated in issue #61.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. `scenarios.spec.ts`, `motion.spec.ts` and `reference.spec.ts` keep the observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiCredentialSetup` and the catalog page state it. What the issue left to the port, and details it does not spell out:

- The masking option is `masked`.
- The form-level error clears with the next edit of a field, a moved value or the next press on Connect.
- An error that comes from a label follows `setLabels()`.
- A label of the host's that is only `{service}` would show nothing without a service. Its default shows then, so every control keeps a name.
- When `setFields()` removes the field that has focus, focus moves to the field that takes its place, else to the last field, else to Connect. When `showDisconnected()` hides the button that has focus, it moves to the first field, and so it does when the setup link goes. When a field is no longer masked, focus moves from its button to its input.
- An answer that fails after its signal aborted is ignored too, and not reported.

### Identity

- **Fields** are matched by `name`. A field that stays keeps its input node, value, caret, focus, error and note, wherever it moves. The order follows the list, with `orderChildren()`, which never moves the field that has focus.
- **Rows of the summary** are matched by the same `name` and follow the same order.

### Where a value can be

Only in the `value` property of an input, and for the length of a call in the arguments of the host's functions. The element keeps no copy, and the errors it reports are new ones with a fixed text.

### Triage of reference behaviors

The numbers are those of `credential-setup-api.md`.

| | Behavior | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| R01 | A recognised value moves to its field | Trimmed, with a note, focus and the caret at its end | Same | match | Paired |
| R02 | Any other paste is native | Not trimmed, at the caret | Same | match | Paired |
| R03 | Typing clears the error and the note of its field, Connect the note | As read | Same | match | Paired |
| R04 | Connect shows every error and focuses the first invalid field | The page does not scroll | Same | match | Paired |
| R05 | While checking: read-only fields, Connect at 50% opacity, a shimmer | Under the pointer Connect goes to 90% | Same, the pointer included | match | Paired |
| R06 | A rejected check shows a field error | Focus stays | Same, with the host's messages | match | Paired |
| R07 | `h3` with `aria-live`, folds of 260, 180 and 120ms | As read | Same | match | Paired; motion tests |
| R08 | Replace keys empties the form and focuses the first field a frame later | As read | Same | match | Paired |
| R09 | Cancel returns to the summary | The draft stays in the folded form, and Replace keys empties it | The draft goes at once | match, emptied earlier | Paired; `reference.spec.ts`; port test |
| R10 | Each value is in the `value` attribute | As read | In the property only | fix | `reference.spec.ts`; port test |
| R11 | Both values stay after a success | In the folded inputs | Every input is emptied. The host gives the hints | fix | `reference.spec.ts`; port test |
| R12 | Focus after a success and after Cancel | Falls to the page | On Replace keys | fix | `reference.spec.ts`; port test |
| R13 | Fixed ids | A second instance repeats them | Ids are inside each shadow root | fix | `reference.spec.ts`; port test |
| R14 | The note lowercases the label | As read | The host's `movedMessage`. The default label does not | match | Paired |
| R15 | Values show in clear | As read | Same, unless the field is `masked` | match | Port test |
| R16 | `noValidate`, and Enter submits | As read | Same | match | Paired |
| R17 | A note is its field's `aria-describedby` and `aria-live` | Also when empty | Same | match | Paired: the driver reads notes through it |
| R18 | Reduced motion | The global cap of 0.01ms | Same, through the shared foundation | match | Paired |
| R19 | Storyboard, sample values, fake check, texts of one service, `variant` | Pastes at 1400 and 3200ms, connects at 4400ms, starts over at 10000ms | In the fixture or the host's | drop | `reference.spec.ts` |
| | The setup link | Fixed, in a new tab | `setup-href` | match | Port test |
| | The service's mark | A third party's | The `logo` slot, without a fallback | drop | None |

### Inks

Contrast in the drawn colors. Below 4.5 fails.

| Text | Theme | Upstream | Port |
|---|---|---|---|
| Beside a label, `text-ink-3` | light | 2.7 | 5.8, muted ink |
| | dark | 3.1 | 6.5, muted ink |
| The error of a field, `text-red` | light | 4.0 | 16.1, default ink |
| | dark | 4.7 | the same red |

The errors use `--theme-bui-status-danger-text`. The ring of the field keeps the red. The placeholder keeps upstream's subtle ink, and so does the shimmer, as in the other ported components.

### Tokens

No token is new.

### Visual comparison

`visual.spec.ts` compares the fixture frame on both sides within one Chromium run, in light and dark, at 375px and 1280px, in eleven states: empty, errors with and without focus, a moved value, checking, rejected, connected, replacing, the link under the pointer, and errors and the summary in the constrained frame. The accepted differences are the inks above. Each text is first checked: its ink is the reference's, or one of those. For the screenshot only, the port's texts then take the reference's inks, and every pixel must match.

Two areas are masked on both sides. The logo's box always is, as upstream's mark is a third party's. The fields are in the states that have values in them.

Three things of the port have no pair, because upstream has none: the show button of a masked field, the form-level error, and a header without room for the link and the longest word of the heading, where the link goes below. Port tests cover them.

### Values in tests

- The dataset holds the parts of each value, and `buildValue()` joins them when a test runs. Upstream's two rules need the shapes of a real vendor, so their values are visibly synthetic. The other fields belong to a made-up service.
- Every spec here turns off Playwright's trace, video and failure screenshot, which would store the typed text.
- The catalog's handler logs the names of the fields and the length of each value.
- A paste is a real copy and a real paste with the keyboard, as Firefox does not let a script's paste event carry text.

## Rationale

The form-level error sits in the bottom row, where the checking label was a moment before, so the answer shows where the person looks. It wraps to a line of its own in a narrow host.

The element focuses Replace keys only when focus was inside it. A check takes a while, and someone who moved on should not be pulled back.

## Regression check

`pnpm verify credential-setup`. The specs are in `tests/components/credential-setup/`, and `tests/consumer/types/credential-setup.ts` checks the declarations.
