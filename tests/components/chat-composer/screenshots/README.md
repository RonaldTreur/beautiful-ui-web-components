# Reviewed screenshots

The fixture frame at 1280px in both themes, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<state>.reference.png` is the React reference and `<theme>-<state>.port.png` the catalog, rendered in the same run. Each pair matches pixel for pixel, except for this difference (decision 0016):

- The port draws an unselected tab in the muted ink instead of upstream's default ink at half opacity, for contrast. The comparison checks each side's ink, then draws those tabs alone on the port as the reference draws them for its screenshot. These records are taken without that, in the real colours. A tab under the pointer is the same on both sides.

In "second reply resolving" the second reply is blurred by half a pixel and neither dimmed nor smaller, on both sides: the reply's entrance stays in force over the opacity and scale of upstream's resolving style.

They were taken in Playwright 1.66.1's Chromium on macOS (arm64), with the frame alone on the page and the page behind it painted flat grey.

They are a record for review, not a baseline. No test compares against them, because screenshots from another platform would differ (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/chat-composer/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
