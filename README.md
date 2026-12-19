# Beautiful UI web components

Browser-native custom elements with semantic CSS, ported from the React components of [Beautiful UI](https://github.com/slev12397/beautiful-ui) (MIT, pinned at commit `d89776f`). No React, Next.js or Tailwind at runtime.

**Status:** planning is done and the pilot is about to start. There is nothing to install or run yet. The library is generic and will be published as open source.

## Read first

| File | For |
|---|---|
| [`beautiful-ui-migration-plan.md`](beautiful-ui-migration-plan.md) | Scope, decisions, pilot, architecture, styling, testing, backlog and release |
| [`AGENTS.md`](AGENTS.md) | Rules for AI agents working in this repository |

## How the work runs

- The pilot (milestone M0 in the plan) is split into GitHub issues.
- Each issue is one mergeable slice that passes CI.
- All 27 components are in scope. After the pilot, the nine that a first host application needs are ported first.

## Credits

The design and behavior come from Beautiful UI by Shane Levine, used under the MIT license. The upstream license notice is kept with the ported code.
