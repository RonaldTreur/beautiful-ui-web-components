# 0012 · LoadingState port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-22
- **Issue:** #28
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [LoadingState](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/LoadingState.tsx) is a 3 by 3 pixel grid beside a shimmering label and an elapsed timer. It takes `label`, `variant` (`Drive`, `Dots`, `Orbit` or `Surfer`) and `videoSrc`, and has no callbacks. `Surfer` is the Drive loader with a video below it. The host contract is the provisional one in issue #28. This record triages every reference behavior as match, fix or drop, and records the choices the issue leaves open.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. Where the sides differ, `expected.ts` keeps the observed reference result beside the approved expectation, and the test checks each side against its own value. `reference.spec.ts` keeps the reference-only observations below true.

## Decision

### Host contract

- `variant`, an attribute reflected by the `variant` property: `drive`, `dots`, `orbit` or `surfer`. Left out, or any other value, it is `drive`, as upstream shows Drive for a name it does not know.
- `label`, an attribute reflected by the `label` property: the text beside the grid, shown as text. Left out, it is "Loading". An empty or blank label shows as given, as upstream's does: the status region is not a control and needs no name, and an attribute cannot refuse a value.
- `video-src`, an attribute reflected by the `videoSrc` property: the address of the `surfer` variant's video. The package ships no video and has no default (decision 0009). Left out or empty, or when the video fails to load, the fallback shows in its place.
- `setLabels(labels: Partial<LoadingStateLabels>)` overrides `videoUnavailable`, the fallback's text, default "Video unavailable". Each call starts from the defaults. It throws a `TypeError` for anything but an object, an unknown label name, a value that is not a string or a label that shows no text, and keeps the state it had. It works before or after connection, once the element is defined.
- The elapsed time counts from the moment the element connects, in upstream's format: `12.3s`, then `1m 2.3s`. It stops when the element disconnects and starts from zero when it connects again. The host cannot supply a start time.
- No events. So there is no event map, and `addEventListener()` keeps its native typing. `tests/consumer/types/loading-state.ts` compiles the element's properties and method from the installed package.
- The element is as wide as its content, as upstream's `w-fit` root is.

### Choices the issue leaves open

- **A failed video.** Upstream's `videoOk` state is never set back, so after one failure it shows the fallback whatever `videoSrc` becomes. The port remembers the address that failed: that address stays failed, also across another variant and a reconnection, and a new `video-src` is tried. A host that corrects the address gets its video.
- **When the video loads.** Upstream mounts the `<video>` only in the Surfer variant and unmounts it with the component. The port keeps one video element and gives it its address only while the element is connected and shows `surfer` with an address that has not failed. Taking the address away stops the video and lets go of what it loaded. On reconnection it plays from its start, as a new instance of upstream's does.
- **The fallback's text** is a label, as every string the library owns is (plan section 3).

### Identity, focus and update model

- `render()` builds nothing: the template holds the whole structure, the line with its grid, label and time, and the card with the video and the fallback. The first render gives the fallback's grid its pattern. Later changes go through `updatePattern()`, `updateLabel()`, `updateVideo()`, `updateFallbackText()` and `updateElapsed()`, each of which writes only what it changes.
- **Identity rule.** The element has no list of data. The nine cells of each grid are fixed structure: a variant change keeps every cell, and only changes each cell's delay and whether it is part of the pattern. The label, the time, the video and the fallback keep their nodes for the element's life. A text is written only when it changes.
- **Focus.** The element has no controls and nothing in it takes focus, the video included: it has no `controls`.
- **Detaching** stops the timer, removes the video's error listener and takes the video's address away. Reconnecting starts one timer from zero.
- **Reduced motion.** The grid rests in its dim state at once and the label does not shimmer. The time still counts and the video still plays, as upstream's do.

### Triage

