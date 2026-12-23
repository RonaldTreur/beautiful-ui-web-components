# Reviewed screenshots

The fixture frame at 1280px in both themes, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<state>.reference.png` is the React reference and `<theme>-<state>.port.png` the catalog, rendered in the same run. Each pair matches pixel for pixel, except for these differences (decision 0017):

- The reference is photographed without upstream's canvas, which the port does not have. Idle, the canvas paints nothing, but as a layer behind the controls it changes how Chromium smooths the glyphs of the controls above it: here by a few levels of one channel at their edges.
- The icons of the Figma, Slack and Gmail rows. Upstream draws the marks of those products. The catalog slots a neutral glyph for each, as a host slots its own. The comparison leaves the 22px icon box of those three rows out, and nothing else of the row.
- The port draws the row descriptions, the model tags, the hints and the "no matches" text in the muted ink instead of upstream's subtle ink, and "Connected" in the success text ink instead of upstream's green, for contrast. The comparison checks each side's ink, then draws those texts alone on the port as the reference draws them for its screenshot. These records are taken without that, in the real colours.

In "listening" the three bars of the equalizer stand at full height on both sides: a screenshot shows an animation that never ends as cancelled. In "listening" and "another model" at 375px, which are compared but not kept here, the field keeps the height it measured for the wrapped placeholder, on both sides.

They were taken in Playwright 1.66.1's Chromium on macOS (arm64), with the frame alone on the page and the page behind it painted flat grey.

They are a record for review, not a baseline. No test compares against them, because screenshots from another platform would differ (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/prompt-bar/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
