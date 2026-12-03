# Ladder straight through

Planned 3 December 2026. The owner answered the three design questions the
same day; his answers are below. A new plan rather than a step 6 of
`exercise-methods.md`: that plan is finished and published, and a new plan
gets its own build session.

**Goal and why.** A ladder today is one set per rung, with rest between
rungs. The owner also does ladders **straight through**: all the rungs in
one set, no rest until the end. His example: 5 down to 1, each rung on both
sides, is 5+5+4+4+3+3+2+2+1+1 = 30 reps in one set, and he may do it
several times with rest between. Ladder gets a choice: **Rest between
rungs** (as now) or **Straight through**. Straight through logs once per
time through, shows the rung order and the total, and rests after the whole
ladder.

**Priority.** There is no `docs/prd.md`. This is core logging, the owner's
own request after using ladders, not content. It jumps ahead of STATUS
"Next" items 3–7 (rest timer steps 2–3, choosing a routine and an exercise,
body weight). It builds on the ladder from `exercise-methods.md` step 2:
if he has not yet tried phone-list item 1 ("Try a ladder from the pill"),
that is the few minutes to do first.

## The owner's answers (3 December 2026)

1. **Log the total, once.** The rung order sits above as small numbers; the
   large number is the ladder's total (30), filled in, with − and + to
   correct it if he stopped short. No touching the phone mid-set.
2. **Wording: "3 ×" in front of the ladder,** as "Sets · 3 × 8" reads.
   - Pill: "Ladder · 3 × 5→1 each side · rest 2:00"; rest between rungs
     keeps "Ladder · 5→1 each side".
   - History, "Last time" and the Claude context: "Ladder 5→1 each side ·
     3 × 30 @ 12 kg", or "Ladder 5→1 each side · 12 kg × 30, 30, 26" when a
     set fell short. Rest between rungs keeps "12 kg × 5-4-3-2-1 each side".
3. **Each side means left and right on each rung** (5L 5R 4L 4R … 1L 1R),
   and only that. "All left, then all right" waits until it is missed.

## How it looks

Sheet, Ladder chosen: Low, High, Down | Up | Up and down (as now), then
**Rest between rungs | Straight through**. Straight through adds Sets − 1 +
beside Rest (now the rest after each ladder), and the result line reads
"5 4 3 2 1, each side · 30 reps a set". Each side reads "Each side, left
and right on each rung".

Exercise screen, straight through:

```
 Single-arm press
 [ Ladder · 3 × 5→1 each side · rest 2:00 ⌄ ]
  ●  ◉  ○          Set 2 of 3
  5 5 4 4 3 3 2 2 1 1
      −    30    +
         reps
       − 12 kg +
 [ Log · then rest 2:00 → ]
        Finish exercise
```

The dots are the times through (no rung numbers under them), no Left /
Right chips, and the Log button is today's `logLabel`.

## Small decisions (made here)

- **Data: a new optional field, `RoutineItem.rungs?: number[]`**, the
  rungs of a ladder done straight through. `repsBySet` keeps its meaning
  (one target per set), so the code that reads it per set needs no guard.
  A straight ladder has `rungs`, no `repsBySet`, `sets` = times through,
  `rest` = rest after each ladder, `eachSide` = both sides on each rung.
  Optional and not indexed: **no new database version** (house rule,
  28 November 2026). Add it to `PLAN_FIELDS` (write-back), `ItemTemplate`
  and `lastItemFor` ("set up as last time"), and clear it in `asSets`,
  `asLadder` and `asTimed`.
- **`formatOf`:** Ladder when `rungs` or `repsBySet` has two or more.
  A helper `isStraight(item)` says which kind of ladder.
- **One entry per set, no side.** `sidesOf` gives one slot for a straight
  ladder even with Each side ticked, so `setsDone`, the routine list's tick
  and the rest after each set all work unchanged.
- **The total:** `ladderTotal(rungs, eachSide)`, the rungs added up, twice
  with each side (5→1 each side 30; 1→3→1 each side 18). It is the set's
  target and wins over last time, as a ladder's rung target does now.
- **Ladders already logged are untouched.** Old routines with `repsBySet`
  stay Rest between rungs; their logged sets and History lines read as
  before. Nothing is migrated.
- **Choosing Ladder still starts Rest between rungs** (as now). Switching
  to Straight through keeps the rungs, Each side and Rest, and starts at
  1 set; switching back gives one set per rung again. Back to Sets from a
  straight ladder keeps the sets and takes the total as its reps
  ("Sets · 3 × 30").
- **Switching between the two with something logged today asks** "Clear 4
  logged sets?" first, as crossing formats does now: one saves a set per
  rung per side, the other one total per set. `savesAs` grows a value for
  it (it now needs the item, not only the format).
- **"Same as last time"** is offered only when last time was the same kind
  of ladder, or it would copy rung-by-rung sides into totals.
- **Supersets:** straight through is allowed (one set of each, then rest).
- **Custom ladders** (typed in Edit routine) can be straight through too:
  "Ladder · 2 × 3-5-7-10".
