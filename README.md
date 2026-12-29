# Beautiful UI web components

Browser-native custom elements with semantic CSS, ported from the React components of [Beautiful UI](https://github.com/slev12397/beautiful-ui) (MIT, pinned at commit `d89776f`). No React, Next.js or Tailwind at runtime.

**Status:** the workspace, build, CI, React reference, catalog, design tokens, fonts and shared style foundation are in place. Supported components: SearchList (`<bui-search-list>`), ApprovalCard (`<bui-approval-card>`), StreamingText (`<bui-streaming-text>`), ThinkingState (`<bui-thinking-state>`), LoadingState (`<bui-loading-state>`), ApprovalExpired (`<bui-approval-expired>`), ToolChips (`<bui-tool-chips>`), SidebarNav (`<bui-sidebar-nav>`) and ChatComposer (`<bui-chat-composer>`), PromptBar (`<bui-prompt-bar>`), FilterTable (`<bui-filter-table>`), CodeBlock (`<bui-code-block>`), ContextCards (`<bui-context-cards>`), RecommendationCard (`<bui-recommendation-card>`), DiffTable (`<bui-diff-table>`), TaskRows (`<bui-task-rows>`), CredentialSetup (`<bui-credential-setup>`), FineTuneCard (`<bui-fine-tune-card>`), AgentScreen (`<bui-agent-screen>`), SelectionActions (`<bui-selection-actions>`), AutomationSentence (`<bui-automation-sentence>`), AgentAsk (`<bui-agent-ask>`), TaskRowsPlan (`<bui-task-rows-plan>`), Flowchart (`<bui-flowchart>`), RecordsTable (`<bui-records-table>`), InsightCards (`<bui-insight-cards>`), AgentAvatar (`<bui-agent-avatar>`). The library is generic and will be published as open source.

## Commands

Clone with `git clone --recurse-submodules`, or run `git submodule update --init` in an existing clone. The React reference needs the upstream checkout.

You need Node 24.11 or later and pnpm 10. CI uses the Node version in `.node-version`. Run `corepack enable` once to get the pnpm version pinned in `package.json`.

| Command | What it does |
|---|---|
| `pnpm install` | Install the workspace dependencies |
| `pnpm exec playwright install chromium firefox webkit` | Download the three test browsers, once per Playwright version |
| `pnpm build` | Build `packages/ui` to browser-ready ES modules and type declarations in `packages/ui/dist/`, then the React reference to `apps/reference/dist/` and the catalog to `apps/catalog/dist/` |
| `pnpm typecheck` | Type-check the package, its build scripts, the React reference, the catalog and the tests |
| `pnpm lint` | Run ESLint, check that `supported-components.json` matches the aggregate entry, and check the design tokens, their inventory and every stylesheet that reads them |
| `pnpm test` | Run the Playwright tests in Chromium, Firefox and WebKit. Run `pnpm build` first. Set `BUI_TEST_PORT` (default 4380) to run two checkouts at once |
| `pnpm consumer:install` | Pack `packages/ui` and install the archive into the empty host project in `tests/consumer/`. `pnpm test` does this first. Run `pnpm build` before it |
| `pnpm sizes` | Print the compressed size of each package entry. Pass a folder to measure another copy, such as `tests/consumer/node_modules/beautiful-ui-web-components`. The test report carries the same table for the installed copy |
| `pnpm verify <component>` | Type check, lint, build and test, such as `pnpm verify search-list` or `pnpm verify approval-card`. It refuses a component that has no source or test folder. For now it runs the full suite |

CI runs the same steps on every pull request and on `main`.

## Layout

| Path | Contents |
|---|---|
| `packages/ui/` | The published package `beautiful-ui-web-components` (private until a release) |
| `packages/ui/supported-components.json` | The single list of supported components. Only listed components are built and published |
| `packages/ui/src/styles/` | Design tokens, the shared foundation component stylesheets import, and the rules they follow ([README](packages/ui/src/styles/README.md)) |
| `apps/reference/` | The React reference: the pinned upstream checkout and fixture routes ([README](apps/reference/README.md)) |
| `apps/catalog/` | A gallery: a start page with a live preview of every supported component, and one page per component: the demo, the test fixture and the documentation example. Prototypes, never shipped, under `prototypes/` ([README](apps/catalog/README.md)) |
| `tests/` | Playwright tests and the pages they load |
| `tests/components/<name>/` | Each component's dataset, expected outcomes, paired scenarios, port checks and screenshot comparisons |
| `tests/consumer/` | An empty host project that installs the packed package: plain HTML pages, a production bundle and the load-order page (BASE-02). Its tests load only the installed copy |
| `tests/drivers/` | Drivers that let one scenario run against both the React reference and the catalog |
| `tests/gallery/` | Tests of the catalog's start page, navigation, theme switch and controls |
| `docs/decisions/` | Decisions and documented differences from upstream |

## Styles in a host page

Components carry their own defaults and work without any stylesheet. A host page loads these from the package to get the shipped fonts, light and dark regions, and restyling through tokens:

```html
<link rel="stylesheet" href="…/beautiful-ui-web-components/dist/fonts/fonts.css">
<link rel="stylesheet" href="…/beautiful-ui-web-components/dist/styles/tokens/global.css">
<link rel="stylesheet" href="…/beautiful-ui-web-components/dist/styles/tokens/theme.css">
```

Set `data-theme="light"` or `data-theme="dark"` on any container. Without `fonts.css`, text falls back to the system fonts. The [styles README](packages/ui/src/styles/README.md) explains the tokens and how to restyle.

## Using the package

Each component has its own entry, which registers that element when imported: `beautiful-ui-web-components/components/search-list` defines `<bui-search-list>`. The aggregate entry, `beautiful-ui-web-components`, registers every supported component. Both share one class, so importing both, in either order, defines each element once.

The entries are browser-ready ES modules. A page without a bundler loads them by path, with no import map:

```html
<script type="module" src="…/beautiful-ui-web-components/dist/components/search-list/index.js"></script>
```

A bundler resolves the same names through the package's exports. The package lists its modules and stylesheets in `sideEffects`, so a bundler keeps an import that is there only to register an element, such as `import 'beautiful-ui-web-components/components/search-list';`.

### Before the element is defined

Until its module registers it, an element such as `<bui-search-list>` is an empty inline element with no shadow root. The user sees no component, only the content the host put inside the element, shown as ordinary page text. Attributes and native properties such as `hidden`, `class` and `data-theme` apply already. Once the element is defined, its shadow root shows the component. SearchList has no slot, so content inside it shows only until then, as fallback. To reserve the space or hide that content, style `bui-search-list:not(:defined)`.

### When to set attributes, assign properties and call methods

1. **Attributes, any time.** Set them in the markup or with `setAttribute()` before the module loads. They take effect when the element is defined. The same holds for the native properties every element has, such as `hidden`.
2. **Import an entry.** The individual entry, the aggregate entry or both.
3. **Wait for the definition.** Assign a component's own properties and call its methods, such as `setItems()` and `setLabels()`, only after `customElements.whenDefined()` resolves. By then the elements in the document are upgraded. An element created before the definition and kept outside the document upgrades only when it is connected or passed to `customElements.upgrade()`. After that, methods work whether or not the element is connected.

```js
import 'beautiful-ui-web-components/components/search-list';

await customElements.whenDefined('bui-search-list');
document.querySelector('bui-search-list').setItems(['Plan the sprint', 'Review the draft']);
```

Before definition a method does not exist yet, so calling it throws. A property assigned before definition becomes a plain property of that element and hides the component's setter. The base class applies such a property only for an attribute-backed property, when the element connects. Do not rely on it: wait for the definition. `tests/consumer/load-order.html` walks through this order step by step.

## Read first

| File | For |
|---|---|
| [`beautiful-ui-migration-plan.md`](beautiful-ui-migration-plan.md) | Scope, decisions, pilot, architecture, styling, testing, backlog and release |
| [`AGENTS.md`](AGENTS.md) | Rules for AI agents working in this repository |
| [`docs/decisions/`](docs/decisions/README.md) | How to record a decision or a documented difference |

## How the work runs

- The pilot (milestone M0 in the plan) is split into GitHub issues.
- Each issue is one mergeable slice that passes CI.
- All 27 components are in scope. After the pilot, the nine that a first host application needs are ported first.

## Credits

The design and behavior come from Beautiful UI by Shane Levine, used under the MIT license. The upstream license notice is in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md), is kept with the ported code, and ships in the package as `dist/THIRD_PARTY_NOTICES.md`.

## License

MIT. See [`LICENSE`](LICENSE). Code and design that come from other projects keep their own notices in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
