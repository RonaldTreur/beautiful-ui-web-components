# Third-party notices

This repository uses and adapts code from the projects below. The package ships a copy of this file as `dist/THIRD_PARTY_NOTICES.md`. Paths below refer to the source repository.

## Beautiful UI

- Source: https://github.com/slev12397/beautiful-ui
- Used: the reference app (`apps/reference/upstream`, pinned at `d89776f300474b904958b28c414a50855bfbc181`), and the design and behavior of the ported components.
- License: MIT

```text
MIT License

Copyright (c) 2026 Shane Levine

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## glimm

- Source: https://www.npmjs.com/package/glimm (v0.3.0, the version upstream's lockfile pins)
- Used: the reference app draws PromptBar's sweep with it, and so does `<bui-prompt-bar>`. The package bundles `createShader`, `playSweep`, `accentChain` and `ACCENTS`, with the code they need, into the chunk built from `packages/ui/src/components/prompt-bar/sweep.ts`.
- License: MIT

```text
MIT License

Copyright (c) 2026 Noman Ijaz - iamnoman.com

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Liveline

- Source: https://github.com/benjitaylor/liveline (v0.0.7, the version upstream's lockfile pins)
- Used: the reference app draws with it. The arithmetic of the charts in `packages/ui/src/components/insight-cards/chart.ts` is adapted from it: the range of the values, the monotone curve and the steps of the grid.
- License: MIT

```text
MIT License

Copyright (c) 2025-2026 Benji Taylor

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Tailwind CSS

- Source: https://github.com/tailwindlabs/tailwindcss (v4.3.3, the version upstream's reference build uses)
- Used: the preflight rules restated in `packages/ui/src/styles/foundation/preflight.css`.
- License: MIT

```text
MIT License

Copyright (c) Tailwind Labs, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## shadow-plugin

- Source: https://github.com/flornkm/shadow-plugin (v2.1.0)
- Used: the values of its smooth shadow stacks, converted to rem in `packages/ui/src/styles/tokens/global.css` (`--global-bui-shadow-soft-*`).
- License: MIT

```text
MIT License

Copyright (c) 2026 Florian Kiem

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Iconoir

- Source: https://github.com/iconoir-icons/iconoir (v7.11.1)
- Used: the glyphs of SidebarNav's and SelectionActions' own controls in `packages/ui/src/components/sidebar-nav/bui-sidebar-nav.html` and `packages/ui/src/components/selection-actions/bui-selection-actions.html`, the icons the catalog pages slot in (`apps/catalog/src/sidebar-nav-icons.ts`, `apps/catalog/src/selection-actions-icons.ts`, and three of the source icons in `apps/catalog/src/prompt-bar.ts`), and `iconoir-react` in the reference app, in place of the paid icon package upstream's SidebarNav imports (`apps/reference/src/sidebar-nav-icons.tsx`).
- License: MIT

```text
MIT License

Copyright (c) 2021 Daniel Martin

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Inter and JetBrains Mono

- Sources: https://github.com/rsms/inter (Inter v21) and https://github.com/JetBrains/JetBrainsMono (JetBrains Mono v24), through Fontsource's variable builds (`@fontsource-variable/inter` 5.3.2 and `@fontsource-variable/jetbrains-mono` 5.3.1).
- Used: the font files shipped in `dist/fonts/files/` of the package, unmodified.
- Copyright 2016 The Inter Project Authors. Copyright 2020 The JetBrains Mono Project Authors.
- License: SIL Open Font License 1.1. The full license texts ship beside the fonts as `dist/fonts/LICENSE-Inter.txt` and `dist/fonts/LICENSE-JetBrains-Mono.txt`, copied from each Fontsource package at build time.
