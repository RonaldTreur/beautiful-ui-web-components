# 0015 · SidebarNav port, host contract, icons and triage

- **Status:** accepted
- **Date:** 2026-12-23
- **Issue:** #31
- **Kind:** decision, with fixes and documented differences

## Context

Upstream's [SidebarNav](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/SidebarNav.tsx) is a workspace sidebar: a switcher with a menu, "New chat", navigation items, a list of recent chats with a search field, and a footer action. It collapses to a rail of icons. Its workspace, navigation items and menu rows are written into its source. It takes `recents`, `activeNav`, `activeTitle`, `footerLabel`, `footerIcon`, `fill`, `onNewChat`, `onPick`, `onNavigate` and `onFooterClick`. The host contract is the one proposed in issue #31. It stays provisional until the owner has reviewed it.

Upstream imports twelve icons from a paid package. That package is never installed and none of its files may be in this repository or in the published package.

Each behavior was read from source and then exercised on the production build of the reference route in Chromium, Firefox and WebKit. The route logs upstream's four callbacks in the port's event shape, so `scenarios.spec.ts` checks the events of both sides, counts included. Where the sides differ, `expected.ts` keeps the observed reference result beside the approved expectation, and the test checks each side against its own value. `reference.spec.ts` keeps the reference-only observations below true.

## Decision

### Icons

The reference route builds from a clean install without the paid package. `apps/reference/patches/sidebar-nav-icons.patch` replaces upstream's twelve imports with one import of `apps/reference/src/sidebar-nav-icons.tsx`, which exports [Iconoir](https://iconoir.com) icons (MIT, `iconoir-react` 7.11.1) under upstream's names. `apps/reference/scripts/apply-patches.ts` applies the patch to a copy of the upstream file under `apps/reference/patched/`, which is generated and ignored. The frozen checkout is only read. The build, the dev server and the type check run the script first, and it fails when a line of a patch does not match.

| Upstream's import | Where upstream draws it | Iconoir substitute |
|---|---|---|
| `IconPopsicle2` | Workspace switcher | `IceCream` |
| `IconChevronDownSmall` | Workspace switcher | `NavArrowDown` |
| `IconSidebarLeftArrow` | Collapse and expand controls | `SidebarCollapse`; the expand control turns it half a turn, as upstream turns its own |
| `IconEditBig` | "New chat" | `Edit` |
| `IconHome` | "Home" item | `Home` |
| `IconUserAdd` | "Invite users" item, "Invite team members" row | `UserPlus` |
| `IconMagnifyingGlass` | Search control and field | `Search` |
| `IconCrossSmall` | Close control of the search | `Xmark` |
| `IconCheckmark1Small` | Current workspace in the menu | `Check` |
| `IconPlusMedium` | "New workspace" row | `Plus` |
| `IconSettingsGear1` | "Workspace settings" row | `Settings` |
| `IconArrowBoxLeft` | "Sign out" row | `LogOut` |

Visual differences from upstream as its author sees it, which this repository cannot measure because it never holds the paid files: Iconoir draws each glyph on a 24px grid with a 1.5px stroke and round caps and joins, where upstream's set is drawn with a 2px stroke and 2px corner radii; and each glyph is another drawing of the same idea. The substitutes take the size, color and class upstream gives each icon, so every box, gap and alignment is upstream's. The screenshots compare the port against the reference with the substitutes, so the icons are the same on both sides.

The port keeps the glyphs of its own controls as inline SVG in its template: collapse and expand, the search glyph, the close control, the chevron, the check mark and "New chat". An icon that belongs to the host's content is slotted: `icon-<key>` for a navigation item or a menu row, `workspace-icon` and `footer-icon`. The element sizes a slotted icon as upstream sizes its own: 18px in the switcher and in a row, 16px in the menu, 14px in the footer. A navigation item's slot has a fallback: the first character of the item's label, in capitals and hidden from assistive technology. The rail shows nothing of a row but its icon, so without the fallback an item the host has given no icon, or not yet, could be pressed there and not seen. The other slots have none: a menu row and the footer action always show their text, and the switcher does not show in the rail. `tests/tooling/paid-icons.spec.ts` fails when a file of the paid package appears in the repository, in an install folder, in a manifest or lockfile, or in the packed package.

