# Status

Last updated 28 November 2026. Work happens on `further-development`;
pushing it to `main` publishes the app (see `CLAUDE.md`).

## What works now (published, commit `50964bf`)

- **Week (front page):** a post-it note for each routine scheduled that day,
  Monday to Sunday (seven columns on a wide screen), ticked when done. Ticks
  come from finished sessions in that calendar week, so each week starts clean.
- **Routine screen** (`/day/:date/:routineId`, `/workout/:id`): the exercises
  as a list, one "last time" line each, Finish session at the bottom, details
  (date, reopen, effort, notes, delete) behind the ⋯ menu. Works for finished
  sessions too. A session only starts when an exercise is tapped.
- **Exercise screen** (`/workout/:id/exercise/:itemId`): the only place with
  inputs. Sets, reps, load, rest and the note are written back to the routine.
  Back always goes exercise → routine → week.
- **Auto-close:** sessions left open from an earlier day close themselves
  (done if anything was logged, removed if empty), on start, on return to the
  app and at midnight (`src/lib/close.ts`).
- **Plan:** weekly schedule, routines, spaces with equipment, programmes. On a
  window 960px or wider it is a workspace: plan, routine table, exercise
  library, drag to reorder and add, supersets by selecting rows.
- **Review tab:** totals and weekly charts, every logged exercise by category
  with a chart (top weight, reps, workload, estimated 1RM; body-weight
  workload once Body weight is set in Settings), and Running: pace, weekly
  distance, fastest 1/5/10 km, optional heart rate.
- **Timer:** a tile per kind of timer, each opening its saved timers.

## On the branch, not yet published

- **New icons** (`docs/plans/icons-and-pictograms.md`): a bold kettlebell
  app icon on the terracotta tile, an iPhone home-screen icon, and redrawn
  activity and space icons, many from Tabler Icons (MIT, credited in
  `THIRD_PARTY.md`).
- **Exercise pictures:** a bank of movement pictures, a guess from the name
  (`guessExercisePicture`), and a Picture choice on the exercise's edit
  screen. Not shown anywhere else yet.

## In progress

Nothing half-built. 132 tests pass and the build is clean.

## Not yet verified

- The Android system back gesture, and the midnight and return-to-app runs of
  auto-close (only the start-up run was tried).
- Real mouse dragging in the PC workspace (only tested with scripted events).
- Two devices syncing while sessions are auto-closed.
- The new home-screen icon on a real iPhone and Android phone (checked
  only as rendered images and under a simulated round mask).
- Pace for distance exercises: it needs a time per set, which the distance
  logger does not ask for yet.

## Next

- Show the exercise pictures on the routine and exercise screens.
- Try the checklist on the phone: post-its, an exercise and back, Finish
  session, an old session edited, the Review charts.
- Then whatever comes next from the owner.
