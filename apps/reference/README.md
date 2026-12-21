# React reference

A small Vite, React and Tailwind v4 app that renders the pinned upstream Beautiful UI components on fixture pages. Ports are compared against it. It is never published, and nothing from it reaches `packages/ui/`.

- `upstream/` is a git submodule of [Beautiful UI](https://github.com/slev12397/beautiful-ui) pinned to `d89776f300474b904958b28c414a50855bfbc181`. Its `package.json` is never installed and its files are never edited. Changes go in `patches/`.
- This app has its own dependencies in `package.json`, locked in the workspace `pnpm-lock.yaml`. It has only what the fixtures need, and not the paid icon package. Upstream's Button atom, which ApprovalCard renders, needs `class-variance-authority`, `clsx` and `tailwind-merge`, at the versions upstream's lockfile pins.
- Each fixture imports upstream's `app/globals.css` and the component file directly, never upstream's registry.
- Inter and JetBrains Mono are served from local files (`src/fonts.css`).

## Fixture routes

| Route | Component | Dataset |
|---|---|---|
| `search-list/` | SearchList | `tests/components/search-list/dataset.ts` |
| `approval-card/` | ApprovalCard | `tests/components/approval-card/dataset.ts` |
| `records-table/` | RecordsTable, in the TABLE-01 and TABLE-02 stage (`tests/components/records-table/stage.css`) instead of the shared frame. It takes `theme` only | `tests/components/records-table/dataset.ts` |

Every route takes these query parameters. The first value of each is the default. Any other value shows an error.

| Parameter | Values | Effect |
|---|---|---|
| `theme` | `light`, `dark` | Sets upstream's `dark` class on `<html>` |
| `frame` | `default`, `constrained` | The fixture column is at most 480px wide, or 240px for a constrained host |
| `dataset` | Route-specific | SearchList: `seven`, `empty` or `repeated`. ApprovalCard: `three` |
| `resettable` | `false`, `true` | ApprovalCard only: upstream's `resettable` prop, which shows "Start over" once the answers are sent. Off by default, as the port has no such button (decision 0007) |

The fixture frame has `data-testid="fixture-frame"`, so screenshots can target it.

Upstream's SearchList has no callbacks. To replace its items as a host would, call `window.searchListFixture.setItems(items)`. It re-renders the same instance synchronously, so the query and focus are those a real re-render leaves.

The ApprovalCard route logs upstream's `onAnswerChange` and `onSubmitted` callbacks in its "Events" log, in the port's event shape: `answer-change {"questionIndex","answer"}` and `submitted {"answers"}`. Each entry is written when the callback runs, so its count and order are upstream's. To replace the questions as a host would, call `window.approvalCardFixture.setQuestions(questions)`, which re-renders the same instance synchronously.

## Commands

Clone with `git clone --recurse-submodules`, or run `git submodule update --init` in an existing clone.

| Command | What it does |
|---|---|
| `pnpm --filter beautiful-ui-reference build` | Production build to `dist/`. The root `pnpm build` runs it too |
| `pnpm --filter beautiful-ui-reference preview` | Serve the production build locally |

Tests always use the production build, served by the test server at `/reference/`, so React Strict Mode cannot change callback counts. The development server (`dev`) is for looking only.
