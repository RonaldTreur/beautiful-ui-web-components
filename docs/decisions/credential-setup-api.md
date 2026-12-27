# CredentialSetup · host contract sketch

- **Status:** reviewed by the owner on 2026-12-21. The answers to the 12 open questions are in [decision 0009](0009-pilot-review.md), which this sketch is read together with.
- **Date:** 2026-12-20
- **Issue:** #9
- **Kind:** decision
- **Upstream:** [`components/primitives/CredentialSetup.tsx` at d89776f](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/CredentialSetup.tsx)

The issue gives this record its file name, so it has no number. The port is `bui-credential-setup`, recorded in [decision 0028](0028-credential-setup.md).

## Context

Upstream is a demo that accepts no props. Its only parameter, `variant`, is ignored (line 88). It connects one fixed tool by hand. It has two fields, a bot token and a signing secret, and one Connect button. A value pasted into the wrong field is recognised by its shape and moved to the right field, with a note. Connect runs fixed local checks and then a fake 1600 ms verification. On success the form folds away and shows the two keys, masked. A timer script plays this on a loop until the first pointer or key event.

A real host has to supply everything the demo hard-codes. Plan section 3 also requires that credential values stay out of reflected attributes, composed public event logs, screenshots and stored fixtures, and that the submission boundary is owned by the host.

### How the upstream behavior was checked

The behaviors below come from reading the source. The ones marked *seen* were also confirmed on 2026-12-20 in Chromium, Firefox and WebKit (Playwright 1.66.1), with two instances of a throwaway build of the upstream file on one page. The reference app does not install `class-variance-authority`, `clsx` or `tailwind-merge` yet, which `Button` needs, so the fixture issue has to add them. In Firefox, a paste event made by a script did not trigger the automatic move, so tests have to paste for real.

## Decision

### Threat model

The contract protects against accidental exposure: DOM serialization, session-replay and analytics tools that record attributes or event details, console logging of events, and test artifacts. It does not protect against a hostile script on the same page. Such a script can read an open shadow root's inputs directly. Keeping secrets away from hostile scripts is the host's job, for example with a content security policy.

### Inputs

| Input | How it is passed | Notes |
|---|---|---|
| Service name | Attribute `service`, string | Used in the default labels: "Connect {service}", "{service} connected", "Open {service}", "Checking with {service}…". Absent: the labels leave the name out. |
| Setup link | Attribute `setup-href`, URL | The "Open {service}" link, opened in a new tab with `rel="noreferrer"` as upstream does. Only `https:` and `http:` are accepted. Otherwise the link is hidden and one warning is logged. |
| Logo | Slot `logo` | Upstream shows an 18 px tool logo. No fallback. |
| Fields | Method `setFields(fields)` | See below. Before it is called, the form has no fields and Connect does nothing. |
| Labels | Method `setLabels(partial)` | The plan's single labels override. It covers the heading in both states, the link, Connect, Cancel, Replace keys, the checking status, the default move note, the default empty-field message, the generic check-failure message and the generic failure message. The library-wide shape is not settled (see "Not decided here"). |
| Submission handler | Property `connectHandler` | See "Submission boundary". |
| Saved state | Methods `showConnected(hints)` and `showDisconnected()` | See "State". |

There is no attribute, property or method that writes a credential value into the component. The component never has a reason to show a saved secret again.

A field definition:

```ts
interface CredentialField {
	/** Identity. Unique and not empty. The key in values, hints and errors. */
	readonly name: string;
	readonly label: string;
	/** Where to find the value, shown beside the label. Upstream: "OAuth & Permissions". */
	readonly where?: string;
	readonly placeholder?: string;
	/** True when a pasted value belongs in this field. Receives the pasted text, trimmed. */
	readonly recognize?: (value: string) => boolean;
	/** A display-safe message when the value is not acceptable, or null. Receives the trimmed value, which may be empty. */
	readonly check?: (value: string) => string | null;
	/** The note shown after a value was moved here. Default: the move-note label. */
	readonly movedMessage?: string;
}
```

**Identity rule for the field list.** A field is identified by `name`. `setFields` throws a `TypeError` for a duplicate or empty name. Replacing the list keeps the input node, the value and the focus of every name that survives, removes the others, and adds new ones in the given order. The masked list in the connected view uses the same rule. Calling `setFields` during a check aborts that check (see "Cancellation").

