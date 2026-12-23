# Reference patches

The upstream checkout in `../upstream` is pinned to `d89776f` and never edited. When a fixture needs a change in an upstream file, the change goes here as a `.patch` file that the build applies, never as an edit in the submodule.

Each patch starts with a one-line reason, and its use is recorded in `docs/decisions/`.

`../scripts/apply-patches.ts` applies every patch to a copy of the upstream file it names and writes the result under `../patched/`, at the file's upstream path. `patched/` is generated and ignored. A fixture that needs a patched file imports it from there. The build, the dev server and the type check run the script first. A patch must apply exactly: a line that does not match fails the build.

| Patch | File | Reason |
|---|---|---|
| `sidebar-nav-icons.patch` | `components/primitives/SidebarNav.tsx` | Replaces the twelve imports from a paid icon package, which is never installed, with the free Iconoir substitutes in `../src/sidebar-nav-icons.tsx` (decision 0015) |

Every other fixture renders upstream's files unchanged.