### Host contract

- Attributes, all reflected by properties of the same meaning: `active-nav` (`activeNav`) holds the key of the selected navigation item, `active-recent` (`activeRecent`) the id of the selected recent, `collapsed` and `fill` are boolean. A key or an id that no entry has selects nothing.
- `setWorkspace({ name, monogram })` shows the switcher. Without it there is no switcher and no menu.
- `setWorkspaceMenu(items)` takes `{ key, label, separatorBefore? }` each. The menu shows the workspace, with its monogram and a check mark, and then the items.
- `setNavItems(items)` takes `{ key, label, count? }` each, shown below "New chat".
- `setRecents(recents)` takes `{ id, label, prompt? }` each.
- `setLabels(labels)` overrides `navigation`, `workspaceMenu`, `collapse`, `expand`, `newChat`, `chats`, `searchOpen`, `searchPlaceholder`, `searchField`, `searchClose`, `noChats`, `blankRecent` and `footer`. Each call starts from the defaults, which are upstream's texts, so a label left out reverts. `footer` has no default: without it there is no footer action, since upstream's "Upgrade" suits one host only.
- Every method throws a `TypeError` for input of the wrong shape and keeps the state it had. The workspace, menu items, navigation items and labels are options the host writes itself, so a blank name or label is refused, as is an empty or repeated `key`. Recents are data: an empty or repeated `id` is refused, since the id is the identity, and a recent whose label shows nothing is shown and named with `blankRecent`, "Untitled chat". Each method copies what it is given.
- Events, all bubbling, composed and not cancelable, each fired once per press and after the element shows the change:
  - `nav-selected` carries `{ key }`.
  - `recent-selected` carries `{ id, label, prompt }`, as the host supplied them. `prompt` is `undefined` when the recent has none.
  - `workspace-menu-selected` carries `{ key }`. The menu closes first. The workspace's own row only closes the menu.
  - `new-chat-requested` and `footer-action`, detail `null`.
  - `collapsed-changed` carries `{ collapsed }`, when the person collapses or expands.
  - Each detail is a new object. `SidebarNavEventMap` types `addEventListener()` and `removeEventListener()`, as ApprovalCard's does.
- A press selects in the element and then reports: a navigation item sets `active-nav` and leaves `active-recent`, a recent sets `active-recent` and removes `active-nav`, and "New chat" removes both. Upstream selects the same way by itself while its host leaves `activeNav` and `activeTitle` out. A host that sets an attribute, calls a method or collapses the element gets no event.
- The search filters the recents by label, trimmed and without regard to case, by hiding the rows that do not match. A query of white space shows every recent.
- The element is 224px wide and 600px tall, or 52px wide collapsed. With `fill` it takes its container's height.

### The workspace menu

Upstream renders the menu through a portal on `<body>`, positioned once from the switcher's box, and closes it on a `pointerdown` anywhere on the document. The port uses the overlay of decision 0008: a native `popover="auto"` in the shadow root, with the switcher as its invoker. It is placed by `placeOverlay()` 6px below the switcher at its left edge, 256px wide, as upstream's is, and above the switcher when there is no room below. It stays 8px inside the viewport and scrolls inside when the viewport is shorter than it is. It follows the switcher frame by frame while it is open. It has `role="dialog"` and the name "Workspace menu"; focus moves to its first row as it opens. Escape closes it from wherever focus is and returns focus to the switcher. A press outside closes it and leaves focus where the press put it. The switcher closes it too. Collapsing closes it.

### Identity, focus and update model

