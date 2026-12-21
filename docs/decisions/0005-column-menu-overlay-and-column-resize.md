# 0005 · Column menu overlay and column resize

- **Status:** accepted
- **Date:** 2026-12-21
- **Issue:** #8
- **Kind:** decision, with fixes and documented differences

## Context

Plan section 2 step 3 and P06 ask for a prototype of RecordsTable's two riskiest interactions inside a shadow root: one column menu under overflow and one column resize, in a scrolling host. TABLE-01 and TABLE-02 are its acceptance cases. The result sets the overlay approach that ToolChips, SidebarNav and later menus reuse, and the pointer cleanup that FineTuneCard, TaskRowsPlan and Flowchart reuse. It is not the RecordsTable port.

The reference route `/reference/records-table/` renders upstream's RecordsTable ([source at d89776f](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/RecordsTable.tsx)) with sixteen of its demo rows. The prototype page `/apps/catalog/prototypes/records-table/` renders `<bui-records-table-prototype>` with the same rows. Both pages share one stage (`tests/components/records-table/stage.css`): the table sits in a scrolling host, inside a transformed ancestor, in the bottom-right corner of a 1280 × 720 viewport, beside a text field and a button that removes the table.

The column menu is the one a header click opens, on the Links column, the last one, at the side of the scrolling region. The draggable edge is on Connection strength, in the middle of the table (see the WebKit limitation below).

### Observed upstream behavior

Observed on 2026-12-21 in Chromium, Firefox and WebKit with the versions in decision 0002. `tests/components/records-table/reference.spec.ts` keeps each observation. "Fix" here means the behavior TABLE-01 or TABLE-02 requires, which upstream does not have.

| Behavior | Upstream | Mark | Port |
|---|---|---|---|
| Opening by keyboard | Enter on the Links header button opens the menu | match | Same |
| Focus on open | Stays on the header. The menu's controls come after the whole table in tab order: Tab from the header reaches "New property" | fix | Focus moves to the menu's first control |
| Placement | `position: fixed` at the header's viewport coordinates, 6px below it, at least 16px from the right edge. Inside the transformed stage, `fixed` resolves against the stage, so the menu is offset by the stage's position: it opened at (1568, 1023), outside the viewport | fix | Top layer, placed in viewport coordinates (rules below) |
| Escape | Ignored | fix | Closes the menu and returns focus to the trigger |
| Scrolling the table's region | Closes the menu | fix | The menu stays open and follows its trigger |
| Scrolling an outer container | The menu stays where it opened while the header moves away | fix | The menu follows its trigger |
| Click on a focusable control outside | Closes the menu. The control takes focus | match | Same |
| Click on the trigger while open | pointerdown closes it, the click opens it again: it stays open | drop | The trigger toggles the menu, as a native popover invoker does |
| Resize width | Start width plus the pointer's horizontal travel, at least 120px (Company 180px). The width a drag reached stays | match | Same |
| Document styles during a drag | Writes `cursor: col-resize` and `user-select: none` on `<body>` | drop | Scoped to the table: the shell carries both while a drag runs. The document is never touched |
| Listeners during a drag | `pointermove`, `pointerup` and `pointercancel` on `window` | drop | Pointer capture on the handle. Nothing is added to `window` or `document` |
| pointercancel | Ends the drag and keeps the width | match | Same. Lost pointer capture ends it the same way |
| Removing the table mid-drag | `<body>` keeps the resize cursor and blocks selection, and the window listeners stay, until a release reaches `window` | fix | Removal ends the drag: no style, listener or animation frame remains |
| Pressing a resize handle while a menu is open | Closes the menu | match | Same |

## Decision

### Overlay

- **Approach.** The menu is a native `popover="auto"` element inside the component's shadow root. Its trigger is a `<button>` whose `popoverTargetElement` is the menu, so the browser treats it as the invoker. TABLE-01 passed with the popover in all three engines, so a positioned overlay was not tried.
- **Why the top layer.** A popover in the top layer is not clipped by any ancestor's `overflow`, and no ancestor's `transform`, `filter` or `contain` becomes its containing block. Those are the two failures upstream shows. Inheritance still follows the DOM, so theme tokens set on any ancestor of the host reach the menu. The prototype test switches `data-theme` on `<html>` and the menu follows.
- **Placement rule** (`apps/catalog/prototypes/records-table/placement.ts`, a pure function of viewport geometry that later overlays can reuse):
  - below the trigger with a 6px gap when it fits, otherwise above when it fits, otherwise on the side with more room;
  - its left edge on the trigger's left edge, moved left to keep 16px from the right edge, and never closer than 16px to the left edge;
  - clamped inside the viewport, starting at the top or left margin when it is larger than the viewport allows;
  - the viewport is `document.documentElement.clientWidth` and `clientHeight`, which exclude page scrollbars;
  - sizes are layout sizes (`offsetWidth`, `offsetHeight`), so the entrance scale does not move it;
  - before measuring, the menu's `max-width` and `max-height` are set to the viewport less both margins. Its 20rem width therefore shrinks on a narrow viewport or with a large root font, and taller content scrolls inside the menu. At 375px with a 20px root font the menu is 343px wide.
