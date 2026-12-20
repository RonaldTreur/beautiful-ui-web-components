# 0005 · SearchList port, host contract and triage

- **Status:** accepted
- **Date:** 2026-12-20
- **Issue:** #5
- **Kind:** decision, with fixes and documented differences

## Context

Plan P02 and P04. Upstream's [SearchList](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/SearchList.tsx) takes `items` and `labels` and reports nothing back. It renders [GlideMenu](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/GlideMenu.tsx) for its row highlight. The host contract is the provisional one in issue #5, reviewed at the pilot review. This record triages every reference behavior as match, fix or drop, and records the choices the issue leaves open.

Each behavior was read from source and then exercised on the reference route in Chromium, Firefox and WebKit. `scenarios.spec.ts` and `motion.spec.ts` in `tests/components/search-list/` run the same actions on the reference and the port. Where they differ, `expected.ts` keeps the observed reference result beside the approved expectation, and the test checks each side against its own value.

## Decision

### Host contract

- `setItems(items: string[])` supplies the strings. The element keeps a copy. Before the first call the list is empty.
- `setLabels(labels: Partial<SearchListLabels>)` overrides any of `placeholder`, `ariaLabel`, `emptyTitle`, `emptyHint`, `clearLabel`, `resultsLabel` and `blankResultLabel`. Each call starts from the defaults, so a label left out reverts. The defaults are upstream's strings. `clearLabel` defaults to upstream's hard-coded "Clear search". `resultsLabel` and `blankResultLabel` are new and default to "Results" and "Blank item".
- Both methods throw a `TypeError` for input of the wrong shape, including an unknown label name or an array with holes, and leave the state as it was. Both work before or after connection, once the element is defined.
- `query-changed` carries `{ query }`, the text the field holds. It fires when the user edits or clears the field, as the issue's contract says.
- `result-selected` carries `{ item, index, query }`. `item` is the string exactly as supplied, `index` its position in the items supplied when the user chose it, and `query` the text the choice put in the field. It fires when the user chooses a result, by pointer or keyboard, and it is the only event a choice fires. A host that tracks the query reads it from both events.
- A choice is one event because a listener may act on the first of two. A live-search host sets new items from each query, which would make an `index` sent afterwards point into an array the host no longer holds. A picker that closes removes the element, and an event dispatched after that no longer reaches the host's ancestors. With one event, the choice, its index and its query arrive together, read before any listener runs. Neither event fires when the host replaces the items or labels.
- Both events bubble, are composed and cannot be canceled. Each fires once per action. The details are new objects of strings and numbers, so a listener cannot change the element's state through them.
- `addEventListener()` and `removeEventListener()` have overloads that give both events their detail types, besides the native ones. `SearchListEventMap` lists them.
- **Line breaks:** a text field cannot hold a line break, so the field, the query and matching read each line break in an item, with the spaces, tabs and further line breaks around it, as one space, which is how the result row shows it. Typing the text the field shows after a choice finds that row. Other runs of spaces stay as given, as upstream keeps them, because the field can hold them. Each run of white space is read once, and each item's matching text is computed once per `setItems()` call, so a long run of spaces costs time in proportion to its length.
- **Blank items:** a result whose item shows nothing is named by `blankResultLabel`, so no result is unnamed. That is an item of only white space and characters that render as nothing (Unicode's default-ignorable code points, such as a zero-width space, a soft hyphen or a word joiner). An item with any other character, joiners included, is named by its own text.

### Identity, replacement and focus

- **Identity of a result:** its text, and how many results with the same text come before it. Items are strings and can repeat. A row whose identity is in the new results keeps its node. Each row reports the index of the item it shows now.
- **Replacement:** the query stays and filters the new items, by the same rule as typing. The field keeps its value, focus, caret and selection, because the field is never written to.
- **Focus:** a focused result that survives keeps focus. When a replacement removes it, focus moves to the field before the result is removed. Focus never leaves the element, so a host sees no `focusout`. Clearing the field also moves focus to it.
- **Pointer:** a click by pointer chooses a result only if the press that ended in it began on that result. A replacement while a finger or button is held can move another result under it, or bring one in under a press that began on none. Releasing then chooses nothing, where the reference chooses whatever ended under the pointer. The keyboard, whose clicks have a `detail` of 0, always chooses the focused result, and a click with no press before it, as assistive technology may send, chooses the result it activates.
- **How presses are kept:** listeners on the host element itself record where each pointer's press began in the element, by pointer ID: a result or nothing. Being on the host, they see a press anywhere in the element, and no shadow root around the element can hide one. The release of a pointer inside the element hands its press to the click that follows; WebKit gives a touch's click another pointer ID than the touch, so the two are paired by order, not ID. Another pointer's press or release never touches it. A release outside the element causes no click on a result, so it needs no handling.
- **Re-entry:** `setItems()` or `setLabels()` called while the results update, such as from a focus event the update causes, applies once that update has finished. The latest items win.

### Update model

The template is cloned once. `render()` applies the labels and the results. Later changes go through `updateLabels()` and `updateResults()`. Result rows are reconciled, never cleared: removed rows are removed, new rows are created from a static template with their text set as text, and only rows out of order move. Rows are grouped by text in one pass, so many repeated strings cost linear time. The rows kept in place are a longest increasing run of their old positions, which always includes the focused row, so the focused row is never moved and keeps focus. Listeners are added in `onConnected()` and removed in `onDisconnected()`.

The GlideMenu highlight lives in the component, as the issue asks. It is one `aria-hidden` element moved by `mouseover` and `focusin`, and hidden by `mouseleave` and by `focusout` to outside the list, as upstream's handlers do. Detaching the element hides it and forgets its position, because neither the pointer nor focus can be on a row of a detached element.

### Triage

| Behavior | Upstream at d89776f | Reference, observed | Port | Mark | Check |
|---|---|---|---|---|---|
| Empty field shows the first five items | `items.slice(0, 5)`, line 48 | As read | Same | match | SEARCH-01 |
| Filtering ignores case, substring, all matches | `toLowerCase().includes`, line 47 | As read | Same | match | SEARCH-02 |
| Empty message only from three unmatched characters | `query.length > 2`, line 49 | One or two unmatched characters show an empty list | Same | match | SEARCH-02 |
| Choosing a result fills the field | `setQuery(item)`, line 103 | The chosen row stays and keeps focus | Same | match | SEARCH-03, keyboard |
| Edits keep focus | Controlled input | As read | Same | match | SEARCH-03 |
| Host replacement keeps the query | State survives a prop change | Results follow the new items, focus stays | Same | match | SEARCH-03, SEARCH-05 |
| A surviving focused result keeps focus | Keyed by text, line 100 | Kept, including the second of two equal strings | Same | match | SEARCH-04, repeated |
| A removed focused result | Unmounted | Focus falls to the page | Focus moves to the field | fix | SEARCH-04 |
| Clearing | `setQuery("")` unmounts the focused button, line 71 | Focus falls to the page | Focus moves to the field | fix | SEARCH-01 |
| Repeated strings | `key={item}` gives duplicate keys | Both copies render, and the case tried reconciled correctly | Identity by text and occurrence, index in events | fix | repeated items |
| An item with a line break | The input strips it, the query keeps it, line 103 | The field shows `Planfreezer space` while filtering by a query with a line break, so typing what the field shows finds another item | A line break and the white space around it read as one space in the field, the query and matching. `result-selected` keeps the item as given | fix | Line-break test, padded and not |
| A blank item | Renders a button with no text | An unnamed button in the tab order, for spaces and for a zero-width space alike | Named by `blankResultLabel` | fix | Blank-item test, with invisible characters |
| Events when choosing | No callbacks | Nothing to observe | Only `result-selected`, which carries the new query, so a parent that removes the element or replaces the items from a listener still gets the whole choice | fix | Teardown and live-search tests |
| A replacement moves another result under a held press | `onClick` on each button, line 103 | In Chromium with touch, pressing Compare seasonal flavors, replacing the items with `keepsCompare` and releasing fills the field with Plan freezer space, the row that moved under the finger | Nothing is chosen. A click by pointer counts only on the result its press began on, also when the press began on no result, inside a closed shadow root, or while another pointer clicks elsewhere | fix | Touch tests in Chromium, and press-and-click test in all three engines |
| Clear button name | Hard-coded "Clear search", line 69 | As read | `clearLabel`, same default | fix | Labels test |
| Results have no accessible name | Bare buttons in a `div` | As read | A list named by `resultsLabel` | fix | Accessible names test |
| No callbacks | No props for them | Nothing to observe | `result-selected`, `query-changed` | fix | Event logs in each case |
| Default items | `items = ITEMS`, line 38 | The seven demo items | Empty until `setItems()` | drop | Empty dataset |
| `variant` prop | Accepted and unused, line 43 | No effect | Not ported | drop | — |
| Highlight follows pointer and keyboard focus | GlideMenu handlers, lines 37–43 | As read | Same events and rules | match | Highlight scenario |
| Highlight keeps a stale position when the results change under a still pointer | Position is state set only by those handlers | It stays over the second row of the new results | Same | match (quirk) | `motion.spec.ts` |
| Highlight keeps a stale position when a replacement moves the keyboard-focused result | Same: no handler runs on a replacement | The focused result moves from 66px to the top and keeps focus. The highlight stays 66px down, over the third row | Same | match (quirk) | `motion.spec.ts` |
| Highlight starts over after the empty message | GlideMenu unmounts, so its position resets | The next highlight grows from `top: 0px` | Same: position cleared when the message shows | match | `motion.spec.ts` |
| Fade-in of results, clear button, empty message | `fade-in` 200, 150 and 250ms ease-out, lines 74, 85, 105. Rows keyed by text, so a surviving row does not fade again | Exactly those durations and easing. Only new rows fade | Same | match | `motion.spec.ts` |
| Highlight motion | `top`/`height` 220ms `cubic-bezier(0.23, 1, 0.32, 1)`, opacity 150ms `ease` | Those values, from `0px` on first focus | Same | match | `motion.spec.ts` |
| Empty message hint colour | `text-ink-3`, line 93 | axe: 2.71:1 on the light card and 3.08:1 on the dark one, below AA's 4.5:1 for 12px text | `--theme-bui-text-muted` (upstream's `ink-2`), which passes | fix | axe in both themes, screenshots |
| Reduced motion | Upstream's page rule | — | `base.css` caps every animation and transition at 0.01ms | match | Reduced-motion test |
| Hover colours only with a hovering pointer | Tailwind v4 wraps `hover:` in `@media (hover: hover)` | Confirmed in the reference's built CSS | Same | match | — |
| Keyboard | Native buttons in DOM order | Field, clear, results; Enter and Space choose | Same | match | Keyboard scenario |
| Page text styles a component does not set | Inherited from the page | `font-style` and others inherit | Same: `base.css` sets family, size, line height and tracking on the host, and the rest inherit | match | THEME-01 checks the set ones |

