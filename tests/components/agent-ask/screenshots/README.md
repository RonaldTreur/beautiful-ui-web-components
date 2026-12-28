# Reviewed screenshots

The fixture frame at 1280px in both themes, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<state>.reference.png` is the React reference and `<theme>-<state>.port.png` the catalog, rendered in the same run. Each pair matches pixel for pixel, except for what decision 0032 lists: the inks it changes for contrast, the marks that stand where upstream has a logo, and the focus ring of a waiting card.

The comparison checks those inks and the boxes of the marks, then draws the port's texts in the reference's inks and leaves out the marks and that ring. The port's records are taken without that. The reference's have the logos and the ring left out.

They were taken in Playwright 1.66.1's Chromium on macOS (arm64). They are a record for review, not a baseline: no test compares against them (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/agent-ask/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