- **Following the trigger.** While the menu is open, a `requestAnimationFrame` loop reads the trigger's box before each frame and writes `top` and `left` only when they change. It follows any scrolling container, in any tree, and layout changes, without scroll listeners. The loop stops when the menu closes and when the host disconnects. On opening, the menu is hidden until the first frame has placed it, so it never paints in the wrong place.
- **Dismissal rules.**
  - Escape closes it (the popover's close request).
  - A pointer press outside the menu and its trigger closes it (light dismiss).
  - The trigger toggles it.
  - Starting a resize closes it. Replacing the data closes it only when its column is gone or no longer has a menu.
  - Removing the host closes it without events. `onDisconnected()` clears the open state.
  - A state-preserving move (`moveBefore()`) keeps it open, with its state and placement loop, through `connectedMoveCallback()`. If a browser moves the host without that callback while the popover stays open, `onDisconnected()` closes the popover too, so the menu and its state never disagree. If the browser closes the popover without a toggle event, the next frame clears the state.
  - Scrolling does not close it. Focus leaving it does not close it.
- **Focus.** Opening moves focus to the menu's first control. When the menu closes while focus is inside it, focus returns to the trigger, without scrolling. When it closes because the user pressed on something outside, focus stays wherever that press put it, so a clicked text field keeps its focus. The check runs in `beforetoggle`, before the browser hides the menu and drops its focus.
- **Semantics.** The menu is `role="dialog"`, named by its title (the column label). The trigger has `aria-haspopup="dialog"` and `aria-expanded`. Upstream's menu has no role and its header has no popup state.

### Resize

- The handle captures the pointer on `pointerdown`. Move, release, cancel and lost capture reach listeners on the header row, which are added once on connection and removed on disconnection. Nothing is added to `window` or `document`.
- `pointerdown` calls `preventDefault()`, so no text selection starts and focus does not move, as upstream.
- When a press closes the menu, focus returns to the trigger, and a host's focus listener can remove the table or replace its data. The drag starts only if the table is still connected and the pressed handle is still the current handle of a resizable column.
- While a drag runs, the shell carries `data-resizing`, which sets `cursor: col-resize` and `user-select: none` inside the table only.
- Release, `pointercancel` and `lostpointercapture` end the drag and keep its width. Removal ends it in `onDisconnected()`.
- A captured move inside the viewport with the primary button up also ends the drag, without changing the width. Firefox delivers no `pointerup` for a release outside the viewport. It sends only such a move when the pointer returns. A buttonless move outside the viewport changes nothing: Firefox sends one, at made-up coordinates such as (0, −85), when the pointer leaves with the button still held. A drag brought back with the button held therefore continues.
- Widths are CSS pixels on `<col>` elements, and the table's width is their sum, as upstream locks them. They are pointer geometry and column data, not design values (see the token inventory's note on column widths).

### Identity rules

A column is identified by its `key`, a row by its `id`. Both are unique. `setData()` reconciles by them (`apps/catalog/prototypes/records-table/table-dom.ts`):

- A surviving column keeps its `<col>`, header cell, trigger and handle. A surviving row keeps its `<tr>` and its cells. Only text that differs is written.
- Reordering moves the fewest nodes, and never the header cell that holds focus or the one whose handle has the pointer. Moving a node detaches it for a moment, which drops its focus and its pointer capture. A lost capture is reported to the document, not to the table, so the drag would never end. The other cells move around the kept ones instead. If the new order would need one of those two cells to move, the drag ends first and focus stays.
- `setData()` has one owner. Closing the menu moves focus to the trigger, and Chromium fires `blur` and `focusout` when a focused node is removed (Firefox and WebKit fire nothing, as the spec says). Either can run a host listener that calls `setData()` during an update. Such a nested call only stores its data, and the running update starts over with it, so the latest data always wins. A superseded update stops before it commits widths and pins, so a column that the newer data restores keeps its width and its pin.
- A trigger is created or removed only when a column gains or loses its menu, and a handle only when it gains or loses its edge.
- A surviving column keeps the width it has, raised to its new `minWidth` if needed. `width` is the starting width of a new column. If an update changes the width of the column being dragged, the drag measures from that width and the pointer's latest position, so the next move follows the pointer.
- The open menu and a drag continue while their column survives with its menu or edge. Otherwise the menu closes and the drag ends. Pins of removed columns are dropped.

### Where the prototype lives