The two focus fixes and the hint colour are improvements under plan section 5, step 6, not data fixes. The issue requires the catalog to pass an automated accessibility check, which upstream's hint colour fails. The line-break fix is a data fix: upstream reports a query the field cannot hold. The owner reviews all of them with the fix list at P07.

`motion.spec.ts` reads each animation and transition by when it started, and names its target by role and accessible name, so the same reading works on both sides. It checks both against the values observed on the reference, which are the same in all three engines.

### Visual comparison

`visual.spec.ts` screenshots the fixture frame on the reference and the catalog in the same Chromium run, in light and dark, at 375px and 1280px and in a 240px column on a 1280px page, in five states: initial, filtered, empty message, hovered result and focused result. The two images are compared pixel by pixel. Nothing is stored between runs, so no case compares across platforms. The 1280px reference and port images in `tests/components/search-list/screenshots/` are the reviewed record and are not compared.

During a screenshot both pages paint the page behind the frame one flat colour. The reference page has upstream's striped site background, which shows through the frame's rounded corners and belongs to the site, not the component.

Accepted difference. It is a rectangle of the frame, a number of pixels and a channel limit. Every other pixel must match exactly:

| Cases | Rectangle | Allowed | Reason |
|---|---|---|---|
| Every state, both themes, in the constrained host | The pixels at x 120, y 44 and 45: the card's top-left corner | 2 pixels, 1 channel unit | The geometry is identical. This is rounding in the rasteriser |

