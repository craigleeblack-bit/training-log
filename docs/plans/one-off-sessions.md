# One-off sessions, and a clean front page

Set by the owner on 28 November 2026.

**The principle.** The front page stays clean. The weekly schedule is changed
only in Plan. Anything done on the spur of the moment is a one-off: it never
changes the schedule or next week.

## Steps

### 1. Remove the "Resume …" bar

- [x] Delete it from `src/screens/Today.tsx` and `src/screens/Week.tsx`, and
  the `.resume-bar` CSS.

Why it existed: sessions started from a space, a programme day or a run
recording have no `scheduleDay`, so they never matched a day card. Steps 2
and 3 give every such session a place instead.

### 2. Starting a routine that is on today's schedule

- [x] In `startWorkout` (`src/actions.ts`): a routine started without a day
  card, on a day the routine repeats on, gets that day as its `scheduleDay`.
  So starting it from a space, Plan or the "+" ticks today's card, and resumes
  today's unfinished session rather than making a second one. Programme
  sessions are left alone.
- [x] Test in `src/actions.test.ts`.

### 3. One-off cards on Today

- [x] Pure `oneOffs(routines, workouts, today)` in `src/lib/today.ts`: today's
  sessions (in progress or done, not skipped) that are not the session behind
  any card of this week. Tested in `src/lib/today.test.ts`.
- [x] Today shows them under the scheduled cards, labelled "One-off", ticked
  when done, opening the same routine screen (`/workout/:id`). A run being
  recorded opens its recording (`/track/:id`).
- [x] A "+" button under the cards opens a small sheet: any routine (a one-off
  run of it), or an empty quick session by name. Neither changes the routine
  or the schedule.

Done: a run recording, a quick session, a routine from a space and a
programme day started today each show as a card on Today, and nowhere next
week.

### 4. A Rest note on the Week page

- [x] On `/week`, a day with nothing scheduled shows a pale post-it of the same
  shape and tilt, with the `rest` icon and "Rest". It is not a link. Today's
  own empty state stays as it is.

### 5. Programmes that keep coming back

- [x] Look at everything that can create or restore one: the upgrades and
  `populate` in `src/db/schema.ts`, `src/main.tsx` (and its development-only
  import hook), sync, and any starter file. Report what is found; no guessed
  fix.
- [x] Test that an old database upgraded to the current version gains no
  programmes.

## Left out

- The Plan screen's layout and the programme screens.
- Programmes on Today or Week.
- One-offs on the Week page: they are today's business only.

## What was found about programmes (step 5)

Nothing in the app's own code creates a programme by itself: not the
upgrades, not `populate` (it adds only the starter timers), not start-up,
and no earlier commit ever did. A test (`src/db/programmes.test.ts`) now
holds that. Programmes are only made by Plan's "+", a space's "+ Programme", or
Duplicate, or by loading a file. Not reproduced. The likely ways back:

- **The private starter file** `seed/starter-backup.json` holds three
  programmes with fixed ids, one of them active. Loading it again, from
  Settings (replace or merge) or through the development-only
  `__importBackup` hook in `src/main.tsx`, brings all three back.
- **An older backup** restored from Settings brings back whatever it held.
- **Sync:** a device (or a browser on the computer) that still has the
  programme and then signs in, or syncs after being offline, uploads it again
  to every device. The development server also talks to the real sync
  database (`.env` is shared), so a signed-in development copy counts too.
  (Seen in this session: the preview on localhost:5175 tried to reach the
  sync service, and was refused only because that address is not on its
  allowed list.)

Worth checking before any fix: is the programme that comes back one of the
starter ones (ids `pg-…`), and is any other browser or device signed in?

## Checked

- 162 tests and the build pass.
- At 375 px, dark and light, in the preview with made-up data: no Resume bar
  on Today or Week; a space's Start on a routine scheduled today ticked
  today's card; a routine and a named quick session from "+" showed as
  One-off cards, the quick session ticked once finished, and neither
  appeared on next week's page; empty days showed the Rest note.
- Not tried live: a GPS run recording as a one-off card (covered by the
  `oneOffs` test only), and a programme day started today.
