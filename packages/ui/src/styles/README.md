# Styles

Design tokens, the shared foundation that component stylesheets import, and the rules every component stylesheet follows. `pnpm lint` (`check:tokens`) enforces the rules marked **checked**. The build runs the same checks before it copies the styles. The package ships `THIRD_PARTY_NOTICES.md`, which carries the MIT notices for the upstream values and rules these files hold.

| Path | What it is | Shipped as |
|---|---|---|
| `tokens/global.css` | Raw values, `--global-bui-*`, on `:root` | `dist/styles/tokens/global.css`, export `beautiful-ui-web-components/tokens/global.css` |
| `tokens/theme.css` | Looks per mode, `--theme-bui-*`, in `[data-theme]` rules | `dist/styles/tokens/theme.css`, export `beautiful-ui-web-components/tokens/theme.css` |
| `tokens/inventory.md` | Each token's upstream declaration, resolved pixel value, chosen value and consumers | Not shipped |
| `foundation/*.css` | Shared rules and keyframes that component stylesheets `@import` | Inlined into each component's module by the build |
| `../fonts/fonts.css` | `@font-face` rules for Inter and JetBrains Mono | `dist/fonts/fonts.css`, export `beautiful-ui-web-components/fonts.css` |

## For a host page

A component works with none of these stylesheets: it carries its own defaults. Load them to get the shipped fonts, to theme a region, or to restyle.

```html
<link rel="stylesheet" href="/node_modules/beautiful-ui-web-components/dist/fonts/fonts.css">
<link rel="stylesheet" href="/node_modules/beautiful-ui-web-components/dist/styles/tokens/global.css">
<link rel="stylesheet" href="/node_modules/beautiful-ui-web-components/dist/styles/tokens/theme.css">
```

- **Fonts.** `fonts.css` declares the families `BUI Inter` and `BUI JetBrains Mono`. The font tokens put them first in their stacks. Without `fonts.css`, text falls back to the rest of each stack: `ui-sans-serif, system-ui, sans-serif`, and `ui-monospace, 'SF Mono', monospace` for code. A page that wants its own font sets `--global-bui-font-family-sans` or `-mono` on `:root`.
- **Modes.** Put `data-theme="light"` or `data-theme="dark"` on any element, `<html>` included. That element gets the theme tokens of the mode and a matching `color-scheme`, and its subtree follows. Containers nest. `data-theme` needs `theme.css`.
- **Without `data-theme`.** Theme tokens are not set, and components use their defaults. The defaults follow the page's `color-scheme`: light, unless the page declares `color-scheme: dark`, or `light dark` on a system set to dark.
- **Restyling.** Set a theme token on a container, such as `.brand { --theme-bui-surface-card: … }`. Inside a `data-theme` region, the rule must be at least as specific as `[data-theme='dark']` and come after `theme.css`. Theme tokens are resolved where `theme.css` sets them, so changing a global token on a container below that point changes nothing. Restyle through theme tokens.

## The three tiers

| Tier | Holds | Set in | Example |
|---|---|---|---|
| Global | Raw values, keyed by fact: lightness, pixel equivalent or role | `global.css`, on `:root` only | `--global-bui-color-gray-946`, `--global-bui-radius-10` |
| Theme | Looks that change with the mode: surfaces, text, borders, accent, status, tag hues, shadows | `theme.css`, per mode | `--theme-bui-surface-card`, `--theme-bui-shadow-raised` |
| Component | One component's structure: sizes, gaps, radii | Read in the component's stylesheet, never set on `:host` | `--component-bui-card-radius` |

- **Checked:** raw values live only in `global.css`. A global never refers to another token. Every theme value is built from globals: only `var(--global-bui-…)`, `0`, `inset` and commas.
- **Checked:** both modes set the same theme tokens, and each mode rule sets its `color-scheme`.
- Colors and shadows reach a component through theme tokens, so modes work. Structure, such as a radius or a font size, may read a global directly.
- A component never has color tokens. Its looks are theme tokens.
- Names follow `--{tier}-bui-{element}-{variant}-{identifier}-{state}` and use as few levels as stay unambiguous. Never name a screen, a feature or the mode that switches a token.

## Rules for a component stylesheet

1. **Import the foundation you use.** At the top of `bui-<name>.css`:

   ```css
   @import '../../styles/foundation/preflight.css';
   @import '../../styles/foundation/base.css';
   @import '../../styles/foundation/keyframes.css';
   ```

   Vite inlines the imports, so the base constructor receives one string. Import `keyframes.css` only if the component animates with a shared keyframe.