`apps/catalog/` is a new workspace package, `beautiful-ui-catalog`, never published. `pnpm build` builds its pages with the package's own library settings (`build.ts`), so a prototype compiles exactly as a shipped component would. The test server serves it at its repository path, `/apps/catalog/`. The prototype imports the base class and foundation styles from `packages/ui/src/`, and nothing in `packages/ui/` imports it, so it is not exported. Its stylesheet passes the same token checks as a component's (`tests/tooling/tokens.spec.ts`).

## Rationale

The native popover gives top-layer rendering, light dismiss, Escape and the invoker relationship in all three engines with no window or document listeners. A positioned overlay inside the shadow root would stay subject to every ancestor's clipping and containing block, which is the failure upstream shows. A portal to `document.body` would leave the shadow root's styles and the host's theme behind.

A frame loop rather than scroll listeners, because scroll events do not cross shadow boundaries: a listener on `window` misses a scrolling container inside another component's shadow root. The cost is one box read per frame while a menu is open.

Pointer capture rather than window listeners, because capture ends with the element: removal, cancel and release all release it, so no cleanup path can be missed.

## Limitations

- **Hidden trigger.** When the trigger scrolls out of sight, the menu stays open, clamped inside the viewport. The port decides whether to close it then.
- **Other popovers.** Opening an auto popover closes any other open auto popover on the page that is not its ancestor, the host's own included, and the reverse.
- **Outside presses on nothing focusable.** Focus then goes where the browser puts it. That case is not tested.
- **Viewport.** Placement uses the layout viewport. Pinch zoom and the visual viewport are not handled.
- **Direction.** Right-to-left layout is not handled: the menu aligns to the trigger's left edge and a drag to the right widens.
- **Keyboard resizing.** The handle is a `separator` that is not focusable, as upstream. M3 requires a keyboard alternative to dragging.
- **WebKit and scrollbars.** In WebKit a press within an ancestor scroller's overlay scrollbar zone goes to the scrollbar, though moves there reach the element under it. With the region scrolled to its end, the last column's edge sits in that zone and cannot be grabbed. The prototype puts its draggable edge mid-table. The port must keep every edge clear of it, for example by insetting the last column's handle.
- **Cursor outside the table.** During a drag, the cursor outside the table comes from the browser's pointer capture handling. It was not measured.
- **Scope.** One column menu with one action (Pin, local state, no event) and one draggable edge. No header icons or sort arrows, and the GlideMenu highlight is a plain hover colour. No screenshots were compared. Submenus, the selection toolbar and nested shadow hosts remain for the "Shadow boundaries" investigation (plan section 7).

## Regression check

- `tests/components/records-table/prototype.spec.ts`, in Chromium, Firefox and WebKit:
  - TABLE-01: open by keyboard near the bottom and side of the scrolling host inside the transformed stage, scroll the host and the table with the menu open, press Escape, reopen and click the outside text field. The menu stays inside the viewport, beside its trigger, uncovered, and focused. Escape returns focus to the trigger. The text field keeps focus. The same steps pass at 375 × 720 with a 20px root font.
  - Replacing the data keeps a focused trigger, an open menu and a drag in progress, follows the new row order and changes the changed text. The menu closes when its column loses the menu.
  - A new column order keeps the focused trigger, and keeps a drag in progress, before or after its first move. The drag follows the pointer outside the table and ends on release. An order that cannot keep both the focused cell and the dragged cell in place ends the drag and keeps focus.
  - A focus or focusout listener that calls `setData()` while an update closes the menu or removes the focused trigger: the table shows the data supplied last, with working controls. When it restores columns that the older update dropped, they keep their width and pin. Only Chromium fires `focusout` on removal, so the other engines skip that case.
  - A release outside the viewport ends the drag. In Firefox only the buttonless move on return reports it. The width the last move with the button held reached stays, the cell's styles recover, and no listener remains. Leaving the viewport with the button held and coming back continues the drag.
  - A minimum raised and lowered mid-drag: the column takes the raised minimum, then follows the pointer from there. An update that leaves the dragged width alone keeps measuring from the press.
  - A resize press that closes the menu, where the trigger's focus listener removes the table, raises no page error and leaves nothing behind.
  - A state-preserving move with the menu open leaves the trigger's `aria-expanded` and the menu's placement consistent with whether the menu is open. WebKit has no `moveBefore()` and skips this case.
  - The trigger toggles the menu. The menu follows the theme around the host. Removing the table while the menu is open leaves no menu, listener or frame loop.
  - TABLE-02: resize to a wider width and to the minimum, cancel mid-drag, and remove the table mid-drag. No document cursor or selection style, no window or document listener and no frame loop remains. Put back, the same instance shows its own cursor and selection styles as before and resizes again.
- `tests/components/records-table/placement.spec.ts`: the placement rule.
- `tests/components/records-table/reference.spec.ts`: the upstream observations above.
- `tests/tooling/tokens.spec.ts`: the prototype stylesheet follows the token rules.
