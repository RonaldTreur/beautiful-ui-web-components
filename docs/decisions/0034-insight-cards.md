# 0034 · InsightCards port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-28
- **Issue:** #72
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [InsightCards](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/InsightCards.tsx) pages through insights. Each has a line of prose, one of three cards and a follow-up button. Two of the cards have a chart that `liveline` draws on a canvas. A page's card is a React component without props, and nothing is reported.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. `scenarios.spec.ts`, `motion.spec.ts` and `reference.spec.ts` keep the observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiInsightCards` and the catalog page state it. Details the issue does not spell out:

- When `setPages()` would make another page the one shown, the element sets `page` to keep it. When the page shown goes, the element removes `page`, and the first page shows.
- A `{name}` in a label that the label does not know stays as it is.
- The cursor stops at the edge of the stage for the first point, which lies a little to the left of it.
- `setLabels()` hides the chart's cursor, as `setPages()` does.

### Charts

The charts are inline SVG in the component's folder. `chart.ts` has the arithmetic, without DOM, adapted from liveline 0.0.7 and from upstream's resampling. `chart-view.ts` has the nodes.

- **No script follows the width or the theme.** Each curve is in a nested SVG whose box is stretched over the stage, with `vector-effect: non-scaling-stroke`. Everything else is placed by percentages, so it keeps its shape. Colors are tokens.
- **One x per point.** Point `i` of `n` lies at `i / (n - 1)` of the width, less 1.5% in a comparison and 5% in an anomaly. That is where upstream's lines have it. The first point lies left of the stage. The cursor uses the same x.
- **Range.** Each line has a margin of 12% of its own range, and the chart shows the range that holds them all. A flat line lies in the middle.
- **Curve.** A monotone cubic. A comparison first resamples its values on a Catmull-Rom curve, nine per step, as upstream does.
- **At rest there is nothing to do.** No canvas, no animation frame, no observer.

### Identity

- **Pages**, **series**, **metrics** and **segments** are matched by `key`. A node stays while its list holds its key, and moves with `orderChildren()`, which does not move the node that has focus.
- **The lines, the labels in the tooltip and the rows of the table** are matched by the key of their series or metric.
- **Points** are matched by position, and so are the **runs of the prose**. A run keeps its node while the kind at its place stays.
- The nodes of a **card** stay while its kind stays.

### Triage of reference behaviors

"As read" means that the reference does in a browser what its source says. "Source only" marks what the reference route cannot show: upstream does not export its pages or its cards, so the route has no other input than upstream's own three pages.

| | Behavior | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| N01 | Paging goes round | As read | Same | match | INSIGHT-01 |
| N02 | Paging and the follow-up are not reported | As read | Two events | fix | Port tests |
| N03 | A page's card is a component without props | As read | Host data in three kinds | fix | Port tests |
| N04 | Paging mounts a new card, so a metric or a segment goes back to the first | As read | Same | match | INSIGHT-02; port test |
| N05 | The wrapper of a page transitions opacity and blur, which never change | No motion on paging. The blur of 0 draws the page in a layer of its own | None | drop | Screenshots |
| N06 | The metric toggle | The caption and the tooltip change. The chart is paused with a snapshot of the first metric, and keeps its line | The line changes too | fix | `reference.spec.ts`; port test |
| N07 | The cursor is at `i / (n - 1)` of the width | It is 1.5% or 5% to the right of the point on the line | On the point | fix | `reference.spec.ts`; port test |
| N08 | The tooltip of a comparison stops at 64 resampled points | It shows values nobody supplied | The supplied points only | drop | INSIGHT-04 |
| N09 | Up, leave and cancel hide the cursor | As read | Same | match | INSIGHT-04; port test |
| N10 | The middle of the tooltip stays between 28% and 72% of the width, and the stage cuts off what is wider | As read for the limits. The cut is source only: two short labels fit | Same limits. A wider tooltip also stays on the stage, and its labels wrap | match; the cut fix | Screenshots; port test |
| N11 | The line of an anomaly | Its first point is outside the chart's window, so the line starts at the second, 9% into the stage | It starts at the first | fix | Screenshots, first allowance |
| N12 | A time axis under an anomaly | Clock times that stand for nothing | None | drop | Screenshots, second allowance |
| N13 | A row of toggles over a comparison | Two dots without a name. A press leaves the lines as they are. It pushes the canvas down by 22px, so the plot ends on the stage's lower edge | No row. The plot is where upstream's is | drop; position match | `reference.spec.ts`; screenshots |
| N14 | `lineWidth={2.25}` | Has no effect with several series, whose lines are 2px | Same: 2px and 2.25px | match | Screenshots |
| N15 | The chart draws on every animation frame, also when paused | As read | Nothing runs | fix | `reference.spec.ts`; port cleanup test |
| N16 | The colors of the lines are fixed | The same in both themes, and not those of the dots in the light theme | The color of the tone, by theme | fix | Port test |
| N17 | The chart for assistive technology | No name and no values | A name and a table with every label | fix | `reference.spec.ts`; port test |
| N18 | The legend of an allocation does not wrap | At 375px it runs out of the card. More segments would be out of reach | It takes another row, as do the series of a comparison | fix | `reference.spec.ts`; port test |
| N19 | The ring of a focused segment | The bar cuts it off | Inside the segment, in the default ink | fix | Port test |
| N20 | Motion of the toggle, the segments and the legend | 150ms, 300ms and 150ms, and 500ms for the shine | Same | match | Motion tests |
| N21 | Reduced motion | The global cap of 0.01ms | Same, through the shared foundation | match | Motion test |
| N22 | Titles, badges, captions, the summary and the note are fixed in the source | As read | Host data. The dataset has upstream's texts | drop | INSIGHT-01 to INSIGHT-04; screenshots |
| N23 | A comment promises autoplay and a crossfade | There is no timer, and the page changes at once | The page changes at once | match | INSIGHT-01 |
| N24 | An empty list of pages throws | Source only | The heading with a count of 0 | fix | Port test |
| N25 | Series of unequal length read a point that is not there | Source only | `setPages()` refuses them | fix | Port test |
| N26 | A selected segment that leaves the list | Source only: the first segment shows and no button is pressed | The first is selected, in the bar and in the legend | fix | Port test |
| N27 | The bar and the legend are two sets of buttons for one selection | As read | Same | match | INSIGHT-03 |
| N28 | The dark theme is read from the class of `<html>` with an observer | Source only | Tokens. No script | drop | Port test |
| N29 | The points are stamped with the time of the mount | As read | A point has no time | drop | Screenshots, through the clock |
| N30 | The line morphs in from a loading shape after the mount, and at once with reduced motion | As read | It shows at once | drop | `reference.spec.ts`; screenshots |
| N31 | The value labels of the grid, and a badge with the last value | The badge is there with an opacity of 0. The labels are source only: they start 8px right of the canvas | Neither | drop | Screenshots |
| N32 | The baseline, the dotted grid lines, the dashed line at the last value, the end dots and the fade at the left | As read | Same | match | Screenshots |
| N33 | The range with its margin of 12%, and the curve | As read | Same | match | Screenshots |
| N34 | A touch on a chart still scrolls the page up and down | Source only: `touch-action: pan-y` | Same | match | None |
| N35 | The toggle has two metrics and one line | As read | Metrics that do not fit take another row | fix | Port test |