**Moving a pasted value.** On a paste, the trimmed text is offered to each field's `recognize` in list order. The first match wins, as upstream checks the token before the secret. If the match is another field, the paste is cancelled, the trimmed value replaces that field's content, its error clears, its note shows, and it takes focus. Otherwise the paste goes ahead natively. During a check nothing moves. Only a paste moves a value. Typing or dropping text never does.

**Local checks.** Connect trims the values and runs every field's `check`. A field without `check` only has to be non-empty, and an empty one gets the default empty-field label. All messages show at once and the first invalid field in list order takes focus, as upstream does. The checks are synchronous and see one value each. Upstream's checks for Slack's token and secret formats belong in the host or the fixture, not the library.

**Single-line values.** Each field is an `<input type="text">`, as upstream's are, so a value holds no line break.

**Whitespace.** Values are trimmed before recognising, checking and submitting, as upstream does (lines 42, 49, 111 and 120). Whether a host needs a value kept exactly as entered is Q9.

**Host code that sees values before submission.** `recognize` and `check` are host code, and they receive credential text before any Connect press, including pasted text that is never submitted. They are part of the host's trusted code, like `connectHandler`, and should not store, log or send what they receive.

**Host code that throws.** A `recognize` that throws counts as no match. A `check` that throws counts as an invalid field with the generic check-failure label. A `connectHandler` that throws, rejects, or returns anything other than a promise of a valid `ConnectResult` counts as `rejected` with the generic failure label, and the values are kept. Whether the component also reports such an error is Q10.

### Submission boundary

The host assigns one function:

```ts
type ConnectHandler = (
	values: Readonly<Record<string, string>>,
	context: { readonly signal: AbortSignal },
) => Promise<ConnectResult>;

type ConnectResult =
	| { readonly status: 'connected'; readonly hints: Readonly<Record<string, string>> }
	| {
			readonly status: 'rejected';
			readonly fieldErrors?: Readonly<Record<string, string>>;
			readonly message?: string;
	  };
```

- `connectHandler` is the only submission operation. The component calls it once per Connect press, after the local checks pass. `values` is a new frozen object of the trimmed values, keyed by field name. The component keeps no reference to it.
- Between the call and the result, the component is checking: the fields are read-only, Connect is `aria-disabled` and ignores presses, and the checking status shows.
- `connected`: the component empties every input, shows the connected view with the `hints` exactly as given, inserted as text, and emits `credentials-connected`. A hint is display text that the host builds, for example the last four characters from its server. A field without a hint shows an empty value. Upstream's `xoxb-••••••••3f9a` becomes a fixture hint.
- `rejected`: the fields become editable again and keep their values, so the user can correct them. Each `fieldErrors` entry for a current field shows under that field. `message` is a form-level error, which upstream has no place for. It shows in the status row as `role="alert"`. Entries for names that are not current fields, and empty strings, are ignored. If nothing is left to show, the generic failure label shows as the form-level error, so the user always learns that the connection did not succeed. Focus stays where it is, as upstream does.
- With no handler assigned, Connect runs the local checks, stays in the form and reports once with `console.error`.
- The component sets no timeout, and the user cannot cancel a check. The fields stay read-only until the promise settles or the host cancels (see "Cancellation"), so a host must settle the promise on success, on failure and on its own timeout. Whether the checking view needs a Cancel button is Q11.
- `connectHandler` is a plain property and is not bound to an attribute. Like every method in this contract, it exists only once the instance has upgraded, and a value assigned before that is not reapplied ([decision 0003](0003-base-component-element-fixes.md)).

**Display-safe text.** Every string that the host gives the component is inserted as text, shown as it is, and may appear in screenshots, screen-reader output and session recordings. That covers labels, hints, `check` messages, `fieldErrors` and `message`. None of them should contain a whole credential, so a host does not forward a service's error text unread. The component cannot enforce this.

**Why a handler and not an event.** A handler that returns a promise ties each result to the attempt that asked for it, with no request ID for the host to pass back, and a late result after an abort is ignored. It also keeps the values out of `event.detail`, which generic loggers serialize. The alternative that follows the plan's "callback props become events" rule is an event without values, plus a one-time `takeValues()` method and a `resolveConnect(requestId, result)` method. That is three pieces and a request ID that the host must pass back correctly (Q1).

### Events

All three carry no detail and are sent with the base class's `emitEvent`, so they bubble and are composed. They are safe to log. None is sent for a change the host made through a method.

