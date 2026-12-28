# 0039 · TaskRowsPlan port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-28
- **Issue:** #68
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [TaskRowsPlan](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/TaskRowsPlan.tsx) is a card in which an agent proposes a plan. The person edits it and runs it, and the same card shows the run. It ignores its one prop and reports nothing: its title and five steps are constants, it times each step itself, and a script runs the plan until the person takes over.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. `scenarios.spec.ts`, `motion.spec.ts` and `reference.spec.ts` keep true the observations whose row names them.

## Decision

### Host contract

The contract in the issue is built as written. The doc comment of `BuiTaskRowsPlan` and the catalog page state it. Details the issue does not spell out:

- Before the first `setSteps()`, and with an empty list, the element shows a proposed plan of no steps.
- Between two steps none runs. The footer then names the first `todo` step.
- The clock keeps its start when a stopped plan runs on. Only `proposed` resets it.
- Opening the finished plan puts focus on "Fold the plan". Elsewhere a control that goes passes focus on as the issue says.
- After a request the element shows no change until `setSteps()`, and its controls keep working. So a person can press Skip after Approve while the host has yet to answer. The element does not lock itself: that would hold back Stop, and leave a dead card if the host refuses a request. A host avoids it by calling `setSteps()` in its listener.
- An `ask` that shows nothing counts as none.
- A step on its way out still leaves when `setSteps()` supplies the list again while the plan is edited, and is reported then. It stays if it would be the last.
- The next action first finishes a landing and a removal: adding, moving, pressing a handle, the end of editing and "Run plan". Removing the element does so too, and reports them.
- A key that an input method takes to compose text does nothing else.

### Identity

- **Steps:** by `id`. A step keeps its row while the list holds the `id`, wherever it moves. The row that holds focus is not moved: `internal/keyed-list.ts` places the others around it.
- **Added steps:** `added-<n>`. The number only goes up, and skips an id that the list has.

### Triage of reference behaviors

