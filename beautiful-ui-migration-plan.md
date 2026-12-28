# Beautiful UI · Vanilla Web Components migration plan

**Status** · Implementation roadmap for 27 public components, to be published as open source. A first host application sets the order of work and nothing else  
**First milestone** · Two complete ports, one focused table prototype and one timed API exercise in 5.5–8.5 engineering days  
**Full planning range** · 49–96 engineering days for the full 27-entry inventory including the pilot. Replace it with per-component estimates at P07

Build a standalone library of browser-native custom elements with semantic CSS. Preserve the interactions and design of Beautiful UI while letting applications supply their own content and state. Use the existing BaseComponentElement conventions. The library is generic and will be published as open source. A first host application needs nine of the components, and that sets only the order of work after the pilot. Establish the compatibility suite before committing to the full conversion.

[Scope](#1-scope) · [Pilot](#2-pilot) · [Architecture](#3-architecture) · [Styling](#4-styling) · [Testing](#5-testing) · [Backlog](#6-backlog) · [Delivery](#7-delivery) · [Release](#8-release)

## 1. Scope

Static review of [Beautiful UI at d89776f](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/README.md), its full file inventory, [catalog](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/lib/registry.tsx), all 40 atom and primitive source files, [styles](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/app/globals.css) and [registry builder](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/scripts/build-registry.mjs). No install, browser run or measured performance comparison. The [package](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/package.json) has no test command or test runner. The tree has no automated suite, snapshots or CI workflows. The [chat harness](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/app/harness/page.tsx) composes demos. Use it for integration scenarios. Statements in this plan about upstream behavior come from reading source. Confirm each with a browser trace before relying on it.

The 27 catalog entries are the full inventory. All 27 are in scope. Each release supports the entries on the supported-components list, which grows as components pass their checks. Treat GlideMenu and the eight atoms that catalog components import as implementation resources. Chip, StatusPill, TextRow and ProgressRing have no catalog caller. Keep them in the upstream inventory so the 40 source files reconcile, and plan no work for them. Exclude the Next.js site, subscription flow, audio, registry distribution and real agent services. Keep the [MIT notice](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/LICENSE).

Upstream is a demo gallery. Twelve entries have callbacks, ten accept data and report nothing back, and five accept no props at all. Section 6 records the class of each. For the last two classes the port has to design the host API, and that design counts as work.

Never install upstream's `package.json`. The reference app has its own dependencies (section 2). The README flags a paid icon dependency with an install check. Only SidebarNav imports it. Substitute its twelve icons with SVGs from a free set, Iconoir by default, and document each difference. SelectionActions imports `iconoir-react`. Decide its icon source when estimating that port. LoadingState's Surfer variant defaults to a video hosted outside the repository and its license. Use a small authorized local clip in fixtures and decide whether the host supplies the production video.

Freeze the reference at d89776f until the first release (section 8).

### What a successful release delivers

- An installable package with individual component imports, an optional register-all entry, TypeScript declarations, design tokens, fonts, licenses and working plain HTML examples.
- A local catalog showing each supported component's real states, options, events, theming, keyboard behavior and known differences from upstream. Include a small end-to-end chat example driven by synthetic data.
- A repeatable baseline for behavior and appearance, browser tests for lifecycle and accessibility, and a documented process for reviewing upstream changes.
- No React, React DOM, Next.js or Tailwind dependency for consumers. Keep framework-specific development tools isolated. Require a recorded rationale for any library shipped to the browser.
- One supported-components list. The aggregate entry, catalog coverage, package checks and release sign-off all read from it.

### Decisions made

Decided by the owner on 19 December 2026. The rows from "Fix policy, accessibility" down were decided at the pilot review on 21 December 2026 ([decision 0009](docs/decisions/0009-pilot-review.md)).

| Decision | Choice | Consequence |
|---|---|---|
| First host | A private application of the owner's. It sets the order of work and nothing else | Decide APIs, forms, load order and browser support for any host, not for this one. Keep details of that application out of this repository. |
| First order | Nine entries first: StreamingText, ThinkingState, LoadingState, ChatComposer, PromptBar, ApprovalCard, ApprovalExpired, ToolChips and SidebarNav | Port these after the pilot and before anything else. The other 18 follow in the order of their groups. |
| Look | Beautiful UI's look and motion, with no host-specific styling | Paired screenshots and motion comparison stay in force. A host restyles through tokens. |
| Pilot | Unchanged: SearchList, ApprovalCard, the RecordsTable prototype and the CredentialSetup sketch | The pilot covers the hard cases of the full inventory. Only ApprovalCard is among the first nine. |
| Fix policy | Fix behavior that loses or misreports host data and record each fix. Copy visual and timing quirks as they are | The owner reviews the list of fixes at P07. |
| Name and prefix | Repository and package `beautiful-ui-web-components`. Tags start with `bui-` | The package name was free on npm on 19 December 2026. Check tag collisions before freezing public APIs. |
| Base ownership | Fix the generating-web-components skill's copy and vendor it | The issue queue works in this repository only. Build and test the fixed class here first, then copy it to the skill. |
| Browsers | Chromium, Firefox and WebKit must all pass | Record tested versions and any fallback requirements. |
| Token names | Global, theme and component tiers in the library-qualified form, such as `--theme-bui-surface-card` | A host page that uses the same three tiers with plain names cannot restyle the components by accident. It can still override them on purpose. |
| Units | rem and em, with the upstream pixel value recorded beside each | Compare paired screenshots at the default root size and check once at an enlarged root font size. |
| Fonts | The package ships Inter and JetBrains Mono with a document-level stylesheet that the host loads | Both are openly licensed. Components fall back to system fonts when the stylesheet is absent. |
| Icons | A free set for SidebarNav, Iconoir by default | Record each substitution and its visual difference. |
| Audience | A generic library, published as open source | The repository stays private until the owner opens it. Everything bundled needs a license that allows redistribution. |
| Delivery | GitHub issues worked through the Rex issue queue | Each issue is an independently mergeable slice that passes CI. Reviews and decisions stay with the owner. |
| Fix policy, accessibility | Also fix focus that is lost, controls without an accessible name and failures of the automated accessibility check, contrast included. Record each fix | These fixes need no new decision for each component. A colour that changes to pass the contrast check is a recorded difference in the paired screenshots. |
| Blank labels | A list of data shows a blank entry under a fallback name. Options that the host writes itself are rejected with a `TypeError` | One bad row does not break a page. A mistake in the host's own configuration is reported where it is made. |
| Form integration | Native controls stay inside the component. Components are not form-associated | A host reads values from events and methods. Form support is added for a component when a host needs it. |
| Distribution | Browser-ready ES modules only | Plain HTML and bundled use are both proven ([decision 0006](docs/decisions/0006-packed-package-consumer.md)). No second format to build or test. |
| Early writes | Attributes work before definition. A component's own properties and methods wait for `customElements.whenDefined()` | The load-order page (BASE-02) passes with this sequence. The README documents it. |
| Media | The host supplies LoadingState's video. The package ships none | Without a video the component shows its fallback. Fixtures use a small clip that may be redistributed. |
| License | MIT, the same as upstream | Ported code keeps upstream's notice. The fonts ship under their own open license. |
| Upstream after release | Follow upstream after the first release | The reference stays frozen at d89776f until then. How often to review upstream is decided at the release. |
| Order of the next eight | StreamingText, ThinkingState, LoadingState, ApprovalExpired, ToolChips, SidebarNav, ChatComposer, PromptBar | The simplest come first. The other 18 follow in the order of their groups. |
| PromptBar shader | An exact port of the sweep with `glimm@0.3.0`, bundled in a chunk of its own that the first `playSweep()` loads | Chosen over a CSS treatment after the investigation ([decision 0019](docs/decisions/0019-prompt-bar-shader.md)). The canvas and its WebGL context last as long as a sweep ([decision 0036](docs/decisions/0036-prompt-bar-sweep.md)). |

### Decisions still open

| Decision | Working default | Evidence needed to finalize |
|---|---|---|
| Reviewing upstream | Not scheduled | Decide at the first release how often upstream's changes are reviewed and ported. |

## 2. Pilot

1. **Foundation and reference, 1–2 days.** Pin the source as a checkout that is never installed. Give `apps/reference/` its own Vite, React and Tailwind v4 setup with a lockfile. Import the upstream stylesheet and each pilot primitive directly, because the upstream catalog imports all 27 entries. Serve the reference as a production build. Make a plain HTML equivalent with the same data, dimensions, fonts and themes. Fix the base issues below and test them. Use a consumer smoke page that loads built JS without React, Tailwind or Vite-specific imports.
2. **SearchList and ApprovalCard, 3–4 days.** Mark each reference behavior match, fix or drop before approving its baseline. State each list's identity rule before porting it. Share browser scenarios across the two pages. Capture callback arguments in the React fixture and event details in the custom element fixture. Compare normalized logs, user-visible results and settled screenshots. Keep exact DOM and class names out of assertions.
3. **RecordsTable feasibility check, 1–2 days.** Isolate one column menu and one resize gesture inside a scrolling host. Start the menu from a native popover. Check clipping, outside clicks, cancel and disconnect mid-drag. This is a partial prototype.
4. **CredentialSetup API exercise, half a day.** Write the inputs, events, host-owned state and submission boundary for one component that has no upstream props. Do not implement it. Record the actual time and the outcome, even if a decision stays open.
5. **Gate.** Proceed when both completed components pass shared scenarios, documented visual differences are reviewed, keyboard focus survives updates, a host can replace data mid-interaction, reconnecting causes no duplicate events, the load-order consumer page passes, and the table case passes in all three engines. Re-estimate per component using actual time. The author chooses the supported list for the next milestone. Decide separately whether exact graphics fidelity warrants the cost.

### Execution checklist

- [ ] **P01 · Freeze the input.** Record the nine components that are ported first. Record the upstream commit, the reference app's own lockfile, selected base revision, browser versions, fonts and token naming. Preserve untouched upstream sources separately from any reference-app patches. Accept this step when a clean environment renders the SearchList fixture twice with the same fonts and results.
- [ ] **P02 · Capture reference behavior.** Give the three pilot fixtures stable URLs, datasets and state names. Run their scenarios on a production build of the React reference first. Mark each behavior match, fix or drop before approving its baseline. Keep the observed result beside the approved expectation when they differ. Save reference images and event traces, including change-event counts. Identify missing semantics, demo-only behavior and nondeterminism.
- [ ] **P03 · Establish the package.** Compile one registered element, types, CSS and template. Load it in plain HTML from a packed build. Add focused base class regression tests in a real browser before making the fixes in section 3, and propose those fixes at the generator skill's copy. Show that shared focus styles and a keyframe animation work from a packed individual import. Add the load-order consumer page (BASE-02) and document when callers can assign properties or call methods.
- [ ] **P04 · Port SearchList.** State the identity rule for results. Items are strings and can repeat. Implement the highlight behavior shared with GlideMenu, text filtering, result selection and clearing. Reuse existing result nodes when the list changes. Confirm the input retains focus, caret and text selection while the list changes, and that a focused result keeps focus when it survives an update. Test an empty dataset and two differently themed instances.
- [ ] **P05 · Port ApprovalCard.** Supply radio and checkbox questions from a fixture. Compare the sequence and contents of answer changes and final submission. Record what the reference submits for a typed answer and for a final radio answer sent by its timer, then implement the approved payload. Replace the questions from a host while auto-advance is pending. Exercise back navigation, repeated clicks, reduced motion and disconnect during an animated transition.
- [ ] **P06 · Prototype RecordsTable.** Demonstrate one column menu under overflow and one draggable column. Start from a native popover and try a positioned overlay only if TABLE-01 fails. Run TABLE-01 in Chromium, Firefox and WebKit. Record the chosen approach, its focus behavior, the placement and dismissal rules later overlays can reuse, and remaining limitations.
- [ ] **P06a · Sketch the CredentialSetup API.** Time-box half a day. Write its inputs, events, host-owned state and submission boundary, and have them reviewed. Record the actual time.
- [ ] **P07 · Review.** Deliver the two browser examples, test report, screenshot differences, prototype recording, compressed import sizes, time split into API design, implementation and verification, an estimate for each remaining component, and the order for the remaining components. Keep the table in the backlog until all its behaviors pass.

**If the pilot fails**, isolate the cause. Stabilize the reference first if it produces different results on identical runs. Resolve lost focus or duplicated events before migrating more inputs. If clipping persists, continue with components that have no overlays while prototyping a shared solution. If shared styles fail from a packed individual import, widen the base constructor to accept several stylesheets. If exact graphics fidelity drives the estimate beyond budget, take the graphics entries off the supported list and record each deferred effect.

## 3. Architecture

### Suggested repository layout

```text
README.md                     quick start
AGENTS.md                     repository rules for AI assistants, once any exist
packages/ui/
  supported-components.json   the list every release check reads
  src/
    base/                     vendored BaseComponentElement, decorators and provenance
    styles/
      tokens/                 global.css and theme.css
      foundation/             shared rules and keyframes that component CSS imports
    internal/                 helpers with multiple proven callers
    components/
      approval-card/
        bui-approval-card.ts
        bui-approval-card.html
        bui-approval-card.css
        index.ts
    index.ts                  aggregate registration entry
apps/
  reference/                  pinned upstream checkout, own dependencies, fixture routes
  catalog/                    one page per component: demo, test fixture and example
tests/
  components/
    search-list/              dataset, expected outcomes, scenarios, accepted screenshots
  base/                       decorator, lifecycle and upgrade regressions
  integration/                cross-component flows
  consumer/                   plain HTML, load-order and bundled package checks
  drivers/                    shared reference and catalog adapters
docs/
  decisions/                  API choices, triage results and documented deviations
```

Keep reference dependencies out of the published package. Use the existing `@customElement`, `@bindTemplateElement`, `@bindAttribute`, `super(template, style)` and protected `render()` conventions. Author HTML via `?raw` and CSS via `?inline` where supported by the build. Export each element through its folder and declare its tag in `HTMLElementTagNameMap`.

Each dataset and its expected outcomes exist once. The reference route and the catalog page both import that file. Keep traces, failure images and videos as run artifacts linked from the test report. Track progress in the per-component issues. Add a README quick start, the workspace configuration for the chosen package manager (pnpm by default) and the CI workflow in M0. Write SEARCH-01 out as the worked example of where each piece goes.

### BaseComponentElement changes

Latest full local implementation identified by file history was Slingshot v3, packages/map-ui/src/web-component/base-component.ts at d356314 (15 July 2026). It mirrors the generator skill version at 302eee5 with registration protection and typing adjustments. About a dozen copies exist across local projects and none has tests. Propose the fixes below, with their browser tests, at the generator skill's copy so new components stop inheriting the defects. Vendor the accepted revision and record its provenance. If that decision is pending, carry the tested patch locally with a note on how to reconcile it.

- Keep open Shadow DOM, static HTML and CSS, template bindings, lifecycle hooks and bubbling composed events. Compile decorators and inline raw templates and styles at build time.
- Fix the truthiness check in bindAttribute. Test zero, empty strings, boolean presence and removal independently. Check required attributes before stringifying defaults. Keep initializer defaults per instance and test two instances with different defaults.
- Clear the connected flag on disconnect. Test changes before connection, while detached and after reattachment. Cancel timers, animation frames, observers and global listeners in each component. Test removal during activity.
- Use attributes for simple options, typed properties or methods for arrays and objects, and documented events for user intent. Keep native controls and table elements inside a component where they belong together. Avoid rebuilding inputs on every render. Use stable nodes for focus, text selection and pointer interactions.
- Handle outside pointers via the event path and check focus inside the relevant root. For overlays test positioned ancestors, overflow and keyboard return. Use plain helpers for small internal pieces where another shadow root would interrupt styling or semantics.
- Keep the `super(template, style)` constructor. Put shared foundation rules in one CSS source, let each component stylesheet import the parts it uses, and let the build resolve them into the single string. Widen the constructor to accept several stylesheets only if measured import size justifies it. That change keeps existing calls working.
- Handle a property assigned before definition. It becomes an own property that shadows the decorated accessor, so later writes never reach the attribute. Either reapply such properties on upgrade or document that properties and methods wait for definition.
- Add focus delegation, server-safe imports or a strict content security policy mode only when a host needs them.

Add regression cases for absent and invalid numbers, a literal zero with a nonzero default, a present boolean attribute with the text “false”, removed required attributes, and independent defaults in two instances. Verify registration through both the individual and aggregate entry points. Document how conflicting package versions are detected. A guard against duplicate definitions can otherwise hide an incompatible version. Add a case that assigns a property before definition and writes it again afterwards.

Keep template and stylesheet caching optional. Measure construction, updates and memory for a realistic repeated list before introducing caching or shared constructable stylesheets. Verify the optimization in all target engines.

### Update model

Build the static structure once in `render()`. Keep state in private fields and apply each later change through a named, targeted update method. Reuse existing list nodes. Never clear and re-append an interactive list. Never recreate a node that holds focus, a caret or pointer capture.

State the identity rule for every list before porting it. SearchList items are strings that can repeat. ApprovalCard addresses answers by question and option index. Write list reconciliation inside the first component that needs it. Promote it to `internal/` when a second port has a compatible identity rule and the same DOM operations.

Define what host-driven replacement does to an interaction in progress. Replacing ApprovalCard's questions resets indexed answers, cancels the pending auto-advance and puts focus in a documented place. Settle at the start of M2 who cancels running work and who ignores stale updates.

### Public API conventions

| React concept | Proposed public surface | Rule |
|---|---|---|
| Primitive props | Attributes and matching typed accessors | Document defaults, allowed values and removal behavior. Use presence semantics for booleans. |
| Structured props | Methods such as `setQuestions(questions)` | Accept data before or after connection, once the element is defined. Document whether replacement preserves selection and how invalidated selections reset. |
| Callback props | Typed custom events | Name domain events so they cannot be mistaken for native ones, for example `code-copied` and never `copy` or `change`. Emit once per logical action. Document payload, bubbling, composition and cancellation. Avoid additional user-action events on application-driven updates. |
| Children or render props | Named slots where composition is useful | Provide fallbacks and test slot replacement. Keep labels and controls in a compatible scope. |
| Hook state and effects | Private fields, stable nodes and lifecycle hooks | Separate state transitions from DOM updates. Release resources on disconnect and restart only what is needed on reconnect. |
| Demo scripts | Fixture controllers | Feed production components explicit data and progress. Keep fake network calls, sample answers and scripted failures in demos. |
| Labels and hard-coded strings | One labels override for all library-owned visible text and accessible names | Document the defaults. Cover strings that upstream hard-codes, such as “Clear search” and “Start over”. |
| No callbacks or no props | A reviewed host contract | Before porting, write the inputs, events and host-owned state in the component's issue. “Display only, emits no domain event” is a valid result. |
| Markup before definition | Attributes and host-supplied fallback content | Document what the user sees before the element is defined. Wait for `customElements.whenDefined()` before assigning properties or calling methods unless early writes are supported. |

**ApprovalCard example.** Start with `setQuestions(questions)`, an `answer-change` event carrying `{ questionIndex, answer }`, and a `submitted` event carrying `{ answers }`. The submission carries the latest selection for every question and any typed answer, exactly once. From source, upstream omits a final radio answer sent by its timer and never passes typed text to the host. Record both as deliberate differences once P05 confirms them. Decide how a typed answer appears in the payload before documenting the API. Preserve upstream array ordering and indexed answers in the reference adapter. Dispatch a snapshot so listeners cannot mutate internal state. Replacing questions resets existing answers. These names are provisional.

**Sensitive content.** Use trusted static templates and insert user-controlled text as text. Validate supported link and image schemes. Keep CredentialSetup values out of reflected attributes, composed public event logs, screenshots and stored fixtures. Use synthetic data and define a host-owned submission boundary before release.

### Shared building blocks

| Resource | First implementation | Promote when |
|---|---|---|
| Button, Switch, SegmentedControl | Native buttons, checkbox or radio groups with shared styles | Independent reuse needs a stable contract and equivalent keyboard and form behavior. |
| EntityChip, ValuePill | Semantic markup and shared CSS | Multiple consumers require independent behavior or composition. |
| Shimmer | Local SVG or CSS with reduced-motion treatment | Multiple ports share progress semantics and lifecycle. |
| StreamText | Reusable timing and cancellation logic | StreamingText and SelectionActions demonstrate the same contract. |
| ToolLogo | Local authorized asset map and fallback | The icon set needs an external extension point. |
| GlideMenu | Shared row highlight and interaction helper | SearchList and a second menu agree on focus, pointer and layout requirements. |
| List reconciliation | Inside SearchList, with its stated identity rule | A second port has a compatible identity rule and the same DOM operations. |

Chip, StatusPill, TextRow and ProgressRing are left out because no catalog component imports them. Reconsider one when a supported component needs it.

## 4. Styling

Map the existing light and dark surface, ink, border, radius and shadow values to inherited custom properties in three tiers. Global tokens hold raw values. Theme tokens hold looks that change with the mode. Component tokens hold structure. Resolve Tailwind theme references and shadow-plugin values into ordinary CSS. Inside each shadow tree, restate only the Tailwind preflight rules its template relies on, with typography defaults and required keyframes. Replace utilities with role names such as .question and .answer-list and state selectors such as [aria-expanded="true"]. Test three instances side by side (THEME-01).

1. **Inventory computed values.** Capture colors, font metrics, spacing, radii, outlines, shadows, breakpoints, animation curves and durations in both themes. Record the original declaration, resolved pixel value, chosen rem or em value, proposed token and consumers. Inspect plugin-generated shadows before removing the build plugins.
2. **Define token ownership.** Publish a small set of stable variables such as `--theme-bui-surface-card`, `--theme-bui-text-default`, `--theme-bui-shadow-raised` and `--component-bui-card-radius`. Put each default at the point of use, as in `var(--theme-bui-surface-card, light-dark(<light value>, <dark value>))`, so a component works with no theme loaded. A default set on the host element would override a value inherited from a themed container. Scope light and dark with `data-theme` on any container and a matching `color-scheme`. Allow a page or container to override tokens without editing component CSS.
3. **Assign fonts and media.** The package ships Inter and JetBrains Mono with a document-level stylesheet that the host loads, because font faces declared inside a shadow tree are unreliable. Include both font licenses. Components document the fallback that applies when the stylesheet is absent. Use a small authorized local clip for LoadingState fixtures and test a missing media source.
4. **Translate each template by purpose.** Prefer native landmarks, forms, lists, headings and tables. Group visual rules under component-specific selectors. Use ARIA state only where it accurately describes the control. Use local data attributes for purely visual phases.
5. **Preserve layout under stress.** Test long labels, multiline content, zoom, narrow containers, empty values, an enlarged root font size, host resets, inherited fonts and explicit light and dark themes. Check both document direction and text overflow where relevant.
6. **Preserve meaningful motion.** Match start and end states and intermediate timing. Reduced motion must reach the same usable state without waiting for an animation that never runs. Keep focus indicators visible throughout.
7. **Review and simplify.** Remove unused styles and temporary utility aliases. Document supported theme variables and any deliberate styling hooks. Expose shadow parts only when a consumer use case justifies a stable customization contract.

## 5. Testing

Use Playwright against both fixtures with role and accessible-name locators. Serve the React reference as a production build so development-only double invocation cannot change callback counts. Stabilize time, fonts, network assets and sample data. Compare light and dark snapshots at narrow and wide widths in one pinned browser. Run interaction and keyboard tests in Chromium, Firefox and WebKit. Run base class regressions in a real browser. Add accessibility and lifecycle checks for the new library even where the upstream demo lacks them. Maintain paired scenarios only for components on the supported list or under pilot investigation. Provide one verification command that takes a component name and runs everything in its checklist. Keep reviewed fixtures and expected outcomes after retiring the React app.

**Motion.** A test clock advances timers and animation frames. It does not advance CSS transitions. Let the transition start, pause the running animation and seek to a known point, such as 180 ms of ApprovalCard's 360 ms slide. Compare geometry with the reference at the same point. Run normal completion and reduced motion as separate cases so a sampled frame cannot hide a stuck interaction. Capture settled screenshots in a separate pass.

**Pairing.** Pair a scenario wherever the same user action and visible outcome exist on both sides. That covers components that only accept data as well as those with callbacks. A component with no upstream props starts with one reviewed recording of the reference plus checks of its new host API. Add a shared case where one is cheap. TaskRowsPlan can share an edit-and-reorder case when the port is seeded with the demo's rows.

### How to establish a trustworthy baseline

1. Give each case an ID, input data, viewport, theme, starting state, user actions, expected visible output and expected events. Keep expected outcomes independent of the component's implementation.
2. Read the reference source for the behavior and exercise it. Mark the case match, fix or drop before approving its baseline. Keep an exploratory capture beside the approved expectation when they differ, and record each fix in docs/decisions/. FilterTable is an example. Give it rows with a different status distribution and compare the chip counts with the rows.
3. Run the case against the pinned reference. Capture a stable passing result twice on clean runs. Where reference markup lacks accessible names, isolate its locator differences in a thin adapter and require accessible names on the port.
4. Run the same actions against the custom element. Normalize only structural differences such as React callback arguments versus event detail. Preserve event order, counts and values. Compare actual results with both the baseline and the intended product behavior.
5. Save expected, actual and difference images on failure, with the geometry and computed styles of the located elements. Fix unstable fonts, clocks, layout or external requests before adjusting tolerance. Review any visual allowance per case. Never update snapshots solely to make CI pass.
6. Record intentional improvements with a case ID, upstream behavior, proposed behavior, rationale and regression check. Examples include an accessible keyboard equivalent to drag, stronger focus visibility and graphics fallbacks.
7. After acceptance, keep the reviewed expected results, fixtures and pinned reference recipe. Use the vanilla suite for routine checks and rerun the paired comparison for upstream imports or disputed behavior.

### Pilot acceptance cases

| ID | Input or action | Pass condition |
|---|---|---|
| SEARCH-01 | Seven supplied items, then clear a query | The first five appear initially and after clearing. |
| SEARCH-02 | Mixed-case substring, then two and three unmatched characters | Matching ignores case. The empty message appears only after the third unmatched character. |
| SEARCH-03 | Choose a result, edit the field, then replace the items | Selection fills the field. Edits retain focus. Updated results follow the documented replacement rule. |
| SEARCH-04 | Focus a result, replace the items with a list that keeps it, then with one that drops it | Focus stays on the surviving result. After removal it lands where the component documents. |
| SEARCH-05 | Select text in the field, then replace the items from the host | The field keeps focus and its selection. |
| APPROVE-01 | Select a radio answer, then choose two checkboxes | Radio advances, checkboxes wait, and normalized change events match the reference. |
| APPROVE-02 | Go back, revise and submit | Answers reflect the revision. The host receives one final payload with the latest selection for every question. |
| APPROVE-03 | Type a free-text answer and submit | The reference result is recorded. The port's payload carries the typed text once, as a documented difference if the reference omits it. |
| APPROVE-04 | Choose a radio answer on the last question and let the 480 ms timer submit | The reference result is recorded. The port's payload includes that last answer. |
| APPROVE-05 | Replace the questions from the host while auto-advance is pending | Answers reset, the old timer does not advance the new questions and focus lands where documented. |
| TABLE-01 | Open one column menu by keyboard near the bottom and side of a scrolling container inside a transformed ancestor. Scroll with it open, press Escape, reopen it and click a focusable control outside | Placement stays usable while scrolling. Escape returns focus to the trigger. The outside control receives focus. The case passes in Chromium, Firefox and WebKit. |
| TABLE-02 | Resize, cancel and remove mid-drag | No stuck cursor, disabled selection or stale window handlers remain. |
| BASE-01 | Set data before connection, detach, change data and reconnect twice | Latest state renders and one interaction produces one event. Detached work stays stopped. |
| BASE-02 | Put the element in markup, set an attribute and a property before its module loads, import the individual entry, supply structured data, then load the aggregate entry | The supported pre-definition inputs take effect, a later property write is applied and the constructor is unchanged. The same holds in an optimized bundled consumer that imports the entry only for registration. |
| THEME-01 | Mount three instances in a styled host: one unthemed, one under a container that overrides surface and ink tokens, one with a token overridden on the instance | Each uses its intended tokens without changing surrounding controls. The container override reaches its instance. |

### Coverage and automation

| When | Checks | Evidence |
|---|---|---|
| During development | Focused state and attribute tests, affected fixture scenarios, keyboard checks | Local trace and before/after images |
| Pull request | Type checks, lint, build, affected parity cases, lifecycle tests, pinned Chromium snapshots and packed consumer smoke test | Test report, image differences and package size delta |
| Scheduled or release candidate | Full Chromium, Firefox and WebKit interaction suite, theme and motion matrix, integration flows and repeated mount/removal | Browser matrix, traces on failure and reviewed deviations |
| Before stable release | Manual keyboard, screen reader, touch, zoom, visual and performance review on representative devices | Recorded devices, outcomes, remaining limitations and release decision |

Start with 375 px and 1280 px viewports plus a constrained host on a wide page. Capture default and key interactive states in both themes. For canvas and video, compare deterministic frames where possible and separately assert fallback content, layout and resource cleanup. Use automated accessibility checks alongside manual review of names, announcements, focus order and drag alternatives.

**Integration scenario.** Submit a message through ChatComposer, show ThinkingState, stream an answer, request approval and update TaskRows from the submitted answers. Cancel halfway through a second run, remove the host and reconnect. Verify that updates from the canceled run do not appear in the new session. Run the cancel and restart part at the start of M2, before porting the other stateful components.

## 6. Backlog

Groups 1–3 progress from bounded views through stateful flows to complex interaction. Group 4 needs an early dependency or fidelity decision. These are proposed tests, not verified upstream guarantees. Move scripted demo timelines into fixtures where consumers need to provide live state. The surface column records what upstream exposes: callbacks, data only (inputs but no callbacks) or demo only (no props). Entries without callbacks need a reviewed host contract before porting. The supported-components list records which entries the first host needs, which are likely for a later host and which are showcase only. Port the needed ones first, whatever their group.

Ported first after the pilot, because the first host needs them: StreamingText, ThinkingState, LoadingState, ChatComposer, PromptBar, ApprovalCard, ApprovalExpired, ToolChips and SidebarNav. ApprovalCard was ported in the pilot. The other eight are ported simplest first: StreamingText, ThinkingState, LoadingState, ApprovalExpired, ToolChips, SidebarNav, ChatComposer, PromptBar. Port PromptBar's input, send and menu behavior first. Its shader effect follows the group 4 investigation. Every other entry follows in the order of its group.

| Group | Source | Upstream surface | First browser check |
|---|---|---|---|
| 1 | [SearchList](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/SearchList.tsx) | Data only | Start with five results, match mixed case, show the empty message only after three unmatched characters, clear back to five. |
| 1 | [FilterTable](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/FilterTable.tsx) | Data only | Switch status filters and restore all rows. Verify row order and accessible headers. Supply rows with a different status distribution and compare the chip counts with the rows. |
| 1 | [CodeBlock](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/CodeBlock.tsx) | Callbacks | Switch code and diff views. Check line numbers, wrapping, highlights and literal HTML-like text. |
| 1 | [ContextCards](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/ContextCards.tsx) | Data only | Verify chip reveal and final layout with long labels and reduced motion. |
| 2 | [LoadingState](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/LoadingState.tsx) | Data only | Exercise video failure and fallback. Stop the elapsed timer on removal. |
| 2 | [ThinkingState](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/ThinkingState.tsx) | Callbacks | Expand during progression, select a tool and verify one settled event. |
| 2 | [StreamingText](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/StreamingText.tsx) | Callbacks | Stream tokens with citations, finish once, trigger follow-up and cancel mid-stream. |
| 2 | [ChatComposer](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/ChatComposer.tsx) | Callbacks | Submit one draft, check the send payload, preserve focus and test suggestion changes. |
| 2 | [ApprovalCard](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/ApprovalCard.tsx) | Callbacks | Check radio advance, multi-select, back navigation and one submission with indexed answers. |
| 2 | [ApprovalExpired](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/ApprovalExpired.tsx) | Callbacks | Show each lapsed state and activate its recovery action once. |
| 2 | [RecommendationCard](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/RecommendationCard.tsx) | Data only | Change selection, resize, open and accept the intended item. |
| 2 | [DiffTable](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/DiffTable.tsx) | Data only | Toggle individual changes, accept and verify the resulting selection. |
| 2 | [TaskRows](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/TaskRows.tsx) | Callbacks | Drive failure and recovery with a fixed clock. Keep details interactive after the run. |
| 2 | [CredentialSetup](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/CredentialSetup.tsx) | Demo only | Use synthetic values to check invalid fields, edit and save. Keep mock validation in fixtures. |
| 3 | [FineTuneCard](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/FineTuneCard.tsx) | Callbacks | Compare typed values, arrow keys, Shift increments and pointer drag cancellation. |
| 3 | [ToolChips](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/ToolChips.tsx) | Callbacks | Expand rows, check overlay placement and dismissal across the shadow boundary. |
| 3 | [AgentScreen](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/AgentScreen.tsx) | Data only | Open, start the simulated recording, collapse and reopen. Verify state and focus restoration. |
| 3 | [SidebarNav](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/SidebarNav.tsx) | Callbacks | Substitute icons, check menus under scrolling and verify outside clicks and Escape. |
| 3 | [SelectionActions](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/SelectionActions.tsx) | Callbacks | Select text in a real browser, verify toolbar placement and preserve the selection during interaction. |
| 3 | [Flowchart](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/Flowchart.tsx) | Data only | Drag nodes, verify edges after resize and check condition menus. |
| 3 | [TaskRowsPlan](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/TaskRowsPlan.tsx) | Demo only | Reorder, cancel a drag, then run the edited plan. Replace React-specific synchronous layout handling. |
| 3 | [RecordsTable](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/RecordsTable.tsx) | Data only | Filter and resize columns. Cancel the drag and verify document cursor and selection styles recover. |
| 3 | [AutomationSentence](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/AutomationSentence.tsx) | Demo only | Edit inline fields and verify caret position, focus and menu dismissal. |
| 3 | [AgentAsk](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/AgentAsk.tsx) | Demo only | Test the staged interaction, switching choices and cleanup during an interrupted transition. |
| 4 | [PromptBar](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/PromptBar.tsx) | Callbacks | Prove send and menu behavior separately from the Glimm canvas effect. Test reduced motion and a fallback. |
| 4 | [InsightCards](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/InsightCards.tsx) | Data only | Replace the React Liveline renderer. Verify series, time range, theme changes and an accessible data alternative. |
| 4 | [AgentAvatar](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/AgentAvatar.tsx) | Demo only | Reuse shader math where practical. Check multiple instances, visibility changes and rendering without WebGL. |

### Repeatable work item for each component

Copy this checklist into the implementation issue. Track progress there. Record the component, upstream path and commit, upstream surface class, dependencies, owner, estimate, fixture IDs, documented deviations and final review link.

- [ ] Inventory variants, inputs, outputs, keyboard paths, responsive rules, loading, error and empty states. Separate staged demo behavior from required host controls.
- [ ] Mark each reference behavior match, fix or drop before approving its baseline. Keep observations beside approved expectations.
- [ ] Capture the React reference scenarios, including an interrupted action and an edge case where applicable. For a component with no upstream props, start from one reviewed recording.
- [ ] Define the public types, defaults, replacement rules, event payloads, accessible names and focus behavior. Where upstream has no callbacks, have the host contract reviewed in the issue before porting. State the identity rule for each list.
- [ ] Implement the HTML, CSS, TypeScript and entry point. Keep data separate from trusted template markup.
- [ ] Run the verification command for the component, which includes the shared behavior tests, and review visual differences. Verify keyboard operation, motion preference, cleanup and multiple instances.
- [ ] Document a minimal consumer example, theming, limitations and any intentional differences. Verify the individual import from the packed package.
- [ ] Record actual effort and remaining risks. Mark complete only after review of the evidence.

## 7. Delivery

### Milestones and dependencies

Milestones follow the groups of the full inventory. All 27 are the target. After M0, port the first nine entries before the rest of their groups. The supported-components list records which entries have passed and ship in a release.

| Milestone | Work in order | Exit condition |
|---|---|---|
| M0 · Reference and pilot | Execute P01–P07. Establish basic tokens, package output, test fixtures, packed-build CI and pilot screenshots. | Two finished components, a table prototype, a timed API sketch and a reviewed decision on the supported list. |
| M1 · Core views | Complete the remaining supported group 1 components. Build the reusable catalog and test infrastructure. Consolidate only styles and helpers with proven reuse. | Every supported group 1 entry works from individual imports (four in the full inventory). Pilot examples remain green. |
| M2 · Stateful components | Run the chat cancel and restart case first. Complete the supported group 2 components. Start with loading, thinking and streaming, then composer and tasks. Reuse approval conventions for related cards. Finish credential handling after defining the host boundary. | Every supported entry through group 2 (fourteen in the full inventory) and a passing integrated chat flow. |
| M3 · Advanced interaction | Complete the supported group 3 components. Establish overlay handling with ToolChips and SidebarNav. Test pointer cleanup with FineTuneCard before RecordsTable, TaskRowsPlan and Flowchart. Address selection and inline editing with real-browser fixtures. | Every supported entry through group 3 (twenty-four in the full inventory). Menus survive scrolling, drag operations have keyboard alternatives and editing preserves selection. |
| M4 · Graphics | Complete the supported group 4 ports using the choices evaluated during M1. Isolate heavy code from unrelated imports. | Every supported entry passes its checks with documented fallbacks (27 in the full inventory). |
| M5 · Stable distribution | Freeze APIs, validate packed artifacts, finish documentation and execute the release checklist. | A tested release candidate, versioned notices, known limitations and rollback instructions. |

SearchList and ApprovalCard count toward their original groups. The RecordsTable prototype reduces risk but leaves the full implementation for M3. Every release takes its imports from the supported-components list. For each entry left out, record whether the whole component is pending or a reviewed fallback satisfies its contract.

### Investigations to start during M1

| Risk | Early experiment | Decision if the preferred approach fails |
|---|---|---|
| Commercial icon dependency | The clean reference install is proven at P01 without this package. When SidebarNav enters scope, test its fixture with Iconoir substitutes and a documented patch replacing the dependency and imports. | Use approved local SVG alternatives and record visual differences. Keep restricted files out of the package. |
| React chart dependency | Render one fixed InsightCards dataset using native SVG or canvas. Compare axes, pointer feedback, theme and accessible values. | Evaluate a framework-independent renderer against license, package size and fidelity. Document any lost interactions before proceeding. |
| PromptBar shader | Isolate the canvas effect and verify the feature works when disabled. | Use a CSS treatment with equivalent state feedback. Preserve composer functionality. |
| WebGL resources | Run several avatars, hide and remove them, then simulate an unavailable graphics context. | Provide a static representation with the same accessible state. Keep shared rendering only if it improves measured resource use. |
| Shadow boundaries | Extend the P06 result to submenus and the selection toolbar. Test overflow, positioned and transformed ancestors, nested hosts, outside interaction and focus restoration. | Centralize the smallest working overlay approach and document theme propagation and cleanup. |
| Scripted demos | Replace one scripted task sequence with host-driven data and replay the original timeline from a fixture. | Agree on an explicit state API before repeating the pattern across other components. |

### Effort model

| Work package | Engineering days |
|---|---:|
| Foundation, baseline and automation | 5–8 |
| Group 1 · Four bounded views | 2–4 |
| Group 2 · Ten stateful components | 10–20 |
| Group 3 · Ten interaction-heavy components | 18–36 |
| Group 4 · Three graphics-heavy components | 9–18 |
| Packaging, documentation and final verification | 5–10 |
| **Total** | **49–96** |

The table estimates the full 27-entry inventory and stands until the pilot supplies measurements. The 5.5–8.5 day pilot draws from the foundation and component allocations above. Of the foundation allocation, packed-build CI and pilot screenshots belong to M0 and the reusable catalog and test infrastructure to M1. The full estimate assumes one experienced engineer, practical visual equivalence, reusable TypeScript logic, approved replacement icons and no service integrations. It excludes a full gallery rewrite. Exact graphics reproduction or significant accessibility redesign could extend it. If supervised agent runs replace part of that engineer's work, state how implementation and review time are counted.

Treat the low end with caution. After foundation and packaging, the range leaves about 1.4–2.9 days per component for a fixture, an API decision, the port, three-engine tests, visual review and documentation. The pilot allots 3–4 days to its two simplest components. Source size runs from about 115 lines (SearchList) to about 1,050 (RecordsTable), and fifteen entries need a host API that upstream does not supply.

At P07 replace the group ranges with one estimate per remaining component, based on its inputs, missing host API, overlays and interaction risks. At P07 and each milestone, separate one-time setup from API design, porting and verification time. Charge the table prototype and the graphics experiments once. Forecast remaining work using observed time for similar components plus unresolved investigations. Report days spent and days remaining for each work package, the range, major uncertainties and any proposed scope changes. Avoid extrapolating the SearchList rate to the table or graphics components.

## 8. Release

### Package and documentation checklist

- [ ] Freeze tag names, public events, type exports, supported styling variables, browser policy, package name and the supported-components list. Record compatibility rules for changes to each.
- [ ] Build from a clean checkout and inspect the packed file list. Include generated JS, types, assets, tokens, licenses and documentation. Exclude the reference application, private configuration, test recordings and unlicensed assets.
- [ ] Install the resulting archive into an empty consumer project. Test a single import and aggregate registration together. Confirm the aggregate entry registers exactly the supported list. Confirm a small component does not pull in the charts, shaders, React or Tailwind. Verify relative asset paths under a nested URL.
- [ ] Measure compressed entry sizes, initial rendering, repeated updates and teardown under the same conditions as the pilot. Investigate regressions against the recorded baseline and publish any known constraints.
- [ ] Verify every component on the supported list and the chat scenario. Record browser versions, manual accessibility findings and reviewed visual exceptions. Resolve blocking functional, accessibility and licensing issues.
- [ ] Include a quick start, per-component examples, event and property tables, theme guide, React-to-element mapping, migration notes, attribution, changelog and known limitations.
- [ ] Test a prerelease in a representative host application. Keep the previous validated artifact available. Publish only through the chosen release process after the release candidate is accepted.

### Maintenance and rollback

Freeze the reference at d89776f until the first release. Log upstream changes made in the meantime and consider them only at a milestone review. Adopting one needs a scope decision that names the affected cases and budgets the new captures. Pin upstream independently of the library's own version. For an upstream update, compare source, dependencies, tokens and demo behavior against the last reviewed commit. Import selected changes in small batches. Run paired scenarios before updating expectations and retain the prior results for review.

If a release breaks an existing host, pin the last known working package and reload the application to start with a clean custom element registry. Reproduce the failure in the consumer fixture, add a regression case and issue a corrected version. For the first release, keep the host's previous integration available until the new components are accepted.

**First implementation issue** · Complete P01 and P02 for SearchList. The deliverable is a reproducible React fixture with the seven-item dataset, passing filtering and clearing scenarios, and reviewed light and dark screenshots. Use it as the first target for the vanilla build. Put the dataset, expected outcomes, scenarios and accepted screenshots under tests/components/search-list/ as the worked example for later components.