- **Stats:** a 30-rep set does not feed the estimated 1RM (only sets of ten
  or fewer do, `e1rm`); "most reps in a set" may show 30, which is true.
- **Tick-off sessions** show the pill's label as the target
  (`targetLine` in `src/lib/prescription.ts`).

## Steps (build order)

- [x] **1. Logic, with tests.** (Built 3 December 2026. `methodIn` kept its
  shape; a sibling `straightIn` gives the session's straight ladder, and
  `loggedLine` takes it as a fourth argument. `FormatFields`' `onSwitch`
  now gets the exercise as it would become, so `savesAs` can read it.) `rungs?` on `RoutineItem` (`schema.ts`,
  comment only, no version); in `src/lib/method.ts` `isStraight`,
  `ladderTotal`, switching both ways (`asStraight`, back with `asLadder`),
  `asSets`/`asTimed` clearing `rungs`, `formatLabel`, `itemLine`,
  `loggedLine` and the `savesAs` change; `sidesOf` and `PLAN_FIELDS` in
  `src/lib/logging.ts`; `methodIn` widened so History, "Last time" and the
  Claude context know the session's own ladder (`src/db/queries.ts`,
  `LastTime`, `ExerciseSession`, `src/lib/claude.ts`); `ItemTemplate`,
  `lastItemFor`; `targetLine`. Done: `npm test` passes with the new tests
  below.
- [x] **2. The sheet and the exercise screen.** (Built 3 December 2026;
  preview checks passed, see STATUS.) The Rest between rungs |
  Straight through choice, Sets ±, the result line and the side wording in
  `FormatFields` (`src/screens/FormatSheet.tsx`), so the pill's sheet,
  Edit routine and the wide table all get it; `TypedLadder` writes `rungs`
  when straight. In `FocusExercise` (`src/screens/SessionFlow.tsx`): plain
  dots, the rung line, the total as the large number, no side chips, the
  switch question, "Same as last time" guarded. Done: preview checks
  below, `npm test`, `npm run build`.

After step 2: the full suite and build, STATUS updated, the phone checklist
given, and the publish question put to the owner (publishing is his
say-so).

Done: from the pill, a 5→1 ladder each side set to Straight through × 3
logs three totals with rest only between them, reads "Ladder 5→1 each side
· 3 × 30 @ 12 kg" in History and "Last time", and an old ladder still logs
and reads rung by rung.

## How it's checked

- **Automated** (saved data and lines that fail silently): `formatOf` with
  `rungs`; `ladderTotal` (5→1 each side 30, 1→3→1 each side 18, no sides);
  switching rest between → straight → rest between keeps the rungs, Each
  side and Rest; `asSets` from straight ("3 × 30"); `asTimed` clears
  `rungs`; `sidesOf` and `setsDone` give one slot per set with Each side;
  the write-back of `rungs` reaches the routine and the open session, never
  an older session; the switch question with sets logged; `formatLabel`,
  `itemLine` and `loggedLine` for straight (all full, one short) and the
  old rest-between lines unchanged (the existing tests stay green);
  `lastTime` and History carry the session's own ladder; `lastItemFor`
  carries `rungs`; an older ladder opened and saved untouched in Edit
  routine is stored exactly as it was.
- **Preview** (`training-log-alt`, port 5174, `/#/`) at 375 px, light and
  dark: a 3→1 ladder each side switched to Straight through × 2 from the
  pill and logged (rest only after each set; the second set corrected
  down before Log); switched back with sets logged (the question); Edit
  routine opening an old ladder (unchanged) and a straight one; the wide
  table at 1200 px; History and "Last time" for both kinds.
- **On the phone** (the owner), a few minutes:
  1. On a one-arm exercise, pill → Ladder, High 5, Each side, Straight
     through, Sets 2. Does "Ladder · 2 × 5→1 each side" and the rung line
     make sense?
  2. Log set 1 as 30, set 2 as 26. Did the rest start only after each
     whole ladder?
  3. Does History read "Ladder 5→1 each side · 12 kg × 30, 26"?
  4. An exercise you logged as a ladder before: still rung by rung?

## Failing checks

Neither step is done while a test it touches fails, unless the owner
accepts that in writing in STATUS.md.

## Overlap

- **`rest-timer.md` step 2** changes `logLabel` ("Rest") and **step 3**
  the rest alarm, both in `FocusExercise`. Straight through uses
  `logLabel` and the rest as they are, so either can go first, but **not
  built at the same time**: both edit `src/screens/SessionFlow.tsx`.
- **`body-weight.md` step 3** (`LineStepper`'s words): unaffected; same
  file, so again not at the same time.
- **`choosing-routine-and-exercise.md`**: no overlap.

## Out of scope

- All left, then all right (owner's answer 3).
- Ticking rungs off live, or tapping the rung reached (answer 1).
- Timing a straight ladder ("for time"); ladders inside an EMOM.
- Steps other than 1 rep between rungs.

## Ideas noticed

- **Later:** time a straight-through ladder (the "For time" format from
  `exercise-methods.md`).
- **Later:** "All left, then all right" as a second side order.
