# 0020 · WebKit's slow first frames on CI, and tests that count frames

- **Status:** accepted
- **Date:** 2026-12-25
- **Issue:** #50
- **Kind:** decision

## Context

Tests that wait for motion failed in WebKit on the Linux runners from one run to the next, with no change to the code: an animation of 0.01ms had not ended after a second.

What was seen, in Playwright 1.66.1's Linux image (arm64, in Docker), with the tests as they were:

- The four tests of issue #50 failed 12 times out of 24 with four CPUs and two workers. No other load was needed.
- While an animation was late, `document.timeline.currentTime` and timers ran on, and the page was visible. The animations were still pending, without a start time: the browser had drawn no frame to start them in. With four browsers at work they ended by themselves 1.2 to 1.7 seconds after they were played. Requesting an animation frame did not help, and the result was the same with and without Playwright's trace.
- Almost all of the wait is the page's first frame. One page alone took 280ms to draw it, two at once 470ms, and one page whose software GPU had no worker threads 960ms. After it, frames came every 16ms. A device scale factor of 1 instead of Desktop Safari's 2 halved it.
- Most of the processor time in that period went to the threads of llvmpipe, Mesa's software GPU. WebKit on Linux paints through the GPU, and the container has none.
- With `WEBKIT_SKIA_ENABLE_CPU_RENDERING=1` WebKit paints on the CPU. The first frame took 83ms instead of 285ms, and the unchanged tests passed 48 times out of 48. This is what ties the failures to the painting.

The failed CI runs fit this. In run 51462422940 the trace of the tokens test shows two frames 1.1 seconds apart, around the second in which nothing ended.

Two things are inferred and not measured. The frame times were not taken on a GitHub runner, only read from its traces. And the runs that failed most came after the runners went from one Playwright worker to two, which puts two pages on the software GPU at once. Failures with one worker happened too, so this is not the cause by itself.

What failed, and why it would with late frames. The last six rows are slow pages, not a late frame, and no frame was timed for them:

| Test | Why it failed |
|---|---|
| ChatComposer, PromptBar and tokens with reduced motion | They gave motion of 0.01ms one second to end |
| ThinkingState's closing trace | It gave earlier motion 800ms to end. The last row's entrance takes 680ms once it has started |
| ToolChips with reduced motion (run 51684851795) | It read what still ran without a frame in between |
| RecordsTable prototype, the column menu opened again (run 52023142641, added on 2026-12-27) | The menu is hidden until a frame has placed it, and the test gave that five seconds. The trace shows two frames 5.4 seconds apart |
| TaskRows on the reference, the timeline (run 52129499808, added on 2026-12-27) | It gave a row five seconds to open. The trace shows no frame after the page's first two, so not even the entrances had started. The driver now waits for the motion with `animationsDone()` |
| FilterTable with reduced motion (run 52132369438, added on 2026-12-27) | It waited for two frames, and three transitions still ran. The texts and the dot of a chip inherit its color, so their transitions start only once the chip's own has ended |
| Gallery start page, each card opens its page (run 51679599592) | One test drew 20 pages. It took 20 to 29.5 seconds when it passed, with a limit of 30 |
| RecommendationCard's accessibility check (runs 52105033460 and 52132369438, added on 2026-12-27) | It clicked nine buttons to open their drawers, and each click waited until the page stood still. That took 16 of its 30 seconds |
| SelectionActions, a whole run by keyboard, and the bar's place beside the reference at 1280px (run 52216209888, added on 2026-12-28) | The driver let each tick of a reveal pass on its own, three calls to the page per tick. With the rest of the test that made 340 to 470 calls, and the limit is 30 seconds. At 1280px a call takes 80 to 290ms there, about twice as long as at 375px. The driver now lets the ticks pass in one step |
| SelectionActions, the bar's place beside the reference with the long dataset (same run, added on 2026-12-28) | React had not yet rendered the text, or moved the bar, when the test read the place. The driver now waits for the text of a tick before the frame that measures it, and then for the bar to lie under the text |
| The same test at 375px, after that change (run 52223554630, added on 2026-12-28) | The driver waited for the text of the last two ticks, 18ms. Upstream asks for its frame anew at every tick, so under the page's stopped clock a frame due at the same millisecond as a tick is skipped, and none was left in the 18ms. The driver now waits for the last four ticks, in which at least one frame measures |
| The same test at 1280px, after that change (run 52228767429, second attempt, added on 2026-12-28) | The four ticks made it too long again: 22 seconds became more than 30. It made about 200 calls, one side after the other, and read each place twice. The driver now reads a place once and the clock once per reveal, and the test reads both sides at once |

