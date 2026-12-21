# Catalog

Pages that show the components, built with the package's own library settings. Never published, and nothing in `packages/ui/` imports from here. For now it holds one prototype. The per-component catalog pages come in milestone M1.

## Pages

| Path | What it shows | Dataset |
|---|---|---|
| `prototypes/records-table/` | The RecordsTable prototype: one column menu and one draggable column edge in a scrolling host inside a transformed ancestor. Not shipped and not on the supported list. Decision 0005 records what it settles | `tests/components/records-table/dataset.ts` |

## Commands

| Command | What it does |
|---|---|
| `pnpm --filter beautiful-ui-catalog build` | Builds each page's script to `dist/`. The root `pnpm build` runs it too, after the package |
| `pnpm --filter beautiful-ui-catalog typecheck` | Type-checks the pages and the build script |

The pages link the package's `dist/` and the shared test stylesheets by relative URL, so serve the repository root. The test server does: the prototype is at `/apps/catalog/prototypes/records-table/`.