### Inks

Contrast of the text on the surfaces it has. Below 4.5 fails.

| Text | Theme | Upstream | Port |
|---|---|---|---|
| The count, captions, notes, the metric not shown, `text-ink-3` | light | 2.4 to 2.7 | 5.2 to 5.8, muted ink |
| | dark | 2.8 to 3.4 | 5.9 to 7.1, muted ink |
| Red text | light | 3.6 to 4.0 | 4.8 to 5.3, `--theme-bui-text-negative` |
| Green text | light | 3.3 to 3.6 | 5.0 to 5.7, `--theme-bui-text-positive` |
| The name of an orange segment | light | 2.8 | 6.2, `--theme-bui-text-literal` |
| The letter of the mark, white on orange | light | 3.0 | 6.3, the ink for status colors |
| | dark | 2.4 | 8.0, the same |

In the dark theme red, green and orange text pass, and keep upstream's colors. The name of a neutral or a subtle segment has the muted ink.

### Tokens

New theme tokens: `--theme-bui-text-negative`, `--theme-bui-text-positive`, `--theme-bui-text-on-tooltip`, `--theme-bui-surface-shine`, `--theme-bui-border-chart`, `--theme-bui-border-dot` and `--theme-bui-shadow-segment`. `tokens/inventory.md` lists them with the global tokens they need.

### Visual comparison

`visual.spec.ts` compares the fixture frame on both sides within one Chromium run, in light and dark, at 375px and 1280px, in every state of its `states` list, with reduced motion. The reference runs on a clock that stands still. It must stand on a whole second: upstream cuts the time of a point to one, and otherwise its line lies up to 3px to the left.

The port's texts and lines first take the reference's colors, and each ink is checked against the table above. The reference draws without its time labels, its toggles and its blur of 0 (N05, N12, N13). The port's legend does not wrap (N18). React's split texts are joined, as Chromium rounds the width of each. The accepted differences, in pixels that may differ and by how much per channel:

- **The line of an anomaly up to its second point: 130 pixels, by up to 220.** The port draws it (N11).
- **The rest of a chart: 1900 pixels, by up to 60.** The edges of the lines, the dashes and the disc around the end dot, which a canvas and SVG anti-alias apart, and the five ticks of the time axis. A line that is half a pixel off exceeds it.
- **A chart under the pointer: 9000 pixels, by up to 3.** The tooltip's shadow lies over a canvas in the reference. The pointer is at the first point, where both sides have the cursor and the tooltip in one place.
- **Anywhere: 4 pixels, by 1.** The corner of a segment.
- **After the metric toggle the chart is left out,** as the lines differ (N06).

## Rationale

A canvas would need the size, the theme and the pixel density from a script. SVG gets all three from CSS, and its nodes can be named.

Stretching the curve alone keeps the dots round and the dashes even. Stretching the whole drawing would not.

## Regression check

`pnpm verify insight-cards`. The specs are in `tests/components/insight-cards/`, and `tests/consumer/types/insight-cards.ts` checks the declarations.
