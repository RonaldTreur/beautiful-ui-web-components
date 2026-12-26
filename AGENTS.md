# Instructions for AI agents

Read the section of `beautiful-ui-migration-plan.md` that your issue links to before you write code. The plan's "Decisions made" table is settled. Do not reopen it in an issue.

## Hard rules

- Never install upstream's `package.json`. The reference app in `apps/reference/` has its own dependencies and lockfile.
- The upstream reference is frozen at commit `d89776f300474b904958b28c414a50855bfbc181`. Do not update it.
- Never add the paid Central Icons package or its files. SidebarNav uses a free set.
- Nothing from React, Next.js or Tailwind may reach the published package in `packages/ui/`.
- Keep the upstream MIT notice with ported code.
- No real credentials, customer data or production data in code, tests or fixtures. Use synthetic values.
- The library is generic and will be public. Never name or describe a private host application in code, docs, issues, pull requests or commit messages. An API or default must suit any host.
- Never update a screenshot or expected result only to make CI pass. Fix the cause, or record the difference in `docs/decisions/`.

## Porting rules

- Statements about upstream behavior in the plan come from reading source. Confirm them in a browser before relying on them.
- Mark each reference behavior match, fix or drop before approving its baseline. Fix behavior that loses or misreports data the host needs. Also fix focus that is lost, a control without an accessible name and a failure of the automated accessibility check, contrast included. Record each fix in `docs/decisions/`. Copy other visual and timing quirks as they are.
- A list of data shows a blank entry under a fallback name. Options that the host writes itself, such as questions or fields, are rejected with a `TypeError` when a label is blank.
- Build the static structure once in `render()`. Apply later changes through named, targeted update methods.
- Never clear and re-append an interactive list. Never recreate a node that holds focus, a caret or pointer capture.
- State the identity rule for each list before porting it.
- Export a map from event names to `CustomEvent<Detail>` types and extend `BaseComponentElement<YourEventMap>`. The base types `emitEvent`, `addEventListener` and `removeEventListener` from that map.
- Name domain events so they cannot be mistaken for native ones. Never emit `copy`, `change`, `input` or `submit` as custom events.
- Assertions use roles and accessible names. Keep exact DOM structure and class names out of tests.
- Each dataset and its expected outcomes exist once, under `tests/components/<name>/`. The reference route and the catalog page both import it.

## Conventions

- Web Components extend `BaseComponentElement` and follow its decorators. Do not add decorators or a reactivity layer.
- One folder per component: `bui-<name>.ts`, `bui-<name>.html`, `bui-<name>.css`, `index.ts`.
- TypeScript without `any`. Parse input where it enters, and trust types after that.
- Tabs, single quotes, small files.
- Plain semantic CSS in `rem` and `em`. No Tailwind, no reset package, no utility classes.
- Design tokens in three tiers with the library-qualified form: `--global-bui-*`, `--theme-bui-*`, `--component-bui-*`. Raw values live only in global tokens. Put defaults at the point of use, not on the host element.
- pnpm workspaces, no Nx.
- Chromium, Firefox and WebKit must all pass.

## Decisions and questions

- Record a new decision or a documented difference from upstream in `docs/decisions/`.
- If an issue cannot be built as written, say so on the issue and stop. Do not guess at scope.