All other 20 cases match exactly.

The hint's colour is the one intended difference. In the empty-message cases each side's hint is first checked for its own computed colour: the subtle ink on the reference, the muted ink on the port. Then, for the port's screenshot only, the located hint alone is drawn in the subtle ink, and the override is removed straight after. Everything else about the hint, and every other element, must match pixel for pixel, so another element that started using the muted ink would fail the comparison. The reviewed port images in `screenshots/` are taken without that override, in the real colours.

A scrolling element anywhere on a page, such as a code block wider than its column, changes how Chromium anti-aliases the frame's rounded corners and the search icon, by up to 11 channel units. Neither fixture page may have one. When a comparison fails, the attached geometry lists each page's scrolling elements.

### Fixtures and tests

- The reference route takes `?dataset=seven|empty|repeated` and `?frame=default|constrained` besides `?theme`, and exposes `window.searchListFixture.setItems(items)` as the host. It renders with `flushSync`, so a replacement is complete when the call returns, as with the custom element.
- `apps/catalog/` is a Vite app with one page per component. It imports the built package through its exports, like a bundled consumer, and the dataset from `tests/components/search-list/dataset.ts`, as the reference does.
- `tests/drivers/search-list.ts` opens either side with the same options and keeps their few differences, such as how the host replaces items, in one place. Assertions use roles and accessible names.
- axe-core 4.14.1 (MPL-2.0) is a development dependency for the accessibility check. It never reaches the package.

