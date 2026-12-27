# 0023 · CodeBlock port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-26
- **Issue:** #56
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [CodeBlock](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/CodeBlock.tsx) is a light editor panel with two views, a line-numbered listing with a copy button and a unified diff. The host contract is the one accepted in issue #56.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. `reference.spec.ts` keeps the reference-only observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiCodeBlock` and the catalog page state it. Three details:

- A `copyText` that is given and is not a string is refused with a `TypeError`, like a line that is not one.
- The `variant` property reads the attribute as it is, as `filter` of FilterTable does (decision 0022).
- `copyName` should contain the text of `copy`. Otherwise the automated check reports `label-content-name-mismatch` at rest. The element does not check it.

### Who writes to the clipboard

StreamingText only reports a press on its copy button, because only its host knows what a copy of a reply should hold (decision 0010). CodeBlock holds the exact text, so it writes it itself and reports `code-copied` after the write succeeded.

### Identity

- **Lines** are matched by index. **Diff rows** are matched by index, and **pieces** by index within their row. Each keeps its node while the list has an entry at its index. A longer list adds nodes at the end, and a shorter one removes only those past its end.
- The content of a line or piece, its tokens, is made again only when its text changes.
- Both views are in the document, and the one that does not show is `hidden`. So switching keeps the nodes of both.

ToolChips matches its lines the same way with the same DOM operations, so its helper `resizeChildren()` moved to `packages/ui/src/internal/indexed-list.ts`, which both import.

### Triage of reference behaviors

| Behavior | Upstream (read) | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| A copy that fails | No rejection handler, lines 148–154 | An uncaught error when the write is refused and when the page has no clipboard. The button stays "Copy" | Nothing changes, is reported or is left unhandled | fix | Port tests for both; `reference.spec.ts` |
| Each copy starts a 1500ms timer of its own | line 152 | A second press after 1000ms shows "Copied" for 500ms more | Same | match | CODE-06 |
| No timer is cleared | line 152 | As read | Every timer is cleared on disconnect | fix | Port test for detaching |
| The button is always named "Copy code" | line 176 | The automated check reports `label-content-name-mismatch` while "Copied" shows. Nothing announces the copy | "Copied" is the name while it shows, and a status region announces it | fix | axe; port test for the name; `reference.spec.ts` |
| Copy writes `code`, or the lines joined | line 146 | As read. Without lines, the empty string | Same, with `copyText` | match | CODE-05 |
| The view is switched from outside | `variant`, line 144 | As read | `variant`, `code` or `diff` | match | CODE-01 |
| The header counts the `add` and `del` rows | lines 156–157, 169–172 | As read | Same | match | CODE-01, CODE-03 |
| One gutter: `old` on a `del` row, `cur` on any other, nothing for `null` | lines 200–201, 211 | As read. Three digits fill the 20px gutter. From 1000 on the number runs over the rule into the code | Same | match | CODE-01, CODE-03 |
| A piece's `change` is drawn on a row of any type | lines 79–105 | As read | Same | match | `visual.spec.ts`, `unusual` |
| Nothing says in text that a row is added or removed | lines 53, 205–211 | As read: tint, bar and number color only | Text for assistive technology on each such row, from the labels, not drawn and not selectable | fix | Port test for rows; `reference.spec.ts` |
| Token coloring | One expression per line and per piece, lines 56–77 | Token for token as read | The same expression, with its groups named by kind | match | CODE-04 |
| The bar of a removed row is hatched, 1.5px stripes on a bar 3px wide | `HATCH`, line 53 | Chromium and WebKit draw the stripes. Firefox draws one in some 17px | Same, in each engine | match | CODE-02 |
| Wrapping, the gutter rule, numbers that cannot be selected, a file name cut short | lines 165, 196, 211–212, 221–225 | As read | Same | match | CODE-02, CODE-08, CODE-09; `visual.spec.ts` |
| An empty line | An empty `code` has no height, lines 223–225 | 18px high, the height of its number, where other lines are 20.6px | Same | match | `visual.spec.ts`, `unusual` |
| The code's face | `font-mono` on the body of the panel, line 193 | JetBrains Mono shows in the header and the gutter only. The code is in the system's monospace face | Same, see below | match | CODE-09; `visual.spec.ts` |
| What assistive technology gets | No list or table | Each row is its number and a `code` element, in order | Same, with the text above | match | CODE-01 |
| Inks | Throughout | Contrast below 4.5:1, see below | Inks that pass | fix | axe; `visual.spec.ts` |
| Default file name, listing and diff | `FILE`, `CODE_LINES`, `DIFF` | Demo content | None. The fixture passes them | drop | Port test for defaults |
| Colors of the button change over 100ms | line 179 | As read | Same | match | `motion.spec.ts` |

### The face of the code

Tailwind's preflight gives `code` elements the face of `--font-mono`. It resolves that at `:root`, and upstream sets the variable inside it, `--font-mono-face`, on `<body>`. So the declaration is invalid there, and `code` falls back to Tailwind's own stack: `ui-monospace, SFMono-Regular, Menlo, …`. The reference build sets the variable where upstream's layout does, so this is upstream's look and not an effect of the fixture.

