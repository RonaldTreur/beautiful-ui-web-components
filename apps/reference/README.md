# React reference

A small Vite, React and Tailwind v4 app that renders the pinned upstream Beautiful UI components on fixture pages. Ports are compared against it. It is never published, and nothing from it reaches `packages/ui/`.

- `upstream/` is a git submodule of [Beautiful UI](https://github.com/slev12397/beautiful-ui) pinned to `d89776f300474b904958b28c414a50855bfbc181`. Its `package.json` is never installed and its files are never edited. Changes go in `patches/`, which `scripts/apply-patches.ts` applies to copies under `patched/` before every build, dev server start and type check.
- This app has its own dependencies in `package.json`, locked in the workspace `pnpm-lock.yaml`. It has only what the fixtures need, and not the paid icon package: SidebarNav's icons come from `iconoir-react` instead, through `src/sidebar-nav-icons.tsx` and the patch in `patches/` (decision 0015). Upstream's Button atom, which ApprovalCard renders, needs `class-variance-authority`, `clsx` and `tailwind-merge`, at the versions upstream's lockfile pins. Upstream's PromptBar imports `glimm` for its shader sweep, so the route cannot be built without it: `glimm@0.3.0`, the version in upstream's lockfile, MIT (decision 0017). The port bundles the same version for its own sweep (decision 0036). Upstream's InsightCards draws its charts with `liveline`: `liveline@0.0.7`, the version in upstream's lockfile, MIT (decision 0034). The port draws them as SVG.
- Each fixture imports upstream's `app/globals.css` and the component file directly, never upstream's registry.
- Inter and JetBrains Mono are served from local files (`src/fonts.css`).

## Fixture routes

| Route | Component | Dataset |
|---|---|---|
| `search-list/` | SearchList | `tests/components/search-list/dataset.ts` |
| `approval-card/` | ApprovalCard | `tests/components/approval-card/dataset.ts` |
| `streaming-text/` | StreamingText, in upstream's gallery measure | `tests/components/streaming-text/dataset.ts` |
| `thinking-state/` | ThinkingState | `tests/components/thinking-state/dataset.ts` |
| `loading-state/` | LoadingState | `tests/components/loading-state/dataset.ts`, with the clip `clip.webm` beside it |
| `approval-expired/` | ApprovalExpired | `tests/components/approval-expired/dataset.ts` |
| `tool-chips/` | ToolChips | `tests/components/tool-chips/dataset.ts` |
| `sidebar-nav/` | SidebarNav, from `patched/` | `tests/components/sidebar-nav/dataset.ts` |
| `chat-composer/` | ChatComposer | `tests/components/chat-composer/dataset.ts` |
| `prompt-bar/` | PromptBar, in the stage of `tests/components/prompt-bar/stage.css`, which gives its menus room | `tests/components/prompt-bar/dataset.ts` |
| `filter-table/` | FilterTable | `tests/components/filter-table/dataset.ts` |
| `code-block/` | CodeBlock | `tests/components/code-block/dataset.ts` |
| `context-cards/` | ContextCards | `tests/components/context-cards/dataset.ts` |
| `recommendation-card/` | RecommendationCard | `tests/components/recommendation-card/dataset.ts` |
| `diff-table/` | DiffTable | `tests/components/diff-table/dataset.ts` |
| `task-rows/` | TaskRows | `tests/components/task-rows/dataset.ts` |
| `credential-setup/` | CredentialSetup | None: upstream's component takes no data |
| `fine-tune-card/` | FineTuneCard | `tests/components/fine-tune-card/dataset.ts` |
| `agent-screen/` | AgentScreen | `tests/components/agent-screen/dataset.ts` |
| `selection-actions/` | SelectionActions | `tests/components/selection-actions/dataset.ts` |
| `automation-sentence/` | AutomationSentence | None: upstream's component takes no data |
| `agent-ask/` | AgentAsk | None: upstream's asks are fixed |
| `task-rows-plan/` | TaskRowsPlan | None: upstream's plan is fixed |
| `flowchart/` | Flowchart | `tests/components/flowchart/dataset.ts` |
| `insight-cards/` | InsightCards | None: upstream's pages are not exported |
| `agent-avatar/` | AgentAvatar's exported `AgentFace` | `tests/components/agent-avatar/dataset.ts` |
| `records-table/` | RecordsTable, in the TABLE-01 and TABLE-02 stage (`tests/components/records-table/stage.css`) instead of the shared frame, where it takes `theme` only. With `?view=framed` it is in the shared frame, see below | `tests/components/records-table/dataset.ts` |

Every route takes these query parameters. The first value of each is the default. Any other value shows an error.

| Parameter | Values | Effect |
|---|---|---|
| `theme` | `light`, `dark` | Sets upstream's `dark` class on `<html>` |
| `frame` | `default`, `constrained` | The fixture column is at most 480px wide, or 240px for a constrained host |
| `dataset` | Route-specific | SearchList: `seven`, `empty` or `repeated`. ApprovalCard: `three`. StreamingText: `demo` or `citations`. ThinkingState: `steps`, `reasoning`, `search`, `coding` or `repeated`. LoadingState: `drive`, `dots`, `orbit`, `surfer` or `unknown`, a variant upstream does not know. ApprovalExpired: `restock`. ToolChips: `run` or `repeated`. SidebarNav: `demo`, `repeated` or `many`. ChatComposer: `demo` or `long`. PromptBar: `demo`. FilterTable: `demo`, `distribution` or `unusual`. CodeBlock: `demo`, `wrapping` or `unusual`. ContextCards: `demo`, `tones` or `long`. RecommendationCard: `demo`, `parts` or `long`. DiffTable: `demo`, `mixed` or `long`. TaskRows: `demo`, `long` or `empty`. FineTuneCard: `demo` or `mixed`. AgentScreen: `image`, `clip`, `missing`, `none`, `loading` or `long`. SelectionActions: `demo` or `long`. Flowchart: `demo` or `rows`. RecordsTable, framed: `sixteen` or `sixty` |
| `resettable` | `false`, `true` | ApprovalCard only: upstream's `resettable` prop, which shows "Start over" once the answers are sent. Off by default, as the port has no such button (decision 0007) |
| `loop` | `false`, `true`, `default` | StreamingText only: upstream's `loop` prop, which replays the text after a 3400ms hold and never calls `onDone`. Off unless set, as the port drops it (decision 0010); `default` leaves the prop out, so upstream's own default, on, applies |
| `fill` | `default`, `false`, `true` | StreamingText: upstream's `fill` prop. `default` leaves it out, which gives upstream's gallery measure; `true` fills the fixture column. SidebarNav: `false` or `true`, where `true` passes upstream's `fill` inside a box 400px tall. RecordsTable, framed: `false` or `true`, in a box 320px tall |
| `footerIcon` | `none`, `plus` | SidebarNav only: `plus` passes upstream's `footerIcon` prop an icon |
| `footer` | `own`, `fallback` | SidebarNav only: `fallback` leaves upstream's `onFooterClick` out, so the footer action runs upstream's fallback, `onNewChat` |
| `icon` | `default`, `custom` | ThinkingState only: `custom` passes upstream's `icon` prop a glyph in place of the sparkle |
| `video` | `clip`, `missing`, `default` | LoadingState only: upstream's `videoSrc` prop. `clip` is the synthetic test clip, `missing` an address that answers 404, and `default` leaves the prop out, so upstream's own default applies, a clip on its storage |
| `variant` | `rounded`, `pill`; `code`, `diff`; `capsules`, `list` | PromptBar, CodeBlock and TaskRows: upstream's `variant` prop. CodeBlock's are the port's names for upstream's `Code` and `Diff`, and TaskRows' for `Capsules` and `List` |
| `tall` | `false`, `true` | PromptBar only: upstream's `tall` prop |
| `placeholder` | `default`, `custom` | PromptBar only: `custom` passes upstream's `placeholder` prop the dataset's other placeholder |
| `walkthrough` | `off`, `on` | PromptBar only: upstream types into its field and works its menus by itself until the first key or press. `off` passes its `demo` prop as false, which also drops the demo's layout. `on` leaves the prop out, so upstream's own default applies. The port has no walkthrough (decision 0017) |
| `count` | `given`, `none` | ContextCards only: upstream's `labels.count`. `none` leaves it out, so upstream's own default, "32", applies |
| `view` | `stage`, `framed` | RecordsTable only: `framed` shows the table in the shared frame, for screenshots and paired scenarios |
| `width` | `default`, `wide` | RecordsTable, framed: `wide` makes the frame 1344px wide, more than the columns ask for |
| `script` | `off`, `demo` | ApprovalExpired, CredentialSetup, AutomationSentence, AgentAsk and TaskRowsPlan: upstream plays through its states by itself until the first pointer or key event. `off` sends the component a pointer event as soon as it has mounted, so it waits for the test. `demo` leaves the script running. The ports have no such script (decisions 0013, 0028, 0031, 0032 and 0039) |

The fixture frame has `data-testid="fixture-frame"`, so screenshots can target it.

Upstream's SearchList has no callbacks. To replace its items as a host would, call `window.searchListFixture.setItems(items)`. It re-renders the same instance synchronously, so the query and focus are those a real re-render leaves.

The ApprovalCard route logs upstream's `onAnswerChange` and `onSubmitted` callbacks in its "Events" log, in the port's event shape: `answer-change {"questionIndex","answer"}` and `submitted {"answers"}`. Each entry is written when the callback runs, so its count and order are upstream's. To replace the questions as a host would, call `window.approvalCardFixture.setQuestions(questions)`, which re-renders the same instance synchronously.

The StreamingText route logs upstream's `onDone` and `onFollowUp` callbacks in its "Events" log, in the port's event shape: `stream-finished null` and `follow-up-selected {"text","index"}`. Upstream's actions have no callbacks, so nothing logs them. `window.streamingTextFixture` takes the port's calls: `setContent(tokens)` remounts the component with the new tokens, as upstream's demo replays, and `appendTokens(tokens)`, `setSources(sources)`, `setFollowUps(texts)` and `setLabels(labels)` re-render the same instance synchronously. `setLabels` passes on only upstream's two labels, `sources` and `followUps`.

The ThinkingState route gives upstream's component its `variant`, `rows`, `active` and `done` from the dataset, and logs upstream's `onSettled` callback in its "Events" log, in the port's event shape: `settled null`. Upstream runs its own timeline from the moment it mounts and has no callback for a pressed row, so nothing logs one. `window.thinkingStateFixture` takes the port's calls: `replay()` remounts the component, which starts the timeline again, and `setRows(rows)` and `setLabels({ active, done })` re-render the same instance. Each applies synchronously, as with the custom element.

The LoadingState route gives upstream's component its `variant`, capitalised as upstream names it, and its `label` from the dataset. Upstream has no callbacks, so the route has no "Events" log. `window.loadingStateFixture` takes the host's side: `remount()` renders a new instance, whose timer starts from 0, and `setLabel(label)` and `setVariant(variant)` re-render the same instance. Each applies synchronously, as with the custom element.

The ApprovalExpired route renders upstream's component, whose question and labels are fixed in its source; the dataset writes them out for the catalog page. It logs upstream's `onVariantChange` callback in its "Events" log as `variant-change {"variant"}`, with upstream's name for the tab shown. The port has no such event: it reports what the person asked for. `window.approvalExpiredFixture.setStatus(status)` takes the host's side by giving the same instance a new `variant`. Upstream follows the prop in an effect, so the state shows a moment after the call, and it has no way to `sending` or `declined` from outside.

The ToolChips route gives upstream's component its `steps`, `diffs` and `labels` from the dataset. A diff's preview lines travel with it in the dataset; the route passes them as upstream's `diffLines` map, keyed by file name. It logs upstream's `onOpenChange` and `onToggleRow` callbacks in its "Events" log, in the port's event shape: `open-changed {"open"}` and `row-toggled {"label","open"}`, without the `index` upstream does not report. Upstream runs its own timeline from the moment it mounts, and its "more" control has no callback, so nothing logs one. `window.toolChipsFixture` takes the port's calls: `replay()` renders a new instance, whose timeline starts from 0, and `setSteps(steps)`, `setDiffs(diffs)` and `setLabels({ header, more })` re-render the same instance. Each applies synchronously, as with the custom element.

The SidebarNav route renders upstream's component from `patched/`, with its `recents` and `footerLabel` from the dataset. Upstream's workspace, navigation items and menu rows are fixed in its source. It logs upstream's callbacks in its "Events" log, in the port's event shape: `onNavigate` as `nav-selected {"key"}`, `onPick` as `recent-selected {"id","label","prompt"}`, `onNewChat` as `new-chat-requested null` and `onFooterClick` as `footer-action null`. Upstream also calls `onNavigate("chats")` for a press on a recent or on "New chat"; the log holds it, and the shared driver leaves it out. The menu's rows and the collapse control have no callback, so nothing logs them. `window.sidebarNavFixture` takes the host's side: `setRecents(recents)`, `setFooter(label)`, `setActiveNav(key)` and `setActiveRecent(id)`, which passes upstream the label of that recent as `activeTitle`. Until one of the last two is called the props are left out, so upstream keeps its own selection. Each applies synchronously, as with the custom element.

The ChatComposer route gives upstream's component its `suggestions` and `messages` from the dataset, and the dataset's prompt and placeholder as upstream's `labels.initialPrompt` and `labels.placeholder`. Upstream starts finished, with the prompt and both replies showing, and runs its reply sequence by itself after each send: the replies go, and come back 500ms and 1900ms later, the second one resolving for 1200ms more. The route logs upstream's `onSend` callback in its "Events" log, in the port's event shape: `prompt-sent {"text"}`. Upstream's tabs and header buttons have no callback, so nothing logs them. `window.chatComposerFixture` takes the host's side: `setSuggestions(texts)`, `setReplies(replies)`, which passes upstream the replies without `resolving`, and `setLabels({ placeholder })`. Each applies synchronously, as with the custom element.

The PromptBar route renders upstream's component, whose sources, commands, models, file names and dictated sentence are fixed in its source; the dataset writes them out for the catalog page. It logs upstream's `onSend` callback in its "Events" log, in the port's event shape: `prompt-sent {"text"}`, without the attachments and the model, which upstream does not report. Upstream reports nothing else. `window.promptBarFixture` takes the host's side: `setVariant(variant)`, `setTall(tall)` and `setPlaceholder(placeholder)` re-render the same instance synchronously. Selecting upstream's first model plays its shader sweep on a canvas. The catalog's fixture calls `playSweep()` for the same model, and `sweep.spec.ts` compares the frames of both.

The FilterTable route gives upstream's component its `rows` and its column headers from the dataset. Upstream's other texts and its counts are fixed in its source, and it has no callbacks, so the route has no "Events" log. `window.filterTableFixture.setRows(rows)` takes the host's side: it re-renders the same instance synchronously, as with the custom element.

The CodeBlock route gives upstream's component its `filename`, `lines`, `code` and `diff` from the dataset. It logs upstream's `onCopy` callback in its "Events" log, in the port's event shape: `code-copied {"text"}`. `window.codeBlockFixture` takes the host's side: `setVariant(variant)`, with the port's `code` and `diff` for upstream's `Code` and `Diff`, `setLines(lines, copyText)` and `setDiff(rows)`. Each re-renders the same instance synchronously, as with the custom element.

The ContextCards route gives upstream's component its `chunks` and `labels` from the dataset, with each chunk's tone as the Tailwind class upstream takes. Upstream has no callbacks, so the route has no "Events" log. `window.contextCardsFixture` takes the host's side: `setChunks(chunks)` re-renders the same instance, and `remount()` renders a new one, whose entrance starts from 0. Each applies synchronously, as with the custom element.

The RecommendationCard route gives upstream's component its `options` from the dataset, and the heading as `labels.title`. Each `body` is built from its parts with upstream's own EntityChip and ValuePill, tones become upstream's, and an option without a `cta` or `ctaVariant` gets the port's default, as upstream has none. Upstream has no callbacks, so the route has no "Events" log. `window.recommendationCardFixture.setOptions(options)` re-renders the same instance synchronously, as with the custom element.

The DiffTable route gives upstream's component the dataset's rows that are not added, as its `rows`. Upstream's title, column headers and one added row are fixed in its source, so only `demo` shows the same on both sides. Upstream has no callbacks, so the route has no "Events" log. It walks its stages by itself from the moment it mounts. `window.diffTableFixture` takes the host's side: `replay()` renders a new instance, whose stages start from 0, and `setRows(rows)` re-renders the same one. Each applies synchronously, as with the custom element.

The TaskRows route gives upstream's component its `rows` from the dataset. A `pending` row becomes one of upstream's `sequence` rows, which upstream's own timeline takes to failed at 3900ms and to completed at 5300ms. The same timeline opens the row whose key is `index` from 1500ms to 3900ms. The route logs upstream's `onToggleRow` callback in its "Events" log, in the port's event shape: `row-toggled {"key","open"}`, without the `index` upstream does not report. `window.taskRowsFixture` takes the host's side: `replay()` renders a new instance, whose timeline starts from 0, and `setRows(rows)` re-renders the same one. Each applies synchronously, as with the custom element.

The CredentialSetup route renders upstream's component, which has no props to give and no callbacks. Its fields, texts, rules and fake service are fixed in its source, and the `demo` dataset copies them for the port. So the route has no `dataset` parameter and no "Events" log.

The FineTuneCard route gives upstream's component its `fields` from the dataset, the texts of its options as `options`, and the heading as `labels.title`. It logs upstream's `onChange` callback in its "Events" log, in the port's event shape: `fine-tune-changed {"layout","values","option"}`. The segment's index becomes the layout's name, and the type's text the key of its option. A text no option has stays as it is, such as the placeholder that upstream reports before a choice. `window.fineTuneCardFixture` takes the host's side: `setFields(fields)`, `setOptions(options)` and `setLabels({ placeholder })` re-render the same instance synchronously, as with the custom element.

The AgentScreen route gives upstream's component the name as `agentName`, the synthetic image or clip beside the dataset as `streamSrc`, and the variant "Loading" for `loading`. An empty `streamSrc` stands for no address. `?source=default` leaves the prop out, so upstream asks for its own demo's file, which this build does not have. Upstream has no callbacks, so there is no event log. `window.agentScreenFixture` takes the host's side: `remount()` renders a new instance, and `setAgentName(name)`, `setMedia(media)` and `setLoading(loading)` re-render the same one synchronously.

The SelectionActions route gives upstream's component the passage and the rewrite as `text`, the actions and the labels, and logs its `onAction` callback as `action-requested` in the port's event shape: an action's string becomes its `id`, any other string is the `prompt`, and `retry` is always false because upstream does not say. Upstream runs its own timeline from a press and reports neither Keep nor Discard. `window.selectionActionsFixture` takes the host's side: `setPassage(passage)`, `setActions(actions)` and `setLabels(labels)` render the same instance with the new data.

The AutomationSentence route renders upstream's component, which uses no props and has no callbacks. Its phrases, rules and texts are fixed in its source, and `tests/components/automation-sentence/dataset.ts` copies the phrases and rules for the port. So the route has no `dataset` parameter and no "Events" log. With `script=off` upstream's demo stops before its first step, so the sentence starts empty.

The AgentAsk route renders upstream's component, which ignores its one prop and has no callbacks. Its three asks are fixed in its source, and `tests/components/agent-ask/dataset.ts` copies their texts for the port, with neutral marks in place of the logos. So the route has no `dataset` parameter and no "Events" log. Upstream answers its own primary button after 1500 ms and removes the ask 1200 ms later, also with `script=off`.

The TaskRowsPlan route renders upstream's component, which ignores its one prop and has no callbacks. Its title and five steps are fixed in its source, and `tests/components/task-rows-plan/dataset.ts` copies them, with their durations, for the port. So the route has no `dataset` parameter and no "Events" log. Upstream runs its own steps on timers, also with `script=off`.

The Flowchart route gives upstream's component its `steps` from the dataset. `width` becomes `w`, `kind` and `hue` become upstream's pill, and a step with `conditions` becomes a condition card. What that card shows, the edge and the icons are fixed in upstream's source, and `tests/components/flowchart/dataset.ts` copies the texts for the port. Upstream has no callbacks, so the route has no "Events" log.

The RecordsTable route gives upstream's component its `rows` from the dataset, and `fill`. Upstream's columns, labels, tag colors and summary figures are fixed in its source, and `tests/components/records-table/inputs.ts` copies them for the port. Upstream has no callbacks, so the route has no "Events" log. `?view=stage`, the default, is the TABLE-01 and TABLE-02 stage.

The InsightCards route renders upstream's component with its own three pages. A page holds a React component that takes no props, and upstream exports none of them, so the route has no `dataset` parameter. `tests/components/insight-cards/dataset.ts` writes the pages out for the port. Upstream has no callbacks, so the route has no "Events" log. Its charts stamp their points with the time they mount and draw on every animation frame, so a test that compares them installs the clock first (decision 0034).

The AgentAvatar route renders upstream's `AgentFace` for each entry of the dataset, in the layout of `tests/components/agent-avatar/stage.css`, and not the demo card around it. It adds upstream's `AVATAR_CSS`, which only that card puts on its page and which holds the hop. It takes two more parameters, `?state=idle`, `working` or `waiting` and `?salt=0`, `1`, `2` or `7`, which apply to every entry without its own. A state becomes upstream's capitalised name. Upstream has no callbacks, so the route has no "Events" log. `window.agentAvatarFixture` takes the host's side: `setState(state)` and `setSalt(salt)` re-render the same instances synchronously.

## Commands

Clone with `git clone --recurse-submodules`, or run `git submodule update --init` in an existing clone.

| Command | What it does |
|---|---|
| `pnpm --filter beautiful-ui-reference build` | Production build to `dist/`. The root `pnpm build` runs it too |
| `pnpm --filter beautiful-ui-reference preview` | Serve the production build locally |

Tests always use the production build, served by the test server at `/reference/`, so React Strict Mode cannot change callback counts. The development server (`dev`) is for looking only.
