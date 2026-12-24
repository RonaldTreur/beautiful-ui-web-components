# 0018 · Catalog gallery: start page, navigation and controls

- **Status:** accepted
- **Date:** 2026-12-24
- **Issue:** #45
- **Kind:** decision

## Context

The catalog had one page per component and no start page. A visitor had to know each page's file name, and switched theme and dataset through URL parameters. Issue #45 asks for a start page with a live preview of every supported component, navigation between the pages, one theme switch and visible controls for the URL options, with every URL parameter and every existing test unchanged.

## Decision

- **The supported list is the only list.** The start page and the navigation import `packages/ui/supported-components.json`. The build takes its inputs from the same list and from the folders under `prototypes/` (`apps/catalog/gallery-pages.ts`), so `vite.config.ts` no longer names the pages.
- **One card module per component.** `apps/catalog/src/cards/<name>.ts` exports the card: the title, one line and `preview(stage)`. A prototype has `prototypes/<name>/card.ts` with a title and a line. The build, and so `dev`, stops with a message when a supported component has no page or no card.
- **A preview loads itself.** `preview()` imports the component and its dataset with `import()`. The start page calls it when the card first intersects the viewport, so a preview outside the viewport has loaded nothing and runs no timer, animation or video. A preview that has started keeps running when it scrolls out again.
- **Previews are inert.** With 27 entries, previews in the Tab order would put hundreds of stops between two cards. A preview is for looking, and the component is used on its own page. The card's link covers the whole card.
- **Prototype cards have no preview.** They carry a "Prototype" mark, a title and a line.
- **The theme lives in the URL.** It is the `?theme` option every page already had. The switch changes the page in place and writes the parameter with `history.replaceState`. Links between the gallery's pages carry `?theme=dark`, and leave the parameter out for light, the default. Nothing is stored, so a URL always shows the same thing.
- **The prototype page takes `?theme` too**, so the theme survives a visit to it. Its navigation is the first box of the stage's page, and the stage takes the free space above it, so the table stays in the corner the reference puts it in.
- **A control loads its URL.** Choosing a value sets that parameter and navigates. The page then builds itself from the URL as it always did, so the tests, which open pages by URL, exercise the same path as the controls. The name of the control in use is kept in `sessionStorage` across that load, and the control gets the focus back, so a keyboard user stays where they were.
- **The chat example has a slot.** It is not built yet. The start page names it under "Examples", without a link.
- **Nothing moves the fixture frame.** The screenshot tests compare the frame at the place it has on the reference page, and Chromium draws some hairlines differently at another place. So on a component page the navigation lies out of the flow in the page's top margin, on one line that scrolls sideways on a narrow page, and the controls come after the fixture.
- **Previous and next go round.** Every page below the start page has both links. The last component is before the first, and a prototype page, which is not on the list, sits between the two.
- **Scripts add the navigation and the controls.** Each page's script calls `setUpComponentPage()`. The pages' HTML is unchanged, and the previous and next links follow the supported list without an edit to any page.

## Rationale

A second list of components would drift from the supported list, so the build reads the list and refuses a component it cannot show. A card module per component is found by its name and is not a list.

Stored theme state, such as `localStorage`, would let one URL show two things and would leak between test pages. The URL already carried the theme.

Applying a control's choice in place would need a second way to build each page beside the one that reads the URL, and the two could disagree. Loading the URL keeps one way. The cost is a page load for each choice, which the kept focus makes usable by keyboard.

Still images were ruled out by the owner. Mounting every preview at once would start every component's timers on load, which the issue forbids.

## Regression check

- `tests/gallery/start.spec.ts`: the start page lists exactly the supported components, in order, and the prototype pages, marked; each card opens its page; every preview is live in both themes with no failed request or page error; a preview outside the viewport has not loaded its component; the theme switch changes the page and the URL and the theme stays across pages; the switch and the cards by keyboard; axe in both themes.
- `tests/gallery/pages.spec.ts`: previous, next and back links across the whole list and round its ends; the prototype page's three links and theme; every page's controls; a control changes the page and the URL and keeps the focus; axe on the navigation and the controls in both themes.
- `tests/tooling/gallery-pages.spec.ts`: a supported component or a prototype without a page or a card is reported, and stops the build.
