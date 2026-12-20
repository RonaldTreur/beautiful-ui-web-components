# 0002 · The React reference app

- **Status:** accepted
- **Date:** 2026-12-20
- **Issue:** #2
- **Kind:** decision

## Context

Ports are compared against upstream Beautiful UI at `d89776f`. Upstream is a Next.js site that is never installed. The plan (section 2 step 1, P01) asks for a standalone Vite, React and Tailwind v4 app with its own lockfile, and for fixtures that render the same pixels on every clean run. This record covers the choices the plan leaves open.

## Decision

- **Checkout.** Upstream is a git submodule at `apps/reference/upstream`, pinned to `d89776f300474b904958b28c414a50855bfbc181`. CI checks out submodules. Changes to upstream files would go in `apps/reference/patches/` as `.patch` files. There are none yet.
- **Dependencies.** `apps/reference` is the workspace package `beautiful-ui-reference`, locked in the workspace `pnpm-lock.yaml`. React, React DOM, Tailwind and `shadow-plugin` are pinned to the versions in upstream's own `package-lock.json` (19.2.7, 4.3.3 and 2.1.0). Only what the SearchList fixture needs is installed. Later fixtures add their own dependencies.
- **Imports.** Each route imports upstream's `app/globals.css` and the component file directly. Upstream's `@/` alias resolves to the submodule root. Upstream's registry, which imports all 27 entries, is not used.
- **Tailwind sources.** Tailwind's automatic source detection runs from `apps/reference`, so it scans the whole upstream tree as upstream's own build does. The generated CSS is then a superset of what any one fixture uses, the same as on upstream's site. Vite's PostCSS config search is turned off, so upstream's `postcss.config.mjs` is never read.
- **Fonts.** Upstream loads Inter and JetBrains Mono through `next/font/google` with the weight axis only. Its `subsets: ["latin"]` option picks only the faces Next.js preloads. The generated CSS still declares every subset Google Fonts returns, each with its unicode-range. The reference declares the same faces in the same order, under the plain family names `Inter` and `JetBrains Mono`. Inter has latin, latin-ext, cyrillic, cyrillic-ext, greek, greek-ext and vietnamese. JetBrains Mono has the same without greek-ext. The files come from the pinned Fontsource packages and are served from the reference build. They are the same font versions Google serves (Inter v21, JetBrains Mono v24), but not byte-identical to the files Google sends to next/font's user agent. On 2026-12-20, Latin text at 12, 13, 14 and 20px in weights 400, 500 and 600 rendered pixel-identical in Chromium from Google's Inter file and from Fontsource's. The unicode ranges are copied from Google's response, not Fontsource's. They differ in one place: Google's JetBrains Mono latin-ext face runs to U+20C4, Fontsource's to U+20C0. Neither family's files contain a glyph for U+20C0–U+20C4, so the range only decides which face the browser asks first, and the text falls back the same way it does on upstream. `--font-inter` and `--font-mono-face` are set on `<body>`, where `next/font` puts them. Feature settings come unchanged from `globals.css`. The size-adjusted fallback face that `next/font` generates is left out, because tests wait for the real faces.
- **Routes.** One HTML page per fixture, built as a multi-page Vite app with relative URLs. The test server mounts the build at `/reference/`, so the SearchList fixture is `/reference/search-list/?theme=light` or `?theme=dark`. The theme sets the `dark` class on `<html>`, as upstream does. An unknown theme shows an error instead of a fallback.
- **Frame.** The component sits in a panel that copies upstream's demo surface in `components/site/Showcase.tsx`: canvas colour, hairline ring, 12px padding, 14px corners and a centred column at most 480px wide.
- **Production only.** Tests use the production build, never the development server, so React Strict Mode cannot double callbacks. The root `pnpm build` builds the reference after the package.
- **Stability check.** The repeat-render test opens each theme twice in new browser contexts at 1280 × 800 and a device scale factor of 1, loads both font families, and compares the PNG bytes of the two screenshots. It runs in Chromium only. Requests to any other origin are blocked and fail the test.
- **Tested versions.** Playwright 1.66.1 with Chromium 161.0.8219.4, Firefox 162.0.1 and WebKit 27.2. The reference was verified on macOS 27.2.1 (arm64), and CI runs on `ubuntu-latest`. Screenshots are compared within one run in one browser, never against images from another platform. Playwright's WebKit build differs by operating system, so record the platform with any WebKit result. A Playwright upgrade changes these versions and needs a new record.
- **Datasets.** A dataset is a TypeScript module, `tests/components/<name>/dataset.ts`, exporting named, read-only datasets. Its expected outcomes are written out by hand in `expected.ts` beside it. The route copies the arrays it passes to upstream, whose props are mutable types.

## Rationale

A submodule keeps upstream's files byte-for-byte and its commit visible in the tree. Matching upstream's dependency versions avoids differences that come from the toolchain instead of the component. Fontsource ships the same files Google Fonts serves, under the OFL, so no test needs the network. A plain `?theme=` parameter keeps one stable URL per fixture without a router. Comparing bytes is stricter than a pixel tolerance, and a tolerance would hide nondeterminism.

## Regression check

- `tests/components/search-list/reference.spec.ts`:
  - In all three engines, the five initial results appear in order and the other two items are found by filtering.
  - Every expected subset of both families has a face that loads from the local build. The test checks this with its own sample glyph per subset, not by reading the stylesheet.
  - Unknown themes are refused.
  - Every test runs in a new context that blocks and fails on requests to other hosts.
  - In Chromium, the DevTools protocol confirms that sample text from every subset renders in Inter, and in JetBrains Mono for a probe field. Each sample is a glyph the font file contains, checked against the files' cmap tables. A missing glyph shows only on Linux, where Chromium falls back to an installed font such as Unifont. On macOS, Chromium can report the primary font for a glyph that no installed font has.
  - In all three engines, U+20C4 reaches a face of both families, because Google declares latin-ext up to and including U+20C4. Neither file has that glyph, on upstream or here, so it is not part of the glyph check.
  - In Chromium, the two renders of each theme are identical.
- `tests/tooling/reference-pin.spec.ts`:
  - The submodule is pinned to `d89776f` and unmodified.
  - Upstream has no `node_modules` or `.next` of its own.
  - The paid icon package is absent.
  - `patches/` holds only patches.
