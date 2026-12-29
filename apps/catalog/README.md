# Catalog

A gallery of the supported components: a start page with a card and a live preview for each, and one page per component. Each component page is at once the demo, the fixture the tests open, and the documentation example: it shows the component's states, options, events, theming, keyboard behavior and known differences from upstream. It is never published.

Pages import the built package through its public exports (`beautiful-ui-web-components/components/<name>`, `fonts.css` and the token stylesheets), as a bundled consumer would. Build the package first. The root `pnpm build` does this in order.

Each page imports its dataset from `tests/components/<name>/dataset.ts`, the same file the React reference route imports, so both sides render the same input.

## Start page

`index.html`, served at the catalog's root, lists every entry of `packages/ui/supported-components.json` in the order of the list. Each card has the component's name, one line on what it is for and a live preview of the component with its default dataset, and opens the component's page. The prototypes follow in a group of their own, each marked as a prototype, and then the examples.

- **One source.** The start page and the navigation read the supported list. Nothing else lists the components: the build takes its pages from the same list (`gallery-pages.ts`).
- **Adding a component.** Add `<name>.html` with its script, and `src/cards/<name>.ts`, which exports the card: the title, the line and a `preview()` that puts the component in the card with its default dataset. The build stops with a message when a supported component lacks either file. A prototype needs `prototypes/<name>/index.html` and `prototypes/<name>/card.ts`.
- **Previews.** A preview starts when its card first scrolls into view. Until then nothing of it has loaded, so it runs no timer, animation or video. A preview is for looking: it is `inert`, so the keyboard and assistive technology go from one card's link to the next. The component is used on its own page.
- **Chat example.** The small end-to-end chat example is not built yet. The start page has a slot for it under "Examples", without a link.

## Navigation, theme and controls

- **Navigation.** Every page below the start page has a bar with a link back to the start page and the light and dark switch. On a component page the bar lies in the page's top margin and the controls come after the fixture, so neither moves the fixture frame: the screenshot tests compare the frame at the place it has on the reference page. The start page has the switch in its header. It also links to the previous and the next component on the supported list. The list goes round: the last component is before the first. A prototype page is not on the list, so its previous is the last component and its next the first.
- **Theme.** The switch changes the page in place and writes `?theme=light` or `dark` to the URL. Links between the gallery's pages carry the theme, so it stays when moving between pages. A URL without `?theme` shows the light theme.
- **Controls.** Below its fixture, a component page has a control for each of its other URL options. Choosing a value writes that option to the URL and loads it, so the page always shows what its URL says and any state can be linked to. The control that was used has the focus again after the load.

## Pages

