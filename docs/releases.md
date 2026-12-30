# Releases

The Build workflow runs checks, dependency audits for both repositories, native Electron smoke tests, and electron-builder packages on Windows, Linux, and macOS. It runs on pushes to `main` and maintainer dispatches, and uploads artifacts for three days.

The Release workflow checks, audits both dependency sets, requires the native
Electron smoke test, and builds Windows and Linux for version tags. It publishes
a GitHub release with generated notes and `SHA256SUMS.txt`. macOS DMGs are available
as Build workflow artifacts and through local builds on a Mac. They are not
published by the Release workflow.

## Versioning

Keep the app's major.minor.patch aligned with the embedded guide release. The
first app build uses a SemVer suffix such as `1.2.7-app.0`; increment it for
app-only fixes, for example `1.2.7-app.1`. The guide's About tab displays both the desktop version and commit and the
embedded guide version and commit. Source archives without Git metadata show
`unknown` for the corresponding commit. Tag the app release commit with `v` followed by
the app package version.

## Publish a version

1. Update `package.json` and `package-lock.json` together, for example with `npm version 1.2.7-app.4 --no-git-tag-version`.
2. Synchronize the guide submodule, install both dependency sets, and run `npm run check`, `npm run audit`, `npm run test:electron`, and `npm run make`.
3. Open the packaged app and check the guide, icons, recipe entry, and saved preferences.
4. Commit and push the tested release commit to `main`, then verify the Build workflow succeeds.
5. Create an annotated tag matching the package version and push it:

```sh
version=$(node -p 'require("./package.json").version')
git tag -a "v$version" -m "Food Guide desktop $version"
git push origin "refs/tags/v$version"
```

6. Verify the Release workflow succeeds and the GitHub release points to the tested commit. Include any upgrade instructions in the release notes. Download the four published files, check their hashes, and confirm **Help → Check for Updates…** on the previous release finds the new downloads.

For a manual release run, supply an existing version tag. The workflow checks out `refs/tags/<tag>`, not a branch with the same name. Publishing waits for both platform builds and has write permission only in the publishing job.

## Artifacts

Windows releases contain the NSIS setup executable and a portable ZIP. Linux releases contain an AppImage and a Debian package. These are architecture-specific builds; the current CI runners produce x64 artifacts.

The publishing job checks all four download names against the tag and the names used by installed desktop update checkers. It rejects missing, empty, duplicate, or unexpected files before publishing. Debian packages keep the published version format so `apt` can order upgrades across the packaging change. Download the release files and `SHA256SUMS.txt` into the same directory, keep their original names, and run `sha256sum --check SHA256SUMS.txt` there.

GitHub's automatic source ZIP and tarball do not contain the guide submodule. Use the recursive clone instructions in the [README](../README.md) to build from source.

AppImages need a compatible Linux userspace. If FUSE is unavailable, the AppImage runtime supports `--appimage-extract-and-run` to run from a temporary extraction. Debian packages declare their required system libraries.

The current workflow does not configure code-signing certificates or macOS notarization.

## In-app update checks

**Help → Check for Updates…** makes an on-demand request to the public GitHub
latest-release endpoint and compares the published version with the installed
desktop version. For a newer release it links to the Windows installer or
portable ZIP, or to the Linux AppImage or Debian package for the current
architecture, when attached. The release notes are available from the same dialog.
The Windows installer filename has no architecture suffix, so its availability
is checked against the matching portable ZIP.

The app hands off downloads to the user's browser. The first NSIS release
requires users with a Squirrel installation to uninstall that version in
Windows Settings before installing the new package. The Windows CI smoke test
installs the last published Squirrel build, verifies the transition, and
checks the profile and Start menu shortcut. It also launches the installed and
portable apps and compares their bundled application archives.
