# Development and maintenance

The desktop repository contains the Electron wrapper and build configuration. The guide's data, UI, translations, and assets live in the separate [Food Guide repository](https://github.com/bluehexagons/foodguide), pinned here as `app/foodguide`.

The guide's browser suite includes keyboard navigation and axe-core accessibility
audits of every panel in every supported language. Chromium checks both themes
for each language and Firefox alternates themes. It also checks
emulated touch taps, canceled gestures, scrolling, long-press handling, and
control sizing across narrow phone and larger tablet/desktop viewports, including
increased text spacing and complete touch-visible ingredient names. It verifies
localized search feedback, persistent ingredient error explanations, non-color
selection indicators, forced-color display, and keyboard scrolling of named
tables. Manual column selections override Auto while retaining the other visible
columns. Resizing or zooming moves focus out of hidden cells to their column
buttons. Analysis exposes bounded partial results and gives localized feedback
when no results match the filters. Changing language preserves Discovery
calculations, filters, expanded groups, and pagination. The table pages consecutive
recipe groups across the full sorted, filtered snapshot, with separate pagination
for combinations within expanded groups. Both main paging bars provide independent
page-size controls from 10 to 100 and a Refresh results button while calculation
is running or paused. Refresh preserves the browsing position without pausing;
completion refreshes automatically. Expanded groups have visible boundaries.
The table distinguishes matching combinations in the displayed snapshot from the
calculation total. Reset filters restores the original exclusions and clears
requirements while retaining both page sizes. The guide
also omits undefined percentage gains for zero ingredient baselines and drains
delivered batch results to avoid retaining a second result collection.
Analyzer outcomes, gain sorting, and Simulator ingredient summaries apply the
selected character's consumption rules. The guide's regression checks compare
Warly, Webber, and Wigfrid outcomes with the Simulator and preserve the original
values for other characters.
Food, recipe, Simulator, and Discovery stat columns also sort using the displayed
character values. Guide tests cover both directions while preserving summary
rows and missing-value ordering.
Ingredient, tab, and game changes
save immediately, so recovery does not depend on a normal page unload. Install
the guide's Playwright browsers with `npx playwright install chromium firefox`
inside `app/foodguide`. Run the Chromium suite with
`npm --prefix app/foodguide run test:browser`, or add `-- --browser=firefox` to
run the shared suite in Firefox. Add `--headed` to open a visible test browser
in a graphical session. Guide CI runs static checks and focused Chromium
smoke scenarios, including offline updates. Run the full browser and accessibility
audits in both browsers when reviewing guide UI or deployment changes.
Chromium additionally covers three tests that inject trusted scrolling and
canceled touch gestures through CDP. Firefox explicitly skips those tests and
retains emulated touch taps, mobile layouts, keyboard flows, and accessibility scans.
The native Electron smoke test separately exercises arrow-key tabs,
ingredient removal with Space, empty-slot activation, Escape/reopening the picker,
and table sorting with keyboard focus retained. It checks the grouping menu with
native keyboard input, named result groups, option positions, and selected-only
removal controls while exercising ingredient shortcuts inside grouped results.
The minus appears only for multiple pot copies and disappears when one remains;
the checkbox stays anchored at the trailing edge in both states.
Icon mode checks square tiles, centered sprites, aligned shortcuts, and a clear
size difference between compact, normal, and cozy. Compact uses fixed smaller
tiles; touchscreens retain 44-pixel targets.
Wide pickers stack group cards in columns in one scroll area, reading top to
bottom and then left to right without gaps beneath shorter cards. Narrow pickers
stack groups in one column. The native smoke test checks card spacing, reading
order, and native zoom, and the guide's browser suite
verifies each display/density combination and focus across resizing.
Efficiency results group consecutive combinations without changing their sort
order. The native smoke test expands a recipe with the keyboard, activates a
combination to fill the Simulator, and checks exact ingredient keys and immediate
saved state. Returning retains the Discovery calculation and expanded group.
It also checks filter resets through native keyboard input and localized matching
counts without losing the selected page sizes.
Analyzer work yields between combinations with a 16 ms target and reports checked
input combinations separately from valid outcomes. The native smoke test checks
completed progress, pauses a larger Statistics run, refreshes results, verifies
that resetting filters leaves progress unchanged, and clears the run.
Cooking views retain selected food, explain fully and partially hidden search
matches, and offer Show all recovery that preserves the query and restores search
focus. The native smoke test verifies recovery and its saved view preference.
It also checks empty-search status
feedback, visible full-pot error recovery, manual column selection, focus recovery,
and horizontal table scrolling at 200% zoom. It also exercises a larger Discovery
inventory, filtered and localized pagination, immediate selection saves, and
restored ingredients after reload. Focused table regions handle
unmodified Left/Right directly; table buttons retain their own keyboard behavior.

