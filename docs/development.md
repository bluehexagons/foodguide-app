# Development and maintenance

The desktop repository contains the Electron wrapper and build configuration. The guide's data, UI, translations, and assets live in the separate [Food Guide repository](https://github.com/bluehexagons/foodguide), pinned here as `app/foodguide`.

The guide's browser suite includes keyboard navigation and axe-core accessibility
audits of every panel in both themes and every supported language. It also checks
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
in a graphical session. Guide CI runs static checks and four focused Chromium
smoke scenarios. Full browser and accessibility audits are developer-run; run
both browsers when reviewing guide UI or deployment changes.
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
| `src/lib/`                     | Navigation policy and packaging file selection                                                                                |
| `forge.config.mts`             | Makers, asset generation, package verification, and Electron fuses                                                            |
| `src/scripts/`                 | Generate sprites/icons, verify packaged assets, and run native smoke tests                                                    |
| `tests/`                       | Wrapper regression tests and the real Electron smoke test                                                                     |
| `tools/image-size-compat/`     | Local callback-compatible adapter for the DMG image parser                                                                    |
| `app/foodguide/`               | Guide submodule; see its [development documentation](https://github.com/bluehexagons/foodguide/blob/main/docs/development.md) |
| `dist/`, `.generated/`, `out/` | Ignored generated icons, packages, and test captures                                                                          |

Production and build sources use strict TypeScript. `npm run build` compiles the
wrapper to `dist/` and builds the pinned guide. `.cts` files emit CommonJS for
Electron; `.mts` build tools emit ES modules. Forge loads `forge.config.mts`
through its TypeScript configuration support after the scripts have been built.
`npm start`, `npm run package`, and `npm run make` build automatically.
JavaScript tests run against the compiled runtime. The small `image-size-compat`
installation adapter remains JavaScript so it can run during dependency installation.

The wrapper loads the bundled entry page with Node integration disabled, context
isolation enabled, and renderer sandboxing enabled. It allows navigation to that
page and its anchors. Other local files and remote popups are blocked;
credential-free HTTPS links go to the system browser. Squirrel installation
events exit before normal startup.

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

Install both dependency sets as described in the [README](../README.md). Run `npm run check` for unit tests, lint, formatting, and strict wrapper, Forge, and guide type checks. oxlint checks TypeScript sources and JavaScript tests with correctness rules and rejects explicit `any`; warnings fail CI. oxfmt checks code, documentation, and configuration. Run `npm run format` to format the wrapper or `npm run fix` to apply safe lint fixes and format both projects. The root tools exclude generated files and the guide submodule; the lint and formatting check commands validate the guide using its own configuration.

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

Before changing build tooling or the submodule, also run `npm run make` and open the resulting packaged app. The Forge `postPackage` hook reads the ASAR archive to check the compiled guide entry point, its module imports, linked stylesheets and their SVG/image assets, and sprite sheets. It also rejects TypeScript declarations and other development files. Unit tests exercise complete and deliberately incomplete archives. Linux AppImage builds need `mksquashfs`.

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

Use `npm run audit` to check the desktop runtime, all guide dependencies, and
the desktop build tooling. Both CI workflows run it before building distributables.
The full desktop audit reports the moderate
[glob advisory GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g)
and allows it only at the reviewed dependency paths in the Debian and Squirrel
makers. Those makers still depend on the legacy callback API. Build installers
from trusted source trees in a disposable runner. The runtime and guide audits
fail on any advisory. Remove the exception when upstream makers update their
legacy dependency chains.
Use `npm outdated` at the root and repeat it with `--prefix app/foodguide` for
the guide. Upgrade guide dependencies in the guide repository.

Both repositories require Node.js 24.22.3+ within 24.x (LTS) or 26.13.1+ within
26.x (LTS). CI uses Node.js 24, `.nvmrc` selects 24.22.3 for local development,
and `.npmrc` enforces the supported range during installation. Forge 8 uses ES modules for its tooling
configuration.

Both projects use `@types/node` 26 for build-time declarations. Forge's `listr2`
declarations also require `InspectColor`, which Node.js 24 declarations do not
export. The wrapper and build tools must continue to run on Node.js 24; avoid
introducing newer runtime APIs just because the declarations accept them. Recheck
the typing requirement when upgrading Forge or `listr2`.

`@reforged/maker-appimage` 6 supports Forge 8 directly. It resolves the same
8.0.1 maker base as the other makers, so the earlier dependency override is no
longer needed. Run an AppImage build when upgrading either package.

The root `allowScripts` entry permits the reviewed `electron-winstaller` script to select its host architecture's 7-Zip files. When upgrading that dependency with npm versions that require script approval, inspect the changed script and refresh the pinned approval.

### DMG image parser compatibility

The macOS DMG toolchain still requests the old `image-size` API:

```text
@electron-forge/maker-dmg → electron-installer-dmg → appdmg → image-size
```

[GHSA-w3rx-r6r6-pgpr](https://github.com/advisories/GHSA-w3rx-r6r6-pgpr) concerns an infinite loop when parsing a malformed ICNS image. The targeted `appdmg` override replaces its vulnerable parser with `tools/image-size-compat`. The adapter uses the pinned [community-maintained `image-size-next@2.1.1`](https://github.com/lcf2212dev/image-size-next/blob/main/SECURITY.md) buffer parser and implements the file-path and callback API that `appdmg` expects, using Node.js file reads.

The override's `../../tools/image-size-compat` path is relative to `node_modules/appdmg`. Keep the adapter installed as a direct development dependency so its compatibility tests also run on Windows and Linux, where `appdmg` is optional and skipped. Tests cover buffers, synchronous file reads, background callbacks, missing-file and parser errors, and malformed ICNS input in a child process with a timeout. The macOS CI job also verifies that the installed `appdmg` resolves this adapter and builds an actual DMG.

The parser and adapter are development dependencies excluded from the app archive. Recheck the fork and override when the DMG toolchain updates; remove the adapter once upstream provides a compatible patched parser.

`@electron/asar` 4.3.4 accepts patched `glob` and `minimatch` on its dependency
branch. Forge's `node-gyp` still expects the streaming extraction API from `tar` 7. The `node-gyp` override adapts that API to `tar` 8.1.4 while preserving
`node-gyp`'s downloaded-header checksum verification. The adapter is limited to
the build tooling. Its tests cover streaming and file-based extraction. Recheck
clean header acquisition and installer builds on toolchain updates, and remove
the adapter when `node-gyp` adopts a compatible patched archive reader.