## Decision

- A test that checks that motion is over at once calls `framesDrawn()` from `tests/support/animations.ts` and then reads once. It waits for two frames, however long the browser takes to draw them, and not for a number of milliseconds.
- Motion that starts other motion when it ends, such as a transition of an inherited color, takes two frames for each step. Such a test calls `framesDrawn()` once per step.
- A test that opens something a frame has to place, such as a menu, calls `framesDrawn()` before it checks that it shows.
- A motion test that needs earlier motion to be over waits for that motion with `animationsDone()`, and not for a fixed time.
- A motion test that reads what a step starts holds that motion with `holdNewMotion()` before the step. StreamingText's tests did not, and read after the motion had ended on a busy machine.
- The gallery tests that open every card and that show every live preview are a test per card. After a scroll they wait for `framesDrawn()`, because an `IntersectionObserver` reports when a frame is drawn.
- WebKit runs with its own renderer settings, as before.

## Rationale

The delay belongs to the machine and has no upper limit. The fault is in tests that turn it into a failure by giving a frame a number of milliseconds.

Where it replaces a poll, counting frames is stricter. A test used to poll for up to a second, so motion of 400ms would have passed that step. Now it has two frames. With reduced motion turned off, the ChatComposer, PromptBar and tokens tests fail.

Three checks wait longer than before. ThinkingState's and ToolChips's reduced-motion tests read what still ran with no frame in between, and ApprovalCard's waited one frame. Each now waits two, which is what motion of 0.01ms needs to start and end. Motion of ordinary length still fails them.

Rejected:

- **Painting on the CPU for every WebKit test.** It makes the first frame faster and later repaints slower. ApprovalExpired's test of every change of state took 17 seconds instead of 9. On CI it already takes up to 19 seconds, so it would come close to the limit of 30.
- **Playwright's `retries`, or a longer limit.** Both hide the failure. No number of milliseconds is right for a frame that has no upper limit.
- **One worker on CI.** The first frame stays slow, and runs with one worker failed too.
- **A device scale factor of 1.** It halves the delay and changes what the tests cover.

SidebarNav's failure in run 51324325749, also named in the issue, was not examined here. Its test was changed when it failed.

The two single failures named in the issue have other causes, and commit 6a4f814 had already fixed both. In Chromium (run 51337077528) one side's video was a frame further along. In Firefox (run 51242203115) a card with a five-second countdown expired while axe measured the page.

## Regression check

The four tests, 20 times each in WebKit on Linux:

```sh
pnpm exec playwright test --project=webkit --repeat-each=20 \
	tests/components/chat-composer/motion.spec.ts tests/components/prompt-bar/motion.spec.ts \
	tests/components/thinking-state/motion.spec.ts tests/styles/tokens.spec.ts \
	-g 'with reduced motion|the trace closes over 400ms'
```

This passed 120 times out of 120 in the local container, next to the full WebKit suite.

It passed 120 times out of 120 on a GitHub runner too, in run 51862567273. A temporary job ran it from a second checkout while the full WebKit suite ran in the first, so four workers shared the runner's four cores. The full suite beside it had one failure under that double load, in ApprovalExpired's test of every change of state (`port.spec.ts:182`). That test is not one of the four, and it passed in the same run's ordinary WebKit job.
