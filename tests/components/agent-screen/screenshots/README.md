# Reviewed screenshots

The fixture frame, or the whole page with the viewer open, at 1280px in both themes, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<state>.reference.png` is the React reference and `<theme>-<state>.port.png` the catalog, rendered in the same run. Each pair matches but for the differences that decision 0030 lists: the inks, and rounding in the top layer.

The comparison checks those inks, then draws the port's texts in the reference's inks for its screenshot. These records are taken without that. In the reference's drawn window the address and the letter, which name a third-party site, are transparent.

They were taken in the Chromium that Playwright pins, on macOS (arm64). They are a record for review, not a baseline: no test compares against them (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/agent-screen/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
