# Reviewed screenshots

The fixture frame at 1280px in both themes, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<state>.reference.png` is the React reference and `<theme>-<state>.port.png` the catalog, rendered in the same run. Each pair matches pixel for pixel, except the empty message's hint, which the port draws in the muted ink for contrast. The comparison checks each side's hint colour, then draws the port's hint alone in the reference's ink for its screenshot; these records are taken without that, in the real colours. They were taken in Playwright 1.66.1's Chromium on macOS (arm64), with the page behind the frame painted flat grey.

They are a record for review, not a baseline: no test compares against them, because screenshots from another platform would differ (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/search-list/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
