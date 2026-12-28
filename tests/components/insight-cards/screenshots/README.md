# Reviewed screenshots

The fixture frame at 1280px in both themes, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<state>.reference.png` is the React reference and `<theme>-<state>.port.png` the catalog, rendered in the same run. Decision 0034 lists every accepted difference: inks changed for contrast, the colors of the lines, and what sets a canvas and SVG apart.

The comparison checks those inks, then draws the port's texts and lines in the reference's colors for its screenshot. The port's records are taken without that. The reference's are taken without its time labels and its row of toggles, which the port drops, and after the metric toggle both are without their chart.

They were taken in Playwright 1.66.1's Chromium on macOS (arm64). They are a record for review, not a baseline: no test compares against them (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/insight-cards/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
