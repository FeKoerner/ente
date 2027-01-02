# Gans: plan

A modified version of Ente's macOS desktop app that adds star ratings and pick/reject flags for organizing photos. They are stored only on the Mac, are never sent to Ente, and are separate from Ente's favorites.

## Versions

The app is called Gans. It always shows two versions, such as "Gans 3.1 · Ente 2.0.1": its own, and the version of Ente it is based on.

| Where             | Name                                       |
| ----------------- | ------------------------------------------ |
| About Gans        | Version 3.1 (Ente 2.0.1)                   |
| DMG               | `Gans-3.1-Ente-2.0.1-arm64.dmg`            |
| Release title     | Gans 3.1 (based on Ente 2.0.1)             |
| Tag               | `gans-3.1-ente-2.0.1`                      |
| Production branch | `gans-ente-X.Y.Z` for new versions of Ente |

Gans's version goes up whenever Gans itself changes: 3.1 to 3.2 for a feature or fix, 3.x to 4.0 for a big change. When only Ente's version changes, it stays the same. Up to 3.0, it was called "Mod", and the DMGs, tags (`mod-3.0-ente-X.Y.Z`) and branches (`ratings-X.Y.Z`) were named differently. Those names stay, so that links keep working.

| Gans  | Adds                                                   | Status  |
| ----- | ------------------------------------------------------ | ------- |
| 1     | Star ratings, rating filter and sort, Select filtered  | Done    |
| 2     | Pick, Reject and Unflagged flags, flag filter          | Done    |
| 2.1   | Include higher toggle, Ente's star shape               | Done    |
| 2.2   | Invert stars button                                    | Done    |
| 2.3   | Check for Updates greyed out, with the reason          | Done    |
| 2.4   | Two-part version                                       | Done    |
| 2.5   | Favorites filter                                       | Done    |
| 3.0   | Own app: Gans, with its own name, icon and data folder | Done    |
| 3.1   | New names with both versions                           | Done    |
| Later | Gans: DMG for a few trusted people                     | Built   |
| Later | Windows support                                        | Planned |

| Branch                        | Based on                             | Use                     |
| ----------------------------- | ------------------------------------ | ----------------------- |
| `claude/quirky-edison-ykngoi` | Ente's development code (2.0.2-beta) | Development and testing |
| `ratings-2.0.1`               | Ente's stable 2.0.1 release          | Production              |
| `ratings-2.0.0`               | Ente's stable 2.0.0 release          | Previous version        |

The automated tests run on Linux. The Gans DMGs (3.0 on Ente 2.0.0 and 2.0.1, Apple silicon) were built and opened on a Mac. A downloaded copy on another Mac hasn't been tried yet.

## Decisions

- **macOS only.** The API is exposed only on macOS. Web, Windows, Linux and mobile don't change.
- **Storage** uses `node:sqlite`, which is built into Electron, so there is no new dependency.
- Ratings and flags survive logout and return when the same account logs back in.
- Hiding the UI also turns off its shortcuts, filters and sorting. It is shown by default.
- While the viewer is open, the filtered list and its order stay fixed. Deleted photos still leave the list.
- Filters and sort carry over between albums and reset when the app restarts.
- An edited copy or re-upload is a new file to Ente, so it starts unrated and unflagged.
- In the gallery, keys act on the selected items. With nothing selected, they do nothing.
- The map, feed and large-file cleanup views are not included.
- Nothing in the mod deletes photos.

## Shortcuts

| Key    | Action           |
| ------ | ---------------- |
| 1 to 5 | Rate             |
| 0      | Clear the rating |
| P      | Pick             |
| R      | Reject           |
| U      | Unflag           |

They work in the gallery and the viewer. They are ignored in text fields, dialogs and menus, and together with Cmd, Ctrl or Option. X is unchanged: Archive in the viewer, nothing in the gallery.

## Filter bar

- **Favorites** shows only Ente's favorites in the current view. It only reads them.
- **Picked, Rejected, Unflagged** and **Unrated, 1 to 5** can each be combined freely. A photo has to match every kind of filter that is in use.
- **Include higher** (on by default, saved): switching a star on also switches on all higher stars. Switching one off affects only that star. Flipping the toggle doesn't change the current filter.
- **Invert stars** swaps the selected ratings, including Unrated. It is disabled when none or all are selected.
- **Select filtered** uses Ente's own selection on the filtered list, including items that are not scrolled into view.
- **Sort by rating** keeps the view's order for equal ratings, and turns off date headings.

## Where things are

| What                       | Where                                                                                                                 |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Database                   | `desktop/src/main/services/local-metadata-db.ts`                                                                      |
| Bridge to the app          | `localOrganization` in `ipc.ts`, `preload.ts` and `web/packages/base/types/ipc.ts`                                    |
| State                      | `web/apps/photos/src/services/local-ratings.ts`                                                                       |
| Filter, sort and key logic | `web/apps/photos/src/utils/local-ratings.ts`                                                                          |
| UI                         | `web/apps/photos/src/components/ratings/`                                                                             |
| Gans's version             | `desktop/src/main/gans-version.ts`                                                                                    |
| Tests                      | `desktop/tests/`, `web/apps/photos/tests/local-ratings.test.tsx`, `web/apps/photos/desktop-e2e/local-ratings.spec.ts` |