- **Identity rules.** The element has three lists. Recents are matched by `id`. Navigation items and menu items are matched by `key`. An update keeps the node of every entry whose identity stays, moves it to its new place, writes only the texts that changed, adds a node for a new identity and removes the node of one that is gone. A node that holds focus is never moved: the others are placed around it. "New chat" and the workspace's row in the menu are static.
- **Search.** A row that does not match the query gets `hidden`. Clearing the query shows the same node, with its selection.
- **Reachability.** While collapsed, the switcher, the collapse control, the heading and search, the recents and the footer are `inert`; expanded, the expand control is. While the search is closed its field and close control are `inert`, and while it is open the control that opens it is.
- **Focus.** When a control that has focus goes, focus moves first: to the expand control on collapsing and to the collapse control on expanding, to the field when the search opens and to the control that opens it when it closes, to the field when a search hides the focused recent, to the workspace's row when the focused menu row is removed, and to "New chat" when an update removes the focused item, recent or footer action. Focus elsewhere on the page stays where it is.
- **No timers.** The element sets no timer and no observer. One animation frame is pending while the menu is open, to follow the switcher. Detaching closes the menu and removes every listener; reconnecting keeps the search, its query and the selection, and gives one event per press.
- **Reduced motion.** The shared foundation ends every transition and animation at once, so each state shows without waiting.

### Triage of reference behaviors

| Behavior | Upstream (read) | Observed | Port | Triage | Regression check |
|---|---|---|---|---|---|
| Icons from a paid package | lines 5–16 | Does not build without it | Iconoir, patched in the reference and inline or slotted in the port | fix | `paid-icons.spec.ts`; the reference build |
| Workspace, navigation items and menu rows fixed in source | `WORKSPACE`, `NAV_ITEMS`, the menu's rows | "Creamery Ops", "Home", "Invite users 3/10", four menu rows | Supplied by `setWorkspace()`, `setNavItems()` and `setWorkspaceMenu()`; the catalog supplies upstream's | fix | SIDE-01, SIDE-05; port test for defaults |
| Menu rows only close the menu | the menu's `onClose` | No callback | `workspace-menu-selected` with `{ key }` | fix | SIDE-05; `reference.spec.ts` |
| Active recent matched by label | `item.label === selectedTitle`, line 407 | Two recents named "Weekly report" are both drawn as selected | Matched by `id` in `active-recent` | fix | SIDE-08 |
| `onPick(id, label, prompt)` | line 418 | Once per press | `recent-selected` with `{ id, label, prompt }` | match | SIDE-02, SIDE-08 |
| A recent or "New chat" also calls `onNavigate("chats")` | line 220 | Logged before `onPick` and `onNewChat`; "chats" is no item | Not reported: `nav-selected` carries keys of the host's items only | drop | `reference.spec.ts` |
| A press selects: an item beside the recent, a recent in place of the item, "New chat" neither | `internalNav`, `demoActiveTitle`, lines 216–222 | As read, while the host leaves the props out | Same, in `active-nav` and `active-recent` | match | SIDE-02 |
| Once the host passes `activeNav` or `activeTitle`, presses no longer select | lines 217, 230 | The selection follows the prop only | A press always selects, and the host may set either attribute at any time | drop | SIDE-07, SIDE-08 |
| Footer action falls back to `onNewChat` | line 439 | Without `onFooterClick` the footer logs a new chat | `footer-action` always | drop | SIDE-06; `reference.spec.ts` |
| `footerLabel` defaults to "Upgrade" | props | As read | No default; no footer action without a label | drop | Port test for defaults |
| Menu is a `<body>` portal, placed once | `createPortal`, lines 145, 234–243, 279–284 | Stays where it opened when the page scrolls; ignores Escape; focus stays on the switcher | Native popover in the top layer that follows the switcher, takes focus and closes on Escape | fix | Port overlay tests; `reference.spec.ts` |
| Menu closes on a press outside and on the switcher | lines 234–243, 284 | As read | Same, by light dismiss | match | SIDE-05 |
| Collapsing closes the menu and the search and clears the query | lines 250–255 | As read | Same | match | SIDE-04 |
| Hidden controls get `aria-hidden` and `tabIndex` −1 | lines 277–315 | Only the switcher and the collapse and expand controls do. Collapsed, Tab still reaches the search, its field, every recent and the footer action, and a recent of the rail takes a press. The closed search's field and close control take focus too | Everything that does not show is `inert` | fix | Port reachability test; `reference.spec.ts` |
| Focus when a control goes | none | Stays on the hidden collapse or expand control, and on the closed search's field | Moves to the control that takes its place | fix | Port focus test; `reference.spec.ts` |
| Search opens over 180ms and takes focus | lines 360–392 | As read | Same | match | SIDE-03; `motion.spec.ts` |
| Escape and the close control close the search and clear it | lines 383–397 | As read | Same; focus returns to the control that opens it | match | SIDE-03 |
| Filter by label, trimmed, case-insensitive | line 231 | As read; a query of white space shows all | Same, by hiding nodes | match | SIDE-03 |
| Filtered rows are unmounted | `visibleRecents.map` | A row is a new node after each search | Rows stay; `hidden` | fix | Port stable-nodes test |
| "No chats found" | line 431 | Shown when nothing matches | Same, from `noChats` | match | SIDE-03 |
| Blank recent label | none | A button without a name | Shown and named "Untitled chat" | fix | Port names test; `reference.spec.ts` |
| Selected row told by color alone | row classes | No state in the accessibility tree | Also `aria-current="true"` | fix | Port names test; `reference.spec.ts` |
| Gliding highlight in both row groups and in the menu | `GlideMenu` | 220ms between rows | Same, with `internal/glide-highlight.ts` | match | `motion.spec.ts`; screenshots |
| Width eases 280ms between 224px and 52px; rows 180ms | lines 69, 260 | As read | Same | match | SIDE-04; `motion.spec.ts` |
| A selected recent shows as a grey box in the rail | row classes | As read | Same | match | Screenshot "collapsed with a selected recent" |
| `fill` | line 260 | Takes the container's height | `fill` attribute | match | SIDE-10 |
| "Chats" heading, item count and "No chats found" in `text-ink-3` | classes | Fails the contrast check at these sizes | `--theme-bui-text-muted`, upstream's `ink-2`, as decisions 0007, 0010, 0011 and 0014 do | fix | axe in both themes; the ink check in `visual.spec.ts` |
| Landmark | `aria-label="Workspace navigation"` on `<aside>` | As read | Same, from `navigation`; the recents are a named list | match | Port names test |

