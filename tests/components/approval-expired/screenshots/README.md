# Reviewed screenshots

The fixture frame at 1280px in both themes, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<state>.reference.png` is the React reference and `<theme>-<state>.port.png` the catalog, rendered in the same run. Each pair matches pixel for pixel, except for these differences (decision 0013):

- The port draws several texts in other inks than upstream, for contrast: the detail, the countdown's label, the "asked at" line, the folded line and Undo in the muted ink instead of the subtle ink; the strip's text without upstream's 90% opacity; the expired strip and the urgent time in the ink instead of orange, in the light theme; and the failed strip in the ink instead of red. The comparison checks each side's own value, then draws those texts alone on the port as the reference draws them for its screenshot. These records are taken without that, in the real colours.
- In the waiting state at `0:12`, the clock glyph before the countdown may differ: up to 144 pixels, by up to 64 channel units. It has no text to find it by, and takes the footer's ink, which the port darkened.

The clock is stopped, so the countdown reads `0:12`, or `0:05` in the urgent state. Every entrance has ended. The sending text never stops shimmering, so it is paused 300ms into its sweep. The catalog page holds the fixture's card alone, as the reference page does: with its shimmering Sending example on the page, Chromium on Linux draws dimmed text without subpixel rendering (decision 0013).

They were taken in Playwright 1.66.1's Chromium on macOS (arm64), with the page behind the frame painted flat grey.

They are a record for review, not a baseline. No test compares against them, because screenshots from another platform would differ (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/approval-expired/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
