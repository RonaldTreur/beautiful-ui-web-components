# 0003 · BaseComponentElement fixes and lifecycle contract

- **Status:** accepted
- **Date:** 2026-12-20
- **Issue:** #3
- **Kind:** decision

## Context

`packages/ui/src/base/base-component.ts` was vendored unmodified from the generating-web-components skill. Plan section 3, "BaseComponentElement changes", lists its defects, and acceptance case BASE-01 and pilot item P03 ask for browser regression tests. Several fixes needed a choice of behavior. Each change is listed in `packages/ui/src/base/PROVENANCE.md`.

## Decision

### Attribute values

- The attribute is the only state. The accessor's initializer is a per-instance default that is never written to the attribute.
- A string reads its text, including `''`. When absent it reads the default, or `''` without one.
- A number reads the attribute as `parseFloat` does, so `'12px'` reads as 12. When absent or not a finite number, it reads the default, or `0` without one. A literal `'0'` reads as 0. This matches how HTML reflects an invalid numeric attribute.
- A boolean reads presence, so `open="false"` reads as true. Its default is ignored.
- Writing `null` or `undefined` removes the attribute, and so does `false` for a boolean. Anything else is written as text, including `0` and `''`.
- Reading an absent required attribute throws, whatever the default. The check runs on every read, so removing it from a connected element throws from the render that follows.

### Lifecycle contract

- **Early bound properties.** A property assigned to a bound accessor before definition is an own property that hides the accessor. `connectedCallback` reapplies each one before the first render: it reads the own property, deletes it and assigns the value through the accessor. Nothing is captured in the constructor and nothing is deferred to a microtask. Until the element connects, the own property stays, so reads and later writes agree. An element upgraded outside the document applies its early properties when it connects, and there the property wins over the attribute.
- **A setter that throws during that step.** The error is reported with `reportError()`, the other properties are still applied, and the element still renders.
- **Rendering.** One private `update()` is the only caller of `render()`. `render()` is never re-entered: a bound attribute written during a render marks the element for one more pass after the current one returns. A disconnect clears that mark. Ten passes in a row is an error: a request for the tenth throws instead of rendering. An error from `render()` propagates to the caller.
- **Setup.** `onConnected()` runs once per connection, right after the first render that succeeds and before any further pass that render asked for, so a later pass that throws does not skip it. It runs outside the render guard, so a bound attribute written there renders at once. An error from it is reported with `reportError()`, and a pass the first render asked for still runs. If the first render throws, the next change to a bound attribute renders again and then runs `onConnected()`. `onDisconnected()` runs on every disconnect.
- **State.** Four private flags govern this: connected, set up, rendering and render again. There is no module-level map, no symbol-keyed hook, and no call from the `bindAttribute` setter back into the class.

### Not promised

- A host that moves or removes the element from inside `render()`, a setter or `onConnected()`.
- A connection callback that the browser delivers after the element was removed again.
- Retrying setup on a write that leaves an attribute unchanged.
- Running a further pass within the same update after `render()` throws.
- On an element upgraded outside the document, a `setAttribute()` between the upgrade and the connection winning over a property assigned before definition.
- A property without a bound accessor, such as a setter for structured data, assigned before definition. It stays an own property and hides the setter. Callers wait for `customElements.whenDefined()` and for the instance to be upgraded before calling methods or such setters. An instance outside the document upgrades only when it connects or is passed to `customElements.upgrade()`. The plan's "Early writes" decision stays open.

### Inheritance, registration and lint

- Each class keeps its own binding lists. A subclass that binds an inherited accessor to another attribute replaces the parent's binding for itself.
- `@customElement` defines a free tag. A second registration of the same class does nothing. When a different class holds the tag, the first stays and the conflict is reported with `console.error`, which suggests a second copy or version of the package.
- The file no longer contains `any`, so its lint exemption from decision 0001 is removed. ESLint ignores unused parameters that start with an underscore, as TypeScript does.

## Rationale

Falling back to the default for an invalid number keeps a component in a state its author planned for, where `NaN` would reach layout and text. Reapplying early properties in `connectedCallback` runs overriding subclass setters after the subclass fields exist, and needs no state outside the element. Deferring the extra render keeps one-time setup in `render()` from running twice, and the pass limit turns a render that never settles into an error. Throwing on a second definition stopped the rest of a module, and ignoring it silently would hide an incompatible version.

## Regression check

`tests/base/` in Chromium, Firefox and WebKit: `attributes.spec.ts`, `lifecycle.spec.ts` (including BASE-01), `upgrade.spec.ts` and `registration.spec.ts`. The test-only elements in `tests/base/elements/` are built by Playwright's global setup.
