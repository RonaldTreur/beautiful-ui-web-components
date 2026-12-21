# 0008 · Column menu overlay and column resize

- **Status:** accepted
- **Date:** 2026-12-21
- **Issue:** #8
- **Kind:** decision, with fixes and documented differences

## Context

Plan section 2 step 3 and P06 ask for a prototype of RecordsTable's two riskiest interactions inside a shadow root: one column menu under overflow and one column resize, in a scrolling host. TABLE-01 and TABLE-02 are its acceptance cases. The result sets the overlay approach that ToolChips, SidebarNav and later menus reuse, and the pointer cleanup that FineTuneCard, TaskRowsPlan and Flowchart reuse. It is not the RecordsTable port, and it is not shipped or added to the supported list.

The reference route `/reference/records-table/` renders upstream's RecordsTable ([source at d89776f](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/RecordsTable.tsx)) with sixteen of its demo rows. The prototype page `/catalog/prototypes/records-table/` renders `<bui-records-table-prototype>` with the same rows. Both pages share one stage (`tests/components/records-table/stage.css`): the table sits in a scrolling host, inside a transformed ancestor, in the bottom-right corner of the viewport, beside a text field and a button that removes the table.

The column menu is the one a header click opens, on the Links column, the last one, at the side of the scrolling region. The draggable edge is on Connection strength, in the middle of the table (see the WebKit limitation below).

### Upstream behavior and its triage

Each row was read from source, then exercised on the production build of the reference route under Playwright in Chromium, Firefox and WebKit, at 1280 × 720. `tests/components/records-table/reference.spec.ts` keeps each observation true. None of them has been seen in a browser driven by hand yet, so the observations are listed as unverified under Limitations. The marks below are decisions and stand either way. "Fix" here means behavior that TABLE-01 or TABLE-02 requires and upstream does not have.

| Behavior | Upstream, under the test driver | Mark | Prototype |
|---|---|---|---|
| Opening by keyboard | Enter on the Links header button opens the menu | match | Same |
| Focus on open | Stays on the header. The menu's controls come after the whole table in tab order | fix | Focus moves to the menu's first control |
| Placement | `position: fixed` at the header's viewport coordinates, 6px below it, at least 16px from the right edge. Inside the transformed stage, `fixed` resolves against the stage, so the menu is offset by the stage's position and opens outside the viewport | fix | Top layer, placed in viewport coordinates (rules below) |
| Escape | Ignored | fix | Closes the menu and returns focus to the trigger |
| Scrolling the table's region | Closes the menu | fix | The menu stays open and follows its trigger |
| Scrolling an outer container | The menu stays where it opened while the header moves away | fix | The menu follows its trigger |
| Click on a focusable control outside | Closes the menu. The control takes focus | match | Same |
| Click on the trigger while open | pointerdown closes it, the click opens it again: it stays open | drop | The trigger toggles the menu, as a native popover invoker does |
| Resize width | Start width plus the pointer's horizontal travel, at least 120px. The width a drag reached stays | match | Same |
| Document styles during a drag | Writes `cursor: col-resize` and `user-select: none` on `<body>` | drop | Scoped to the table: the shell carries both while a drag runs. The document is never touched |
| Listeners during a drag | `pointermove`, `pointerup` and `pointercancel` on `window` | drop | Pointer capture on the handle. Nothing is added to `window` or `document` |
| pointercancel | Ends the drag and keeps the width | match | Same. Lost pointer capture ends it the same way |
| Removing the table mid-drag | `<body>` keeps the resize cursor and blocks selection, and the window listeners stay, until a release reaches `window` | fix | Removal ends the drag: no style, listener or animation frame remains |

## Decision

### Overlay

