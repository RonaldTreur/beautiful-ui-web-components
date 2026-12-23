# 0018 · PromptBar's shader sweep: exact port or CSS treatment

- **Status:** draft for owner review
- **Date:** 2026-12-23
- **Issue:** #34
- **Kind:** decision

## Context

Upstream's [PromptBar](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/PromptBar.tsx) plays a rainbow sweep across the inside of its composer when its first model is picked (lines 4–16 and 245–306). It draws the sweep on a canvas with the [`glimm`](https://www.npmjs.com/package/glimm) package. The port has no canvas and no sweep ([0017](0017-prompt-bar.md)). The owner decides between an exact port and a CSS treatment once the cost of each is known ([0009](0009-pilot-review.md)). This record is that report. It took one working session, and nothing in `packages/ui/` changed.

Each statement about a browser carries one of two marks.

- **[seen]** means observed in headless Chromium 161.0.8219.4, Firefox 162.0.1 and WebKit 27.2, all three unless the statement names fewer. Playwright 1.66.1 drove them on macOS (arm64), on the production build of the reference route `prompt-bar/`. The page's clock was installed and moved in steps, so a time is a time on that clock. Where a statement was observed another way, it says how.
- **[read]** means read from upstream's source at `d89776f` or from `glimm@0.3.0` as installed, and not exercised.

Nothing was run on the Linux of CI, in a headed browser or on a phone. "Still unknown" lists what that leaves open.

## Decision

The owner's choice is open. The recommendation closes this record.

### 1. When the effect shows

Upstream calls `celebrate()` from one place, `selectModel()`, when the picked model's key is `sprinkles-5` [read]. That gives three triggers.

| Trigger | Source | Observed |
|---|---|---|
| A press on the first model's row in the model menu | `onClick` of the row → `selectModel` | [seen] The canvas has paint from the first step after the press, 50ms, to between 660ms and 700ms. Enter on the focused row does the same |
| The same press while that model is already selected | `selectModel` does not compare with the current model | [seen] The sweep plays again |
| The walkthrough, at the step that selects the first model | `AUTO_STEPS`: 10,160ms after mounting, and every 13,460ms after that, by the sum of the holds | [seen] With `walkthrough=on`, two sweeps in 30 seconds, 13.5 seconds apart |

What does not play it:

- Picking either other model [seen].
- Mounting. The bar starts with the second model, and upstream has no prop for the model [read].
- A pick while a sweep plays. `sweepingRef` drops it [read], and the running sweep ends when it would have [seen].
- Reduced motion. `celebrate()` returns when `prefers-reduced-motion: reduce` matches [read]. With Playwright's `reducedMotion: 'reduce'` the canvas stays empty after a pick and all through the walkthrough [seen].
- A browser without WebGL. `createShader()` returns `null` and `celebrate()` returns [read]. With `getContext('webgl')` made to return `null` by an init script, the pick changes the model, nothing is logged as an error and a prompt can still be sent [seen].

The sweep takes 570ms to cross and 80ms to fade, 650ms in all [read]. It leaves no state behind: at rest the canvas is transparent in every pixel [seen, and kept true by `reference.spec.ts` in Chromium].

**With the canvas removed** the composer looks at every moment as it does at rest. A pick changes the name on the model button and nothing else. With the canvas node taken out of the document before the pick, the model changes, no error is logged and a prompt is sent as before [seen]. This is the port as it is today: decision 0017's 140 paired screenshots compare it with the reference while the reference's canvas is hidden.

Three more things the canvas does, which a port would have to decide about:

- From the moment the bar mounts it holds one WebGL context: one `getContext('webgl')` call during load [seen, counted by an init script].
- It asks for a frame all the time, 120 in two seconds at rest [seen, in real time, counted by an init script]. `createShader()` starts a loop that clears and draws on every frame until `destroy()` [read]. The catalog page of the port asks for none [seen].
- Chromium and WebKit keep 16 WebGL contexts on a page. Of 40 created on a blank page the oldest 24 were lost, with a console warning. Firefox lost none of 40 [seen]. So a page with more than 16 such bars, or with bars beside the host's own WebGL, loses contexts, and the oldest may be the host's.

### 2. What `glimm` costs

| | |
|---|---|
| License | MIT, "Copyright (c) 2026 Noman Ijaz - iamnoman.com", from the `LICENSE` file of `glimm@0.3.0` and the registry [read] |
| May it ship inside this package? | Yes. MIT allows copying, changing and redistributing, on the condition that the copyright notice and the permission notice go with every copy. That means a section in `THIRD_PARTY_NOTICES.md`, which the package already ships. This package is MIT too (0009) |
| Dependencies | None. `react` and `next` are optional peers, for its `glimm/react` and `glimm/next` entries only [read] |
| Runs without React? | Yes. The core entry, `dist/index.js`, has no import statement [read]. Loaded on a page with no React, `createShader()` and `playSweep()` with upstream's options painted the same sweep [seen] |
| Size of the whole core entry | 67,978 bytes, 18,149 gzip, 15,747 brotli |
| Size of what upstream uses | `createShader`, `playSweep`, `accentChain` and `ACCENTS`, tree-shaken and minified by Vite 8.4.4: 18,213 bytes, 7,118 gzip, 6,149 brotli. The other two shaders of the package fall away |
| For scale | The `components/prompt-bar` entry is 60,076 bytes, 15,735 gzip, 13,725 brotli today (`pnpm sizes`) |
| Needs from the browser | WebGL 1 through `canvas.getContext('webgl')`, `mediump` floats in a fragment shader, `ResizeObserver`, `requestAnimationFrame` and `performance.now()` [read]. Every browser the library builds for (decision 0004) has them. No extension is asked for by the shader upstream uses [read] |