| Event | When |
|---|---|
| `credentials-connected` | A `connectHandler` call resolved `connected`. Once per success. |
| `credentials-replace-started` | The user pressed Replace keys. |
| `credentials-replace-cancelled` | The user pressed Cancel while replacing. The saved credentials are unchanged. |

The component's own events never carry values. That guarantee covers only events the component sends. There is no event per keystroke, paste, move or local error.

The component does not change native events. `input`, `beforeinput` and `keydown` from the inner inputs are composed, so listeners outside the shadow root receive them, and their `data` and `key` carry the text. On 2026-12-20, in all three engines, a capture listener for `input` on `document` received a whole pasted string in one event. The same holds for any text input on a page. A host that records input events or runs session replay keeps this element out of that recording.

### State

| Owned by the host | Owned by the component |
|---|---|
| Whether credentials are saved, and their hints (`showConnected(hints)`, `showDisconnected()`) | The draft values. They exist only in the inner inputs' `value` properties, never in attributes or fields. |
| The field definitions, labels, service name, logo and setup link | The open view: form, checking or connected. Replacing is the form shown while hints exist. |
| Verification against the service, its timeout and its messages | The display of local check errors and of host errors, until the field is edited or the host resets the component |
| Storing, rotating and deleting the secrets | The move note, the fold animation and focus |
| Whether a pending check is still wanted | The checking state for the lifetime of one handler call |

- `showConnected(hints)` lets the host open the component already connected, which upstream cannot. It aborts a check, empties the inputs, clears every field error, the form-level error and the move note, and shows the hints.
- `showDisconnected()` returns to an empty form with no hints and so no Cancel button. Use it after the host deletes the saved credentials. It also aborts a check and clears every field error, the form-level error and the move note.
- A read-only `state` property reports `'form' | 'checking' | 'connected'`, and `hasSavedCredentials` reports whether hints exist.

**Connection identity.** One element shows one connection. Changing the `service` attribute only changes labels, and assigning a new `connectHandler` only affects the next Connect press. Neither cancels a check in flight, because frameworks often assign a new function on every render. To show a different connection, the host uses a new element. Whether one element must be reusable across connections is Q12.

**Cancellation.** The `signal` aborts and a late result is ignored in these cases. Each one ends in its own view:

| Cause | View afterwards |
|---|---|
| The element disconnects | The form, with the inputs emptied (Q4), shown when the element connects again |
| `setFields(fields)` | The form. Fields that survive keep their values, and new fields are empty |
| `showConnected(hints)` | The connected view with the new hints. The inputs are emptied |
| `showDisconnected()` | An empty form with no hints |

No `credentials-connected` event is sent for a result that arrives after an abort. Aborting stops nothing on the host's side, so the host may still finish the request on its server. The host reads `signal.aborted`, or listens for the signal's `abort` event, to learn that the component no longer wants the result.

**Values leave the component** when a check resolves `connected`, on Replace keys (which empties the form, as upstream does), on Cancel, on `showConnected`, `showDisconnected`, and on disconnect from the document (Q4).

### Form integration

The element is not form-associated. Credential values never enter an enclosing form's `FormData`, and its submit is prevented as upstream's is (`noValidate`, line 258). This fits the plan's working default for form integration. A host that must post through an HTML form reads the values in its handler.

### Demo behavior and what a real host controls

| Upstream demo | In the port |
|---|---|
| Storyboard timers (1400, 3200, 4400, 10000, 10400 ms) and the hand-over on the first pointer or key event (lines 152–168) | Dropped. In tests, browser automation types or pastes the values and presses Connect as a user would |
| Sample values `DEMO_TOKEN` and `DEMO_SECRET` (lines 30–31) | Removed. Fixtures build synthetic values (see "Fixtures, tests and screenshots") |
| Fake verification: a 1600 ms timer and the `slackAccepts` regex (lines 28, 64, 130–138) | `connectHandler`. The fixture implements the fake one |
| Slack's value shapes in `kindOf` and `problem` (lines 41–61) | Each field's `recognize` and `check`, supplied by the host |
| "Slack didn't recognise this token…" | `fieldErrors` in a rejected result |
| Masking from the saved values (line 66) | `hints` from the host |
| Slack logo, title, "Open Slack" link to `api.slack.com/apps`, field labels, "where" text and placeholders | `logo` slot, `service` and `setup-href` attributes, field definitions and labels |
| Cancel hidden while the demo plays (`!auto`, line 273) | Cancel shows whenever hints exist and no check runs |
| `variant` prop, ignored | Dropped |

### Reference behaviors

