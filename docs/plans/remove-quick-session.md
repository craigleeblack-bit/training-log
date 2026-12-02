# Remove "Quick session"

Planned 2 December 2026. Small change. The owner chose to remove it (2
December 2026): its purpose was unclear.

**Goal and why.** One less choice on the "+" sheet and on a space's page.
Everything it did is covered by "Single exercise" and "Track a run, walk or
ride".

## Where it appears, and what relies on it

| Place | What it does | After |
|---|---|---|
| Today's "+" sheet, top card (`src/screens/Today.tsx`, `OneOffSheet`) | A name box and Start: an empty session | Gone. The sheet opens on "Single exercise" |
| A space's page, "Quick session" button (`src/screens/SpaceScreen.tsx`) | An empty session in that space | Gone. "+ Programme" / "All history" takes the row on its own |
| A fresh install's "Log your first session" (`Today.tsx`) | Opens the "+" sheet | Unchanged. The sheet offers "Single exercise" (type a name to create the first exercise) and "Track a run" |
| `startWorkout` with no routine (`src/actions.ts`) | Makes an empty session | **Stays.** A GPS recording (`TrackScreen.tsx`) and a programme day with no routine make empty sessions this way. The fallback title "Quick session" becomes "Session" |
| `addExercise` (`src/lib/logging.ts`) | The first exercise added to an empty session makes it set by set | Stays (a recording or programme day can still have exercises added) |
| The session screen's minutes, effort, notes, "Add exercise", "Save as routine" | Used by empty sessions and any session | Stays |
| Tests that start a session with no routine (`actions.test.ts`, `today.test.ts`, `close.test.ts`, `routineFromDay.test.ts`) | Test the empty-session path, which stays | Kept; only a check on the words "Quick session" changes, if any |

**What is lost:** starting, from the "+" sheet, a named session with no
exercises at all (just minutes, effort and notes: a class, a match). Log
that as a single exercise measured by time instead.

**Quick sessions already logged:** untouched. They are ordinary sessions
with no routine, so History, Week, Review and backups show them as before.
No data changes and no database version.

## Steps

- [x] Take the "Quick session" card out of `OneOffSheet` and the button out
  of `SpaceScreen`; tidy the sheet's comment and the `sub` line.
- [x] "Quick session" fallback title → "Session" in `startWorkout`; update the
  comment in `addExercise` ("an empty session", not "quick").
- [x] README: nothing names it; check the word sweep in `docs/plans` needs
  nothing.

**Built 2 December 2026.** README names nothing; `word-sweep.md` mentions
it only as a past cut, left as history. On a space's page "+ Programme" (or
"All history") now has the row to itself. Checked in the dev preview at
375 px: an old made-up quick session still opens from History and shows on
its space's page; the "+" sheet starts with Single exercise; the space page;
Erase all data, then "Log your first session" → Single exercise → a new
name → a set logged, which survives a reload (in a new "Home" space). 254
tests and the build pass. Not yet on the phone.

Done: neither place shows it; a fresh install can still log a first session.

## How it's checked

- `npm test`, `npm run build`.
- Preview at 375 px: the "+" sheet; a space's page; Settings → Erase all
  data, then "Log your first session" → Single exercise → type a new name →
  log a set → it survives a reload; an old quick session still opens from
  History.
- **On the phone:** open "+": it starts with Single exercise. An old quick
  session is still in History.

## Overlap

Today's "+" sheet is also reworked by `choosing-routine-and-exercise.md`
(spaces first). Do this first; it is smaller. Design review step 3 edits
`Today.tsx` too (the card and strip, not the sheet): don't build both at
the same time.
