# Add a single exercise, as well as a routine

Set by the owner on 29 November 2026.

## Context

Today the only things you can put on a day, or start on the spur of the
moment, are a routine (a list of exercises) or an empty quick session. The
owner wants to add just one exercise, in the same two places:

- **On the spur of the moment:** the "+" sheet on Today (`OneOffSheet`,
  `src/screens/Today.tsx`).
- **On the repeating week:** the dashed "+" on a day in Plan's jigsaw week
  (`JigsawWeek`, `src/screens/Plan.tsx`).

## Decisions (already made, so don't re-ask)

- **A single exercise is stored as an ordinary routine with one exercise in
  it**, flagged `Routine.single?: true`. The flag is optional and not indexed,
  so no new database version (see `CLAUDE.md`). The routine is named after the
  exercise. That way ticking, "last time", the exercise screen and its timer
  all work with no new code paths.
- **Singles are hidden from the routine lists** (Plan's folded spaces, the "+"
  routine list), because they would clutter them. They still appear as pieces
  on the Plan week and as cards on Today and Week.
- **Its starting values come from the last time that exercise was used** in
  any routine (sets, reps, load, rest), else 3 sets, as the live session does
  when you add an exercise.
- **From "+" it goes straight to the exercise screen**
  (`/workout/:id/exercise/:itemId`), skipping the one-item list. It is a
  one-off: never scheduled, never next week.
- **From Plan, tapping a day's "+"** first asks "A routine" or "A single
  exercise". A single opens the existing `ExercisePicker`
  (`src/screens/RoutineEdit.tsx`), makes the single routine on that day, and
  goes to the space choice (`SpacePick` in Plan.tsx) only if there is more
  than one space.
- **Cleaning up:** when a single is removed from its last day it is deleted.
  A "Make it a full routine" action clears the flag.

### Small decisions made while building (30 November 2026)

- A "+" one-off makes **no routine**: the session has no `routineId`, is
  titled after the exercise, and holds the one item. So nothing piles up
  behind the scenes. An unfinished one-off of the same exercise on the same
  day is resumed rather than started twice.
- "Last time it was used" is the newest session (by date, then start) that
  had the exercise in it, then any routine that has it. The note and superset
  grouping are not carried over; sets, reps, load, rest, a per-set ladder and
  "each side" are.
- Adding a single to a day in Plan when the same space already has a single
  of that exercise adds the day to that one, rather than making a twin.
- Singles are hidden from the routine lists in Plan (phone and wide
  workspace), from the day "+" list of routines, and from Today's "+"
  routine list. The space's own page and a programme's routine choice still
  list them (left as they are).
- "Make it a full routine" is in the piece's sheet on Plan and in the "⋯"
  menu of the routine editor (shown only for a single).
- Duplicating a single makes a full routine (`routineCopy` drops the flag),
  so a copy never hides.
- A single is deleted only when taken off its last day from Plan's piece
  sheet. Unticking all its days inside the routine editor leaves it (you are
  looking at it).

## Steps

1. [x] Save this plan to `docs/plans/single-exercise.md`.
2. [x] `Routine.single?: boolean` in `src/db/schema.ts`. Pure
   `lastItemFor(db, exerciseId)` in `src/db/queries.ts`, with a test.
3. [x] In `src/actions.ts`: `newSingleRoutine(exercise, spaceId, days)` (next
   to `newRoutine`), and let `startWorkout` take an `exercise` for a one-off,
   building its one item from `lastItemFor`. Tests in `src/actions.test.ts`,
   including that a single on today's schedule ticks today's card.
4. [x] "+" sheet: a "Single exercise" row above "Or a routine". It opens
   `ExercisePicker`, starts the one-off, and goes to the exercise screen.
5. [x] Plan: the day "+" asks routine or single exercise; hide singles from
   the lists; delete a single when it leaves its last day; add "Make it a full
   routine".
6. [x] Update `STATUS.md` and tick off the plan.

## Done looks like

- From "+", a single exercise is one tap on the exercise and lands on its
  inputs. It appears as a One-off card and is not on next week's schedule.
- From Plan, a single added to a day repeats every week, ticks that day's
  card, and shows "last time".
- Singles do not appear in the routine lists.
- Checks in proportion: the new and touched tests (`actions`, `queries`,
  `today`), `npm run build`, and one look at 375 px wide for the "+" sheet and
  the Plan day choice (preview config `training-log-alt` if port 5173 is
  taken). Run the full suite once at the end.
- Commit and push to `further-development` only. Don't merge to `main`,
  because that publishes. End by saying what the owner should try on the
  phone.

## Left out

- Programmes, and changes to how exercises are picked or created.
- Reordering and any change to the Review tab (it already lists by exercise).

## Verification (30 November 2026)

- Tests: 7 new (`lastItemFor` in `src/db/db.test.ts`; one-off, defaults,
  Plan single ticking its card, no twin, deletion and "Make it a full
  routine" in `src/actions.test.ts`; a copy of a single in
  `src/lib/planning.test.ts`). Full suite: 228 pass. Build clean.
- Preview at 375 px: the "+" sheet with the new row; picking an exercise lands
  on its inputs with "Last time"; Back returns to Today with a One-off card;
  Plan's day "+" asks routine or single; a single shows as a piece and not in
  the space's count; taking it off its only day deletes it.
- Not tried: the phone; "Make it a full routine" by hand (covered by a test);
  a space choice with more than one space (only one space in the preview).

### To try on the phone

1. Today → "+" → Single exercise → pick one. It opens on its inputs; log a
   set, go Back, and see it as a One-off card.
2. Plan → a day's "+" → A single exercise → pick one. It appears as a piece
   on that day, and not in the routine lists.
3. On that day, start it from Today's card, finish it: the card ticks, and
   next time "Last time" shows.
4. Tap the piece → "Make it a full routine": it now shows in its space.
5. Add another single, then "Take it off": it is gone for good.
