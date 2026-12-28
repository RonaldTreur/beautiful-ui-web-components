# 0036 · PromptBar's sweep, an exact port with glimm

- **Status:** accepted
- **Date:** 2026-12-28
- **Issue:** #74
- **Kind:** decision, with documented differences

## Context

Upstream's [PromptBar](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/PromptBar.tsx) plays a rainbow sweep across the inside of its composer when its first model is picked (lines 4–16 and 245–306). It draws it on a canvas with the `glimm` package. Decision [0017](0017-prompt-bar.md) left it out. Decision [0019](0019-prompt-bar-shader.md) measured an exact port and a CSS treatment, and recommended the CSS treatment.

## Decision

The owner chose the exact port that bundles `glimm@0.3.0` (MIT) over the CSS treatment. This record supersedes 0019. It replaces the row "Shader sweep on a canvas" in the triage table of 0017, and the last line of that record's host contract: the element now draws on a canvas while a sweep plays.

| Behavior | Upstream (read) | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| Shader sweep on a canvas | `createShader` and `playSweep` from `glimm` when the first model is selected | A 570ms sweep with an 80ms outro, skipped under reduced motion and without WebGL | The same sweep, when the host calls `playSweep()` | match, with the two differences below | PROMPT-11; `sweep.spec.ts` |

### The method

`playSweep()` takes nothing and returns nothing. It plays one sweep. A call does nothing while a sweep plays or its code loads, while the element is not connected, under reduced motion, and in a browser that gives no WebGL context. It fires no event, moves no focus and announces nothing.

Upstream plays the sweep for a model key that is fixed in its source. The library cannot know which of a host's models deserves it, or when. A method serves a pick, a model the host sets itself and any other moment. A flag on a model would serve only the first.

### The code

- `sweep.ts` holds upstream's palette and options, and pins the hue as upstream does. The element loads it with `import()` on the first call that plays. If it does not load, nothing plays and the next call asks again. Chromium, Firefox and WebKit each fetch a module again after a failed `import()`.
- `glimm` is a build-time dependency of `packages/ui` at exactly `0.3.0`. The build puts what the module uses into its chunk: 7.5 kB gzip. The package has no runtime dependency and no bare import. The notice is in `THIRD_PARTY_NOTICES.md`.
- The `components/prompt-bar` entry was 59,985 bytes, 15,740 gzip and 13,746 brotli. It is 60,566 bytes, 15,969 gzip and 13,931 brotli now. The difference is the method and its call. No entry reaches the chunk through static imports.

### The lifetime of the canvas

A sweep makes the canvas and its WebGL context when it starts. When it ends, the element destroys the shader, releases the context with `WEBGL_lose_context` and removes the canvas. The same happens when the element disconnects or the browser takes the context away. At rest there is no canvas, no context and no frame.

Releasing is not enough in WebKit. It keeps 16 contexts on a page and counts a released one until it is collected. On a blank page, with a context of the page's own that lay idle, WebKit took that context away after 21 released ones, in every run. With the first version of this port, the same happened in 4 of 9 runs of twenty sweeps in a row. A context that had just drawn was spared. Chromium frees the place at once, and Firefox has no such limit within reach.

So the canvas leaves the page in the document of an `iframe` that is made for it and removed in the same step. It is never painted. WebKit collects the context soon after. With that, the page's context survived in 45 of 45 runs. This relies on how WebKit behaves and not on a specification, so the test is what keeps it true. Adding and removing a frame without moving the canvas into it was not enough: 1 of 9 runs failed.

When the element is removed during a sweep there is no document to load the frame in. The context is released, and WebKit frees its place when it collects it.

### Differences from upstream

- Upstream holds one canvas, one WebGL context and a frame loop for every bar from the moment it mounts (lines 268–275). The port holds them only during a sweep. No pixel differs.
- Upstream plays again when the selected first model is picked again. The port reports no pick then (0017), so a host that calls from `model-selected` plays nothing.

One match is worth naming. While the band passes, the placeholder and the model's name are hard to read for about 150ms on both sides (0019).

### Comparison and what ran where

`visual.spec.ts` compares screenshots of the canvas's area at 96, 208 and 400ms, in light and dark, in the pinned Chromium. The page's clock is set to a fixed time before the page loads, and is then moved on to one of its own frames. Those fall on multiples of 16ms of `performance.now()`, which does not start at the same moment on every load. All six pairs match in every pixel, so the test allows no difference, where 0019 proposed one level of one channel.

| | Chromium | Firefox | WebKit |
|---|---|---|---|
| Paired frames | yes | no | no |
| PROMPT-11 on both sides | yes | yes | yes |
| `sweep.spec.ts`, without the accessibility check | yes | yes | yes |
| Accessibility check after a sweep | yes | no | no |
| A sweep from the packed package, on a plain page and in a bundle | yes | yes | yes |

That is headless, on macOS (arm64). Each gave a WebGL context there. Where a browser gives none, the tests that need one are skipped, and those of reduced motion and of a missing context still run.

## Rationale

The owner wants upstream's pixels. Bundling `glimm` gives them by construction, and a chunk of its own keeps its cost from pages that never play a sweep.

One canvas kept for all sweeps, with its context lost and restored, would also hold a single place in WebKit. It was rejected because something would then be kept while nothing plays.

## Regression check

- `tests/components/prompt-bar/scenarios.spec.ts`: PROMPT-11 on both sides.
- `tests/components/prompt-bar/visual.spec.ts`: the paired frames. The accepted ones are in `screenshots/`.
- `tests/components/prompt-bar/sweep.spec.ts`: the lifetime, the calls that do nothing, twenty bars in turn, a failed load, reduced motion and a missing context.
- `tests/consumer/prompt-bar.spec.ts`: a sweep from the packed package.
- `tests/tooling/prompt-bar-sweep.spec.ts`: the chunk, the dependency and the notice.