Match copies the behavior. Fix changes it and gets a `docs/decisions/` record when the port lands. Drop removes it from the component.

| ID | Behavior | Evidence | Mark |
|---|---|---|---|
| CRED-R01 | A recognised value pasted into another field moves there trimmed, replaces what was there, shows the move note and takes focus | Seen, real paste, three engines | Match |
| CRED-R02 | An unrecognised paste, or one of the field's own kind, is a native paste, untrimmed | Source, lines 187–193 | Match |
| CRED-R03 | Typing in the moved-to field hides the move note, and so does Connect. A field's error clears when that field is edited or receives a moved value. Errors on other fields stay | Seen (note on typing), source for the rest, lines 112, 123 and 194–198 | Match |
| CRED-R04 | Connect trims, checks all fields, shows every message and focuses the first invalid field without scrolling | Seen, three engines | Match |
| CRED-R05 | During a check, fields are read-only, Connect is `aria-disabled` at 50% opacity, a repeated submit is ignored and "Checking with …" shimmers in a `role="status"` | Seen (read-only, status), source for the rest | Match |
| CRED-R06 | A rejected check shows the field error and leaves focus where it was | Seen, three engines | Match. The message comes from the host |
| CRED-R07 | On success the heading changes in its `aria-live` region, the form folds and the summary unfolds, in 260 ms with `cubic-bezier(0.23,1,0.32,1)`. Notes open and close in 180 ms. A closing fold fades out in 120 ms | Source, lines 70–86 and 226 | Match. Timing copied as is |
| CRED-R08 | Replace keys empties the fields, keeps the saved summary for Cancel and focuses the first field on the next frame | Seen, three engines | Match |
| CRED-R09 | Cancel returns to the connected view with the old summary | Seen, three engines | Match. The draft is also emptied, which shows no difference |
| CRED-R10 | React writes each value into the input's `value` attribute | Seen, three engines | **Fix.** Values live only in the `value` property |
| CRED-R11 | After success, the inert folded form still holds both values in its inputs and attributes, and the component keeps the full saved values for masking | Seen, three engines | **Fix.** Inputs are emptied, and hints come from the host |
| CRED-R12 | Focus falls to `<body>` after success and after Cancel, because the focused control becomes inert | Seen, three engines | **Fix, proposed.** Focus moves to Replace keys when focus was inside the component. This is outside the data-only fix policy (Q3) |
| CRED-R13 | The fixed ids `p-cred-token` and `p-cred-secret` repeat with a second instance, whose labels then point at the first instance's inputs | Seen, three engines | **Fix.** Each shadow root scopes its own ids |
| CRED-R14 | The move note lowercases the field label ("your bot token") | Source, line 172 | Match through the fixture's `movedMessage`. The default label does not lowercase, because that breaks other languages and proper nouns |
| CRED-R15 | Text inputs show values in clear, with `autocomplete="off"` and `spellcheck="false"` | Source, lines 180–206 | Match (Q6) |
| CRED-R16 | The form is `noValidate`. Enter in a field submits | Seen | Match |
| CRED-R17 | Each note container is always the field's `aria-describedby` and is `aria-live="polite"`, even when empty | Source, lines 202 and 207 | Match |
| CRED-R18 | No reduced-motion handling for the folds or the shimmer | Source | Match for now (see "Not decided here") |
| CRED-R19 | Demo storyboard, hand-over, sample values, fake verification, Slack-specific rules and copy, `variant` | Source | **Drop** to the fixture or host |

### Fixtures, tests and screenshots

- **Datasets.** `tests/components/credential-setup/dataset.ts` holds the fixture's field definitions. These are upstream's labels, "where" text, placeholders and copies of upstream's `kindOf` and `problem` rules with upstream's MIT notice, plus the hints. Synthetic values are built at runtime from documented parts, for example `['xoxb', '000000', …].join('-')`, so the repository stores no whole credential-shaped literal. The paired reference scenarios need Slack-shaped values, because upstream's fixed rules reject anything else. Secret scanners also look for those prefixes. Catalog-only scenarios use a fictional service whose values match no real vendor's format.
- **Screenshots.** States with values in the fields are captured with Playwright's `mask` over the text fields, or with empty fields. Every other text in a screenshot comes from fixed fixture strings that contain no whole credential.
- **Event logs.** Logs record event names and details, which carry no values by design. The fixture's handler logs field names and value lengths, never the values.
- **Test output.** Only synthetic values ever reach these tests. How failure screenshots, traces and reports are handled for specs that enter values is left to the issue that builds the fixture.
- **Fixture controller.** The catalog page sets up the fields, labels, hints and a fake `connectHandler` that copies upstream's 1600 ms verification and its `slackAccepts` rule. None of it ships in `packages/ui`. The public API has no way to put a value into a field, so the catalog page cannot play upstream's timed storyboard by itself. In the shared scenarios, browser automation does the entry and the Connect press through real user actions, in both the reference and the catalog. The reference scenarios first hand control to the user with a pointer or key event, as upstream allows.

