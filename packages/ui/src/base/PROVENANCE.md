# Provenance of `base-component.ts`

| | |
|---|---|
| Source | The `generating-web-components` skill, file `base-component.ts` |
| Revision | `70b640e98471becdf4e9b08b7a6eb3eed31c2107` (2026-12-21) |
| State here | Ahead of that revision (typed events, #36) |

## Rules

- The skill's copy is the maintained source. Fixes are built and tested in this repository first, then copied back to the skill together with their tests.
- Record every change to this file below, with the reason and the test that covers it.

## Reconciling with the skill

The file here was first vendored from revision `302eee5c97a9208cc9a09b488f042f42e0345008` (2026-02-10) and patched on 2026-12-20 (issue #3). The patched file and the tests in `tests/base/` were copied to the skill on 2026-12-21 (issue #10). The skill's copy of the tests differs only in the path that the test elements import the base class from.

After a later change here, copy this file over the skill's copy, copy the new or changed tests with it, and set the revision above to the skill commit that contains them.

## Changes since the recorded revision

- #36 moves listener typing into the base class and checks emitted names and details against an optional event map. This removes duplicate listener wrappers while preserving unmapped subclasses. See `tests/base/event-types.ts` and `tests/consumer/types/inherited-listeners.ts`.
- #36 also iterates the slots on the existing shadow root directly when adding and removing listeners. This keeps every compressed entry within its prior size. See `scripts/entry-sizes.ts` and the connection cycle in `tests/base/lifecycle.spec.ts` (BASE-01).

## Earlier changes

These are the changes from revision `302eee5c97a9208cc9a09b488f042f42e0345008`. The skill has all of them since the revision at the top.

Tests are in `tests/base/` and run in Chromium, Firefox and WebKit. The behavior and the lifecycle contract are in [decision 0003](../../../../docs/decisions/0003-base-component-element-fixes.md).

| Change | Reason | Test |
|---|---|---|
| The `bindAttribute` setter removes the attribute only for `null`, `undefined` and a boolean `false`. It writes `0` and `''` as text | A truthiness check removed the attribute for `0` and `''` | `attributes.spec.ts`: "writes zero…", "writes the empty string…", "true adds…", "false removes…", "null removes an attribute" |
| An absent string without a default reads as `''` | The getter stringified the missing default and returned `'undefined'` | `attributes.spec.ts`: "an absent string without a default…" |
| An absent number, or one that is not finite, reads as the default, or `0` without one | It read as `NaN` | `attributes.spec.ts`: "an absent number…", "an invalid number…", "a number reads leading numeric text", "a literal zero wins…" |
| The required check reads the attribute itself, before any default. The error names the tag | The stringified default was never `null`, so a missing or removed required attribute went unnoticed | `attributes.spec.ts`: "reading a missing required attribute throws…", "removing a required attribute is reported" |
| The default comes from the accessor's own per-instance storage. The shared `init` closure is gone | One closure variable held the default for every instance | `attributes.spec.ts`: "initializer defaults are kept per instance" |
| `disconnectedCallback` clears the connected flag | Changes while detached still rendered | `lifecycle.spec.ts`: "BASE-01…", "attribute changes before connection, while detached and after reattachment…" |
| The connected flag is set before the first render. `onConnected()` runs once per connection, right after the first render that succeeds. Its errors are reported and do not drop a pass the render asked for. If that render throws, the next bound attribute change renders and runs it. `onDisconnected()` runs on every disconnect | A bound attribute written in `onConnected()` did not render. Setup must survive a failed first render, and cleanup must run after one | `lifecycle.spec.ts`: "a bound attribute written while connecting…", "detaching after a failed first render…". `lifecycle.spec.ts`: "setup runs after the first render that succeeds…", "a setup that throws is reported…" (both). `attributes.spec.ts`: "supplying a missing required attribute…" |
| A private `update()` is the only caller of `render()`. A bound write during a render asks for one more pass. A disconnect clears the request. A request for a tenth pass in a row throws | With the flag set before the first render, a normalizing write re-entered `render()`. A render that never settles recursed until the stack overflowed | `lifecycle.spec.ts`: "a bound attribute written during the first render…", "a render that writes back an unchanged bound value settles", "an update that settles within nine renders finishes", "an update that asks for a tenth render…" |
| `connectedCallback` reapplies own properties that hide a bound accessor through the accessor, before the first render. A setter that throws is reported with `reportError()` and the rest still apply | A property assigned before definition hid the accessor, so it and every later write never reached the attribute | `upgrade.spec.ts`: all tests except "observes only its own attribute…" |
| The class comment covers load order, rendering and setup, including when methods become available | Callers need to know when they may assign properties or call methods | Documentation. `upgrade.spec.ts` covers the property behavior |
| Bindings are added to the decorated class's own list, and a binding replaces an earlier one for the same property | A subclass's decorators pushed into the parent's array, so the parent observed the subclass's attributes | `upgrade.spec.ts`: "observes only its own attribute…", "applies a property written before definition to its own attribute" |
| `customElement` ignores a second registration of the same class and reports a different class for a taken tag with `console.error` | A second definition threw and stopped the module. Ignoring it silently would hide an incompatible copy | `registration.spec.ts`: both tests |
| No `any`. `attributeChangedCallback` and `onAttributeChanged` accept `null`. The `Symbol.metadata` fallback no longer casts | The repository forbids `any`, so the lint exemption was removed. Absent attribute values are `null` | `pnpm typecheck`, `pnpm lint` |
| Removed a commented-out `console.log`, the unused-parameter expressions and an always-true check in `bindElements` | Dead code | `pnpm lint` |
| Removed the header line that pointed to this file, and the pointer to decision 0003 from the class comment | The skill's copy is used by other projects, where neither path exists. The file here stays identical to it | Comments only |

The constructor signature `super(template, style)` is unchanged. No decorator was added and there is no reactivity layer.