Native File/Edit/View/Window menus preserve platform keyboard and accessibility
conventions. The View menu provides zoom in/out/reset with the standard
Command/Ctrl shortcuts. Pinch zoom is enabled from 1× to 5× after each page load;
Electron [disables visual zoom by default](https://www.electronjs.org/docs/latest/api/web-contents#contentssetvisualzoomlevellimitsminimumlevel-maximumlevel).
The native smoke test verifies menu zoom actions on every platform and injected
keyboard zoom/reset on Windows/Linux. On macOS it verifies the installed menu
commands and their accelerators; this harness's synthetic renderer keys do not
activate the Cocoa application menu. Check native shortcuts, pinch behavior, and touch target sizing
on physical devices as well.

## Repository layout

| Path                           | Purpose                                                                                                                       |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `src/index.cts`                | Electron window and application lifecycle                                                                                     |
| `src/lib/`                     | Navigation policy, window layout, and update checks                                                                           |
| `electron-builder.mjs`         | Package files, distributables, verification hook, and Electron fuses                                                          |
| `src/scripts/`                 | Generate sprites/icons, verify packaged assets, and run native smoke tests                                                    |
| `tests/`                       | Wrapper regression tests and the real Electron smoke test                                                                     |
| `app/foodguide/`               | Guide submodule; see its [development documentation](https://github.com/bluehexagons/foodguide/blob/main/docs/development.md) |
| `dist/`, `.generated/`, `out/` | Ignored generated icons, packages, and test captures                                                                          |

Production and build sources use strict TypeScript. `npm run build` compiles the
wrapper to `dist/` and builds the pinned guide. `.cts` files emit CommonJS for
Electron; `.mts` build tools emit ES modules. `npm start`, `npm run package`,
and `npm run make` build automatically. JavaScript tests run against the compiled
runtime.

The wrapper loads the bundled entry page with Node integration disabled, context
isolation enabled, and renderer sandboxing enabled. It allows navigation to that
page and its anchors. Other local files and remote popups are blocked;
credential-free HTTPS links go to the system browser.

Startup obtains Electron's single-instance lock. A second launch quits its new
process and asks the existing window to restore/focus. Optional **File → New Window**
(`Ctrl+N` / `Cmd+N`) and vetted internal guide links create additional windows with
the same sandbox settings. Each window keeps its own pot, selected inventory ID,
game context, and picker views. Inventories, cookbook dishes, theme, and language
share the app's local profile. The guide uses Web Locks for coordinated inventory
edits and storage events for updates.

**File → Copy Link to Current Section** (`Ctrl+Shift+C` / `Cmd+Shift+C`) converts
the focused window's validated local URL into an HTTPS section/game link. The
guide's **Share** dialog lets users choose page settings, a pot or inventory
snapshot, or a link to the repository or development site. These choices stay
in the current window until it closes. All destinations use HTTPS, never the
installation path. Clipboard writes occur only on a user's copy action, and the
dialog offers a selected text fallback. **Options** contains language and theme
settings, plus validated JSON backup import/export through the browser's file
input and download APIs; no renderer Node access or new preload bridge is needed.

## Checks

Install both dependency sets as described in the [README](../README.md). Run `npm run check` for unit tests, lint, formatting, and strict wrapper and guide type checks. oxlint checks TypeScript sources and JavaScript tests with correctness rules and rejects explicit `any`; warnings fail CI. oxfmt checks code, documentation, and configuration. Run `npm run format` to format the wrapper or `npm run fix` to apply safe lint fixes and format both projects. The root tools exclude generated files and the guide submodule; the lint and formatting check commands validate the guide using its own configuration.

Run `npm run test:electron` from a graphical session. Its temporary profile keeps tests independent of personal app preferences, and its screenshot is saved to `out/test-results/electron-smoke.png`. On a headless Linux machine with Xvfb installed:

```sh
xvfb-run -a npm run test:electron
```

The native regression checks picked ingredient quantities across search rebuilds
and verifies that full-pot feedback appears above the selection without moving
it. Result counts stay visible in a separate row while an error is shown.
Native pointer targets and Shift+Enter/Ctrl or Command+Enter shortcuts remove one
or all copies without losing input focus. The guide's browser suite covers
translated errors and narrow layouts.

The smoke-test launcher uses `src/scripts/run-process.mts` to preserve the child's
exit code and report startup failures. Its 60-second deadline forcibly stops a
hung process and fails the test; profile cleanup runs even after a timeout.
Unit tests exercise the runner with real child processes.

Before changing build tooling or the submodule, also run `npm run make` and open the resulting packaged app. The electron-builder `afterPack` hook reads the ASAR archive to check the compiled guide entry point, its module imports, linked stylesheets and their SVG/image assets, individual fallback icons, and sprite sheets. It checks WebP sheet contents against their filename fingerprints and rejects TypeScript declarations, the browser-only service worker, and other development files. Unit tests exercise complete and deliberately incomplete archives. Linux AppImage builds need `mksquashfs`.

## Update the embedded guide

Normal checkout and CI use the committed submodule revision. They do not automatically follow the guide's latest branch.

After guide changes have been reviewed and committed in its own repository:

```sh
git -C app/foodguide fetch origin
git -C app/foodguide checkout <reviewed-guide-commit>
npm ci --ignore-scripts --prefix app/foodguide
npm run check
npm run test:electron
npm run make
git add app/foodguide
git commit -m "chore: update embedded Food Guide"
```

The parent commit records the gitlink; guide edits must be committed and pushed in the guide repository first. After pulling desktop changes, synchronize the pinned checkout with `git submodule update --init --recursive`.

## Dependencies

Use `npm run audit` to check all desktop and guide dependencies. Both CI workflows
require a clean audit before building distributables. Use `npm outdated` at the
root and repeat it with `--prefix app/foodguide` for the guide. Upgrade guide
dependencies in the guide repository.

Both repositories require Node.js 24.24.0+ within 24.x (LTS) or 26.15.0+ within
26.x (LTS). Desktop CI uses Node.js 24 and guide CI uses Node.js 26. Both
projects enforce the supported range through `.npmrc`.
The desktop build pins an electron-builder 27 prerelease. Verify all native
packages and the Windows installer transition before changing the pin.

`@electron/rebuild` 4.2.1 requests `node-gyp` 12, which requires `tar` 7.
The scoped override selects `node-gyp` 13.2 or later in the 13.x line so both
the builder and header downloader can use `tar` 8 directly. Remove the override
when `@electron/rebuild` accepts a compatible version. After changes, check
`npm ls node-gyp tar`, download headers into an empty directory with
`npm exec -- node-gyp install --devdir="/path/to/empty-directory"`, and verify the
native packages in the Build workflow.