| Behavior | Upstream at d89776f | Reference, observed | Port | Mark | Check |
|---|---|---|---|---|---|
| Variant names | `Drive`, `Dots`, `Orbit`, `Surfer`, lines 32–36, 88 | As read | Lower case, as attribute values are; the reference adapter capitalises them | match | LOAD-01 |
| Unknown variant | `PATTERNS[variant] ?? PATTERNS.Drive`, line 91 | The drive grid | Same | match | `motion.spec.ts`, `unknown`; port spec |
| Grid | 4px cells, 1.5px apart, `bg-ink`, 1px corners or round for Dots, lines 48–58 | As read | Same | match | Screenshots; `motion.spec.ts` |
| Drive and Dots wave | `pixel-on` 650ms `ease-in-out`, delays `(column + |row − 1|) × 90`, lines 21–24, 33–34 | Delays 90, 180, 270, 0, 90, 180, 90, 180, 270ms | Same | match | `motion.spec.ts` |
| Orbit | 950ms, 110ms a cell round the edge; the middle cell `opacity: 0.07`, `animation: none`, lines 26–30, 35, 54–55 | Delays 0, 110, 220, 770, none, 330, 660, 550, 440ms | Same | match | `motion.spec.ts` |
| Label | `shimmer-text` 1.4s linear over a gradient of `ink-3` and `ink`, lines 93–105 | As read | Same, with the shared keyframes | match | `motion.spec.ts`; screenshots |
| Label ink | Transparent text over a gradient | axe cannot measure it | As upstream, and as ThinkingState's active label (decision 0011) | match | Screenshots |
| Default labels | "Churning", or "Subway surfing" for Surfer, line 89 | As read | "Loading". The fixtures pass upstream's | drop | Port spec; LOAD-01 |
| Empty label | `label ?? …`: only a missing label gets the default | — | Shown as given | match | Port spec |
| Elapsed format | `toFixed(1)` seconds, minutes from 60, lines 69–71 | `0.0s`, `0.1s` at 100ms, `12.3s`, `59.9s`, `1m 0.0s`, `1m 2.3s`, `10m 0.0s` | Same | match | LOAD-01 |
| What the time counts | The ticks of a 100ms interval, lines 63–68 | A minute in which the timer runs once, as when a browser slows a background tab's timers: `0.1s` | The clock, read every 100ms: `1m 0.0s` | fix | LOAD-02 |
| Start and stop | Mount and unmount, lines 65–67 | A new instance starts from `0.0s` | Connect and disconnect; zero on reconnect; a detached element does not count | match | LOAD-03; port spec |
| A new label or variant | The same instance keeps its state | The time runs on | Same | match | LOAD-03 |
| Status region | `role="status"` on the root, lines 110, 148, around the grid, the label, the time and the card | Exposes the label and the time, such as "Churning 1.5s", and the fallback's text when it shows. No `aria-live`, `aria-atomic`, `aria-label` or `aria-busy`. The time's text changes every tenth of a second, inside the live region | Same. Not changed in this issue, as it asks | match | LOAD-06 |
| Grid and video hidden from assistive technology | `aria-hidden` on the grid, line 48; a video without controls has no role | Neither is in the accessibility snapshot | Same | match | LOAD-06 |
| Default video | A clip on upstream's storage, line 81 | With the prop left out, the page requests `…blob.vercel-storage.com/subway-surfers-min.mp4` | No default. Without `video-src`, the fallback | drop | Reference spec; port spec |
| Video | `autoPlay muted loop playsInline`, `object-cover` in a 224px 16:9 card, lines 118–132 | Muted, looping, inline, started by itself, 224 by 126, no controls; still playing after the clip's length | Same | match | LOAD-04 |
| Video error | `onError` swaps in the fallback, line 130 | The fallback shows and stays | Same for that address; a new address is tried (above) | match | LOAD-05; port spec |
| Fallback | A Drive grid above "Video unavailable", lines 134–139 | As read | Same; the text is the `videoUnavailable` label | match | LOAD-05; `motion.spec.ts`; screenshots |
| Card entrance | `pop-in` 200ms `cubic-bezier(0.16,1,0.3,1)` from the top left, line 120 | As read | Same, with the shared keyframes | match | `motion.spec.ts` |
| Changing to and from Surfer | The grid, the label and the time are new nodes, so their animations start again | — | The nodes stay and their animations run on | match | Port spec |
| Reduced motion | `globals.css` caps every animation at 0.01ms and one cycle; delays stay | Each cell waits for its turn, up to 770ms, then rests dim. Nothing runs after that. The label rests. The time counts | The cells rest at once: their delays go. The rest as upstream | fix | Reduced-motion tests; reference spec |
| Elapsed ink | `text-ink-3` at 12px, line 106 | axe: below 4.5:1 in both themes | `--theme-bui-text-muted` | fix | axe in both themes; port spec; reference spec; screenshots |
| Fallback ink | `--tooltip-muted` on `--tooltip-bg`, lines 122, 136 | Passes axe | Same, as the theme tokens `-text-on-tooltip-muted` and `-surface-tooltip` | match | axe; screenshots |
| Video without captions, sound or controls | Lines 124–131 | As read | Same. Not promised by the issue | match | LOAD-04 |
| Detaching | Unmounting clears the interval | — | Timer, listener and video stop | match | Detaching test |
| Page text styles the element does not set | Inherited | — | Same as decision 0005 | match | THEME-01 |

The fixes follow the policy in `AGENTS.md`. The elapsed time is the one figure the element reports, and a count of ticks misreports it whenever the browser throttles timers, which it does for exactly the long waits a loader is for. The contrast fix takes a colour of upstream's own palette. The reduced-motion fix meets the issue's "reaches the same state without waiting".

### Tokens

Eleven global tokens and two theme tokens are new, each with its inventory row: the cell's gap, corner and two opacities, the card's width, the fallback's font size, the two cycle lengths and `ease-in-out`, and upstream's `--tooltip-bg` and `--tooltip-muted` as `--theme-bui-surface-tooltip` and `--theme-bui-text-on-tooltip-muted`. The `pixel-on` keyframes are the component's own, as `bui-pixel-on`. Each cell's delay is set by the script, as ThinkingState sets its rows' stagger.

### Visual comparison

