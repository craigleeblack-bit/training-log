# Less noise when choosing a routine or an exercise

Planned 2 December 2026. The owner chose both screens for spaces first,
and Recent plus six movement groups for exercises (2 December 2026).

**Goal and why.** Picking what to do should not mean scrolling every
routine from every space, or every exercise in the library.

## Part A: routines, spaces first

**Where:** two sheets list every routine from every space in one list:
Today's "+" ("Or a routine", `OneOffSheet` in `src/screens/Today.tsx`) and
Plan's day "+" → "A routine" (`AddToDaySheet` in `src/screens/Plan.tsx`).

**Decided:** both show the spaces first (icon, name, how many routines);
tapping one shows only its routines, with Back to the spaces. With one
space, it opens straight on its routines. On Today's sheet the spaces list
replaces the separate spaces under "More", so each space appears once;
a space's routines end with a quiet "Open this space" row (small decision) so
the space's own page is still one tap away. Plan's version keeps "New
routine on Mondays" at the bottom of a space's routines, made in that
space.

- [x] One shared `RoutinesBySpace` component (in `src/ui.tsx` or its own
  file under `src/screens`), its sort and one-space shortcut a pure
  function in `src/lib` with a test.
- [x] Today's sheet and Plan's day sheet use it.

**Built 3 December 2026** (`src/screens/RoutinesBySpace.tsx`,
`src/lib/routinesBySpace.ts`). Checked in the preview at 375 px with one
space and two: Back, starting a routine, adding one to a day, a new one made
in its space. Not tried on the phone.

Done: both sheets show spaces, then a space's routines; starting and adding
to a day work as before.

## Part B: exercises, Recent and movement groups

**Where:** the exercise picker (`ExerciseBrowser` in
`src/screens/RoutineEdit.tsx`), used by "Single exercise", adding to a
routine, adding mid-session and the wide workspace's library column. It
already has a search box, kit chips (Bodyweight, Kettlebell, Machine…) and
the space's kit filter.

**Decided:** the chips become **Recent · Push · Pull · Legs · Core ·
Mobility · Other**, opening on Recent (the last 10 different exercises
logged, newest first). The kit chips go from the picker; the space's kit
filter stays and Library keeps its kit sections. Typing searches
everything, whatever chip is on (as now), and "Create" still works.

Why Mobility and not the owner's original five: a library with mobility
work has many drills that are none of push, pull or legs, and whole-body
moves (swings, snatches, get-ups, carries, complexes) don't fit either. Without
Mobility, Other becomes the longest list. No "Upper" (push plus pull), no
anatomy drawing, no hinge or squat level, as suggested.

**How an exercise gets its group:** one group each, guessed from the name
by rules like the kit sections (`src/lib/categories.ts`): press, push-up,
dip, triceps → Push; pull-up, row, pulldown, curl, face pull → Pull;
squat, lunge, deadlift, leg press, calf, hip thrust → Legs; plank, dead
bug, ab wheel, L-sit → Core; stretch, rotation, rocking, 90/90 →
Mobility; anything else, including whole-body moves → Other. Changeable on
the exercise's edit screen. `Exercise.movement?`, optional and not
indexed: no database version. With no logged sets yet (a fresh install),
Recent is empty, so the picker opens on the first group with anything in
it (small decision).

- [x] `src/lib/movement.ts` with a test: the groups, `guessMovement(name)`,
  `movementOf(exercise)`; a test of made-up and common exercise names in
  each group, and that whole-body moves land in Other.
- [x] `recentExercises(limit)` in `src/db/queries.ts` with a test (distinct,
  newest first, ignores deleted exercises).
- [x] The picker's chips; a Group choice on the exercise's edit screen
  (`src/screens/Exercises.tsx`).

**Built 3 December 2026.** A chip shows only when something is in it. An
exercise in Library's Mobility section, or counted in rounds (a complex),
goes to Mobility or Other whatever its name says. Checked in the preview at
375 px. Not tried on the phone.

Done: Single exercise opens on Recent; each chip shows a short list; search
finds anything.

## How it's checked

- Automated: the group guessing and Recent (both decide what you see and
  could go wrong quietly); the space sort.
- Preview at 375 px, light and dark: Today's "+", Plan's day "+", one
  space and several; the picker on each chip; search; create; the wide
  workspace's library column.
- **On the phone:** "+" → a space → a routine starts. "+" → Single exercise
  opens on what you did lately; find one through a group in two taps. Are
  any exercises in the wrong group? Fix them on their edit screen and say
  if a rule is wrong.

## Overlap

- Today's sheet: do `remove-quick-session.md` first. Design review step 3
  edits `Today.tsx` (the card and strip, not this sheet): don't build both
  at once.
- Plan: design review step 4 restyles Plan's pieces and space rows, not
  this sheet. No clash.

## Out of scope

- An anatomy drawing; hinge/squat patterns; more than one group per
  exercise.
- Changing Library's sections.