Sizes are gzip at level 9 and brotli at quality 11, as `pnpm sizes` measures.

Two habits of the package matter to a host [read]:

- `createShader()` picks its hue from `Math.random()`. Upstream replaces `Math.random` for the length of the call to pin it.
- `destroy()` stops the loop and deletes the program, but does not give the WebGL context back. The context lives as long as the canvas.

The package itself does not look at reduced motion in its core entry. Upstream's own check does that [read].

### 3. An exact port

**The code.** Two ways, and both carry `glimm`'s MIT notice, since an exact rewrite has to copy its fragment shader.

- *Bundle `glimm@0.3.0`.* It becomes a build-time dependency of `packages/ui`, and the build puts the 7.1 kB (gzip) into the package's own output. The package ships browser-ready modules only (0009), so its output cannot keep `import 'glimm'`. The result is exact by construction.
- *Rewrite.* About 130 lines of shader, copied, and about 150 lines of setup and timing. Upstream's palette is fixed, so its twelve numbers can be constants in place of the palette maths. An estimate, not measured: half the size, for one more working session.

Either way the port should not copy the three costs under question 1. It would make the canvas and the context when a sweep starts, and remove the canvas and release the context with `WEBGL_lose_context` when it ends. No frame is asked for at rest, no context is held, and decision 0017's screenshots at rest stay as they are.

**Keeping it out of other imports.** The sweep goes in a module of its own that the element loads with `import()` on the first call. `pnpm sizes` counts static imports only, so the `components/prompt-bar` entry stays the size it is, and a page that never plays a sweep never downloads it. Not tried here: that the chunk resolves under a nested URL and through a host's bundler, which the consumer tests would have to show.

**Comparing frames.** Tried on a bare page with `glimm` and upstream's options, at 96ms, 208ms and 400ms into a sweep, on a canvas of 418 by 40 pixels. An init script asked for the context with `preserveDrawingBuffer`, so that a frame stays on the canvas until the next one:

- The clock must be set to a fixed time before the page loads. The frames of Playwright's clock fall on multiples of 16ms of the clock's own time, so with a clock started at the real time the canvas's bitmap differed in most pixels between two runs in one browser [seen].
- With the time fixed, a screenshot of the canvas over white is the same in two runs, in each browser. Firefox and WebKit give the same image. Chromium differs from them in 195, 84 and 22 of the 16,720 pixels, by one level of one channel [seen]. Chromium drew with its software renderer, the other two on the GPU.
- Reading the canvas with `toDataURL()` does not compare: with the same shader state, Firefox's image differs from the other two in every pixel, by up to 160 levels [seen]. Probably the shader writes colours brighter than their alpha, which each engine converts in its own way. That is a guess.
- Without `preserveDrawingBuffer`, as on the reference route, Firefox shows a frame in a screenshot a moment after it is drawn. Its captures for question 4 were about two frames late until the script waited 150ms before each one [seen].

So paired screenshots at fixed times, with an allowance of one level, look workable in all three. Whether that holds on CI is not known.

**Without a graphics context.** Upstream plays nothing and the composer works [seen, above]. An exact port does the same. The plan's fallback row asks for a CSS treatment in that case, which would be the sketch of question 4 on top of the exact port.

**Estimate.** Four working sessions with `glimm` bundled, five with a rewrite: one for the module, its lifetime and the notice, one for the method, reduced motion, the fallback and the catalog, one for paired frames in three browsers, and one for the unknowns of CI and the lazily loaded chunk. The spread is wide, three to six, because of those unknowns. For comparison, this investigation was one session and each component port was one issue.

### 4. A CSS treatment

The sketch is one element behind the controls and about 30 lines of CSS: upstream's palette as a horizontal gradient, shown through a mask shaped like the shader's band and trail. The mask travels with a `cubic-bezier` close to `glimm`'s `easeOutExpo`, and the opacity follows the shader's fade at both ends, 650ms in all. Its animation sits inside a `prefers-reduced-motion: no-preference` query, so it is written to play nothing under reduced motion. That was not exercised. It is not in the package. `tests/components/prompt-bar/sweep-captures.ts` holds it and puts it into the catalog page's element, where a `model-selected` listener starts it, as a host would.

The captures show the reference and the sketch at the same times after the pick. The reference's frames follow the page's clock, and the sketch's animations are held at the same time.

