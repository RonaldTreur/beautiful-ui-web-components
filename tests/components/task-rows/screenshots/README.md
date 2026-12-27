# Reviewed screenshots

The fixture frame at 1280px in both themes and both variants, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<variant>-<state>.reference.png` is the React reference and `.port.png` the catalog, rendered in the same run. Each pair matches pixel for pixel, except for the inks that decision 0027 records. `<theme>-every-status.port.png` has no pair: upstream cannot show a failed row without the retry icon.

The comparison checks those inks, then draws the port's texts in the reference's inks for its screenshot. These records are taken without that.

They were taken in Playwright 1.66.1's Chromium on macOS (arm64). They are a record for review, not a baseline: no test compares against them (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/task-rows/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
