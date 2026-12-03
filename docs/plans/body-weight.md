# Body weight exercises (pull-ups and friends)

Planned 2 December 2026. The owner accepted the proposal below as it
stands (2 December 2026).

**Goal and why.** A pull-up lifts the body, so its "weight" is body weight,
plus anything added. Today a pull-up is logged as reps only, and Review
works out a workload from the single Body weight in Settings, applied to
every set ever logged.

## What exists already

- Settings has **Body weight** (one number, the `settings` row read in
  `src/lib/stats.ts`). Review's exercise charts offer "workload" for a
  reps-only exercise once it is set: (body weight + added) × reps.
- Exercises are measured `reps` (reps only) or `weight_reps`; a `reps`
  exercise has no weight input when logging (`COLUMNS` in
  `src/lib/logging.ts`).
- "Bodyweight" is also a kit section (`src/lib/categories.ts`); that is
  about kit, not this.

## The decisions

1. **Marked per exercise.** An exercise's edit screen gets a **Body
   weight** switch. Pull-ups, chin-ups, dips and push-ups start marked:
   the mark is guessed from the name until it is set by hand (as kit
   sections are), so no stored data changes. Only reps and weight × reps
   exercises can be marked (a plank is timed; body weight doesn't apply).
2. **Logging** a marked exercise shows "Body weight + 0 kg": reps as usual,
   plus a small added-weight stepper, which can go below 0 for band or
   machine assistance (no lower than minus the body weight).
3. **Each set saves** the added weight (as `weight`, as now) and the body
   weight that day (a new optional `bodyWeight` on the set), so a later
   change to the setting does not rewrite old sets.
4. **No body weight set:** logging works the same ("Body weight + 0 kg"
   with no total); charts show reps, as now, with the existing one-line
   link to Settings.
5. **Sets already logged** keep what they have. Charts use the set's own
   body weight where it has one, else today's setting (as now).

**Data:** `Exercise.bodyweight?: boolean` and `SetEntry.bodyWeight?:
number`, both optional and not indexed, so no new database version
(project rule, 28 November 2026). Backups carry them as they are; the
restore check (`src/db/backup.ts`) only checks ids, so negative weights and
the new field pass.

## Steps

### 1. The logic (independent of the design review)

- [x] `src/lib/bodyweight.ts` with a test: `guessBodyweight(name)`,
  `usesBodyWeight(exercise)` (the mark, else the guess, only for reps or
  weight × reps), `effectiveLoad(set, fallback)` (the set's body weight,
  else the setting, plus added).
- [x] `src/lib/stats.ts`: workload and charts use `effectiveLoad`; a test
  that a set with its own body weight ignores a later setting.
- [x] Saving a set of a marked exercise stores `bodyWeight` from Settings
  when one is set (`saveSet` in `src/lib/logging.ts`), with a test.
- [x] `src/lib/claude.ts`: "Pull-ups: body weight + 10 kg × 5".

### 2. The edit screen

- [x] The Body weight switch on the exercise's edit screen
  (`src/screens/Exercises.tsx`), shown for reps and weight × reps only.

### 3. Logging (with or after design review step 3)

- [x] The exercise screen's weight line for a marked exercise: "Body weight
  + 0 kg" with small − and +, the total in small type when a body weight is
  set. Design review step 3 makes weight "a smaller line, − 12 kg +", so
  this is that line with "Body weight +" in front; build it inside step 3
  if step 3 has not been built yet, else straight after.
  *Design review step 3 is built (2 December 2026), without this:* steps 1
  and 2 here weren't built yet. The weight line is `LineStepper` in
  `src/screens/SessionFlow.tsx`; give it the "Body weight +" words there.
- [x] History and "Last time" read "BW + 10 kg × 5" (made-up figures).

**Built 3 December 2026**, all three steps. Small decisions: 0 kg added is
saved as 0, so going from + 10 back to 0 carries to the next set; a set with
nothing added reads as plain reps ("3 × 8"); correcting a set keeps the body
weight it was saved with; Review's weekly total counts only what was added,
so it doesn't jump against older weeks; a marked exercise has no estimated
one-rep max. Checked in the preview at 375 px, light and dark: no body weight
set, then one, a negative weight, a typed one, the edit switch. Not tried on
the phone.

Done: a pull-up set logs with body weight; Review's workload for old and
new sets is right; tests and build pass.

## How it's checked

- Automated (this is stats and saved data, which fail silently): the guess,
  `effectiveLoad`, the stored snapshot, workload with and without a body
  weight, an old set without a snapshot.
- Preview: mark and unmark an exercise; log with no body weight set, then
  with one; a negative added weight; the chart.
- **On the phone:** log pull-ups with nothing added, then a set with weight
  added. Review → Pull-ups shows a workload. Change Body weight in Settings:
  the earlier sets' workload does not move.

## Out of scope

- A body-weight log over time (weigh-ins). See Ideas.
- Estimated one-rep max for body weight exercises.

## Ideas noticed

- **Later:** Body weight as dated weigh-ins rather than one number, so the
  snapshot comes from the nearest weigh-in.
