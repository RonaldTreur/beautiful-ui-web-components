# Reviewed screenshots

The fixture frame at 1280px in both themes, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<state>.reference.png` is the React reference and `<theme>-<state>.port.png` the catalog, rendered in the same run. Each pair matches pixel for pixel, except for this difference (decision 0011):

- The port draws the secondary text and the line below the sources in the muted ink instead of upstream's subtle ink, and in the light theme the line counts in the ink instead of green and red, for contrast. The comparison checks each side's ink, then draws those texts alone on the port in the reference's ink for its screenshot. These records are taken without that, in the real colours.

At 375px, which has no record here, the comparison also allows the second source dot of the search variant to differ in anti-aliasing.

They were taken in Playwright 1.66.1's Chromium on macOS (arm64), with the page behind the frame painted flat grey.

They are a record for review, not a baseline. No test compares against them, because screenshots from another platform would differ (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/thinking-state/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
