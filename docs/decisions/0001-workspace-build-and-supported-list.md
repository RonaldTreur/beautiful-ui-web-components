# 0001 · Workspace, package build and supported list

- **Status:** accepted
- **Date:** 2026-12-20
- **Issue:** #1
- **Kind:** decision

## Context

Every later issue needs a build, a test runner and CI. The plan fixes pnpm workspaces without Nx, Vite library mode, standard decorators and one supported-components list. This record covers the choices the plan leaves open.

## Decision

- **Toolchain.** Node 24.11 or later, the minimum that Babel 8 accepts on the 24 line. CI uses the version in `.node-version`. pnpm from the root `packageManager` field, Vite 8, TypeScript 6.0. TypeScript stays on 6.0 because typescript-eslint does not yet support 7.
- **Decorators.** Vite 8 strips TypeScript with Oxc, which leaves standard decorators and `accessor` in the output, and browsers cannot parse them yet. A post-transform plugin in `packages/ui/build/library-config.ts` lowers them with Babel's decorators plugin, `version: '2023-11'`. `experimentalDecorators` stays off.
- **Declarations.** `scripts/build-declarations.ts` runs the TypeScript compiler with `tsconfig.build.json`, rooted at the public entries. Only those entries and what they import get `.d.ts` files. No declaration bundler.
- **Entries.** `src/index.ts` builds to `dist/index.js`. Each component on the supported list builds from `src/components/<name>/index.ts` to `dist/components/<name>/index.js`, exported as `beautiful-ui-web-components/components/<name>`. Shared code goes to `dist/chunks/`. A component folder that is not on the list is neither built nor packed, so work in progress cannot become a public subpath. The subpath is provisional until the release checklist freezes the public API.
- **Supported list.** `packages/ui/supported-components.json` is a JSON array of component folder names, such as `"search-list"`. The tag is `bui-<name>`. The aggregate entry has exactly one line per listed component: `export * from './components/<name>/index.js';`. The entry may contain nothing else apart from comments and `export {};`. `pnpm lint` runs `check:supported`, which fails when the list, the aggregate entry and the component folders disagree, or when the entry contains any other statement. The build runs the same check before it writes to `dist`, so a standalone `pnpm build` cannot ship a component the list does not name.
- **Build probe.** The aggregate entry is empty until a component is supported, so it cannot show that decorators compile. `tests/build/probe/` holds a test-only element that uses every decorator of the vendored base class. Playwright's global setup builds it with the same library settings, and a test runs it in all three engines. It is never shipped.
- **Lint.** ESLint with typescript-eslint and `@stylistic` enforces no `any`, tabs, single quotes and semicolons. The vendored `base-component.ts` is exempt from `no-explicit-any` and `no-unused-expressions` while it is an unmodified copy.
- **Test server.** A small Node server (`tests/support/static-server.ts`) serves only `packages/ui/dist/` and `tests/` over HTTP, so pages load modules as on a real site. Playwright always starts it, because a server already on the port could be serving another checkout. The run counts as ready only when this server prints that it is listening. A URL check would accept any server that answers there. If the port is taken, the server exits and the run fails. `BUI_TEST_PORT` picks a different port.
- **Retries.** Playwright runs with no retries, so an unstable test fails instead of passing on a second try.

## Rationale

Babel names the decorator spec version the plan asks for. esbuild also lowers decorators, but it does not pin a spec version. The JSON array is the smallest list format that every release check can read. Fields such as "needed by the first host" can be added later by changing it to objects. Running the check as part of lint puts it in CI and in `pnpm verify` without a separate step.

## Regression check

- `tests/build/probe.spec.ts`: decorators, `accessor`, `?raw` and `?inline` work in Chromium, Firefox and WebKit.
- `tests/consumer/smoke.spec.ts`: the built aggregate module loads in a plain HTML page and defines every supported tag.
- `tests/tooling/supported-components.spec.ts`: the list check reports each kind of disagreement. The public entries follow the list, and they refuse a stale aggregate entry.
- `tests/tooling/package-contents.spec.ts`: the packed package holds the aggregate entry and exactly the supported components.