- **Approach.** The menu is a native `popover="auto"` element inside the component's shadow root. Its trigger is a `<button>` whose `popoverTargetElement` is the menu, so the browser treats it as the invoker. TABLE-01 passed with the popover in all three engines, so a positioned overlay was not tried.
- **Why the top layer.** A popover in the top layer is not clipped by any ancestor's `overflow`, and no ancestor's `transform`, `filter` or `contain` becomes its containing block. Those are the two failures upstream shows. Inheritance still follows the DOM, so theme tokens set on any ancestor of the host reach the menu.
- **Placement rule** (`apps/catalog/prototypes/records-table/placement.ts`, `placeOverlay()`, a pure function of viewport geometry that later overlays can reuse):
  - below the trigger with a 6px gap when it fits, otherwise above when it fits, otherwise on the side with more room;
  - its left edge on the trigger's left edge, moved left to keep 16px from the right edge, and never closer than 16px to the left edge;
  - clamped inside the viewport, starting at the top or left margin when it is larger than the viewport allows;
  - the viewport is `document.documentElement.clientWidth` and `clientHeight`, which exclude page scrollbars;
  - sizes are layout sizes (`offsetWidth`, `offsetHeight`), so the entrance scale does not move it.
- **Size limit.** Before measuring, the menu's `max-width` and `max-height` are set to the viewport less both 16px margins. Its 20rem width therefore shrinks on a narrow viewport or with a large root font, and taller content scrolls inside the menu. At 375px with a 20px root font, where 20rem is 400px, the menu is at most 343px wide.
- **Following the trigger.** While the menu is open, a `requestAnimationFrame` loop reads the trigger's box before each frame and writes `top` and `left` only when they change. It follows any scrolling container, in any tree, and layout changes, without scroll listeners. The loop stops when the menu closes and when the host disconnects. On opening, the menu is hidden until the first frame has placed it, so it never paints in the wrong place.
- **Dismissal rules.**
  - Escape closes it and returns focus to the trigger, wherever focus is on the page. Focus can leave the open menu, for example to scroll a container by keyboard, and the popover's own close request does not say what closed it. So while the menu is open, one capturing `keydown` listener on `document` closes it on Escape, focuses the trigger without scrolling, and cancels the key, so the browser's close request does not also close the next layer. The listener is removed when the menu closes and when the host disconnects. It is the only document or window listener.
  - A pointer press outside the menu and its trigger closes it (light dismiss).
  - The trigger toggles it.
  - Starting a resize closes it.
  - Removing the host closes it without events. `onDisconnected()` clears the open state. If the browser closes it without a toggle event in any other way, the next frame clears the state.
  - Scrolling does not close it. Focus leaving it does not close it.
- **Focus.** Opening moves focus to the menu's first control. When the menu closes while focus is inside it, focus returns to the trigger, without scrolling. When it closes because the user pressed on something outside, focus stays wherever that press put it, so a clicked text field keeps its focus. The check runs in `beforetoggle`, before the browser hides the menu and drops its focus.
- **Semantics.** The menu is `role="dialog"`, named by its title (the column label). The trigger has `aria-haspopup="dialog"` and `aria-expanded`. Upstream's menu has no role and its header has no popup state.

### Resize

- The handle captures the pointer on `pointerdown`. Move, release, cancel and lost capture reach listeners on the header row, which are added on connection and removed on disconnection. Nothing is added to `window` or `document`, and no document styles are written.
- `pointerdown` calls `preventDefault()`, so no text selection starts and focus does not move, as upstream.
- While a drag runs, the shell carries `data-resizing`, which sets `cursor: col-resize` and `user-select: none` inside the table only.
- `pointerup`, `pointercancel` and `lostpointercapture` end the drag and keep its width. Disconnection ends it in `onDisconnected()`. The same element, put back, resizes normally.
- Widths are CSS pixels on `<col>` elements, and the table's width is their sum, as upstream locks them. They are pointer geometry and column data, not design values.

### Data and identity

The prototype takes its data once, through `setData()`, before its first render. `render()` builds the table once and later renders change nothing. A second `setData()` after that throws. There is no reconciliation, because neither question this prototype answers needs one.

The full port must reconcile rows by `id` and columns by `key`, both unique. A surviving row or column keeps its nodes, so a focused trigger keeps focus and a handle keeps its pointer capture. Moving a node detaches it for a moment, which drops both, so the port must never move the header cell that holds focus or the one whose handle has the pointer.

### Where the prototype lives

`apps/catalog/prototypes/records-table/` in the existing catalog app, built by its Vite config as one more page. The prototype compiles from the package source, so the catalog build now uses the package's decorator plugin (`lowerDecorators()`) and CSS target (`libraryCssTarget`), both from `packages/ui/build/library-config.ts`. Nothing in `packages/ui/` imports the prototype, so it is not exported. Its stylesheet passes the same token checks as a component's (`tests/tooling/tokens.spec.ts`).

