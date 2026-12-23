# Reviewed screenshots

The fixture frame at 1280px in both themes, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<state>.reference.png` is the React reference and `<theme>-<state>.port.png` the catalog, rendered in the same run. Each pair matches pixel for pixel, except for these differences (decision 0014):

- The port draws the control after the chips in the muted ink instead of upstream's subtle ink, the counts and added lines in the success and danger text inks, which differ from upstream's green and red in the light theme, and the removed lines of a preview in the default ink, for contrast. The comparison checks each side's ink, then draws those texts alone on the port in the reference's ink for its screenshot. These records are taken without that, in the real colours.
- In the dark theme, the pixels inside a preview may differ by up to 2 per channel. The port's preview is in the top layer, where Chromium rounds a translucent tint over the dark surface a shade apart from the same colours in the page.
- On Linux only, in the light theme, six pixels of a preview may differ by up to 5 per channel: three where each top corner's curve meets the straight side. Chromium anti-aliases the rounded hairline differently in the top layer there. These records were taken on macOS, where the corners match.

The two states with a preview below its chip reach 120px below the frame, where the preview hangs out of it.

They were taken in Playwright 1.66.1's Chromium on macOS (arm64), with the frame alone on the page and the page behind it painted flat grey.

They are a record for review, not a baseline. No test compares against them, because screenshots from another platform would differ (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/tool-chips/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
