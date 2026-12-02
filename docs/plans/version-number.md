# Version number at the bottom of Settings

Planned 2 December 2026. Small change: no questions needed.

**Goal and why.** The owner wants to see which copy of the app the phone
is running, so "reopen the app once to pick up the update" can be checked
rather than guessed. It updates itself on every publish.

**Priority.** A small fix. It jumps ahead of nothing, and it makes every
later phone check easier, so it goes first.

## What it shows

One quiet line at the very bottom of Settings, `--text-small`, `--muted`,
centred: **Version 2 Dec 2026 · a6995db** (the publish date and the short
commit). In the dev server it reads **Version dev** with today's date.
Nothing to tap.

## Steps

- [x] `vite.config.ts`: a `define` of `__APP_VERSION__` (short commit) and
  `__APP_BUILT__` (ISO date) at build time. The commit comes from
  `GITHUB_SHA` (set by GitHub Actions, so `deploy.yml` needs no change),
  else from `git rev-parse --short HEAD`, else `dev`. Declare both in a
  new `src/globals.d.ts` (the project has no `.d.ts` file yet).
- [x] `src/lib/version.ts`: `versionLine(commit, isoDate)` gives the text
  ("Version 2 Dec 2026 · a6995db"), with a test beside it.
- [x] `src/screens/Settings.tsx`: the line under "Erase all data".

**Built 2 December 2026.** The dev server reads "Version <today> · dev" (the date comes first, as in a build). Checked: the test (3 cases), 254 tests, the build, and the built preview at 375 px showing "Version 2 Dec 2026 · 869a6eb", the commit it was built from. Not yet on the phone.

Done: the built app (`training-log-built` preview) shows the commit it was
built from; tests and build pass.

## How it's checked

- The test for `versionLine` (date formatting, `dev`).
- `npm run build`, then the built preview at 375 px: the line is there and
  matches `git log -1`.
- **On the phone:** after the next publish, Settings → bottom shows the same
  short commit as the newest commit on `main`. If it shows an older one, the
  phone is on an old copy: close and reopen the app.

## Out of scope

- A changelog screen or "what's new".
- Telling the user an update is waiting (the app already updates itself).

## Overlap

Design review step 5 restyles Settings' cards. This adds one line below
them, so there is no clash; build it whenever.
