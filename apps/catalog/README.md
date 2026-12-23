# Catalog

One page per supported component. Each page is at once the demo, the fixture the tests open, and the documentation example: it shows the component's states, options, events, theming, keyboard behavior and known differences from upstream. It is never published.

Pages import the built package through its public exports (`beautiful-ui-web-components/components/<name>`, `fonts.css` and the token stylesheets), as a bundled consumer would. Build the package first. The root `pnpm build` does this in order.

Each page imports its dataset from `tests/components/<name>/dataset.ts`, the same file the React reference route imports, so both sides render the same input.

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

The options match the reference route's, so one test driver (`tests/drivers/`) opens either. An unknown value shows an alert instead of a fallback. The page sets `data-ready` on `<body>` once it has supplied every instance's data.

## Prototypes

Pages under `prototypes/` try out an interaction before its component is ported. They are not shipped, not on the supported list, and nothing in `packages/ui/` imports them. They compile from the package source, so the build lowers decorators and keeps the package's CSS target.

| Page | What it shows | Dataset |
|---|---|---|
| `prototypes/records-table/` | `<bui-records-table-prototype>`: one column menu and one draggable column edge in a scrolling host inside a transformed ancestor, in the stage the reference route uses. Decision 0008 records what it settles. No options | `tests/components/records-table/dataset.ts` |

## Commands

| Command | What it does |
|---|---|
| `pnpm --filter beautiful-ui-catalog build` | Production build to `dist/`. The root `pnpm build` runs it too |
| `pnpm --filter beautiful-ui-catalog dev` | Serve the pages with Vite for looking. The package must be built |

Tests use the production build, served by the test server at `/catalog/`, so the fixture is `/catalog/search-list.html?theme=dark` and the RecordsTable prototype is `/catalog/prototypes/records-table/`.