`visual.spec.ts` screenshots the fixture frame on the reference and the catalog in the same Chromium run, in light and dark, at 375px and 1280px, in eight states: `drive`, `dots` and `orbit` with every animation paused 300ms after it began; the same three at rest with reduced motion; `surfer` with the clip; and `surfer` with a video that failed. The loader never stops moving, so pausing is what makes a frame repeatable: at 300ms the wave is mid-grid and the shimmer part-way along the label. The clock is stopped, so the time reads `0.0s`. The video is paused on its first frame. `motion.spec.ts` checks the same paused moment in all three engines by each cell's opacity.

The elapsed time is drawn in another ink on purpose (see the triage). Each side is first checked for its own computed colour. Then, for the screenshot only, the time alone is drawn on the port in the reference's ink, so every other pixel must still match. With that, the cases match pixel for pixel, with one accepted difference: a rectangle of the frame, a number of pixels and a channel limit. Every other pixel must match exactly:

| Cases | Rectangle | Allowed | Reason |
|---|---|---|---|
| The three grids at rest with reduced motion, both themes, both widths | The grid | 144 pixels, 1 channel unit | Upstream's cells each wait for their turn before they rest and the port's rest at once (the fix above). Chromium draws a resting cell whose animation waited one channel unit apart from one that never waited. Checked both ways: with its cells' animations taken away the reference draws the port's pixels, and with a delay put back the port draws the reference's |

### Fixtures and tests

- The reference route `loading-state/` renders upstream's component with the dataset from `tests/components/loading-state/dataset.ts`. Its adapter maps the port's shape to upstream's props: the variant's name is capitalised, the label becomes a prop, and `?video=` picks `videoSrc`. `window.loadingStateFixture` takes `remount()`, `setLabel()` and `setVariant()`, each applied with `flushSync`, as a host would.
- The clip is `tests/components/loading-state/clip.webm`: two seconds of colour bars with a moving block, 224 by 126, VP8, 7 KB, without sound. `make-clip.ts`, beside it, draws it, so nothing with unclear rights is in the repository. The reference route and the catalog page each import it as an asset of their own build, and the test server serves `.webm` as `video/webm` and answers byte ranges. `?video=missing` is an address that answers 404. On the reference, `?video=default` leaves the prop out; on the catalog, `?video=none` leaves the attribute out.
- `apps/catalog/loading-state.html` is the demo, the fixture and the documentation example.
- `tests/drivers/loading-state.ts` opens either side with the same options. Playwright's clock stands in for the page's timers, so the time is checked to the tenth of a second. The video has no role, so the driver finds it as the element it is.
- The catalog page holds eleven loaders, each with a timer. LOAD-01 runs the clock for ten minutes, 6,000 runs of each timer, so on the catalog it first takes the other loaders out of the page (`alone()` in the driver). With them, WebKit on CI's Linux did not finish in the test's 30 seconds.
- `tests/support/pending.ts` now counts intervals too, since the elapsed time is one. `tests/support/animations.ts` gains `holdAnimationsAt()`.

## Rationale

The component is display only, so the contract is three attributes and one label. Demo text as a default would label every host's work "Churning", and a default video on someone else's storage would make every host's page depend on it, so both are dropped and the fixtures pass them. Reading the clock costs nothing and is what "elapsed" means. Keeping the status region as upstream has it, with a text that changes ten times a second inside it, is what the issue asks; what assistive technology should hear from a loader is a separate question. Everything else, each timing included, is copied as it is.

A WebM clip was chosen because Playwright's Chromium has no H.264 decoder. It plays in Chromium, Firefox and WebKit on macOS and on Linux. WebKit on Linux asks the server for a part of the file to play a video again from its start, and reports an error on the video when the server answers with the whole file: the fallback then took the video's place after one play, on the reference and the port alike. So the test server answers byte ranges, as a static host does. A host that serves a video without them gets the fallback in that browser, as it would with upstream.

## Regression check

- `tests/components/loading-state/scenarios.spec.ts`: LOAD-01 to LOAD-06 on both sides, with each side's value where they differ, and refusal of unknown fixture options.
- `tests/components/loading-state/motion.spec.ts`: each variant's running animations, the same on both sides and as written in `expected.ts`; the cells' opacities with every animation held at 300ms; the card's entrance; the fallback's grid; and rest under reduced motion.
- `tests/components/loading-state/port.spec.ts`: axe in both themes with a video, a failed video and none; the time's ink; nothing takes focus; defaults; the label as text; variant changes with stable nodes; the video's loading, failure and release; `setLabels()` and its refusals; a timer per instance and none while detached; width; THEME-01; cleanup on detaching; and reduced motion.
- `tests/components/loading-state/reference.spec.ts`: the reference-only observations above.
- `tests/components/loading-state/visual.spec.ts`: the 32 paired screenshots in Chromium.
- `tests/consumer/types/loading-state.ts`, compiled by `tests/tooling/declarations.spec.ts`.
- `pnpm verify loading-state` runs all of these with the type check, lint, build and the rest of the suite.
