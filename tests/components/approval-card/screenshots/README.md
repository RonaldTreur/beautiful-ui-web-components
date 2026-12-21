# Reviewed screenshots

The fixture frame at 1280px in both themes, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<state>.reference.png` is the React reference and `<theme>-<state>.port.png` the catalog, rendered in the same run. Each pair matches pixel for pixel, except two texts the port draws in another ink for contrast (decision 0007): Continue and Send in the dark theme, and the sent message in the light theme. The comparison checks each side's ink, then draws the port's text alone in the reference's ink for its screenshot; these records are taken without that, in the real colours. The typed-answer pairs also differ by a few channel units at the edges of the focused field's row, which the port paints itself so focus stays visible (decision 0007). They were taken in Playwright 1.66.1's Chromium on macOS (arm64), with the page behind the frame painted flat grey.

They are a record for review, not a baseline: no test compares against them, because screenshots from another platform would differ (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/approval-card/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
