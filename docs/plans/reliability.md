# Reliability release

Planned 29 November 2026 from an outside review. Built 29 November 2026 on `further-development`. Do the steps in order; tick
each one here (`- [x]` under its heading) when it is committed.

## Context

An outside review found that the app can lose or misreport things after they are recorded.
I checked each report against the code, and all of them are real:

1. **Overnight cleanup deletes real sessions.** `closeStaleWorkouts` (`src/lib/close.ts:21`)
   counts only logged sets and ticked exercises as activity. A session that holds only a GPS
   route, a time, an effort score or a note gets deleted, and its route stays in storage with
   no session. **Also found:** a run recorded across midnight is open from an earlier day,
   so the cleanup can delete its session *while it is still recording*. The recording is kept
   in localStorage (`track-recording` in `src/trackContext.tsx`), not yet in `tracks`.
2. **Deleting a session or a space leaves its routes behind** (`deleteWorkout`,
   `deleteSpace` in `src/actions.ts`). Running totals and bests (`Review.tsx` reads
   `db.tracks` directly) still count them.
3. **Restore can wipe the routes.** In replace mode `importBackup` (`src/db/backup.ts:53`)
   always clears `tracks`, even when the file has no sessions in it. Validation only checks
   that each section is a list. Nothing is kept for undoing a bad restore.
4. **An untimed GPX file gets a made-up time.** `fromGpx` (`src/lib/track.ts:201`) gives
   each point one second, so pace, splits and personal bests are invented.
5. **A double tap on Start can make two sessions.** `startWorkout` (`src/actions.ts:44`)
   looks for an open session and creates one in two separate steps. A quick session never
   resumes, so a double tap always makes two.
6. **"Last time" can come from a later session** when logging a past day. `lastTime`
   (`src/db/queries.ts:118`) only leaves out the current session.
7. **First run:** a fresh install shows "Rest day", and Quick session says "Add a space in
   Plan first" (`Today.tsx:80`). Tracking a route needs a space too (`TrackScreen.tsx`).
8. **Keyboard focus escapes the bottom sheet** (`Sheet`, `src/ui.tsx:267`), which the
   confirm dialog also uses.

The goal is a release where nothing recorded disappears or turns into made-up numbers.

**Decided by the owner (29 Nov 2026):** routes already cut off from their sessions are
**removed quietly**, so Running matches the log.

No database version is needed. The only new field (`Track.untimed?`) is optional and not
indexed, which fits the house rule. Everything is on `further-development`. Each step is
its own commit, with `npm test` passing.

## Steps

### 1. Cleanup keeps sessions with real activity, and routes go with their session
- [x] Done 29 November 2026.
- `src/lib/close.ts`: add `db.tracks` to the transaction. A session counts as having
  activity if it has any of: a set with a value (`hasValue`), a ticked item, a route for
  its id, `minutes`, `rpe`, `backResponse`, or `notes` that are not blank. Pull this into an
  exported `hasActivity(workout, sets, trackCount)` so it can be tested on its own.
- `closeStaleWorkouts(db, today, opts?: { keep?: string[] })` leaves the ids in `keep`
  alone. `useCloseStale.ts` passes the recording's `workoutId` (read through a small
  exported `recordingWorkoutId()` in `trackContext.tsx`, which wraps the existing `recall()`).
- A session closed with only a route gets its `minutes` from the route, the same rule as
  `fillMinutes`.
- After closing, the same run removes routes whose session no longer exists (the owner's
  choice). Keep it in this transaction, as one extra pass, so it also fixes old devices.
- `deleteWorkout` and `deleteSpace` (`src/actions.ts`) also delete routes in the same
  transaction (`db.tracks.where('workoutId')`).
- **Tests** (`close.test.ts`, plus a new `actions.test.ts` if needed): a session with only a
  route, only a note, only minutes or only an effort score is closed, not removed. A
  session with nothing is still removed. A kept id is left alone. An orphan route is removed.
  `deleteWorkout` and `deleteSpace` leave no routes.
- **Done when:** the tests pass, and in the preview a back-dated session with only a note
  survives a reload.

### 2. Safer backup restore
- [x] Done 29 November 2026. Decided while building: routes in a file whose session is not in it
  (left by the old bug) are left out quietly rather than refusing the whole file; sets that point
  at a missing session still refuse it. The confirm sheet leaves out sections empty on both
  sides. Erase all data also removes the restore point.
- `validateBackup` (`src/db/backup.ts`) also checks the rows:
  - every row is an object with a string `id` (`key` for settings);
  - a workout has a `date`, a `status` and a `spaceId`;
  - a track has `workoutId` and `segments`, and a set has `workoutId` and `exerciseId`.
  Error messages name the section in plain words ("The backup's sessions are damaged.").
- New pure `restorePlan(backup, mode, current)` in `backup.ts`. It works out which tables
  are replaced, which are kept and which are merged, and it refuses a file whose sets or
  routes point at sessions that will not exist after the restore. Replace rules:
  - a section that is in the file is replaced;
  - a section that is not in the file is kept;
  - `sets` and `tracks` are replaced whenever `workouts` is, because they belong to sessions.
  This removes the "always clear tracks" line. `importBackup` uses this plan.
- **Restore point:** before writing, `importBackup` saves an `exportBackup` copy of what is
  there now into a separate small Dexie database (`training-log-restore-point`, one
  row). It never syncs and is not part of `TABLES`, so it changes nothing in
  `schema.ts`. Settings gets "Undo last restore" while a restore point exists. It replaces
  everything with the saved copy, then removes the copy. A new restore overwrites it.
