# Reviewed screenshots

The fixture frame at 1280px in both themes, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<state>.reference.png` is the React reference and `<theme>-<state>.port.png` the catalog, rendered in the same run. Each pair matches pixel for pixel (decision 0035).

The page's clock is stopped, and both sides have drawn the same number of frames. The hop is held 450ms in, at its highest, as a plain transform, and each canvas is shown as an image of its pixels (decision 0035).

They were taken in Playwright 1.66.1's Chromium on macOS (arm64), with the page behind the frame painted flat grey.

They are a record for review, not a baseline. No test compares against them, because screenshots from another platform would differ (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/agent-avatar/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
