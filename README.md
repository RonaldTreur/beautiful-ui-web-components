# Beautiful UI web components

Browser-native custom elements with semantic CSS, ported from the React components of [Beautiful UI](https://github.com/slev12397/beautiful-ui) (MIT, pinned at commit `d89776f`). No React, Next.js or Tailwind at runtime.

**Status:** the workspace, build, CI, React reference, catalog, design tokens, fonts and shared style foundation are in place. Supported components: SearchList (`<bui-search-list>`). The library is generic and will be published as open source.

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
| `pnpm verify <component>` | Type check, lint, build and test, such as `pnpm verify search-list`. It refuses a component that has no source or test folder. For now it runs the full suite |

CI runs the same steps on every pull request and on `main`.

## Layout

| Path | Contents |
|---|---|
| `packages/ui/` | The published package `beautiful-ui-web-components` (private until a release) |
| `packages/ui/supported-components.json` | The single list of supported components. Only listed components are built and published |
| `packages/ui/src/styles/` | Design tokens, the shared foundation component stylesheets import, and the rules they follow ([README](packages/ui/src/styles/README.md)) |
| `apps/reference/` | The React reference: the pinned upstream checkout and fixture routes ([README](apps/reference/README.md)) |
| `apps/catalog/` | One page per supported component: the demo, the test fixture and the documentation example ([README](apps/catalog/README.md)) |
| `tests/` | Playwright tests and the pages they load |
| `tests/components/<name>/` | Each component's dataset, expected outcomes, paired scenarios, port checks and screenshot comparisons |
| `tests/drivers/` | Drivers that let one scenario run against both the React reference and the catalog |
| `docs/decisions/` | Decisions and documented differences from upstream |

## Styles in a host page

Components carry their own defaults and work without any stylesheet. A host page loads these from the package to get the shipped fonts, light and dark regions, and restyling through tokens:

```html
<link rel="stylesheet" href="…/beautiful-ui-web-components/dist/fonts/fonts.css">
<link rel="stylesheet" href="…/beautiful-ui-web-components/dist/styles/tokens/global.css">
<link rel="stylesheet" href="…/beautiful-ui-web-components/dist/styles/tokens/theme.css">
```

Set `data-theme="light"` or `data-theme="dark"` on any container. Without `fonts.css`, text falls back to the system fonts. The [styles README](packages/ui/src/styles/README.md) explains the tokens and how to restyle.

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