| Page | Component | Options |
|---|---|---|
| `search-list.html` | `<bui-search-list>` | `?theme=light` or `dark`, `?dataset=seven`, `empty` or `repeated`, `?frame=default` or `constrained` |
| `approval-card.html` | `<bui-approval-card>` | `?theme=light` or `dark`, `?dataset=three`, `?frame=default` or `constrained` |
| `streaming-text.html` | `<bui-streaming-text>` | `?theme=light` or `dark`, `?dataset=demo` or `citations`, `?frame=default` or `constrained` |
| `thinking-state.html` | `<bui-thinking-state>` | `?theme=light` or `dark`, `?dataset=steps`, `reasoning`, `search`, `coding` or `repeated`, `?frame=default` or `constrained`, `?icon=default` or `custom` |
| `loading-state.html` | `<bui-loading-state>` | `?theme=light` or `dark`, `?dataset=drive`, `dots`, `orbit`, `surfer` or `unknown`, `?frame=default` or `constrained`, `?video=clip`, `missing` or `none` |
| `approval-expired.html` | `<bui-approval-expired>` | `?theme=light` or `dark`, `?dataset=restock`, `?frame=default` or `constrained` |
| `tool-chips.html` | `<bui-tool-chips>` | `?theme=light` or `dark`, `?dataset=run` or `repeated`, `?frame=default` or `constrained` |
| `sidebar-nav.html` | `<bui-sidebar-nav>` | `?theme=light` or `dark`, `?dataset=demo`, `repeated` or `many`, `?frame=default` or `constrained`, `?fill=false` or `true`, `?footerIcon=none` or `plus` |
| `chat-composer.html` | `<bui-chat-composer>` | `?theme=light` or `dark`, `?dataset=demo` or `long`, `?frame=default` or `constrained` |
| `prompt-bar.html` | `<bui-prompt-bar>` | `?theme=light` or `dark`, `?dataset=demo`, `?frame=default` or `constrained`, `?variant=rounded` or `pill`, `?tall=false` or `true`, `?placeholder=default` or `custom` |
| `filter-table.html` | `<bui-filter-table>` | `?theme=light` or `dark`, `?dataset=demo`, `distribution` or `unusual`, `?frame=default` or `constrained` |
| `code-block.html` | `<bui-code-block>` | `?theme=light` or `dark`, `?dataset=demo`, `wrapping` or `unusual`, `?frame=default` or `constrained`, `?variant=code` or `diff` |
| `context-cards.html` | `<bui-context-cards>` | `?theme=light` or `dark`, `?dataset=demo`, `tones` or `long`, `?frame=default` or `constrained`, `?count=given` or `none` |
| `recommendation-card.html` | `<bui-recommendation-card>` | `?theme=light` or `dark`, `?dataset=demo`, `parts` or `long`, `?frame=default` or `constrained` |
| `diff-table.html` | `<bui-diff-table>` | `?theme=light` or `dark`, `?dataset=demo`, `mixed` or `long`, `?frame=default` or `constrained` |
| `task-rows.html` | `<bui-task-rows>` | `?theme=light` or `dark`, `?dataset=demo`, `long` or `empty`, `?frame=default` or `constrained`, `?variant=capsules` or `list` |
| `credential-setup.html` | `<bui-credential-setup>` | `?theme=light` or `dark`, `?dataset=demo`, `one`, `two` or `three`, `?frame=default` or `constrained` |
| `fine-tune-card.html` | `<bui-fine-tune-card>` | `?theme=light` or `dark`, `?dataset=demo` or `mixed`, `?frame=default` or `constrained` |
| `agent-screen.html` | `<bui-agent-screen>` | `?theme=light` or `dark`, `?dataset=image`, `clip`, `missing`, `none`, `loading` or `long`, `?frame=default` or `constrained` |
| `selection-actions.html` | `<bui-selection-actions>` | `?theme=light` or `dark`, `?dataset=demo` or `long`, `?frame=default` or `constrained` |
| `automation-sentence.html` | `<bui-automation-sentence>` | `?theme=light` or `dark`, `?dataset=empty` or `ready`, `?frame=default` or `constrained` |
| `agent-ask.html` | `<bui-agent-ask>` | `?theme=light` or `dark`, `?dataset=demo`, `one`, `two`, `five`, `plain`, `blank`, `broken` or `empty`, `?restorable=true` or `false`, `?frame=default` or `constrained` |
| `task-rows-plan.html` | `<bui-task-rows-plan>` | `?theme=light` or `dark`, `?dataset=demo`, `edge`, `one` or `empty`, `?frame=default` or `constrained` |
| `flowchart.html` | `<bui-flowchart>` | `?theme=light` or `dark`, `?dataset=demo` or `rows`, `?frame=default` or `constrained` |
| `records-table.html` | `<bui-records-table>` | `?theme=light` or `dark`, `?dataset=sixteen`, `sixty`, `mixed` or `empty`, `?frame=default` or `constrained`, `?width=default` or `wide`, `?fill=false` or `true` |
| `insight-cards.html` | `<bui-insight-cards>` | `?theme=light` or `dark`, `?dataset=demo`, `tones` or `blank`, `?frame=default` or `constrained` |
| `agent-avatar.html` | `<bui-agent-avatar>` | `?theme=light` or `dark`, `?dataset=demo`, `names` or `blank`, `?state=idle`, `working` or `waiting`, `?salt=0`, `1`, `2` or `7`, `?frame=default` or `constrained` |

The options match the reference route's, so one test driver (`tests/drivers/`) opens either. An unknown value shows an alert instead of a fallback. The page sets `data-ready` on `<body>` once it has supplied every instance's data. The start page takes `?theme=light` or `dark` and sets `data-ready` once it has built its cards.

## Prototypes

Pages under `prototypes/` try out an interaction before its component is ported. They are not shipped, not on the supported list, and nothing in `packages/ui/` imports them. They compile from the package source, so the build lowers decorators and keeps the package's CSS target.

| Page | What it shows | Dataset |
|---|---|---|
| `prototypes/records-table/` | `<bui-records-table-prototype>`: one column menu and one draggable column edge in a scrolling host inside a transformed ancestor, in the stage the reference route uses. Decision 0008 records what it settles. `?theme=light` or `dark` | `tests/components/records-table/dataset.ts` |

## Commands

| Command | What it does |
|---|---|
| `pnpm --filter beautiful-ui-catalog build` | Production build to `dist/`. The root `pnpm build` runs it too |
| `pnpm --filter beautiful-ui-catalog dev` | Serve the gallery with Vite for looking, with the start page at the root. The package must be built |

Tests use the production build, served by the test server at `/catalog/`, so the start page is `/catalog/`, the fixture is `/catalog/search-list.html?theme=dark` and the RecordsTable prototype is `/catalog/prototypes/records-table/`. The gallery's own tests are in `tests/gallery/`.
