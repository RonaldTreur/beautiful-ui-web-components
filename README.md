# Beautiful UI web components

Browser-native custom elements with semantic CSS, ported from the React components of [Beautiful UI](https://github.com/slev12397/beautiful-ui) (MIT, pinned at commit `d89776f`). No React, Next.js or Tailwind at runtime.

**Status:** the workspace, build and CI are in place. No components are supported yet. The library is generic and will be published as open source.

## Commands

You need Node 24.11 or later and pnpm 10. CI uses the Node version in `.node-version`. Run `corepack enable` once to get the pnpm version pinned in `package.json`.

| Command | What it does |
|---|---|
| `pnpm install` | Install the workspace dependencies |
| `pnpm exec playwright install chromium firefox webkit` | Download the three test browsers, once per Playwright version |
| `pnpm build` | Build `packages/ui` to browser-ready ES modules and type declarations in `packages/ui/dist/` |
| `pnpm typecheck` | Type-check the package, its build scripts and the tests |
| `pnpm lint` | Run ESLint and check that `supported-components.json` matches the aggregate entry |
| `pnpm test` | Run the Playwright tests in Chromium, Firefox and WebKit. Run `pnpm build` first. Set `BUI_TEST_PORT` (default 4380) to run two checkouts at once |
| `pnpm verify <component>` | Type check, lint, build and test. For now it runs the full suite for any component |

CI runs the same steps on every pull request and on `main`.

## Layout

| Path | Contents |
|---|---|
| `packages/ui/` | The published package `beautiful-ui-web-components` (private until a release) |
| `packages/ui/supported-components.json` | The single list of supported components. Only listed components are built and published |
| `apps/` | The reference and catalog apps, once they exist |
| `tests/` | Playwright tests and the pages they load |
| `docs/decisions/` | Decisions and documented differences from upstream |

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

The design and behavior come from Beautiful UI by Shane Levine, used under the MIT license. The upstream license notice is kept with the ported code.