The database is `local-metadata.db` in the app's data folder, `~/Library/Application Support/Gans/` (`ente/` before 3.0). Entries are kept per server, account and file. An older version can't open a database from a newer schema: it leaves the file untouched and turns ratings off. Version 1 uses schema 1, and version 2 and later use schema 2.

Replacing the app keeps the database. It exists only on that Mac, so it needs a backup.

## Gans

- Gans uses Ente's servers and a normal Ente account, and can be installed next to the official app. Each app has its own data folder, keychain entry and sign-in.
- The packaging settings are in `desktop/scripts/gans-builder.js`, on top of Ente's `electron-builder.yml`. Only `npm run build-gans` and `npm run build-gans:dmg` make Gans; Ente's own build commands don't.
- The icons are in `desktop/build/gans/` and `web/apps/photos/public/images/gans.svg`, made from [gans-icon.svg](gans-icon.svg).
- The name is changed only in the menus, the window title, the menu bar item, the About panel and the icon in the sidebar. The sign-in and lock screens keep Ente's logo, and texts about the Ente account keep saying Ente.
- `ente://` links stay with the official app. When signing in with a passkey, return to Gans after the browser step and choose "Check status".
- Ente's servers see the name Gans in the browser identification (user agent), but not the mod version.

After moving to a new version of Ente, search the menus and titles for new uses of "Ente", and test sign-in, passkeys and the greyed-out update item.

## Moving to a new version of Ente

The mod can't update itself. The official app doesn't show the ratings and flags.

1. Quit the app and back up `local-metadata.db`.
2. Create a branch from Ente's release tag, and put the mod's commits on top. `27e1a2ef` is the Ente commit that the development branch starts from. In the commands, replace `X.Y.Z` with the new version.

    ```sh
    git fetch origin
    git fetch https://github.com/ente/ente tag photos-desktop-vX.Y.Z --no-tags
    git switch -c gans-ente-X.Y.Z photos-desktop-vX.Y.Z
    git cherry-pick 27e1a2ef..origin/claude/quirky-edison-ykngoi
    ```

3. Resolve any conflicts, then run the tests.
4. In `web`, run `npm ci`. In `desktop`, run `npm ci`, `npm run postinstall`, `npm run build-renderer` and `npm run build-gans -- --arm64`.
5. Try the build with a separate data folder, using `--user-data-dir`, before replacing the installed app.

Don't open the same data folder with an older version of Ente than the one that last used it.

Change `gansVersion` only when Gans itself changes. Don't add it to the version in `package.json`, which is sent to Ente and used when checking for updates.

The 2.0.0 branch differs slightly: the update item is adapted to that version, and the desktop end-to-end test is left out because its fixture doesn't exist there. On 2.0.1, all commits applied without conflicts, and the end-to-end test runs there.

## Later: sharing with a few trusted people

The shared app is called **Gans**, German for goose. Its icon is [gans-icon.svg](gans-icon.svg), an original drawing that doesn't use Ente's logo. It is not signed with an Apple Developer certificate.

A macOS DMG, downloaded from a GitHub release on the fork. A Windows installer can follow once the mod supports Windows. This is not meant for the public.

Before the first release:

1. **Test first.** The production version passes its checks on a Mac.
2. **Own identity (done in 3.0).** Still to check on a Mac: sign-in, "Open at login", and running next to the official app.
3. **Updates off (done in 3.0).** The build leaves out Ente's update settings, so nobody is offered the official version. Check in the DMG that the update item is greyed out.
4. **No paid signing.** Give the app an ad-hoc signature, which is free, because Apple silicon Macs don't run apps without any signature. macOS still blocks the first start of a downloaded copy. Each person has to allow it once under System Settings, Privacy & Security, and possibly again for new versions. Include these steps in every release, and never tell people to turn off Gatekeeper.
5. **License.** Ente is under AGPL-3.0. Keep its license and notices, say that the app is modified, and link the exact source commit in each release.

For each release:

1. Build the DMG on a Mac from the production branch with `npm run build-gans:dmg -- --arm64`, for both Apple silicon and Intel if someone needs it.
2. Install it on a Mac or user account that has never had the app. Check the first start, the version shown, rating, and a restart.
3. Tag the commit with both versions, such as `gans-3.1-ente-2.0.1`, and create the GitHub release with the DMG, its SHA-256 checksum, the changes and the source link.
4. Tell everyone about it, because the app can't update itself. Do this quickly when Ente fixes a security problem.

Tell people that ratings and flags stay on their own Mac and need a backup, that Ente doesn't support this version, and that everything else, such as deleting photos, affects their real Ente account.

GitHub Actions could build the releases later, but Ente's own workflow needs Ente's certificates and accounts.

## Later: Windows

- Switch the feature on for Windows in `preload.ts` and `ipc.ts`. The database code doesn't depend on the platform.
- Adapt the texts that say "Mac", and explain missing updates in local Windows builds.
- Check the shortcuts with Ctrl instead of Cmd, and with different keyboard layouts.
- Build and test on a Windows PC, x64 first, including the installer and a restart.
- Keep the database safe: Ente's Windows uninstaller is set to delete the app's data. Check what happens during an update.
- Ratings stay separate on each computer. Moving them would need an export and import.

## Not included

- Capture-date and filename sorting.
- Any new way to delete, or any extra confirmation.
- Syncing or exporting ratings and flags.