2. **Read every token with its default (checked).** Write `var(<token>, <default>)` at the point of use. The check reads `var()` in any case, as browsers do, and skips quoted strings such as a `content` value. The default is what makes a component work with no token stylesheet loaded.

   ```css
   .card {
   	background: var(--theme-bui-surface-card, light-dark(oklch(1 0 0), oklch(0.26 0.006 271.191)));
   	border-radius: var(--global-bui-radius-10, 0.625rem);
   }
   ```

   For a global the default is its raw value. For a color theme token it is `light-dark(<light>, <dark>)`, so it follows the color-scheme. For a shadow theme token it is one list that shows the light layers under light and the dark layers under dark: the other mode's layers are `transparent`. The check computes every default from the token files. When one is missing or wrong, `pnpm lint` prints the exact text to write.

3. **Never set a global or theme token (checked),** and never set a component token on the host (checked), whether the rule is `:host`, `:host(…)`, `:HOST`, `:is(:host)`, `:where(:host(…))`, a nested `&(…)` or a `:host` rule inside `@media` or `@supports`. A value set on the host hides the value a page sets on a container around it. Read component tokens with a fallback instead (checked): `var(--component-bui-card-radius, var(--global-bui-radius-10, 0.625rem))`.

4. **rem and em only (checked).** No `px`, in any case and in at-rule conditions too. Text in quoted strings and `url()` is not checked. `inventory.md` records the upstream pixel value beside each token.

5. **No raw design values (checked).** Outside the defaults of global and theme token reads, a declaration holds no nonzero length or time, in any unit (`dvw` and `cqi` included), and no color literal (hex, `rgb()`, `oklch()` and the other color functions, named colors). Angles, grid fractions and identifiers such as keyframe names pass. That includes the fallback of a component token and the value of a custom property the component sets. Read a global token instead: `translateY(var(--global-bui-size-unit-8, 0.5rem))`, not `translateY(0.5rem)`. Zero, percentages, unitless numbers and keywords such as `currentcolor` pass. For a value that is deliberately not a design value, put a comment containing `bui-raw:` and the reason just before the declaration:

   ```css
   /* bui-raw: 1em keeps the parent's size. */
   font-size: 1em;
   ```

6. **Keyframes carry the `bui-` prefix,** shared ones in `foundation/keyframes.css` and the rest in the component's stylesheet, so they cannot meet a page's own keyframes.

7. **Add a token only when a component needs it.** Add the raw value to `global.css`, the look to both modes of `theme.css`, and a row per token and mode to `inventory.md` that names its consumers. Resolve the upstream value from `apps/reference/upstream/`. When it comes from a utility class or an inline style, write the CSS it produces after → in the upstream cell. `tests/styles/upstream-values.spec.ts` computes that expression, or the custom property the cell names, in the React reference and compares it with the token in all three engines.

## What the foundation holds

| File | Rules | From upstream |
|---|---|---|
| `preflight.css` | Box model reset, headings, links, lists, media, form controls, placeholder, `[hidden]`. All in the `bui-base` cascade layer | Tailwind v4 preflight, which upstream's components render on |
| `base.css` | Host typography (font, 0.875rem size, 1.5 line height, −0.01em tracking, `cv11` and `ss01`), `:host([hidden])` with `!important`, so a page's `display` rule cannot show a hidden component, except `hidden="until-found"`, selection, text wrapping, pointer cursors, the keyboard focus ring, and the reduced-motion cap on the host and everything in its tree | `globals.css`: base, interface hygiene, focus, reduced motion |
| `keyframes.css` | `bui-shimmer-text`, `bui-fade-up`, `bui-fade-in`, `bui-pop-in`, `bui-spin` | `globals.css`: shared keyframes, `pop-in`, which two pilot components use, `fade-in`, which StreamingText and ThinkingState use, and `spin`, which ThinkingState and TaskRows use |

Upstream puts preflight and the focus ring's corner radius in Tailwind's base layer, so any utility wins over them. The `bui-base` layer does the same inside a shadow tree: every rule a component writes outside a layer wins. Upstream's other global rules, such as the focus outline and the pointer cursor, sit outside any layer and win over utility classes. When a template has a utility that one of those rules overrides, such as `outline-none` on a button, leave the utility out of the port.
