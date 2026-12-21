# React reference

A small Vite, React and Tailwind v4 app that renders the pinned upstream Beautiful UI components on fixture pages. Ports are compared against it. It is never published, and nothing from it reaches `packages/ui/`.

- `upstream/` is a git submodule of [Beautiful UI](https://github.com/slev12397/beautiful-ui) pinned to `d89776f300474b904958b28c414a50855bfbc181`. Its `package.json` is never installed and its files are never edited. Changes go in `patches/`.
- This app has its own dependencies in `package.json`, locked in the workspace `pnpm-lock.yaml`. It has only what the fixtures need, and not the paid icon package.
- Each fixture imports upstream's `app/globals.css` and the component file directly, never upstream's registry.
- Inter and JetBrains Mono are served from local files (`src/fonts.css`).

## Fixture routes

| Route | Component | Dataset |
|---|---|---|
| `search-list/?theme=light` or `?theme=dark` | SearchList | `tests/components/search-list/dataset.ts` |
| `records-table/?theme=light` or `?theme=dark` | RecordsTable, in the TABLE-01 and TABLE-02 stage (`tests/components/records-table/stage.css`) instead of the demo frame | `tests/components/records-table/dataset.ts` |

The theme parameter is `light` (the default) or `dark`. Any other value shows an error.

## Commands

Clone with `git clone --recurse-submodules`, or run `git submodule update --init` in an existing clone.

| Command | What it does |
|---|---|
| `pnpm --filter beautiful-ui-reference build` | Production build to `dist/`. The root `pnpm build` runs it too |
| `pnpm --filter beautiful-ui-reference preview` | Serve the production build locally |

Tests always use the production build, served by the test server at `/reference/`, so React Strict Mode cannot change callback counts. The development server (`dev`) is for looking only.