It looks like an oversight, but it loses no data and passes the accessibility check. The policy is to copy such quirks, so the port has the same stack on its `code` elements. A page that changes `--global-bui-font-family-mono` therefore changes the file name, the counts and the numbers, and not the code. Changing this to JetBrains Mono is one declaration, if the owner prefers it.

The stack is written in the component's stylesheet and is not a token: the token check asks that a font family token starts with a face the package ships.

### Inks

Contrast, computed from the drawn color of each pair in Chromium. "Highlight" is the lowest value on a changed piece, on either tint. Below 4.5 fails.

| Ink of upstream's | Theme | Surface | Green tint | Red tint | Highlight |
|---|---|---|---|---|---|
| `text-ink-3`: line numbers, resting Copy text | light | 2.7 | – | – | – |
| | dark | 3.1 | – | – | – |
| `text-green`: count, number of an added row, "Copied" | light | 3.6 | 3.2 | – | – |
| | dark | 6.3 | 5.1 | – | – |
| `text-red`: count, number of a removed row | light | 4.0 | – | 3.5 | – |
| | dark | 4.7 | – | 4.0 | – |
| `text-ink-2`: plain code | light | 5.8 | 5.2 | 5.1 | 4.1 |
| | dark | 6.5 | 5.2 | 5.5 | 3.9 |
| `var(--accent-ink)`: keywords | light | 4.8 | 4.3 | 4.2 | 3.4 |
| | dark | 8.0 | 6.4 | 6.8 | 4.8 |
| `var(--orange)`: strings and numbers | light | 3.0 | 2.6 | 2.6 | 2.1 |
| | dark | 6.6 | 5.3 | 5.6 | 3.9 |

Each accepted difference in the screenshots is one of these:

- Line numbers and the resting Copy text take the muted ink, as ToolChips' "more" control does (decision 0014).
- The counts, the number of an added row and "Copied" take `--theme-bui-status-success-text` and `--theme-bui-status-danger-text`: the default ink in the light theme and upstream's color in the dark one. The number of a removed row takes the default ink, as ToolChips' removed preview lines do.
- Plain code in a highlight takes the default ink.
- Keywords on a tint or in a highlight take the default ink in the light theme. On a tint they still differ from plain code. In a highlight of the light theme they do not.
- Strings and numbers keep a hue of their own. No orange of the palette passes in the light theme, so there is one new color, `--global-bui-color-orange-490`: upstream's hue, darker, with the chroma that sRGB can show there. It passes on every surface, 4.6 or more. The theme token `--theme-bui-text-literal` holds it, and upstream's orange in the dark theme.
- In a highlight of the dark theme upstream's orange is too dark. There it is mixed with a quarter of the default ink, which passes and needs no second new color.

### Tokens

New: `--global-bui-color-orange-490`, the 44px size, the line height 1.65 and the theme token `--theme-bui-text-literal`. The color has no upstream declaration. Its inventory row derives it from upstream's `--orange`, which keeps its hue checked.

### Testing the clipboard

This is the first component that writes to the clipboard. CODE-07 copies on both sides and reads the clipboard back in all three engines:

| Engine | How a test may read it |
|---|---|
| Chromium | With the permissions `clipboard-read` and `clipboard-write` |
| WebKit | With `clipboard-read`. It does not know `clipboard-write`, and needs none |
| Firefox | Without a permission. It knows neither name |

Every other test replaces `navigator.clipboard.writeText` with a recorder, in every engine and on both sides, so that a failure can be made and a write counted. The helpers are in `tests/drivers/code-block.ts`.

### Visual comparison

`visual.spec.ts` compares the fixture frame on both sides within one Chromium run, in light and dark, at 375px and 1280px, in twelve states: both views with each dataset and in the constrained frame, and the copy button under the pointer, with keyboard focus, and after a copy with and without the pointer.

Each text is first checked: its ink is the reference's, or one of the accepted differences above. Then, for the screenshot only, the port's texts take the reference's inks, and every pixel must match. There is no other allowance.

The whole page is drawn afresh for the screenshot, and the frame gets no layer of its own. The bar of a removed row is a gradient, which Chromium dithers. On Linux, in a layer, the light theme's bar came out one shade apart in places between the two pages, although its color, size and position are the same. On the page itself every pixel matches.

`tests/components/code-block/screenshots/` holds the reviewed pairs at 1280px, with the port's real inks.

## Rationale

A failed copy that surfaces as an uncaught error, a copy nobody is told of and rows told apart by color alone lose what the person or the host needs. The inks are what the automated check needs. The rest is copied as it is.

A lighter tint of the highlights was considered instead of other inks. It would change the look of every diff, and would not help the line numbers, the counts and the strings on the plain surface.

## Regression check

`pnpm verify code-block`. The specs are in `tests/components/code-block/`, and `tests/consumer/types/code-block.ts` checks the declarations.