## Rationale

The native popover gives top-layer rendering, light dismiss, Escape and the invoker relationship in all three engines. The only document listener is the Escape listener above, and only while the menu is open. A positioned overlay inside the shadow root would stay subject to every ancestor's clipping and containing block, which is the failure upstream shows. A portal to `document.body` would leave the shadow root's styles and the host's theme behind.

A frame loop rather than scroll listeners, because scroll events do not cross shadow boundaries: a listener on `window` misses a scrolling container inside another component's shadow root. The cost is one box read per frame while a menu is open.

Pointer capture rather than window listeners, because capture ends with the element: removal, cancel and release all release it, so no cleanup path can be missed.

## Limitations

- **Unverified by hand.** Every browser behavior in this record, upstream's and the prototype's, was seen only under the Playwright test driver, in Chromium, Firefox and WebKit. None has been confirmed in a browser driven by hand yet. Those are: the upstream observations in the triage table; the prototype's TABLE-01 and TABLE-02 results; that theme tokens set on `<html>` reach the menu in the top layer; that Firefox and WebKit fire `lostpointercapture` only before the next pointer event, while Chromium fires it at once; and the WebKit scrollbar behavior below.
- **WebKit and scrollbars (unverified).** Under the test driver, in WebKit a press within an ancestor scroller's overlay scrollbar zone goes to the scrollbar. With the region scrolled to its end, the last column's edge sits in that zone and cannot be grabbed. The prototype puts its draggable edge mid-table. The port must keep every edge clear of it, for example by insetting the last column's handle.
- **Hidden trigger.** When the trigger scrolls out of sight, the menu stays open, clamped inside the viewport. The port decides whether to close it then.
- **Other popovers.** Opening an auto popover closes any other open auto popover on the page that is not its ancestor, and the reverse.
- **Outside presses on nothing focusable.** Focus then goes where the browser puts it. That case is not tested.
- **Viewport.** Placement uses the layout viewport. Pinch zoom and the visual viewport are not handled.
- **Direction.** Right-to-left layout is not handled: the menu aligns to the trigger's left edge and a drag to the right widens.
- **Keyboard resizing.** The handle is a `separator` that is not focusable, as upstream. M3 requires a keyboard alternative to dragging.
- **Cursor outside the table.** During a drag, the cursor outside the table comes from the browser's pointer capture handling. It was not measured.
- **Not covered.** Replacing the data after the first render, reordering columns, calls made from a listener while the element updates, `moveBefore()` and other state-preserving moves, a host listener that removes or changes the element during a gesture, a minimum width that changes during a drag, and a pointer that leaves the viewport during a drag beyond what pointer capture gives.
- **Scope.** One column menu with one action (Pin, local state, no event) and one draggable edge. No header icons or sort arrows, and upstream's GlideMenu highlight is a plain hover colour. No screenshots were compared. Submenus, the selection toolbar and nested shadow hosts remain for the "Shadow boundaries" investigation (plan section 7).

## Regression check

- `tests/components/records-table/prototype.spec.ts`, in Chromium, Firefox and WebKit:
  - TABLE-01: open by keyboard near the bottom and side of the scrolling host inside the transformed stage, scroll the host and the table with the menu open, press Escape, reopen and click the outside text field, then reopen, move focus to the scrolling host, scroll it and press Escape. The menu stays inside the viewport, beside its trigger, uncovered, and focused. Escape returns focus to the trigger, also from the host. The text field keeps focus. The same steps pass at 375 × 720 with a 20px root font, where the menu is no wider than the viewport less its margins.
  - The trigger toggles the menu. The menu follows the theme around the host. Removing the table while the menu is open leaves no menu, listener or frame loop.
  - Pressing the resize handle closes an open menu.
  - TABLE-02: resize to a wider width and to the minimum, cancel mid-drag, lose pointer capture mid-drag, and remove the table mid-drag. No document cursor or selection style, no window or document listener and no frame loop remains. Put back, the same element shows its own cursor and selection styles as before and resizes again.
- `tests/components/records-table/placement.spec.ts`: the placement rule.
- `tests/components/records-table/reference.spec.ts`: the upstream observations above.
- `tests/tooling/tokens.spec.ts`: the prototype stylesheet follows the token rules.
