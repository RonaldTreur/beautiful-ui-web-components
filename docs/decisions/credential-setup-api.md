# CredentialSetup · host contract sketch

- **Status:** draft for owner review (P06a). Names and shapes are provisional until the review.
- **Date:** 2026-12-20
- **Issue:** #9
- **Kind:** decision
- **Upstream:** [`components/primitives/CredentialSetup.tsx` at d89776f](https://github.com/slev12397/beautiful-ui/blob/d89776f300474b904958b28c414a50855bfbc181/components/primitives/CredentialSetup.tsx)

The issue gives this record its file name, so it has no number. Nothing here is implemented. The port will be `bui-credential-setup`.

## Context

Upstream is a demo that accepts no props. Its only parameter, `variant`, is ignored (line 88). It connects one fixed tool by hand. It has two fields, a bot token and a signing secret, and one Connect button. A value pasted into the wrong field is recognised by its shape and moved to the right field, with a note. Connect runs fixed local checks and then a fake 1600 ms verification. On success the form folds away and shows the two keys, masked. A timer script plays this on a loop until the first pointer or key event.

A real host has to supply everything the demo hard-codes. Plan section 3 also requires that credential values stay out of reflected attributes, composed public event logs, screenshots and stored fixtures, and that the submission boundary is owned by the host.

### How the upstream behavior was checked

The behaviors below come from reading the source. The ones marked *seen* were also confirmed on 2026-12-20 in Chromium, Firefox and WebKit (Playwright 1.66.1). The check used a throwaway production build of the upstream file, built with the reference app's Vite config, with two instances on one page. The build and page were deleted afterwards. The reference app does not install `class-variance-authority`, `clsx` or `tailwind-merge` yet, which `Button` needs. The throwaway build replaced them with stubs that affect class names only. The fixture issue has to add the real packages. The automatic moving was checked with a real keyboard paste in all three engines. In Firefox, a paste event made by a script did not trigger the move, so tests have to paste for real.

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
| Labels | Method `setLabels(partial)` | The plan's single labels override. It covers the heading in both states, the link, Connect, Cancel, Replace keys, the checking status, the default move note, the default empty-field message, the generic check-failure message and the generic failure message. The library-wide shape is not settled (Q12). |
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
	/** Remove leading and trailing whitespace before recognising, checking and submitting. Default false. */
	readonly trim?: boolean;
	/** True when a pasted value belongs in this field. Receives the pasted text, trimmed if this field trims. */
	readonly recognize?: (value: string) => boolean;
	/** A display-safe message when the value is not acceptable, or null. Receives the value, trimmed if this field trims, which may be empty. */
	readonly check?: (value: string) => string | null;
	/** The note shown after a value was moved here. Default: the move-note label. */
	readonly movedMessage?: string;
}
```

**Identity rule for the field list.** A field is identified by `name`. `setFields` throws a `TypeError` for a duplicate or empty name. Replacing the list keeps the input node, the value and the focus of every name that survives, removes the others, and adds new ones in the given order. The masked list in the connected view uses the same rule. Calling `setFields` during a check aborts that check (see "Cancellation").

**Moving a pasted value.** On a paste, the text is offered to each field's `recognize` in list order, trimmed for a field that trims. The first match wins, as upstream checks the token before the secret. If the match is another field, the paste is cancelled, the value as that field would store it replaces that field's content, its error clears, its note shows, and it takes focus. Otherwise the paste goes ahead natively. During a check nothing moves. Only a paste moves a value. Typing or dropping text never does.

**Local checks.** Connect trims the values of fields that trim and runs every field's `check`. A field without `check` only has to be non-empty after that step, and an empty one gets the default empty-field label. All messages show at once and the first invalid field in list order takes focus, as upstream does. The checks are synchronous and see one value each. Upstream's checks for Slack's token and secret formats belong in the host or the fixture, not the library.

**Single-line values only.** Each field is an `<input type="text">`, as upstream's are. HTML's value sanitization for that control removes line breaks, so a value never contains one. On 2026-12-20, setting an input's value to `'a\nb'` read back as `'ab'` in Chromium. This sketch therefore supports single-line credentials only. A multiline credential, such as a PEM key, would need a separate field mode with a `<textarea>` (Q15). The reference fixture stays single-line.

**Whitespace.** By default a value keeps its leading, trailing and inner spaces exactly as entered, because some credential formats treat them as part of the value. A host opts in with `trim: true` for each field. Upstream trims both of its values (lines 42, 49, 111 and 120), so the fixture sets `trim: true` on both fields, and the match with upstream stays testable.

**Host code that sees values before submission.** `recognize` and `check` are host code, and they receive credential text before any Connect press. That includes text from a paste that is never submitted. They run synchronously and must be pure. They must not store, log or send what they receive. They are part of the host's trusted code, like `connectHandler`.

**Host code that throws.** The component never lets an exception from host code escape, and it never reports, logs or keeps the exception, because its message can contain the value it was given. It logs one fixed `console.error` line instead, naming only the function and the field name, so the host's developers can find the fault.

| Host function | When it throws |
|---|---|
| `recognize` | Counts as `false`. The next field is tried, and with no match the paste goes ahead natively |
| `check` | Counts as an invalid field with the generic check-failure label. Connect stops, as for any invalid field |
| `connectHandler`, before it returns | The same as a rejected promise: back to the form with the generic failure label, values kept, ready to try again |
| `connectHandler`, returning something that is not a promise of a valid `ConnectResult` | The same as a rejected promise |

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

- `connectHandler` is the only submission operation. The component calls it once per Connect press, after the local checks pass. `values` is a new frozen object of the values, keyed by field name and trimmed only for fields that trim. The component keeps no reference to it. The host's `recognize` and `check` functions see values earlier (see "Host code that sees values before submission"). Native input events can expose them to other listeners on the page (see "Events").
- Between the call and the result, the component is checking: the fields are read-only, Connect is `aria-disabled` and ignores presses, and the checking status shows.
- `connected`: the component empties every input, shows the connected view with the `hints` exactly as given, inserted as text, and emits `credentials-connected`. A hint is display text that the host builds, for example the last four characters from its server. A field without a hint shows an empty value. Upstream's `xoxb-••••••••3f9a` becomes a fixture hint. Hints must be display-safe (see "Display-safe text").
- `rejected`: the fields become editable again and keep their values, so the user can correct them. Each `fieldErrors` entry for a current field shows under that field. `message` is a form-level error (Q3). Entries for names that are not current fields, and empty strings, are ignored. If nothing is left to show, the generic failure label shows as the form-level error, so the user always learns that the connection did not succeed. Focus stays where it is, as upstream does.
- A rejected promise counts as `rejected` with the generic failure label. So does a handler that throws before returning, or returns anything other than a promise of a valid `ConnectResult` (see "Host code that throws"). The component does not report, log or keep the rejection reason or the exception, because a service diagnostic can repeat the submitted value. The host owns the request, so it reports the original error itself if it wants to, after removing any credential.
- With no handler assigned, Connect runs the local checks, stays in the form and reports once with `console.error`.
- The component sets no timeout. The host decides how long to wait (Q9). The form becomes usable again only when the promise settles or one of the cancellation causes below happens. A host must settle the promise on success, on failure and on its own timeout. A promise that never settles leaves the fields read-only, with no Cancel, for as long as the element stays in the document.
- `connectHandler` is a plain property and is not bound to an attribute. Under [decision 0003](0003-base-component-element-fixes.md), the same rule covers it and every method in this contract. The host waits until the tag is defined **and** this instance has been upgraded before it assigns the handler or calls a method. `await customElements.whenDefined('bui-credential-setup')` is enough for an element that is already in the document, because the browser upgrades connected elements when the tag is defined. An element created before the definition and not yet in the document stays un-upgraded, and its methods are `undefined`. To set up such an element before inserting it, the host calls `customElements.upgrade(element)` after `whenDefined()` resolves. An element created with `document.createElement('bui-credential-setup')` after the definition is upgraded at once. A value assigned to `connectHandler` before the upgrade becomes an own property that hides the setter, and decision 0003 does not reapply it, because only attribute-bound properties are reapplied.

**Display-safe text.** Every string that the host gives the component is shown as it is and may appear in screenshots, screen-reader output and session recordings. That covers labels, the service name, `where`, placeholders, `movedMessage`, `check` messages, hints, `fieldErrors` and `message`. None of them may contain a whole credential. Error text comes from fixed message templates. It may describe a value, for example its length or the prefix it should have, but it must never repeat the value. A host never forwards a service's error text unread, because it can echo the submitted value. A hint may contain only a part of the value that the host has chosen to show, such as a known public prefix and the last four characters. The component inserts all of this as text, which keeps it from becoming markup. It cannot tell whether a string holds a secret, so this is a rule for the host and is not enforced.

**Why a handler and not an event.** An event detail reaches every listener on the path. A capture listener on `document` sees even a non-bubbling, non-composed event in the same tree. Generic loggers serialize `event.detail`. A function argument reaches only the function the host assigned. A handler that returns a promise also ties each result to the attempt that asked for it, with no request ID for the host to carry, and a late result after an abort is ignored. It does not guarantee that checking ends. That still depends on the host settling the promise, as the timeout rule above says. The alternative that follows the plan's "callback props become events" rule is an event without values plus a one-time `takeValues()` method and a `resolveConnect(requestId, result)` method. It needs three pieces and a request ID that the host must pass back correctly. It has the same dependence on the host to finish (Q1).

### Events

All three carry no detail and are sent with the base class's `emitEvent`, so they bubble and are composed. They are safe to log. None is sent for a change the host made through a method.

| Event | When |
|---|---|
| `credentials-connected` | A `connectHandler` call resolved `connected`. Once per success. |
| `credentials-replace-started` | The user pressed Replace keys. |
| `credentials-replace-cancelled` | The user pressed Cancel while replacing. The saved credentials are unchanged. |

The component's own events never carry values. That guarantee covers only events the component sends. There is no event per keystroke, paste, move or local error.

The component does not change native events. The inner form's `submit` and the inputs' `change` are not composed and stay inside the shadow root. `input`, `beforeinput` and `keydown` are composed. Outside the shadow root they are retargeted to the host element, so tools that read `event.target.value` get nothing. Their `data` and `key` still carry the text. On 2026-12-20, in Chromium, Firefox and WebKit, a capture listener for `input` on `document` received the whole pasted string in one `insertFromPaste` event from an input in an open shadow root, and then each typed character. This happens even when the form is never submitted. A paste that the component moves to another field is cancelled, so it sends no `input` event.

So a host page that shows this component must keep credentials out of its own telemetry. Analytics, error monitoring and session replay must not record `input`, `beforeinput`, `keydown` or `paste` events, or clipboard data, from the element or from any ancestor that contains it. Session replay must also exclude the element's shadow root from DOM and input recording. How to exclude something depends on the tool and is the host's job (Q13).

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

**Connection identity.** One element shows one connection at a time. Changing the `service` attribute only changes labels, and assigning a new `connectHandler` only affects the next Connect press. Neither cancels a check in flight, which keeps using the handler it started with. They have to be this way because frameworks often assign a new function on every render, and that must not cancel the user's request. To reuse an element for a different connection, the host first loads everything the new connection needs: its service name, field definitions, handler and any saved hints. Then it does these steps in order, in one synchronous run, with no `await` or other yield between them:

1. Call `showDisconnected()`. This cancels the old check, ignores its late result, and clears the old draft, the old hints, every field error, the form-level error and the move note together.
2. Set `service`, call `setFields()` for the new connection, and assign its handler. No feedback from the old connection survives, even for a field name the two connections share.
3. If the new connection already has saved credentials, call `showConnected(hints)` with its hints.

Step 1 is always `showDisconnected()`. `showConnected(hints)` is never a substitute for it when rebinding. That would show the new connection's hints under the old service name and field labels, and leave Replace keys bound to the old fields and handler, until the host finished step 2. The steps must not be split by an asynchronous wait. After step 1 the form is editable but still uses the old fields and the old handler. A user who typed the new connection's credentials and pressed Connect during such a wait would send them to the old connection's handler. Resetting cannot prevent that, because it cancels only checks that were already pending. If the host cannot load the new configuration before starting, it keeps the element out of use from before the wait starts until step 3 is done. It does this by taking the element out of the document or by setting `inert` on the element or an ancestor. Both stop typing, pointer and keyboard activation and focus, whatever the page's styles say. `hidden` is not enough. It only hides the element through the browser's default `display: none`, and author CSS can override that, including the component's own `:host` rule, so the form can stay visible and usable. A host that does not want to manage this uses a new element for each connection.

**Cancellation.** The `signal` aborts and a late result is ignored in these cases. Each one ends in its own view:

| Cause | View afterwards |
|---|---|
| The element disconnects | The form, with the inputs emptied (Q5), shown when the element connects again |
| `setFields(fields)` | The form. Fields that survive keep their values, and new fields are empty |
| `showConnected(hints)` | The connected view with the new hints. The inputs are emptied |
| `showDisconnected()` | An empty form with no hints |

No `credentials-connected` event is sent for a result that arrives after an abort. Aborting stops nothing on the host's side, so the host may still finish the request on its server. The host reads `signal.aborted`, or listens for the signal's `abort` event, to learn that the component no longer wants the result.

**Values leave the component** when a check resolves `connected`, on Replace keys (which empties the form, as upstream does), on Cancel, on `showConnected`, `showDisconnected`, and on disconnect from the document (Q5).

### Form integration

The element is not form-associated. Credential values never enter an enclosing form's `FormData`, and its submit is prevented as upstream's is (`noValidate`, line 258). This fits the plan's working default for form integration. A host that must post through an HTML form reads the values in its handler.

### Demo behavior and what a real host controls

| Upstream demo | In the port |
|---|---|
| Storyboard timers (1400, 3200, 4400, 10000, 10400 ms) and the hand-over on the first pointer or key event (lines 152–168) | Dropped. In tests, browser automation types or pastes the values and presses Connect as a user would (Q14) |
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
| CRED-R01 | A recognised value pasted into another field moves there trimmed, replaces what was there, shows the move note and takes focus | Seen, real paste, three engines | Match. Trimming through the fixture's `trim: true` |
| CRED-R02 | An unrecognised paste, or one of the field's own kind, is a native paste, untrimmed | Source, lines 187–193 | Match |
| CRED-R03 | Typing in the moved-to field hides the move note. A field's error clears when that field is edited or receives a moved value. Errors on other fields stay | Seen (note), source (errors), lines 112 and 194–198 | Match |
| CRED-R04 | Connect trims, checks all fields, shows every message and focuses the first invalid field without scrolling | Seen, three engines | Match. Trimming through the fixture's `trim: true`, because the default keeps whitespace |
| CRED-R05 | During a check, fields are read-only, Connect is `aria-disabled` at 50% opacity, a repeated submit is ignored and "Checking with …" shimmers in a `role="status"` | Seen (read-only, status), source for the rest | Match |
| CRED-R06 | A rejected check shows the field error and leaves focus where it was | Seen, three engines | Match. The message comes from the host |
| CRED-R07 | On success the heading changes in its `aria-live` region, the form folds and the summary unfolds, in 260 ms with `cubic-bezier(0.23,1,0.32,1)`. Notes open and close in 180 ms. A closing fold fades out in 120 ms | Source, lines 70–86 and 226 | Match. Timing copied as is |
| CRED-R08 | Replace keys empties the fields, keeps the saved summary for Cancel and focuses the first field on the next frame | Seen, three engines | Match |
| CRED-R09 | Cancel returns to the connected view with the old summary | Seen, three engines | Match. The draft is also emptied, which shows no difference |
| CRED-R10 | React writes each value into the input's `value` attribute | Seen, three engines | **Fix.** Values live only in the `value` property |
| CRED-R11 | After success, the inert folded form still holds both values in its inputs and attributes, and the component keeps the full saved values for masking | Seen, three engines | **Fix.** Inputs are emptied, and hints come from the host |
| CRED-R12 | Focus falls to `<body>` after success and after Cancel, because the focused control becomes inert | Seen, three engines | **Fix, proposed.** Focus moves to Replace keys when focus was inside the component. This is outside the data-only fix policy (Q4) |
| CRED-R13 | The fixed ids `p-cred-token` and `p-cred-secret` repeat with a second instance, whose labels then point at the first instance's inputs | Seen, three engines | **Fix.** Each shadow root scopes its own ids |
| CRED-R14 | The move note lowercases the field label ("your bot token") | Source, line 172 | Match through the fixture's `movedMessage`. The default label does not lowercase, because that breaks other languages and proper nouns |
| CRED-R15 | Text inputs show values in clear, with `autocomplete="off"` and `spellcheck="false"` | Source, lines 180–206 | Match (Q7) |
| CRED-R16 | The form is `noValidate`. Enter in a field submits | Seen | Match |
| CRED-R17 | Each note container is always the field's `aria-describedby` and is `aria-live="polite"`, even when empty | Source, lines 202 and 207 | Match |
| CRED-R18 | No reduced-motion handling for the folds or the shimmer | Source | Match for now (Q11) |
| CRED-R19 | Demo storyboard, hand-over, sample values, fake verification, Slack-specific rules and copy, `variant` | Source | **Drop** to the fixture or host |

### Fixtures, tests and screenshots

- **Datasets.** `tests/components/credential-setup/dataset.ts` holds the fixture's field definitions. These are upstream's labels, "where" text, placeholders and copies of upstream's `kindOf` and `problem` rules with upstream's MIT notice, plus the hints. Synthetic values are built at runtime from documented parts, for example `['xoxb', '000000', …].join('-')`, so the repository stores no whole credential-shaped literal. The paired reference scenarios need Slack-shaped values, because upstream's fixed rules reject anything else. Secret scanners also look for those prefixes. Catalog-only scenarios use a fictional service whose values match no real vendor's format.
- **Screenshots.** States with values in the fields are captured with Playwright's `mask` over the text fields, or with empty fields. Every other text in a screenshot comes from the fixture: hints, local and host error messages, and labels. The fixture keeps these as fixed strings that contain no whole credential. Upstream's own messages describe values without repeating them. The most they include is a length, as in "this has 6". A scenario's expectations check that no synthetic value appears in the component's visible text. That covers the summary list and every note, as well as the fields.
- **Event logs.** Logs record event names and details, which carry no values by design. The fixture's handler logs field names and value lengths, never the values.
- **Automatic failure output.** The shared runner keeps a screenshot and a trace when a test fails (`playwright.config.ts`, `screenshot: 'only-on-failure'` and `trace: 'retain-on-failure'`), and CI uploads them with the report (`.github/workflows/ci.yml`). None of these use the scenario's mask. On 2026-12-20, under Playwright 1.66.1, a failing test that had filled a field with a marker value showed that value in five places: the failure screenshot, the trace, `error-context.md` (a snapshot of the page's accessibility tree, plus the test's errors), the assertion error with its call log, and the JSON report. With screenshots, video and traces turned off, a `fill()` that timed out on a read-only field still put its value in the list reporter's output, the JSON report and `error-context.md`, through the action's error message and call log. So every spec that enters a credential value follows five rules:
  - It sets `test.use({ screenshot: 'off', video: 'off', trace: 'off' })`. The only images it keeps are its explicit masked or empty-state screenshots.
  - It never passes a value to a matcher that prints what it received, such as `toHaveValue(value)`. It compares the value in the test and asserts only the boolean result, with a message that names the field and not the value.
  - Every action that carries a value goes through one harness helper, for example `enterCredential(field, value)`. The helper catches any failure and throws a new error with a fixed message that names the field and the action, with no `cause` and no original message, stack or call log. This must happen before the error reaches the runner, so no reporter or attachment ever sees the original. Matcher failures follow the rule above.
  - The harness proves this with a self-test that fails on purpose, in each engine, while a field still holds a marker value. It covers both a failed action and a failed assertion. It checks that the marker is absent from every file under the paths CI uploads, `playwright-report/` and `test-results/`, including `error-context.md`. The page snapshot in `error-context.md` can also hold field values, so the harness must keep values out of it as well, by emptying the fields before the snapshot is taken or by turning the file off for these specs. The self-test shows which approach works. The issue that builds the harness records the approach and the self-test in `docs/decisions/`. Credential-entry specs do not merge until the self-test passes.
  - Only synthetic values ever reach these tests. Never run them with real credentials.
- **Fixture controller.** The catalog page sets up the fields, labels, hints and a fake `connectHandler` that copies upstream's 1600 ms verification and its `slackAccepts` rule. None of it ships in `packages/ui`. The public API has no way to put a value into a field, and that is deliberate, so the catalog page cannot play upstream's timed storyboard by itself. In the shared scenarios, browser automation does the entry and the Connect press through real user actions, such as pasting and pressing keys, in both the reference and the catalog. The reference scenarios first hand control to the user with a pointer or key event, as upstream allows. Whether the catalog needs a demo that plays without anyone using it is Q14. Adding a way to fill in sample values to the production API is not an option.

## Open questions for the owner

1. **Submission boundary.** A `connectHandler` property breaks the plan's "callback props become events" rule for a security reason. Accept it, or require events plus `takeValues()` and `resolveConnect()`?
2. **Field count.** Upstream has exactly two fields. The sketch allows any number in order. Should the port support one to n fields, tested with one, two and three, or only upstream's two-field layout?
3. **Form-level error.** A real host needs to report a network or server failure that belongs to no field. Upstream has no place for it. Show it in the status row, in red, as `role="alert"`?
4. **Focus after success and Cancel (CRED-R12).** Approve the proposed fix, although it is not a data fix?
5. **Values on disconnect.** The sketch empties the inputs when the element leaves the document, so moving it in the DOM loses a half-typed draft. Is that acceptable?
6. **Removing a connection.** Upstream's connected view offers only Replace keys. Does a host need a Disconnect action in the component, with its own event, or does that stay outside it?
7. **Masking while typing.** Upstream shows values in clear. Keep that, or offer masked fields with a reveal toggle? Masking would change the paired screenshots.
8. **Slack's mark in the catalog.** Paired screenshots need the Slack logo in the catalog fixture. May the repository use it, or use a neutral logo and record the pixel difference?
9. **Timeout.** The component sets no timeout and leaves it to the host. Confirm.
10. **Replace events.** Does any host need `credentials-replace-started` and `credentials-replace-cancelled`? If not, drop them, and the component sends one event.
11. **Reduced motion.** Copy upstream's missing reduced-motion handling, or follow the shared Shimmer decision when it is made?
12. **Labels shape.** This sketch assumes label templates with a `{service}` placeholder. The library-wide labels override is not designed yet.
13. **Composed native events.** Should the component stop `input` and `beforeinput` at its shadow root? A native paste delivers the whole credential in one `input` event, so stopping them would close the widest native leak. It would still not hide typing: `keydown` and `paste` reach capture listeners on `document` before the event gets to the shadow root, and stopping `paste` there would also break the paste itself. It would also break hosts that watch `input` to see whether the form changed. The sketch leaves native events alone and requires the host to keep them out of its telemetry (see "Events").
14. **Catalog playback.** Should the catalog page play a demo by itself, as upstream does? That needs a way to put sample values into the fields, which only a catalog-only build could have. The production element never gets one. The sketch has no autonomous playback. Browser automation drives the shared scenarios through user actions.
15. **Multiline credentials.** The sketch supports single-line values only, because `<input>` removes line breaks. Does any host need a multiline field mode, with a `<textarea>`, for values such as PEM keys? Upstream has no such field.

## Rationale

The handler keeps values out of every event the component sends, every attribute and every stored record, and it gives the host one place where values are submitted. It cannot hide what native input events and the host's own `recognize` and `check` functions see. The contract names those paths and puts them under the host's control. Host-supplied hints mean the component never needs a saved secret again. A field list with a stated identity rule turns the hard-coded Slack form into a generic one, and the fixture can still reproduce upstream exactly. Everything upstream fakes leaves the component, as the plan's "Demo scripts" row asks. The verification moves to the fixture's handler, the sample values become synthetic test data, and the timed entry becomes user actions in the scenarios.

## Time

Wall-clock time from start to finished draft: **about 11 minutes**, from about 17:42 to 17:53 CET on 2026-12-20. The draft was written by an AI agent working alone, so this is not engineer time. The owner's review is not included.

- About 17:42–17:44: reading the issue and checking out the upstream submodule. No timestamp was taken for this step, so its start is estimated.
- 17:44–17:47: reading the upstream source, its atoms and plan sections 2, 3 and 6. The times from here on come from system timestamps.
- 17:47–17:50: the throwaway browser check in three engines.
- 17:50–17:53: writing and self-review.

Reading the source, checking in the browser and writing took 9 of the 11 minutes. Revising the draft after the first automated review took another 3 minutes, 17:56 to 17:59. The second revision took about 3 minutes, 17:59 to 18:02, including two Playwright checks. The third took about 1 minute, 18:03 to 18:04, including one Playwright check. The fourth took about 1 minute, 18:05 to 18:06, and the fifth about 1 minute, 18:06 to 18:07. So this version took about 20 minutes in all. Against the plan's half-day time box, writing the document was cheap. The cost is in the 15 open questions, which only the owner can settle, and in the boundary rules, which each need a browser test when the port is built.

## Regression check

None yet. This record adds no code. When the port is built, the component's issue turns CRED-R01 to CRED-R19 and the boundary rules above into browser tests under `tests/components/credential-setup/`. These tests include a rebinding scenario. The catalog host switches from connection A to connection B, with B's configuration delayed, following the rules in "Connection identity". The host uses the guard from "Connection identity". During the delay, the test tries to enter a value and press Connect, once with the pointer and once with the keyboard (Tab to the field, type, Tab to Connect, Enter). It checks that A's handler is never called after the switch begins, and that B's handler receives only what was entered after step 3.