## Rationale

The issue requires the catalog to pass an automated accessibility check, so the hint takes the next darker ink of upstream's own palette rather than a new colour, and the check runs without exceptions. The field is the one element every user of the component has visited, and it never goes away, so it is a predictable place for focus when its target disappears. Moving focus to a neighbouring result would land a keyboard user on an item they did not choose. Putting the new query in `result-selected`, and firing nothing else for a choice, keeps a host that tracks the query correct while no listener can split a choice in two. The reported index lets a host tell repeated strings apart, which upstream's text-only keys cannot. Reading a line break as a space keeps what the user sees, what the field holds and what the host is told the same. Comparing within one run follows decision 0002 and avoids storing images per platform.

## Regression check

- `tests/components/search-list/scenarios.spec.ts`: SEARCH-01 to SEARCH-05, the empty and repeated datasets, keyboard order and activation, the highlight under pointer and keyboard, and refusal of unknown options, on both sides in Chromium, Firefox and WebKit.
- `tests/components/search-list/motion.spec.ts`: fade-in timing and which rows fade, the highlight's glide and its reset after the empty message, and the stale highlight under a still pointer and after a replacement moves the keyboard-focused result, on both sides in all three engines. Each reading waits until earlier animations have started, so it is stable on a slow machine.
- `tests/components/search-list/port.spec.ts`: accessible names including blank and invisible items, axe in both themes with no exceptions, the one event a parent gets when it removes the element on selection, a click that ends on another result than its press, by touch in Chromium and by dispatched events in all three engines, the same touch inside a host's open and closed shadow roots, a result arriving under a touch on the empty fixture, a mouse click elsewhere while a touch is held, a press released outside, the catalog's replacement demo followed as written, a live-search host that sets items from every query and looks the choice up by index, matching an item with a long run of spaces in time, labels, input validation including arrays with holes, the copied items, line breaks padded and not, re-entry from a focus event, data before connection and one event per action after reconnecting twice, repeated items, fade-in timing, THEME-01 in both themes, reduced motion and the highlight after reattaching, in all three engines.
- `tests/consumer/types/search-list.ts`, compiled by `tests/tooling/declarations.spec.ts` against the built declarations: typed event details without casts.
- `tests/components/search-list/visual.spec.ts`: the 30 paired screenshots in Chromium.
- `pnpm verify search-list` runs all of these with the type check, lint, build and the rest of the suite.
