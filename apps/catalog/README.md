# Catalog

One page per supported component. Each page is at once the demo, the fixture the tests open, and the documentation example: it shows the component's states, options, events, theming, keyboard behavior and known differences from upstream. It is never published.

Pages import the built package through its public exports (`beautiful-ui-web-components/components/<name>`, `fonts.css` and the token stylesheets), as a bundled consumer would. Build the package first. The root `pnpm build` does this in order.

Each page imports its dataset from `tests/components/<name>/dataset.ts`, the same file the React reference route imports, so both sides render the same input.

## Pages

| Page | Component | Options |
|---|---|---|
| `search-list.html` | `<bui-search-list>` | `?theme=light` or `dark`, `?dataset=seven`, `empty` or `repeated`, `?frame=default` or `constrained` |
| `approval-card.html` | `<bui-approval-card>` | `?theme=light` or `dark`, `?dataset=three`, `?frame=default` or `constrained` |

The options match the reference route's, so one test driver (`tests/drivers/`) opens either. An unknown value shows an alert instead of a fallback. The page sets `data-ready` on `<body>` once it has supplied every instance's data.

## Commands

| Command | What it does |
|---|---|
| `pnpm --filter beautiful-ui-catalog build` | Production build to `dist/`. The root `pnpm build` runs it too |
| `pnpm --filter beautiful-ui-catalog dev` | Serve the pages with Vite for looking. The package must be built |

Tests use the production build, served by the test server at `/catalog/`, so the fixture is `/catalog/search-list.html?theme=dark`.
