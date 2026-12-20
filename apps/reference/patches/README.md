# Reference patches

The upstream checkout in `../upstream` is pinned to `d89776f` and never edited. When a fixture needs a change in an upstream file, the change goes here as a `.patch` file that the build applies, never as an edit in the submodule.

Each patch starts with a one-line reason, and its use is recorded in `docs/decisions/`.

There are no patches yet. The SearchList fixture renders upstream's files unchanged.
