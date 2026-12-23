# Reviewed screenshots

The fixture frame at 1280px in both themes, one pair per state, from the paired comparison in `../visual.spec.ts`. `<theme>-<state>.reference.png` is the React reference and `<theme>-<state>.port.png` the catalog, rendered in the same run. Each pair matches pixel for pixel, except for these differences (decision 0015):

- The port draws the "Chats" heading, the count of an item and "No chats found" in the muted ink instead of upstream's subtle ink, for contrast. The comparison checks each side's ink, then draws those texts alone on the port in the reference's ink for its screenshot. These records are taken without that, in the real colours.
- In the dark theme, the pixels inside the workspace menu may differ by up to 2 per channel. The port's menu is in the top layer, where Chromium rounds a translucent tint over the dark surface a shade apart from the same colours in the page.
- In the light theme, up to 250 pixels inside the workspace menu may differ by up to 3 per channel: the strokes of the rows' icons and the corners of the highlight, which Chromium anti-aliases a shade apart in the top layer.
- With `fill`, up to 5 pixels in one column of the search glyph's left edge may differ by up to 2 per channel. Chromium draws that edge a shade apart on some runs, above the scrolling recents.

Both sides draw Iconoir's icons: the reference through the patch that replaces upstream's imports from a paid icon package, which this repository never holds.

In the two states with the workspace menu, the pointer rests on one of its rows. The port moves focus into the menu as it opens, and upstream does not, so without a pointer the port alone would show the highlight, on the first row.

They were taken in Playwright 1.66.1's Chromium on macOS (arm64), with the frame alone on the page and the page behind it painted flat grey.

They are a record for review, not a baseline. No test compares against them, because screenshots from another platform would differ (decision 0002). After a reviewed change, refresh them with:

```sh
BUI_SAVE_ACCEPTED_SCREENSHOTS=1 pnpm exec playwright test tests/components/sidebar-nav/visual.spec.ts --project=chromium -g 1280px
```

A case writes its images only when its comparison passes.