## Open questions for the owner

1. **Submission boundary.** A `connectHandler` property breaks the plan's "callback props become events" rule. Accept it, or require events plus `takeValues()` and `resolveConnect()`?
2. **Field count.** Upstream has exactly two fields. The sketch allows any number in order. Should the port support one to n fields, tested with one, two and three, or only upstream's two-field layout?
3. **Focus after success and Cancel (CRED-R12).** Approve the proposed fix, although it is not a data fix?
4. **Leaving the document.** The sketch empties the inputs and abandons a check in flight when the element leaves the document. Moving it in the DOM therefore loses a half-typed draft, and a check the host still completes shows as an empty form. Is that acceptable?
5. **Removing a connection.** Upstream's connected view offers only Replace keys. Does a host need a Disconnect action in the component, with its own event, or does that stay outside it?
6. **Masking while typing.** Upstream shows values in clear. Keep that, or use masked fields (`type="password"`) with a reveal toggle? Masked fields keep values out of screenshots by themselves, and they change the paired screenshots.
7. **Slack's mark in the catalog.** Paired screenshots need the Slack logo in the catalog fixture. May the repository use it, or use a neutral logo and record the pixel difference?
8. **Replace events.** Does any host need `credentials-replace-started` and `credentials-replace-cancelled`? If not, drop them, and the component sends one event.
9. **Whitespace.** Upstream trims every value. Does any host need a value kept exactly as entered, as an option for each field?
10. **Errors from host code.** When `recognize`, `check` or `connectHandler` throws, should the component report the error with `reportError()`, as the base class does for other host code, or stay silent because an error message could repeat a value?
11. **Cancel while checking.** A promise that never settles leaves the form read-only for good. Should the checking view have a Cancel button that aborts the signal?
12. **Reusing an element.** The sketch requires a new element for each connection. Must one element be reusable for a different connection? That needs an ordered reset procedure, which this sketch leaves out.

### Not decided here

- **Reduced motion (CRED-R18).** Follows the shared Shimmer decision when it is made.
- **Labels shape.** This sketch assumes label templates with a `{service}` placeholder. The library-wide labels override is not designed yet.
- **Catalog playback.** Whether the catalog page plays a demo by itself belongs to the fixture issue.
- **Multiline credentials.** A value such as a PEM key would need a field mode with a `<textarea>`. Upstream has no such field.

## Rationale

The handler keeps values out of every event the component sends, every attribute and every stored record, and it gives the host one place where values are submitted. It cannot hide what native input events and the host's own `recognize` and `check` functions see. The contract names those paths and puts them under the host's control. Host-supplied hints mean the component never needs a saved secret again. A field list with a stated identity rule turns the hard-coded Slack form into a generic one, and the fixture can still reproduce upstream exactly. Everything upstream fakes leaves the component, as the plan's "Demo scripts" row asks. The verification moves to the fixture's handler, the sample values become synthetic test data, and the timed entry becomes user actions in the scenarios.

## Time

Wall-clock time from start to finished draft: **about 11 minutes**, from about 17:42 to 17:53 CET on 2026-12-20. The draft was written by an AI agent working alone, so this is not engineer time. The owner's review is not included.

- About 17:42–17:44: reading the issue and checking out the upstream submodule. No timestamp was taken for this step, so its start is estimated.
- 17:44–17:47: reading the upstream source, its atoms and plan sections 2, 3 and 6. The times from here on come from system timestamps.
- 17:47–17:50: the throwaway browser check in three engines.
- 17:50–17:53: writing and self-review.

Five automated review rounds and their revisions followed, from 17:56 to 18:07. They added about 2,500 words of further obligations, which a later edit cut back to this version. Against the plan's half-day time box, writing the document was cheap. The cost is in the 12 open questions, which only the owner can settle.

## Regression check

None yet. This record adds no code. When the port is built, the component's issue turns CRED-R01 to CRED-R19 and the boundary rules above into browser tests under `tests/components/credential-setup/`.