Not ported, as the issue lists: nested navigation, groups of recents, reordering, other widths or a resize handle, loading more recents on scroll, icons by name and right-to-left layout.

### A press on a slotted icon

A host's icon is a child of the element, not of the row it is slotted into. The element finds the row a press or the pointer landed in from the event's path, so a press on an icon is a press on its row, and the highlight follows the pointer onto an icon. In the rail the icon is all of a row that shows. `internal/glide-highlight.ts` reads the path for every component that uses it.

### Tokens

Eight global tokens are new, each with its inventory row: the sizes 20px, 52px, 164px, 208px, 256px and 600px, the font weight 600 and the 180ms duration. Every other value was in the token files, and SidebarNav is now among the consumers of each.

### Visual comparison

`visual.spec.ts` screenshots the fixture frame on the reference and the catalog in the same Chromium run, in light and dark, at 375px and 1280px, in eighteen states: at rest, a selected item and recent, an item under the pointer, a recent under the pointer beside the selected one, a recent with keyboard focus, the open search, a search with a query, a search that finds nothing, collapsed, collapsed with a selected item and the pointer on another, collapsed with a selected recent, the workspace menu with the pointer on a middle row and on its last row, the footer icon, repeated labels, thirty recents scrolled to the end, `fill`, and the constrained frame.

Both pages show the frame alone, 32px from the top, on a flat grey, as in decision 0014. The inks of the triage are different on purpose. Each side is first checked for its own computed value. Then, for the screenshot only, the "Chats" heading, the count and "No chats found" are drawn on the port in the reference's ink.

In the two menu states the pointer rests on a row. The port moves focus to the menu's first row, which then shows the highlight; upstream leaves focus on the switcher and shows none. That difference follows from the focus fix, and a pointer on a row puts the highlight in the same place on both sides.

With that, the 60 cases without the menu and without `fill` match pixel for pixel. Three differences are accepted. Two are inside the menu's box, which the port shows in the top layer and upstream in the page. The third does not show on every run:

