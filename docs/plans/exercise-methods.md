# A method for any exercise: Sets, EMOM, AMRAP, Intervals

Planned 2 December 2026. The owner chose the four methods and that rounds
tick themselves (2 December 2026).

**Goal and why.** Any exercise in a routine can be done as EMOM or another
method, not just the one complex that has an EMOM timer attached today.
The method decides what the exercise screen asks for in place of sets,
reps and rest.

## What exists already

- Saved timers of every kind (`src/lib/timer.ts`: intervals, EMOM, AMRAP,
  countdown, stopwatch) and a running timer with sounds and a wake lock
  (`src/timerContext.tsx`).
- An exercise can have a saved timer attached (`Exercise.timerId`); its
  button starts it, and tick-off exercises show it as a card labelled
  "EMOM · 10 rounds" (`timerLabel`, `src/lib/prescription.ts`). That is how
  the complex has EMOM now. Nothing about rounds is saved: the later pass
  "rounds done" in `exercise-screen.md` was left open. This plan settles it.

## The decisions

- **The method belongs to the exercise in a routine** (`RoutineItem`), so
  pull-ups can be EMOM in one routine and plain sets in another. A session
  keeps a copy, as it does for sets and reps, so history never changes.
- **What each method shows:**

| Method | Set up with | On the exercise screen | Saved as |
|---|---|---|---|
| Sets (default) | sets, reps, load, rest | as now | one set per set |
| EMOM | rounds (10), every 1:00 (changeable), reps per round, load | round dots, reps per round, Start; **no rest** | one set per round |
| AMRAP | time cap (5:00), load | the cap, Start; one number at the end: total reps | one set: total reps |
| Intervals | work and rest seconds, rounds (30 s / 30 s × 8), reps per round | round dots, Start | one set per round |

**Confirmed on the phone, 2 December 2026:** the owner tried kettlebell
swings as a single exercise and wanted to choose EMOM on the exercise
screen itself, shown properly there (not only as a timer under ⓘ), with
**no rest option**: an EMOM is the round's length, and the rest is whatever
is left of the minute after the reps. This plan already covers it; the
exercise screen part still follows design review step 3.

- **Rounds tick themselves** (the owner's choice): while the timer runs,
  each round is saved at the target reps as its minute (or work phase)
  ends. Afterwards, tap a round to correct or remove it. If the phone was
  asleep, rounds passed are caught up from the clock when it wakes.
- For an exercise measured in **rounds** (a complex), an EMOM round saves
  as one round, with the load.
- Changing the method mid-session is written back to the routine without
  asking, like sets and reps (only swap, add and remove ask:
  `routine-from-day.md`). Small decision, recorded here.
- An exercise with an attached timer and no method behaves as now. Once a
  method is set, the method's timer is used and the attached one is
  ignored for that routine.

**Data:** `RoutineItem.method?` holding `{ kind: 'emom', every, rounds }`,
`{ kind: 'amrap', seconds }` or `{ kind: 'intervals', work, rest, rounds }`;
missing means Sets. Optional and not indexed: no new database version.

## Steps

- [ ] `src/lib/method.ts` with tests: the types and defaults; the timer
  phases for a method (reusing `emomPhases`, `intervalPhases`); `roundsDone`
  (rounds finished by a given elapsed time, for the self-ticking and the
  catch-up); a label ("EMOM · 10 × 5"); what fields a method shows.
- [ ] Edit routine's exercise sheet (`ItemForm` in `RoutineEdit.tsx`): a
  Method choice (Sets, EMOM, AMRAP, Intervals) and only that method's
  fields; the wide workspace's routine table shows the label.
- [ ] **After design review step 3:** the exercise screen by method, in
  the "reps hero" layout (EMOM: rounds as the dots, reps per round as the
  large number). The Method choice also sits under ⓘ there.
  *Design review step 3 is built (2 December 2026; waits for the owner to
  play it before this starts):* the screen is `FocusExercise` in
  `src/screens/SessionFlow.tsx`: dots (`.set-dots`), the large number
  (`HeroStepper`, chosen by `heroColumn`), small lines (`LineStepper`),
  the ⓘ sheet (`infoSheet`, which holds Sets and Rest).
- [ ] Self-ticking rounds and correcting them; AMRAP's end-of-cap total.
- [ ] History, "Last time" and the Claude context show the method's label;
  tick-off exercises with a method show its timer card.

Done: an exercise set to EMOM in a routine runs, ticks its rounds, and
shows in History; tests and build pass.

## How it's checked

- Automated (saved data that fails silently): `roundsDone` at the edges
  (exactly on a minute, paused, caught up after sleep); the saved sets for
  an EMOM, an AMRAP and an Intervals run; a routine item without a method
  still behaves as Sets; an old session's copy is never changed.
- Preview: set each method on an exercise; run a short EMOM (every 0:10 × 3)
  and watch the rounds tick; correct one.
- **On the phone:** set pull-ups to EMOM, 5 rounds, in a routine; run it
  with the phone in a pocket; afterwards the 5 rounds are there and one can
  be fixed. Then set the complex to EMOM and compare with its old timer.

## Out of scope

- "For time" (later, if missed).
- Methods for a whole routine (a circuit as one EMOM); supersets keep
  their own rest as now.
- The running EMOM dial (`exercise-screen.md`, later pass).

## Overlap with design review step 3

Heavy. Step 3 rebuilds the exercise screen around sets, reps and weight;
this plan changes what that screen shows per method. The first two steps
here (logic, Edit routine) can be built any time. The screen steps wait
until step 3 is built and the owner has played it.

## Ideas noticed

- **Later:** "For time" as a fifth method.
- **Later:** a whole routine as one EMOM or circuit.
