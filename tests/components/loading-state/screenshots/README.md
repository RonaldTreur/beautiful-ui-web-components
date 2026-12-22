# Reviewed screenshots

The fixture frame at 1280px in both themes, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<state>.reference.png` is the React reference and `<theme>-<state>.port.png` the catalog, rendered in the same run. Each pair matches pixel for pixel, except for these differences (decision 0012):

- The port draws the elapsed time in the muted ink instead of upstream's subtle ink, for contrast. The comparison checks each side's ink, then draws the time alone on the port in the reference's ink for its screenshot. These records are taken without that, in the real colour.
- In the three states at rest with reduced motion, the nine cells of the grid may differ by one channel unit, which cannot be seen. Upstream's cells each wait for their turn before they rest and the port's rest at once, and Chromium draws a resting cell that waited one unit apart from one that did not.

The loader never stops moving, so each state is held still: either every animation is paused 300ms after it began, or the page asks for reduced motion. The clock is stopped, so the time reads 0.0s, and the video is paused on its first frame. The video is the synthetic clip `../clip.webm`.

They were taken in Playwright 1.66.1's Chromium on macOS (arm64), with the page behind the frame painted flat grey.

They are a record for review, not a baseline. No test compares against them, because screenshots from another platform would differ (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/loading-state/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
