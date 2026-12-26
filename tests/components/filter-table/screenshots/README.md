# Reviewed screenshots

The fixture frame at 1280px in both themes, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<state>.reference.png` is the React reference and `<theme>-<state>.port.png` the catalog, rendered in the same run. Each pair matches pixel for pixel, except for these differences (decision 0022):

- The text of the pills is in the default ink, and the count of a chip that is not selected in the muted ink, for contrast.
- The port's counts follow the rows. Upstream's are always 5, 2, 2 and 1.

The comparison checks each side's inks, then shows the reference's inks and counts on the port for its screenshot. These records are taken without that.

They were taken in Playwright 1.66.1's Chromium on macOS (arm64). They are a record for review, not a baseline: no test compares against them (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/filter-table/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
