# Reviewed screenshots

The fixture frame at 1280px in both themes, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<state>.reference.png` is the React reference and `<theme>-<state>.port.png` the catalog, rendered in the same run. Each pair matches pixel for pixel, except for these differences (decision 0010):

- With the sources list open, the port draws each source's domain in the muted ink instead of upstream's subtle ink, for contrast. The comparison checks each side's ink, then draws the port's domains alone in the reference's ink for its screenshot. These records are taken without that, in the real colours.
- One corner pixel of the last source image differs by 1 channel unit.
- The frame's bottom corners, which belong to the page, differ at 1280px.

They were taken in Playwright 1.66.1's Chromium on macOS (arm64), with the page behind the frame painted flat grey.

They are a record for review, not a baseline. No test compares against them, because screenshots from another platform would differ (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/streaming-text/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
