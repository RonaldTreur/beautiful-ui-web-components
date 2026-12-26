# 0021 · Tests that press something moving, and tests that draw many frames

- **Status:** accepted
- **Date:** 2026-12-26
- **Issue:** #53
- **Kind:** decision

## Context

Three tests failed in the first attempt of CI run 51865328807 and passed in the second. Each has its own cause, and none is in a component. The numbers come from that run's traces and from Playwright 1.66.1's Linux image (arm64, in Docker), with two workers on four CPUs unless noted.

### ApprovalCard: the click was lost, not Enter

The test moves to the second question, chooses "Sprinkles" and later presses Enter. The CI screenshot shows "Sprinkles" not selected. Without an answer the card rightly ignores Enter.

For a few milliseconds at the end of a transition of `transform`, WebKit reports the element partway along its path, while the animation's own progress reads 0.99999. The option is then up to 169px from where it is drawn, for `getBoundingClientRect()` and for the pointer. The slide takes 360ms, and on CI the press was sent about 320 to 380ms after the click that started it.

| Slides in which the position jumped back | ApprovalCard | A bare page with the same transition |
|---|---|---|
| WebKit, Linux | 74 of 88 | 85 of 92 |
| WebKit, macOS | 90 of 92 | 95 of 96 |
| Chromium, Linux | 0 of 92 | 0 of 94 |
| Firefox, Linux | 0 of 88 | 0 of 92 |

A mouse press sent right after reading the option's place during the slide was lost 14 times out of 111. In the losses near the end of the slide, the press or its release landed on another element.

The test itself did not fail locally: 40 of 40 passed, and about 310 clicks made with Playwright's `click()` during the slide all arrived. That CI lost its click in this way is inferred from the missing selection and the timing.

### SidebarNav SIDE-05: upstream measures a pressed button

The switcher shrinks to 0.99 of its size over 100ms while it is pressed. Upstream places its menu once, from the switcher's box at the moment of the click. The longer the press, the further off the menu: after 200ms it is 0.82px to the right and 0.15px up, every time. The 0.15px to the right on CI is a press that lasted a frame or so into the shrinking. The switcher is back at its full size when the test measures it. The port's menu follows the switcher, so it ends in the right place.

### Gallery: too many frames

The test scrolled to each of ten cards. Playwright's scroll waits for frames in which the card stays still, and `framesDrawn()` waits for more. Without a GPU, WebKit draws slowly as long as anything on the page moves, and LoadingState's preview moves all the time:

| Previews live | Mean time for a frame |
|---|---|
| None, or most of them alone | 17 to 24ms |
| LoadingState alone | 204ms |
| All ten | 818ms |
| All ten, painted on the CPU (`WEBKIT_SKIA_ENABLE_CPU_RENDERING=1`) | 17ms |

In the CI trace each card after the fourth took 5 to 7 seconds.

### ApprovalExpired: not the same cause

`port.spec.ts:182`, every state to every state, does not wait for frames. It makes 49 changes and checks each with about ten questions to the page. The same steps took 7.8 seconds in Chromium, 10.1 in WebKit and 11.5 in Firefox, with one worker. A quarter of the pixels brought WebKit to 8.5, and painting on the CPU to 9.1. It is long in every engine, and a machine with twice the load can bring it to its limit. That last step is inferred: its one failure was not reproduced. It is unchanged.

### ToolChips with reduced motion: a late change of hover

This one failed in the pull request's own CI run (51945110046), in WebKit: one animation still ran where none should. The test closes the run with a click on its header, which moves the header from under the pointer. WebKit reports that the pointer has left some 8 to 12 frames later. The header's color then changes, in a new transition that takes one frame, and the test sometimes read in that frame. The motion the click itself started had ended within a frame, so the component is right.

In a probe that clicked the header 12 times and read after each, motion was left in 13 of 24 runs. With the pointer moved away before each reading, it was left in 0 of 40. The test itself passed 30 of 30 locally before the change.

## Decision

- A test does not press something that is moving. ApprovalCard's driver waits in `choose()` until whatever moves the option has ended, and then for `framesDrawn()`.
- A test that opens a menu with a pointer and measures its place holds the press until the button has stopped shrinking. SIDE-05 compares upstream's menu with the pressed switcher, and the port's with the switcher at rest.
- A test that checks that no motion is left moves the pointer away first, when what it did can move something from under the pointer.
- A test that needs every preview live makes the viewport as tall as the page, so that all start within the same few frames. It does not scroll to each, and does not use `toBeInViewport()` in a loop, which waits for a frame each time.

## Rationale

SIDE-05 keeps its tolerance of 0.05px and now proves more: upstream's offset is there on every run, and the port must not have it. Opening the menu by keyboard, as the motion test does, would avoid the offset but no longer measure after a press.

The gallery test still has every preview live on one page, and now also in view together. With LoadingState's preview changed to throw, or to empty a card's link, once two other previews are on the page, it fails in both themes in Chromium, Firefox and WebKit. It checks for page errors last, because it now ends soon after the previews start.

Rejected: Playwright's `retries`, a longer limit and a wider tolerance, which hide the causes; and a change to the card, since the bare page does the same.

## Regression check

Each test 20 times in a row in its browser in the Linux container:

| Test | Before | After |
|---|---|---|
| Gallery, every preview live, light theme, WebKit | 1 of 20 passed | 20 of 20, in 5 to 12 seconds |
| ApprovalCard, Enter while composing, WebKit | 40 of 40 passed | 20 of 20 |
| The same press during the slide, WebKit | 14 of 111 lost | 0 of 104 lost |
| SIDE-05 on the reference, Firefox | 40 of 40 passed; 0.82px off after a press of 200ms | 20 of 20, with the press held |

```sh
pnpm exec playwright test --project=webkit --workers=2 --repeat-each=20 tests/gallery/start.spec.ts -g 'every preview live.*light theme'
pnpm exec playwright test --project=webkit --workers=2 --repeat-each=20 tests/components/approval-card/port.spec.ts -g 'Enter while an input method'
pnpm exec playwright test --project=firefox --workers=2 --repeat-each=20 tests/components/sidebar-nav/scenarios.spec.ts -g 'SIDE-05'
```