| | Behavior | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| P01 | Fixed title and steps, nothing reported | As read | Host data and six events | fix | Port tests |
| P02 | Each running step ends on a timer of its own | As read | The host sets each state. The catalog page plays upstream's timing | drop to the fixture | PLAN-01 |
| P03 | A script runs, approves and resets the plan until the first pointer or key event | As read | None | drop | `reference.spec.ts` |
| P04 | The clock reads the time every 250 ms, also while a step waits | As read | Same, or the host's `elapsed-ms` | match | PLAN-04; port test |
| P05 | Two faces fold over 260 ms, the closed one `inert`. So is the question of a step that does not wait | As read | Same | match | Motion tests |
| P06 | Focus after Run plan, Approve, Skip, Stop, Start over, a fold, and Escape in a field | On the page | On the footer's first button, the fold line or "Fold the plan" | fix: focus is lost | PLAN-01 to PLAN-03, PLAN-06; port tests |
| P07 | Escape ends editing, stops a run, folds an opened plan | As read. After P06 focus is on the page, so Escape does not reach the card until it is focused again | Same, and focus stays in the card | match | PLAN-02, PLAN-03, PLAN-06 |
| P08 | Enter runs or approves when its target is not a button | Outside editing only buttons take focus, so this never happens. The "⏎" is true because Enter presses the focused button | Enter presses the focused button. No listener outside the element | drop: it cannot be reached | `reference.spec.ts` |
| P09 | A held Enter on a button | Focus was on the page after the first press, so it did nothing more | It counts once. Without that it would press Stop, which now has focus. In a title it repeats, as upstream's does | fix that P06 needs | Port test |
| P10 | A drag starts after 4 px, stretches past the ends, and lands over 180 ms | As read | Same | match | PLAN-05; motion test |
| P11 | A drag to the first or the last place | Not possible. The row's middle is held between the ends, where it meets the middle of the end row and never passes it. The arrow keys do reach both places | Possible | fix: the order the person asks for is lost | `reference.spec.ts`; port test |
| P12 | `pointercancel` | Lands the row like a release | Same | match | PLAN-05 |
| P13 | Lost capture | The drag stays open, and the row follows a pointer that is not pressed | Lands the row | fix | `reference.spec.ts`; port test |
| P14 | The primary button goes up while another is down | No `pointerup` comes, as in decision 0029 | The next move lands the row | fix, as in 0029 | Port test |
| P15 | Focus after a press on a handle | On the handle. In WebKit on the page, where a press focuses no button | On the handle, without a ring | fix, as in 0029 | Port test |
| P16 | New order and cleared offsets | Together, through `flushSync` | In one task | match | Port test |
| P17 | An arrow key moves a step, keeps focus and announces it | As read | Same | match | PLAN-01 |
| P18 | A row grows in and shrinks away over 180 ms. Focus moves to the title above, or else below | As read. The neighbour may be a row that leaves too | Same, but it skips such a row | match, with a fix for lost focus | PLAN-07; motion test; port test |
| P19 | "Run plan" while a removed row still shrinks | The removed step runs | It is gone, and the run does not have it | fix: it misreports the plan | `reference.spec.ts`; port test |
| P20 | A reworded step loses its `doing` and its exact `ask` | As read | Same | match | Port test |
| P21 | Editing ends without steps that have no title, or with the list from before if none has one | As read | Same, with the list the host last supplied | match | PLAN-06 |
| P22 | The remove button of the last step | Disabled. `disabled:opacity-40` never shows, because the button's entrance fills forwards at full opacity | Disabled, at full opacity | match | PLAN-07 |
| P23 | Hidden text for each mark, and a header tag and clock hidden from assistive technology | As read | Same | match | PLAN-01; accessibility check |
| P24 | A plan of one step | "1 steps" once it is done | "1 step" | fix | `reference.spec.ts`; port test |
| P25 | The heading at 375px | `truncate` has no effect: the page's `text-wrap: balance` for headings lets it wrap | It wraps | match | Screenshots |
| P26 | The focus ring inside "Add step", the fold line, Approve and Skip | `ring-inset` also reads as the color `--inset`, as in decision 0026. The page's accent outline shows around it | Same | match | Screenshots |
| P27 | Reduced motion | Rows land, come and go at once, and a mark fades | Same | match | PLAN-08 |

### Inks

Some of upstream's texts are below the 4.5 contrast that the accessibility check asks for:

- `text-ink-3`: the count, the clock, a result, "Skipped", the title of a skipped step, the footer text and the placeholder take the muted ink. Handles, chevrons and the remove buttons keep `text-ink-3`: they are not text.
- The tags "Running" and "Waiting for you" take `--theme-bui-status-success-text` and `--theme-bui-status-warning-text`.

### Tokens

Two global tokens are new: `--global-bui-radius-1-5` and `--global-bui-motion-easing-move`.

### Visual comparison

`visual.spec.ts` compares the fixture frame on both sides within one Chromium run, in light and dark, at 375px and 1280px, in every state of its `states` list, with no pixel allowed to differ. The accepted differences are put aside for the screenshot only:

- **The inks above.** Each text is first checked against the list of accepted pairs. Then the port's texts take the reference's inks.
- **Text nodes.** React has "5 steps" in three text nodes, which moves a letter by a fraction of a pixel. The port's texts are split where the reference's are.

## Rationale

`keepAnimationTimes()` moves unchanged from TaskRows to `internal/keyed-list.ts`, because both components move rows whose rings turn.

TaskRows and TaskRowsPlan share no styles beyond the foundation's keyframes. Their marks, rows and pills differ in size and timing.

The dash of the running ring is an attribute in the template, as in AgentScreen. The build rounds it in the stylesheet, which moves the end of the arc.

## Regression check

`pnpm verify task-rows-plan`. The specs are in `tests/components/task-rows-plan/`, and `tests/consumer/types/task-rows-plan.ts` checks the declarations.
