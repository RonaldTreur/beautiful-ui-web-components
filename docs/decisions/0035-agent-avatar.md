# 0035 · AgentAvatar port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-28
- **Issue:** #73
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [AgentAvatar](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/AgentAvatar.tsx) is a demo card around `AgentFace`, a glass marble grown from an agent's name. A WebGL shader draws it. The element is `AgentFace`.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit, unless the triage says otherwise. `scenarios.spec.ts` and `reference.spec.ts` keep the observations true.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiAgentAvatar` and the catalog page state it. Details the issue does not spell out:

- `{name}` in a label is the agent's name as given. For a name that shows nothing it is the `blankName` label, so such an avatar is "Agent's avatar".
- "Shows nothing" follows `isBlank()`, so a name of zero-width characters is also seeded as `agent`. Upstream trims white space only.
- `salt` and `size` count only when the whole attribute is a number: `size="12px"` is 44. The `size` property reads such an attribute as 12, as every number property of the library does (decision 0003).
- "Hidden" is what an `IntersectionObserver` reports as not in view: the `hidden` attribute, `display: none`, or scrolled away. An avatar with `visibility: hidden` or an opacity of 0 keeps its box and is still drawn, as upstream's is. The browser sends no event when CSS visibility changes, so following it would need polling or listeners. A host that wants the drawing to stop uses `hidden` or `display: none`.

### Drawing

`renderer.ts` holds the one renderer of the page, `shader.ts` upstream's two shader sources unchanged, and `marble.ts` the seed, the flavors and the colors.

- **The context** is made when the first avatar is in view. After the last one leaves the document, the next frame loses it with `WEBGL_lose_context`, so it stops counting against the browser's limit at once.
- **Frames** are asked for one at a time, while an avatar in view moves or has a change to draw.
- **An avatar that is moved or put back** keeps its canvas and its swirl.
- **A new avatar** shows the gradient for a frame or two, until the observer has reported that it is in view. Upstream draws a new avatar in the first frame, in view or not.

### Identity

The element has no lists. Its nodes are built once and stay through every update.

### Triage of reference behaviors

"As read" means that the reference does in a browser what its source says.

| | Behavior | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| V01 | The demo card: three sizes, texts, state control, Shuffle, roster, and a timer that steps the state | Source only: the route renders `AgentFace` | In the dataset and on the catalog page. The timer is gone | drop | Port tests of the catalog page |
| V02 | The hop's keyframes are only on the demo card's page | As read: the route adds `AVATAR_CSS` | In the component's stylesheet | fix | AVATAR-02, AVATAR-03 |
| V03 | The seed, the eight flavors, the colors and the shader | As read | Same | match | AVATAR-05, AVATAR-07; screenshots |
| V04 | The place of the balls comes from a hash on `sin`, so it can differ between graphics drivers | Not seen on one machine. Inferred | Same | match | None |
| V05 | The swirl starts at a time from the seed, and is 3.2 times faster while working | As read | Same | match | AVATAR-07, AVATAR-08 |
| V06 | A new name, salt or size starts the swirl again | As read | Same | match | Port test |
| V07 | All avatars share one context | As read | Same | match | Port test with twenty avatars |
| V08 | The context is never let go of | As read | Released with the last avatar | fix | Port test |
| V09 | The frame loop runs while an avatar is mounted | As read, also with reduced motion | Only while something in view moves or changes | drop | `reference.spec.ts`; port test |
| V10 | A lost context | It is never restored. In Chromium and Firefox the marbles go blank over the gradient. In WebKit every avatar shows the marble that was drawn last, which is another agent's | The gradient, then the marble again | fix | `reference.spec.ts`; port test |
| V11 | A failed context or shader is not tried again | As read: one attempt, also after a new salt, and the gradient stays | Same | match | AVATAR-10; port test |
| V12 | An avatar out of view is not drawn | As read: its copies stop while another's go on, and start again when it is back | Same, and the loop stops when none is in view | match | AVATAR-11; port test |
| V13 | The bitmap is the size times the pixel density, at most 2, read once | As read | Same | match | AVATAR-07, AVATAR-09 |
| V14 | The state in the accessible name | Not there | One label per state | fix | AVATAR-01 |
| V15 | A blank name | "'s avatar" | "Agent's avatar" | fix | AVATAR-01 |
| V16 | Reduced motion is followed live, and stops the swirl and the hop | As read | Same | match | AVATAR-06; port test |
| V17 | A page that opens with reduced motion | Upstream learns of it after the first render, so on a busy machine a marble moves a step before it rests | At rest from the first frame | fix | AVATAR-05, on a stopped clock; port test |
| V18 | A comment says that the badge still fades with reduced motion | It does not: the global rule caps the transition at 0.01ms, so it shows at once | It shows at once, through the shared foundation | match | AVATAR-06 |
| V19 | The badge: its box, its ring and its fade over 200ms | As read | Same | match | AVATAR-02, AVATAR-04 |
| V20 | The hop: 1800ms, 4% up at a quarter of the way | As read | Same | match | AVATAR-02, AVATAR-03 |
| V21 | Sizes in pixels | As read | `rem`, so they follow the root font size | fix | Port test |

### Tokens

No new tokens. The badge reads `--theme-bui-status-warning` and its ring `--theme-bui-surface-card`. The flavors are constants of the shader. The script sets the gradient's and the shadow's colors from them.

### Visual comparison

`visual.spec.ts` compares the fixture frame on both sides within one Chromium run, in light and dark, at 375px and 1280px, in every state of its `states` list. Both sides run on a clock that stands still and draw the same number of frames. No difference is accepted: every pixel matches.

For the screenshot, the hop's pose is set as a plain transform and each canvas is replaced by an image of its pixels with the canvas's computed style. A held animation and a canvas each get a layer of their own in Chromium, and so does the badge over them. On CI's Linux, one pixel at the edge of a badge's ring then came out a shade apart between the two pages: `rgb(34 35 38)` on the reference and `rgb(33 34 37)` on the port. Without the layers the whole page is drawn as one, as in decision 0023. That the layers are the cause is inferred, because the difference was not reproduced on macOS. AVATAR-03 still checks the moving hop, and AVATAR-07 the canvases.

AVATAR-07 also compares each canvas itself on both sides, for ten names that cover the eight flavors, at 28, 44, 48 and 104px, with salt 0 and salt 7. That runs in all three engines.

### Which browser ran what

On macOS (arm64), headless Chromium, Firefox and WebKit of Playwright 1.66.1 all give a WebGL context, so every drawing test ran in all three. On CI's Linux, Chromium and WebKit give one and ran them. Firefox gives none there, so it skips them. A drawing test asks the browser first and is skipped where there is no context. The test without WebGL runs everywhere.

## Rationale

A renderer that lets go of its context has to build the shader again when an avatar comes back. A context that is held for good can cost a host its own graphics, because Chromium and WebKit keep 16 on a page and drop the oldest (decision 0019).

Rejected: an `OffscreenCanvas` in a worker, which would need a second file to load; and a context for each avatar, which a roster of twenty would break.

## Regression check

`pnpm verify agent-avatar`. The specs are in `tests/components/agent-avatar/`, `tests/tooling/agent-avatar-shader.spec.ts` checks which entries reach the shader, and `tests/consumer/types/agent-avatar.ts` checks the declarations.