- **The menu in the dark theme, up to 2 per channel.** Chromium rounds a translucent tint over the dark surface, and the edge of a glyph on it, a shade apart in the top layer, as decision 0014 records for ToolChips' preview. The computed colors are the same on both sides.
- **The menu in the light theme, up to 250 pixels by up to 3 per channel.** The strokes of the rows' icons and the four corner pixels of the highlight are anti-aliased a shade apart: 94 pixels with the pointer on "Workspace settings" and 161 with it on "Sign out", each by 1 to 3 per channel. The boxes and the computed colors of the icons and of the highlight are the same on both sides, and the texts match exactly.
- **The search glyph with `fill`, up to 5 pixels by up to 2 per channel.** In the four `fill` cases the recents scroll. On some runs and not on others, Chromium draws one column of the search glyph's left edge a shade apart in the port once the page has drawn a second time, which it does for the screenshot when the test puts upstream's ink on "Chats". The port's picture is one of two, and one of them is the reference's exactly. The boxes and the computed colors are the same on both sides and from run to run. Taking the transform off the heading from the start does not change it, so no rule of the port's is known to cause it, and the allowance is one column of 5 pixels.

Every other pixel must match exactly. `tests/components/sidebar-nav/screenshots/` holds the reviewed pairs at 1280px.

### Fixtures and tests

- The reference route `sidebar-nav/` renders upstream's patched component with the shared dataset. Its adapter leaves `activeNav` and `activeTitle` out until the host's side sets them, and logs `onNavigate`, `onPick`, `onNewChat` and `onFooterClick` as `nav-selected {"key"}`, `recent-selected {"id","label","prompt"}`, `new-chat-requested null` and `footer-action null`. `window.sidebarNavFixture` takes the host's side: `setRecents()`, `setFooter()`, `setActiveNav()` and `setActiveRecent()`, which maps an id to the label upstream matches by.
- The catalog page supplies upstream's workspace, items and menu from the same dataset, with Iconoir icons in the slots. A page with several sidebars names each landmark apart with the `navigation` label.
- Upstream shows a selection by color alone, so the shared driver reads the selected rows from the ink of their labels on both sides.
- `apps/catalog/sidebar-nav.html` is the demo, the fixture and the documentation example. It also holds an instance in a scrolling box inside a transformed one, for the menu.

## Rationale

Upstream is a demo of one workspace. A host has its own workspace, items and menu, and learns what was pressed only through events, so the fixed data becomes input and every row reports. Matching a recent by its label marks two chats when their labels are the same, and a menu row that reports nothing cannot be acted on: both misreport or lose what the host needs. Controls that do not show but still take focus and presses, a menu that ignores Escape and never takes focus, and focus left on a hidden control are the focus and reachability failures the porting rules name. The contrast changes follow the earlier records. Everything else, the rail's grey box included, is copied as it is.

A slot per key was chosen over icons by name: the element then holds no icon set beyond the glyphs of its own controls, and a host uses whatever set it has.

## Regression check

- `tests/components/sidebar-nav/scenarios.spec.ts`: SIDE-01 to SIDE-10 on both sides, with each side's value where they differ, and refusal of an unknown dataset.
- `tests/components/sidebar-nav/port.spec.ts`: axe in both themes at rest, with the menu open, with a search that finds nothing and collapsed; every control's name; what is unreachable collapsed and with the search closed, and the Tab order; focus when a control goes; each event once per press with its detail, after the change, as a snapshot; no event for a host's change; refusals; copies; text never as markup; defaults; stable nodes; focus, typed text and the open menu through every update; every way the menu closes; the menu in a scrolling box inside a transformed one and at 375px; slots; an icon taken away and put back under focus, with the fallback between; a press on a slotted icon; `fill`; the methods before connection; THEME-01; cleanup on detaching; reduced motion.
- `tests/components/sidebar-nav/motion.spec.ts`: what collapsing, expanding, the search, the menu and the highlight start, the same on both sides; and, with both sides held at the same moment, the sizes and places of the sidebar and its rows 140ms into collapsing and expanding, and of the search field and the menu 90ms into opening.
- `tests/components/sidebar-nav/reference.spec.ts`: the reference-only observations above.
- `tests/components/sidebar-nav/visual.spec.ts`: the 72 paired screenshots in Chromium.
- `tests/tooling/paid-icons.spec.ts`: no file, install, manifest entry or packed file of the paid icon package.
- `tests/consumer/types/sidebar-nav.ts`, compiled by `tests/tooling/declarations.spec.ts`.
