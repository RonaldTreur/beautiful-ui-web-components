# 0006 · Checking the packed package as a host loads it

- **Status:** accepted
- **Date:** 2026-12-21
- **Issue:** #6
- **Kind:** decision

## Context

Plan P03, acceptance case BASE-02, section 3 ("Markup before definition") and the section 8 package checklist. The consumer tests loaded `packages/ui/dist/` from the workspace, so nothing showed that the archive a host installs works. The package had no `sideEffects` setting, and nothing checked one. The plan leaves "Early writes" open until BASE-02 runs and the first host is checked.

## Decision

### The consumer project

- `tests/consumer/install-package.ts` packs `packages/ui` with `pnpm pack` and installs the archive into `tests/consumer/`. That project declares no dependencies, and its `node_modules/` is removed before each install. Playwright's global setup runs the script before every test run, and `pnpm consumer:install` runs it alone.
- npm installs the archive, with `--no-save --no-package-lock --offline`. The committed `package.json` stays empty, the package is a real copy rather than a link into the workspace, and `--offline` proves it needs nothing from a registry. `pnpm add` always writes the manifest.
- The consumer pages and tests load only that installed copy. The type check of a consumer (`tests/consumer/tsconfig.json`) resolves the package from `tests/consumer/node_modules/` through its exports map. `pnpm typecheck` leaves those files out, because it runs before anything is packed.
- `tests/consumer/build-bundled.ts` builds `tests/consumer/bundled/` with Vite in production mode, minified, with relative URLs. `vite` is a root dev dependency for this, at the version the package builds with.

### BASE-02 with SearchList

SearchList has no attribute or property of its own. Its host contract is two methods. The inputs set before registration are therefore an attribute and a property every element has, and both matter to a component: `data-theme="dark"`, which the token stylesheet turns into the dark theme, and `hidden`, which the foundation keeps in force over the host's `display`. The later property write is `hidden = false`. An own property that hides a decorated accessor is covered by `tests/base/upgrade.spec.ts` (decision 0003).

The plain load-order page runs each step from a button, so the state before definition can be checked and read. Its data step takes items one per line, waits for `customElements.whenDefined()` and calls `setItems()`. The test enters the SearchList dataset there, because a plain page cannot import the TypeScript dataset. The bundled host imports the dataset itself.

### Early writes

The README documents the plan's working default: attributes any time, a component's own properties and methods after `customElements.whenDefined()`. BASE-02 passes with that sequence in a plain page and in a bundle. The plan's "Early writes" decision stays open: it also needs to know when the first host assigns properties relative to loading the module.

### sideEffects

`sideEffects` lists `./dist/**/*.js` and `./dist/**/*.css`. Every entry registers elements when it runs, and once there are several components the build moves shared code, which can hold element classes, into `dist/chunks/`. The chunk names do not say which hold registrations, so every module is listed. Stylesheets are listed so a bundler keeps `import 'beautiful-ui-web-components/fonts.css'`. Declarations and source maps are not code a bundler runs.

Checked with Vite 8: with `"sideEffects": false`, or with a list that names only `./dist/index.js`, the bundled host's `import 'beautiful-ui-web-components/components/search-list'` is dropped and the element is not defined until the aggregate entry loads.

### Entry sizes

`scripts/entry-sizes.ts` (`pnpm sizes`) measures each entry in the exports map: a module entry with every module it imports statically, a stylesheet as itself. Each file is compressed on its own, with gzip at level 9 and brotli at quality 11, as a server sends it. Font files are not counted, because a page loads only the subsets its text uses. `tests/tooling/entry-sizes.spec.ts` measures the installed copy and attaches the table to the test report as `entry-sizes.md`, with one annotation per entry.

## Rationale

Testing the archive catches what testing the workspace cannot: a file missing from `files`, a wrong exports target, a path that only resolves inside the repository. A production bundle is where a wrong `sideEffects` setting shows, so BASE-02 runs there too. Naming every module in `sideEffects` gives up tree-shaking inside the package. Unused components are already left out by importing individual entries.

## Regression check

`tests/consumer/` in Chromium, Firefox and WebKit: `search-list.spec.ts` (the individual entry in a plain page, the shared focus ring, the keyframe animation, fonts from a nested URL), `load-order.spec.ts` (BASE-02 in a plain page and in a bundle) and `smoke.spec.ts` (the aggregate entry registers exactly the supported list). `tests/tooling/package-contents.spec.ts` checks the packed file list and that `sideEffects` covers every packed module and stylesheet. `tests/tooling/declarations.spec.ts` compiles a consumer against the installed declarations.