| | Light | Dark |
|---|---|---|
| Chromium | ![Chromium, light](0018-prompt-bar-shader/chromium-light.png) | ![Chromium, dark](0018-prompt-bar-shader/chromium-dark.png) |
| Firefox | ![Firefox, light](0018-prompt-bar-shader/firefox-light.png) | ![Firefox, dark](0018-prompt-bar-shader/firefox-dark.png) |
| WebKit | ![WebKit, light](0018-prompt-bar-shader/webkit-light.png) | ![WebKit, dark](0018-prompt-bar-shader/webkit-dark.png) |

What the captures show [seen]:

- The sketch gives the same feedback at the same moment: a band of the same colours crosses from left to right in the first 200ms and leaves a wash that is gone by 700ms.
- It is not the shader. Its crest is duller, most of all in the dark theme, where the shader adds light. It has no highlights, and its colours do not tilt from the bottom edge to the top. Its first frame shows at 0ms, one frame before the shader's.
- The sketch looks alike in the three browsers. `mask` and an animated `mask-position` worked in each.
- On both sides the placeholder and the model's name are hard to read for about 150ms while the band passes, most of all in the dark theme.
- In Chromium, light, the reference shows stray coloured pixels at the canvas's round corners. The sketch does not.

**Estimate.** One working session: the element and its CSS, the eleven colours and the durations as tokens with their inventory rows, the method of question 5, motion tests as the other animations have, the catalog example and a record of the difference from upstream. The package grows by about 1 kB before compression, an estimate. The sweep cannot be among the paired screenshots, since it is not upstream's pixels.

### 5. Host control

Upstream decides by a model key fixed in its source. A host has its own models and its own reasons, so the proposal is a method:

- `playSweep()` on `<bui-prompt-bar>`, without arguments, returning nothing. The host calls it when it wants the feedback, for example from its `model-selected` listener for the keys it chooses.
- A call while a sweep plays does nothing, as upstream. A call while the element is not connected does nothing.
- Under `prefers-reduced-motion: reduce` it plays nothing and returns as usual, as upstream. The name on the model button is the feedback that carries meaning, and it does not depend on the sweep.
- It fires no event, moves no focus and writes nothing a screen reader announces. The sweep's node is `aria-hidden`.
- The method is the same for either choice. With the exact port, a browser without WebGL plays nothing, or the CSS treatment if the owner wants the fallback.

One difference from upstream follows. Upstream sweeps again when the selected first model is picked again. The port fires no `model-selected` then (0017), so a host that calls `playSweep()` from that event does not. If that matters, the alternative is an option on a model, `{ key, name, tag, sweep: true }`, which makes the element play on every pick of that row. The method is proposed because it also covers a model the host selects itself.

### Still unknown

- Whether headless Firefox and WebKit on the Linux of CI give a WebGL context, and how much frames differ there.
- Frames in a headed browser and on a GPU in Chromium.
- The sweep at a device pixel ratio above 1. `glimm` caps it at 2 [read].
- The sketch in the pill and tall layouts and at 375px. The captures are the rounded bar at 1280px.
- The sketch on the Linux of CI, and as a running animation: the captures hold it at fixed times.
- A lazily loaded chunk through the packed package and a host's bundler.
- The measured size of a rewrite.

## Rationale

The sweep is a decoration on a choice the model button already shows. An exact port pays for it with a canvas, a graphics context, a third-party shader and paired frame tests whose behaviour on CI is not known. Copied as upstream has it, it would also run a frame loop for every bar on the page and count against the 16 contexts Chromium and WebKit allow. The sketch shows that plain CSS gives the same feedback at the same moment at about a quarter of the cost.

A method is proposed over upstream's fixed key because the library cannot know which of a host's models deserves the effect. A rule that plays it for the first model would be a default that suits one host.

## Regression check

- `node --experimental-transform-types tests/components/prompt-bar/sweep-captures.ts`, after `pnpm build`, writes the six captures again.
- `tests/components/prompt-bar/reference.spec.ts` keeps the idle canvas transparent, and `port.spec.ts` keeps the port without a canvas, until the owner's choice is built.
- `pnpm verify prompt-bar` passes with `packages/ui/` unchanged.

## Recommendation

The CSS treatment, with `playSweep()`.

- It gives the person the same signal at the same moment [seen, in the captures], and it is written to play nothing under reduced motion, as upstream.
- It costs one session against four or five, adds no third-party code or notice, and adds nothing to download beyond a few lines of CSS.
- It holds no WebGL context and asks for no frames, so it cannot take a context from the host's own graphics, and it needs no fallback.
- It needs no graphics context and no paired frames, so its tests would be motion tests of the kind the element's other animations have. That is proposed work: no such test exists yet. What is observed is the sketch in the six captures, in headless Chromium, Firefox and WebKit on macOS [seen]. How it plays on the Linux of CI is not verified.

The price is that the sweep is close to upstream's and not equal to it, recorded as a documented difference.

If the owner wants upstream's pixels, bundle `glimm@0.3.0` in a lazily loaded module, with the canvas and its context made for each sweep and released after it, and take the CSS treatment as the fallback only if the plan's fallback row still stands.
