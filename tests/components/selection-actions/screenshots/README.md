# Reviewed screenshots

The fixture frame at 1280px in both themes, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<state>.reference.png` is the React reference and `<theme>-<state>.port.png` the catalog, rendered in the same run. Each pair matches pixel for pixel, except for these differences (decision 0034):

- The port draws the field's placeholder and Try again in the muted ink instead of upstream's subtle ink, for contrast. The comparison draws those two on the port as the reference draws them. These records are taken without that, in the real colors. Try again under the pointer is the same on both sides.
- The package's build writes the light highlight in whole steps of 8 bits. The fill is the same, and the edges of the letters on it are up to one step apart. The comparison gives the port the reference's fraction.

They were taken in Playwright 1.66.1's Chromium on macOS (arm64), with the frame alone on the page and the page behind it painted flat grey.

They are a record for review, not a baseline. No test compares against them, because screenshots from another platform would differ (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/selection-actions/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