- Settings' confirm sheet lists what will happen, using the plan, e.g. "Replaces: sessions
  (12), routes (3). Keeps: timers, passes." Keep it to two short lines.
- **Tests** (`src/db/backup.test.ts`, new): a notes-only file in replace mode keeps the
  sessions and routes. A file with sessions replaces sets and routes too. A damaged row or a
  set pointing at a missing session is refused, and nothing is written. Undo brings back
  the exact earlier data.
- **Done when:** the tests pass, and in the preview, export → restore → undo gives back the
  same counts in Settings.

### 3. Untimed GPX: map and distance only
- [x] Done 29 November 2026. An untimed route takes the session's start as its own start and end,
  so it still shows on the session.
- `fromGpx` returns `{ segments, timed }`. `timed` is true only when every point has a time
  and the times never go backwards. When it is false, the points keep a plain counter, so
  they stay in order.
- `Track.untimed?: boolean` (optional, not indexed, no new version). `importGpx` sets it and
  stores `seconds: 0`.
- `isUntimed(track)` in `track.ts`: `track.untimed`, or a first point before the year 2000.
  The old importer started its made-up clock at zero, so this catches routes imported
  before this fix with no upgrade.
- `personalBests`, `trackPace` and splits skip untimed routes. `TrackSummary` shows
  "Time not in file" in place of time, pace and splits. `toGpx` leaves out `<time>` for
  them. The session's `minutes` is not filled in from an untimed route.
- **Tests** (`track.test.ts`, `running.test.ts`): an untimed file gives the right distance,
  `timed: false`, and no best, pace or splits. An old route with a clock near zero counts as
  untimed. A timed file is unchanged.

### 4. One session per Start, however fast the taps
- [x] Done 29 November 2026. On the routine screen the guard is on the first exercise tap, which
  is what starts the session there.
- `startWorkout`: put the lookup and the `add` in one `db.transaction('rw', db.workouts, …)`.
  IndexedDB runs write transactions on the same table one after another, so the second call
  sees the first one's session.
- Add a `useBusy()` hook in `src/ui.tsx`. It wraps an async handler, ignores taps while the
  first one is still saving, and gives a `busy` flag for `disabled`. Use it on the Start
  buttons in `Today.tsx`, `SpaceScreen.tsx`, `ProgrammeScreen.tsx`, `WorkoutScreen.tsx`
  and `TrackScreen.tsx`. This also covers quick sessions, which never resume.
- **Tests:** two `startWorkout` calls together for the same routine and day give one id and
  one session.

### 5. "Last time" up to the session's own date
- [x] Done 29 November 2026. `lastRoutineSession` has no caller outside the tests, so it seeds
  nothing and was left as it is.
- `lastTime(db, exerciseId, before?: { workoutId; date; startedAt })` only counts done
  sessions dated earlier, or on the same date and started earlier. The one caller
  (`SessionFlow.tsx:153`) passes the workout. Check whether `lastRoutineSession` seeds
  anything for back-dated sessions, and give it the same cutoff if it does.
- **Tests** (`db.test.ts`, "last time"): when back-filling a session dated before a later
  one, the later session is not suggested.

### 6. First log on a fresh install
- [x] Done 29 November 2026. The dashed "+" is hidden while the first-session button shows, so
  there is one "+" on an empty Today. Track's "Create a space first" link is gone too.
- `ensureSpace()` in `src/actions.ts`: gives back the first space, or creates "Home" (home
  icon, first colour, order 0) when there is none. It runs inside `startWorkout`'s
  transaction (step 4) when `spaceId` is missing, so a space is made only when a session is
  actually saved. `StartArgs.spaceId` becomes optional.
- `Today.tsx`: with no routines and no sessions at all, the rest panel becomes a "Log your
  first session" button that opens the "+" sheet. The sheet's quick session works with no
  space, and "Add a space in Plan first" goes. `TrackScreen` uses the same fallback.
- **Tests:** `startWorkout` with no spaces makes one space and one session. A second start
  makes no second space.
- **Done when:** in the preview, after Erase all data, Today offers the first-session button,
  and a quick session saves and survives a reload.

### 7. Focus stays in the sheet
- [x] Done 29 November 2026. Only the sheet on top answers the keyboard, so Escape on a confirm
  opened from a sheet now closes just the confirm (before, it closed both).
- `Sheet` (`src/ui.tsx`): on open, remember `document.activeElement`, then move focus to the
  sheet (`tabIndex={-1}` on the panel, `aria-modal="true"`). Tab and Shift+Tab loop
  through the sheet's controls. On close, focus goes back to the control that opened it,
  if it is still on the page. This covers the confirm dialog and every editor.
- **Done when:** in the preview, Tab from Today's "+" sheet never reaches the navigation
  behind it, and Escape puts focus back on "+".

## Verification (end of the build)
- `npm test` and `npm run build`, with no type errors.
- Preview (`training-log-alt`, port 5174) checks named in each step, in light mode.
- Update `STATUS.md` and tick these steps. Commit and push `further-development`. Ask the
  owner before merging to `main`, which publishes.
- Phone checklist for the owner: record a short walk across midnight (or leave one
  recording, then reopen the app the next day); import a GPX file without times; restore,
  then "Undo last restore"; double-tap Start on a routine.

## Left out on purpose
- The 740 kB bundle warning (speed, not reliability; a separate piece of work).
- Two devices syncing a restore or a cleanup at the same time (unverified today; noted in
  STATUS).
- Bringing deleted sessions back. The owner chose to remove cut-off routes instead.
