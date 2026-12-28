# Reviewed screenshots

The fixture frame at 1280px in both themes, with room below it for an open menu, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<state>.reference.png` is the React reference and `<theme>-<state>.port.png` the catalog, rendered in the same run. Each pair matches pixel for pixel, except for what decision 0031 lists: the inks it changes for contrast, the icons that stand where upstream has a logo, and a few pixels in an open menu.

The comparison checks those inks, then draws the port's texts in the reference's inks and leaves the icon out where the reference has a logo. The port's records are taken without that. The reference's have the logos left out.

They were taken in Playwright 1.66.1's Chromium on macOS (arm64). They are a record for review, not a baseline: no test compares against them (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/automation-sentence/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
