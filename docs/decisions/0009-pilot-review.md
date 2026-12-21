# 0009 · Pilot review: the owner's decisions

- **Status:** accepted
- **Date:** 2026-12-21
- **Issue:** #11
- **Kind:** decision

## Context

Plan P07. The pilot is done: SearchList ([0005](0005-search-list.md)) and ApprovalCard ([0007](0007-approval-card.md)) are ported, the RecordsTable column menu and column resize are prototyped ([0008](0008-column-menu-overlay-and-column-resize.md)), the packed package is checked as a host loads it ([0006](0006-packed-package-consumer.md)), and the CredentialSetup host contract is sketched ([credential-setup-api](credential-setup-api.md)).

The owner answered the open questions on 21 December 2026. This record holds the answers. The migration plan's "Decisions made" table and `AGENTS.md` carry the ones that later issues rely on.

The owner chose to continue without the pilot report that issue #11 describes. Entry sizes are in decision 0006. Time per pilot issue, an estimate for each remaining component and a proposed order for the last 18 were not prepared, so the plan's full planning range still stands.

## Decision

### Recorded fixes

| Group | Decision |
|---|---|
| Data fixes in SearchList and ApprovalCard (decisions 0005 and 0007) | Accepted as a group. They follow the fix policy. |
| Accessibility fixes: focus that fell to the page, controls and groups without an accessible name, hidden questions that kept focus, the counter under reduced motion | Accepted, and made policy. A later component makes such fixes and records them without a new decision. |
| Three colours changed to pass the AA contrast check: SearchList's empty-message hint, ApprovalCard's Continue and Send text in the dark theme, its sent message in the light theme | Accepted as recorded differences from upstream. |
| RecordsTable column menu: focus moves into the menu when it opens, Escape closes it and returns focus to the header, the menu stays open and follows its header while the table scrolls | Accepted for the full RecordsTable port. |

### Plan decisions

| Decision | Answer |
|---|---|
| Form integration | Keep native controls inside the component. Components are not form-associated. |
| Distribution | Browser-ready ES modules only. |
| Early writes | Attributes work before definition. A component's own properties and methods wait for `customElements.whenDefined()`. |
| LoadingState video | The host supplies it. The package ships none. |
| License | MIT. |
| Upstream after release | Follow upstream. How often is decided at the first release. |
| PromptBar shader | Port the behavior first. Investigate the shader for a fixed, short time, then bring the result and the cost to the owner. |
| Next milestone | The eight remaining first-order components, simplest first: StreamingText, ThinkingState, LoadingState, ApprovalExpired, ToolChips, SidebarNav, ChatComposer, PromptBar. |

### API details

| Question | Answer |
|---|---|
| `result-selected` on SearchList carries `query` beside `item` and `index` | Keep it. |
| Blank labels: SearchList shows a fallback name, ApprovalCard's `setQuestions()` throws | Both stand, as one rule. A list of data shows a blank entry under a fallback name. Options that the host writes itself are rejected with a `TypeError`. |
| Where the `addEventListener()` typing lives, which each component repeats today | In `BaseComponentElement`, as a type-only parameter with a default. When this is done, relative to copying the base class back to the skill (issue #10), is still open. Until then the block stays in each component. |

### CredentialSetup

The numbers are those of the sketch's open questions.

| # | Question | Answer | Effect on the sketch |
|---|---|---|---|
| 1 | Submission boundary | The `connectHandler` property | As sketched. It is an accepted exception to "callback props become events", because it keeps the values out of events. |
| 2 | Field count | Any number of fields | As sketched. Tested with one, two and three. |
| 3 | Focus after success and Cancel (CRED-R12) | Move focus to Replace keys | The proposed fix is approved. |
| 4 | Leaving the document | Empty the inputs and abandon a check in flight | As sketched. |
| 5 | Removing a connection | Stays outside the component | As sketched. The host calls `showDisconnected()`. |
| 6 | Masking while typing | A per-field option, clear by default | **Changes the sketch.** A field definition gains an option that makes it a masked field with a show and hide control. A field without it looks as upstream's does, so the paired screenshots hold. The option's name is set when the port is built. |
| 7 | Slack's mark in the catalog | A neutral logo | The logo's area is a recorded screenshot difference. The repository holds no third-party trademark. |
| 8 | Replace events | Keep all three events | As sketched. |
| 9 | Whitespace | Always trim | As sketched. No option. |
| 10 | Errors from host code | Report a fixed message | **Changes the sketch.** When `recognize`, `check` or `connectHandler` throws, the component reports a new error that names the function and does not carry the original message or error. |
| 11 | Cancel while checking | No Cancel button | As sketched. The host settles the promise on its own timeout, or aborts with `showConnected()` or `showDisconnected()`. |
| 12 | Reusing an element | A new element for each connection | As sketched. |

## Rationale

The accessibility fixes recur in every component, so a policy saves one decision per component and keeps the catalog's automated check meaningful. The CredentialSetup answers keep the component small: each declined feature (a Disconnect action, a Cancel button, an untrimmed option, a reusable element) can be added later without breaking a host, and none can be removed later without doing so. The two changes to the sketch both reduce the ways a secret can be exposed, on screen and in error reports.

## Regression check

None. This record adds no code. Each decision is checked by the tests of the issue that implements it.
