# 0024 · ContextCards port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-27
- **Issue:** #57
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [ContextCards](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/ContextCards.tsx) shows retrieved chunks of knowledge under a heading with a count, one card each. The host contract is the one accepted in issue #57.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. `scenarios.spec.ts` and `reference.spec.ts` keep the observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiContextCards` and the catalog page state it. Two details:

- `count=""` is a count, so the badge is empty. Only without the attribute does the badge show the number of chunks.
- Without chunks the list is hidden, so assistive technology does not meet an empty one. The heading and the count stay.

### Identity

**Cards** are matched by index. A chunk keeps its card while the list has a chunk at its index. A longer list adds cards at the end, and only those rise in. A shorter one removes only the cards past its end. A text is written only when it changes, so a selection in it survives. This is the rule of ToolChips' lines (decision 0014), with the same `resizeChildren()`.

### Triage of reference behaviors

| Behavior | Upstream (read) | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| The chips wait 700ms after mount, then appear over 300ms, 80ms apart | lines 59–65, 99–107 | As read | Same, from each connection | match | CARD-02, CARD-03, CARD-09 |
| Each card rises in over 400ms, 100ms apart. The heading row fades in | lines 69–72, 83–85 | As read | Same | match | CARD-08 |
| A card added after the chips have shown | One state for all chips, line 59 | It rises in with its chip showing | Same | match | CARD-04 |
| Reduced motion | Durations are cut, delays and the timer stay | The chips are still hidden until 700ms | Everything shows at once | fix | CARD-10; port test |
| The count | A label, default "32", lines 24–27 | "32" above two cards | The number of chunks, or the `count` attribute | fix | CARD-05; port test |
| Two chunks with one title | Cards are keyed by `title`, line 81 | When the chunk before them goes, a card of a chunk that is gone stays: three cards for two chunks | Matched by index: two cards | fix | CARD-06 |
| A title that changes in place | line 81 | The card is made again and enters again | The card stays, and only its text changes | fix | CARD-07; port test for nodes |
| `tone` | A Tailwind class name, line 16 | As read | `red`, `green`, `orange` or `accent` | fix | Port test for tones |
| The source chip lightens under the pointer and has an arrow | lines 98–114 | As read. It is text, not a control | Same | match | `reference.spec.ts`; `visual.spec.ts`, `hovered chip` |
| Structure | No list, lines 68–86 | No list, heading or control is exposed | A list, named by the heading unless that is blank | fix | Port test for the list |
| Icons | Not `aria-hidden`, lines 89, 113 | As read | Hidden from assistive technology | fix | Port test for the list |
| Blank texts | Shown as they are | Empty places in the card, and an empty badge | Same | match | `visual.spec.ts`, `tones` |
| Inks of the size and of the badge | lines 92, 109 | Contrast below 4.5:1, see below | Inks that pass | fix | axe; `visual.spec.ts` |
| Long texts | | See below | | match and fix | CARD-11 |
| Default chunks | lines 29–49 | Demo content | None. The fixture passes them | drop | Port test for the count |
| `className` and `variant` | lines 51–57, 68 | | None. A host styles the element | drop | – |

The source has no global listener, portal, pointer capture or network request.

### Long texts

Observed with the dataset `long` at 375px and 1280px. The outcome is the same at both widths.

| Text | Upstream | Port | Triage |
|---|---|---|---|
| Heading | Wraps | Same | match |
| Count of several words beside a long heading | Wraps, and leaves its badge above and below | Stays on one line in its badge | fix |
| Title | Cut short with an ellipsis. The icon before it narrows | Same | match |
| Size | Never gives way: the title is squeezed to nothing, and the card cuts the size off | The title and the size share the bar. Each is cut short only when it needs more than its share | fix |
| Text of the chunk | Wraps. The card cuts off a word wider than itself | Wraps, and such a word breaks | fix |
| Source | Wraps out of the chip, which stays 24px high | Cut short with an ellipsis | fix |
| Badge | Spills out of its 14px square, over the texts around it | The square widens with the text, up to half the chip, and then the text is cut short | fix |

Upstream's three-letter badges, such as "CSV", already reach a fraction of a pixel past each side of the square. The port lets a text do so by up to 1px. The square then keeps upstream's size in the ordinary case.

### Inks

Contrast in the drawn colors. Below 4.5 fails.

| Text | Theme | Upstream | Port |
|---|---|---|---|
| Size of a chunk, `text-ink-3` | light | 2.7 | 5.8 |
| | dark | 3.1 | 6.5 |
| White on the red badge | light | 4.0 | 4.7 |
| | dark | 3.3 | 5.7 |
| White on the green badge | light | 3.6 | 5.2 |
| | dark | 2.5 | 7.6 |
| White on the orange badge | light | 3.0 | 6.3 |
| | dark | 2.4 | 8.0 |
| White on the accent badge | light | 3.6 | 5.2 |
| | dark | 2.9 | 6.5 |

- The size takes the muted ink, as other small texts do (decision 0014).
- The badge keeps upstream's four colors, and its text takes a dark ink in both themes. The new theme token `--theme-bui-text-on-status` holds it. Upstream's own dark ink, `gray-247`, does not pass on the light theme's red, so the token is the darker `gray-182` of the palette.

axe does not measure a badge whose text reaches past its square. Whether "CSV", "DOC" or "PPT" does depends on how the platform draws it. The accessibility tests therefore also give each badge the text "JS", so every tone is measured on every platform.

### Tokens

New: the 7px font size, the bold weight and `--theme-bui-text-on-status`.

### Visual comparison

`visual.spec.ts` compares the fixture frame on both sides within one Chromium run, in light and dark, at 375px and 1280px, in six states: upstream's two chunks, the same before the chips show and with the pointer on a chip, every tone with unusual and blank texts, a long title, and the constrained frame.

The accepted differences are the two inks above, for contrast. Each text is first checked: its ink is the reference's, or one of those. Then, for the screenshot only, the port's texts take the reference's inks, and every pixel must match. There is no other allowance.

The other long texts are laid out differently on purpose, so a comparison of pixels says nothing about them. CARD-11 compares where their texts are and how much of each can be seen.

`tests/components/context-cards/screenshots/` holds the reviewed pairs at 1280px, with the port's real inks.

## Rationale

A card for a chunk that is gone, a number that is not the number of chunks and texts that cannot be read misreport what the host gave. Reduced motion, the list and the inks are what accessibility needs. The rest is copied as it is.

Darker badge colors with white text were considered. They would change the look of every badge, and need four new colors in each theme. A dark text needs one.

## Regression check

`pnpm verify context-cards`. The specs are in `tests/components/context-cards/`, and `tests/consumer/types/context-cards.ts` checks the declarations.
