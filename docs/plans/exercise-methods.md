# The exercise format: Sets, Ladder, EMOM, AMRAP, Intervals

Planned 2 December 2026. The owner chose the four timed and untimed methods
and that rounds tick themselves (2 December 2026). **Revised the same day**
after he tried design review step 3 on the phone: the format is picked on
the exercise screen itself and decides its layout, the timer is part of
that layout, and ladders (including one side at a time) get their own
format. His answers to the three design questions are below.

**Goal and why.** On the exercise screen, pick how the exercise is done:
plain sets of reps with rest, a ladder, an EMOM, an AMRAP or intervals.
The format decides what the screen shows. The owner's words: an EMOM alarm
"shouldn't be hidden in the info button. The structure doesn't make
sense", and ladders such as 5 left, 5 right, 4 left, 4 right … 1 left,
1 right should be easy to record.

**Priority.** There is no `docs/prd.md`. This is core logging, not content,
and it is the owner's own report after playing step 3. It jumps ahead of
STATUS "Next" items 3–7 (rest timer step 2, choosing a routine and an
exercise parts A and B, body weight, the locked-screen alarm); the rest
alarm test on the phone list is not affected.

## What exists already

- Saved timers of every kind (`src/lib/timer.ts`: intervals, EMOM, AMRAP,
  countdown, stopwatch) and one running timer with sounds and a wake lock
  (`src/timerContext.tsx`). The rest between sets uses it too
  (`REST_TIMER`).
- An exercise can have a saved timer attached (`Exercise.timerId`). Since
  commit `342d3ff` its one-tap button sits in the exercise screen's header
  beside ⓘ (a stop-gap after the owner's report); attaching or changing one
  is under ⓘ. Nothing about rounds is saved.
- **Ladders today:** "Different reps each set" in Edit routine, typed as
  `5, 4, 3, 2, 1` (`parseLadder`), saved as `RoutineItem.repsBySet` with
  `sets` set to its length. The exercise screen offers each set's target
  (`expected` in `FocusExercise`).
- **Sides today:** "Log left and right separately" (`RoutineItem.eachSide`,
  set by default for an exercise marked `unilateral`). `sidesOf` makes two
  slots per set; the screen shows Left / Right chips and "Set 3 of 5,
  left"; the rest starts only after the second side. History reads
  "12 kg × 5/5, 4/4, 3/3 (L/R)" (`summariseSets`).
- So a one-arm 5→1 ladder **can** be logged now, but only by typing the
  ladder in Edit routine and ticking a box there. What is missing: setting
  it up from the exercise screen, Up / Down / Up and down without typing,
  dots that show each rung's reps and which side is done, and a History
  line that reads as a ladder.
- The exercise screen, "reps hero" (`FocusExercise` in
  `src/screens/SessionFlow.tsx`): dots (`.set-dots`), one large number
  (`HeroStepper`, chosen by `heroColumn`), small lines (`LineStepper`), one
  Log button (`logLabel`), and the ⓘ sheet (`infoSheet`: Last time, Same as
  last time, Sets ±, Rest ±, note, timer, details).

## The owner's answers (2 December 2026)

1. **Where the format is picked: a pill under the name.** One line always
   says the format, e.g. "EMOM · 10 × 1:00 ⌄". Tapping it opens a sheet of
   the five formats with their few numbers; the layout under the pill
   follows the choice.
2. **Ladder is its own format** in that sheet, beside Sets and EMOM, set up
   with Low, High and Down / Up / Up and down, plus Each side. Ladders
   inside an EMOM wait for later.
3. **While an EMOM or Intervals runs, the clock in a ring is the large
   thing** (like the rest screen): the ring empties over the minute with
   the seconds left large inside; the round dots tick above; reps and
   weight sit small under it.

## What this overturns in the earlier version

- "The Method choice also sits under ⓘ": **overturned.** It is the pill on
  the screen. Sets ± and Rest ± also move from ⓘ into the pill's sheet,
  since they are the Sets format's numbers.
- Four methods become **five formats**: Ladder is added. It needs no new
  field (it is `repsBySet`, which exists).
- "An exercise with an attached timer and no method behaves as now":
  **changed.** An attached EMOM, AMRAP or intervals timer opens the screen
  on that format with the timer's numbers. The header button from
  `342d3ff` goes for those; it stays only for an attached countdown or
  stopwatch.
- "Logic and Edit routine first, the screen later": **reordered.** The
  screen is the point now; Edit routine reuses the same sheet afterwards.

Kept as decided: the method lives on the exercise in a routine
(`RoutineItem`) and the session keeps a copy; rounds tick themselves; a
change on the exercise screen is written back to the routine without
asking; optional fields need no new database version.

## How each format looks

All formats keep step 3's frame: back and ⓘ at the top, the name large,
then **the pill**, then the dots, the large number, the weight line, and
the button at the bottom. ⓘ keeps Last time, Same as last time, the note,
attaching a timer, cues and details.

**Sets** (the default; pill "Sets · 3 × 8 · rest 1:30 ⌄"): as step 3 built
it. Sheet: Sets − 3 +, Rest − 1:30 +, Each side (left then right).

```
 Goblet squat
 [ Sets · 3 × 8 · rest 1:30 ⌄ ]
 ● ◉ ○        Set 2 of 3
      −     8     +
           reps
        − 16 kg +
 [ Log · then rest 1:30  → ]
        Finish exercise
```

**Ladder** (pill "Ladder · 5→1 each side ⌄"): sheet has Low − 1 +,
High − 5 +, Down | Up | Up and down, Each side, Rest, and a line showing
the result ("5 4 3 2 1, each side, 10 sets of work"). Up and down does not
repeat the top: 1 2 3 2 1. Each dot carries its rung's reps; with sides,
a dot is half-filled when the left is done. The large number is this
rung's target.

```
 Single-arm press
 [ Ladder · 5→1 each side ⌄ ]
  ●5  ●4  ◐3  ○2  ○1
  Rung 3 of 5, right
      −     3     +
           reps
        − 12 kg +
 [ Log right · then rest 1:00 → ]
```

**EMOM** (pill "EMOM · 10 × 1:00 ⌄"): sheet has Rounds − 10 +, Every
− 1:00 +. No rest anywhere. Before Start: the dots are rounds, reps a round
is the large number, the weight line, and "Start EMOM · 10 min ▶".
Running (owner's answer 3):

```
 Kettlebell swing
 [ EMOM · 10 × 1:00 ⌄ ]
 ● ● ◉ ○ ○ ○ ○ ○ ○ ○
       Round 3 of 10
        .-------.
       /  0:42   \
       \ of 1:00 /
        '-------'
     15 reps · 24 kg
 [ Pause ]      End early
```

**Intervals** (pill "Intervals · 30 s / 30 s × 8 ⌄"): sheet has Work,
Rest, Rounds. Looks like EMOM; the ring says "Work" or "Rest" above the
seconds. A round is saved as its work phase ends.

**AMRAP** (pill "AMRAP · 5:00 ⌄"): sheet has Time cap − 5:00 +. Before
Start: the cap as the large value, the weight line, "Start AMRAP ▶".
Running: the cap counting down in the ring, and under it the reps so far
with a large + to tap as you go (optional). At the end (or End early) the
total is the large number, to correct, and Log saves it as one set.

## Small decisions (made here)

- **Edit routine gets the same choice**, as the same sheet component, so
  the two never differ. The wide workspace's routine table shows the
  pill's label in place of sets × reps.
- **Data.** `RoutineItem.method?`: `{ kind: 'emom', every, rounds }`,
  `{ kind: 'amrap', seconds }` or `{ kind: 'intervals', work, rest,
  rounds }`. Ladder has no `method`: it is `repsBySet` (exists). Sets is
  neither. One function, `formatOf(item)`, reads this: method if set, else
  Ladder if `repsBySet` has two or more, else Sets. So old routines with a
  typed ladder show as Ladder with no change. Optional, not indexed: no
  new database version.
- **Switching formats.** Choosing Sets clears `repsBySet` (keeps the set
  count); choosing a timed format clears `repsBySet`; choosing Ladder
  clears `method`. Sets ↔ Ladder can change at any time (both save one
  entry per set). Switching to or from a timed format once something is
  logged for this exercise today asks "Clear 2 logged sets?" first.
- **Ladder shape from numbers:** `ladderShape(repsBySet)` reads back Down,
  Up or Up and down with Low and High; anything else (a typed 3 5 7 10)
  shows as "Custom: 3 5 7 10" in the sheet, kept until the builder is
  touched. Typing a custom ladder stays in Edit routine. Step is 1.
- **Ladders only for exercises with reps** (weight and reps, reps,
  rounds); time and distance exercises are offered Sets, EMOM, AMRAP and
  Intervals.
- **Sides in a ladder:** as now, left then right, the rest only after the
  pair; the Log button on the first side says "then right". Each side is
  offered in Sets and Ladder only. EMOM, AMRAP and Intervals save one entry
  per round (alternating-side EMOMs are later).
- **Adding or removing a rung** is done in the sheet, so Sets ± is not
  offered for a ladder.
- **In a superset or circuit**, only Sets and Ladder are offered: the
  group's turn-taking and a running clock clash. A whole-routine EMOM stays
  later.
- **Rounds tick themselves** while the timer runs: each round is saved at
  the target reps and weight as its minute (or work phase) ends. If the
  phone slept or the screen was left, rounds passed are caught up from the
  start time when the screen is next open. Afterwards, tap a round's dot
  to correct or remove it. End early keeps the rounds done; the rest stay
  as rings.
- **The method's timer** runs on the one shared timer under its own name
  (not `REST_TIMER`), so the bar shows it elsewhere in the session. Its
  sounds when the phone is locked follow `rest-timer.md` step 3; the saved
  rounds do not depend on them (catch-up).
- **Attached timer → format:** an attached EMOM, AMRAP or intervals timer
  with no `method` opens the screen on that format with its numbers. It is
  written to the routine only when a round is logged or the sheet is
  changed.
- **Tick-off sessions** (`logStyle: 'session'`) get no pill; an exercise
  with a method shows its timer card there (as the attached timer does
  now).

## Steps (build order)

- [x] **1. Logic, `src/lib/method.ts`, with tests.** Types; `formatOf`;
  `ladderReps(low, high, shape)` and `ladderShape(reps)`; the pill label
  (`formatLabel`: "Ladder · 5→1 each side", "EMOM · 10 × 1:00"); the timer
  phases for a method (reusing `emomPhases`, `intervalPhases`);
  `roundsDone(method, elapsed)` for self-ticking and catch-up;
  `formatFromTimer(preset)`; `ladderLine(rows)` for History ("12 kg ×
  5-4-3-2-1 each side", falling back to today's line when a rung differs).
  Check: `npm test`.
  **Built 2 December 2026** (`src/lib/method.ts`, `method.test.ts`, 23
  tests; the type is `ExerciseMethod` in `schema.ts`). Small decisions:
  - The phases are `methodPhases(method, prep)` through `buildPhases`, and
    `methodSpec(method)` gives the `TimerSpec` the shared timer takes.
  - `ladderReps` keeps Low and High at 1 or more and swaps them if given
    the wrong way round. `ladderShape` reads a single rung as Down, and
    `ladderText` gives "5→1", "1→3→1" or "3-5-7-10" for other screens.
  - Pill with missing values: no reps reads "Sets · 3 sets"; sets default
    to 1; no rest leaves "· rest" out; "each side" is added to Sets too,
    unless the free-text reps already say "side"; intervals with no rest
    read "Intervals · 1:30 × 4 · no rest"; lengths of a minute or more are
    a clock ("1:30"), shorter ones "30 s". Ladder's label has no rest.
  - `roundsDone` takes seconds from the first round's start, not counting
    the get-ready or time paused (the screen works that out); AMRAP is 0.
  - `formatFromTimer`: an intervals timer in sets becomes rounds × sets;
    warm-up, cool-down and the rest between sets are left out. A timer
    that could not run (no length, no rounds) gives undefined too.
  - `ladderLine` takes the measure as well, reads ladders only for weight
    and reps or reps exercises, needs sets 1, 2, 3 … with none missed, and
    falls back to `setsLine` (History's own line, which is `summariseSets`
    for sets that differ), so plain 3 × 8 keeps "3 × 8 @ 16 kg".
  **Step 2 starts with:** `FocusExercise` in `src/screens/SessionFlow.tsx`;
  the pill under the name shows `formatLabel(item)`; its sheet offers
  Sets and Ladder, building with `ladderReps` and reading back with
  `ladderShape`; written back through `changePlan`/`writeBack`.
- [x] **2. The pill and the sheet on the exercise screen: Sets and Ladder.**
  The pill under the name and its sheet, listing Sets and Ladder only (no
  half-built choices; EMOM and Intervals join in step 3, AMRAP in step 4).
  Sets ± and Rest ± move from ⓘ into the Sets and Ladder sheets. Ladder's
  numbered dots, half dots for sides, "Rung 3 of 5, right". Written back to
  the routine (`changePlan`/`writeBack`). Check: tests for the write-back,
  switching Sets ↔ Ladder with sets logged, and a ladder each side saving
  L/R per rung with the rest after the pair; preview at 375 px, light and
  dark; then **ask the owner to try a ladder on the phone** (a few
  minutes), while step 3 goes on.
  **Built 2 December 2026** on `further-development`: `FormatPill` and
  `FormatSheet` in `src/screens/FormatSheet.tsx` (the sheet only reports
  changes, so Edit routine can reuse it in step 5); `asSets`, `asLadder`,
  `firstLadder`, `ladderFits` added to `src/lib/method.ts`; tests in
  `method.test.ts` and `src/lib/formatSave.test.ts` (write-back to the
  routine and the open session, never an older one; switching with sets
  logged; two quick taps both counting; a 3→1 ladder each side saving L
  and R per rung, a rung done only after the pair). Checked in the preview
  at 375 px, light and dark: the pill on a plain exercise, Sets and Rest
  changed from the sheet (written back), a 3→1 ladder each side logged
  through (half dot, "Rung 2 of 3, right", "Log, left · then right", rest
  after the pair), switched back to Sets with every rung logged. Small
  decisions:
  - **A new ladder** starts Down to 1 from the exercise's reps, no higher
    than 5 (5 4 3 2 1; reps 3 gives 3 2 1), and always has two rungs at
    least: one rung would read back as Sets. Low stays below High; High
    goes up to 30.
  - **Back to Sets** from a ladder with no reps of its own keeps the first
    rung as its reps, so the pill reads "Sets · 3 × 3", not "3 sets".
  - **Each side is fixed once a set is logged** (greyed, "Fixed once a set
    is logged"): logged sets were saved per side or not, and flipping it
    would hide them.
  - **Half dots and "then right" apply to Sets each side too**, not only to
    ladders: it is the same dot row and button. The first side's button
    reads "Log, left" with "then right" on its right (`logLabel` is
    unchanged).
  - **In a ladder** the dots carry their rung's reps under them, the line
    moves under the dots, and the words say rung: "Rung 2 of 3, right",
    "Start rung 2 now", "All 3 rungs logged".
  - **A format change drops reps typed but not logged** (the weight typed
    stays), so the new target shows.
  - **Plan changes queue** (`changePlan` in `src/lib/logging.ts`): two quick
    taps on High − each start from what the one before saved. Without it
    the second tap was lost (found in the preview). `method` joined the
    fields `writeBack` copies to the routine.
  - The sheet's title is "Format"; Rest sits alone in its row under a
    ladder.
  **Step 3 starts with:** `FormatSheet` (add EMOM and Intervals to
  `offered`, with Rounds, Every, Work, Rest; not in a superset), the
  running ring in `FocusExercise` (reuse the rest screen's `.rest-ring`),
  `methodSpec`/`roundsDone` from `src/lib/method.ts`, the "Clear logged
  sets?" question when switching to or from a timed format, and the header
  timer button in `ExerciseFlow` (stays only for countdown and stopwatch).
- [x] **3. EMOM and Intervals.** In the sheet; before Start (round dots,
  reps a round, Start); running (the ring, dots ticking, Pause, End early);
  self-ticking and catch-up; tapping a round to correct it; the
  "Clear logged sets?" switch. Attached EMOM/intervals timer opens the
  format; the header button from `342d3ff` stays only for countdown and
  stopwatch timers. Check: tests for saved rounds (on time, after sleep,
  ended early, corrected); preview with every 0:10 × 3.
  **Built 2 December 2026** on `further-development` (not published).
  The sheet offers EMOM (Rounds, Every) and Intervals (Work, Rest,
  Rounds) with "3 rounds, 0:30 in all" under them; before Start the
  rounds are dots, reps a round the large number, the weight line, and
  "Start EMOM · 0:30 ▶"; running, the rest screen's ring with the seconds
  left, "Round 2 of 3" and the dots above, "10 reps · 16 kg" under it,
  Pause and End early. Code: `src/lib/methodRun.ts` (the run record,
  `roundsDue`, `saveRounds`, `clearRound`, `clearLogged`),
  `src/screens/MethodRun.tsx` (`MethodTicker`, mounted once in
  `App.tsx`; `startMethodRun`, `endMethodRun`), and in
  `src/lib/method.ts` `asTimed`, `timerMethod`, `runPhases`,
  `runLength`, `workRoundsDone`. Tests: `src/lib/methodRun.test.ts` (12:
  on time, exactly on the interval, after sleep, ended early, corrected
  and removed, carrying on, Intervals, the attached timer written with
  the first round, the switch clearing logged sets). 306 tests and the
  build pass. Checked in the preview at 375 px, light and dark: EMOM
  every 0:10 × 3 set from the pill and run (each round saved as it
  ended), round 2 corrected to 8 reps, Sets again with the "Clear 3
  logged rounds?" question; an attached EMOM 10 timer opening the
  exercise on EMOM (header button gone, routine untouched until the sheet
  changed), switched to Intervals 0:10 / 0:05 × 2 and run; rounds saved
  while on another screen, caught up after a reload with the clock wound
  on a minute, and End early keeping round 1. Small decisions:
  - **Who saves the rounds:** a ticker mounted once for the whole app,
    reading the shared timer, so rounds save on any screen. The timer
    carries a new optional `owner` tag (the run's id); beside it a small
    run record in localStorage (which exercise, the first round, the
    values, rounds saved so far). A timer with an owner is kept a day
    after it ends (others 10 minutes), so a run that ended while the app
    was closed is still saved when it opens.
  - **Rounds are counted from the timer's phases** (`workRoundsDone`), not
    `roundsDone`, so ±15 s or a skip on the Timer tab still lines up; a
    test shows the two agree for a run left alone.
  - **A corrected or removed round is never saved over**: the run counts
    the rounds it has saved and saves each once. Removing a round takes
    only its entry (rounds keep their numbers), unlike a set.
  - **What a round is saved as** is what the screen showed at Start
    (a weight changed before Start counts).
  - **Carrying on** after End early: Start runs the rounds left, from the
    first not logged ("Round 5 of 10 next", "Start EMOM · 6 min"); the
    timer bar elsewhere says "Round 5 of 10".
  - **Dots during a run are not tappable**; afterwards a dot opens that
    round in the usual numbers with "Update round 2", "Remove this round"
    and "Done" (or "Log round 3" and "Cancel" for one not logged). A
    round logged by hand starts no rest.
  - **Timed formats drop Each side and per-set targets**, and `sets`
    follows the rounds, so the routine list ticks the exercise when every
    round is saved. Back to Sets keeps the rounds as the number of sets.
  - **The question** comes only when crossing between Sets/Ladder and
    EMOM/Intervals with something logged ("Clear 3 logged rounds?");
    EMOM ↔ Intervals keeps the rounds and does not ask.
  - **New EMOM** is 10 × 1:00 and **new Intervals** 30 s / 30 s × 8;
    between the two the rounds carry over. Lengths step 5 s under a
    minute and 15 s from a minute up (0:05 to 10:00); rounds 1 to 60.
  - **The pill is not tappable while a run goes**; changing the numbers
    mid-run waits for End early.
  - **Attached timer:** only an EMOM or intervals timer on a plain Sets
    exercise outside a superset becomes the format; a ladder or a chosen
    method wins. Switching that format away to Sets or Ladder **detaches
    the timer** from the exercise (a toast says so), or it would come back
    next time. The header button stays for countdown, stopwatch and AMRAP
    timers (AMRAP until step 4), and for any timer that is not the format
    (in a superset, on a ladder).
  - The running ring: "Get ready" in grey first, then EMOM's work in ink
    with no word, Intervals' "Work" in ink and "Rest" in green.
  **Step 4 starts with:** `FormatSheet`'s `offered` (add 'amrap' with
  Time cap; `TimedRows` returns nothing for it now), `timerMethod` in
  `src/lib/method.ts` (stop excluding AMRAP, then the header button goes
  for AMRAP timers too), and the running ring in `FocusExercise` with a
  tap count under it; at the end the total becomes the large number and
  Log saves one set (no `MethodTicker` rounds: `roundsDue` gives none for
  AMRAP).
- [x] **4. AMRAP.** The cap, the running ring with the tap count, the total
  at the end, one set saved. Check: test for the saved set; preview with a
  0:20 cap.
  **Built 3 December 2026** on `further-development` (not published). The
  sheet offers all five formats (they fit one row at 375 px); AMRAP has
  Time cap − 5:00 + and "As many as you can in 5:00, logged as one total".
  Before Start: the cap as the large value, the weight line, "Start AMRAP ·
  5:00 ▶". Running: the same ring as EMOM counting the cap down, under it
  "6 reps so far" with a large + and a small − to undo a tap, the weight
  under that, Pause and End early. At the end: "Finished · 6 reps tapped",
  the total as the large number with the weight line, "Log the total" and
  Discard. Logged: "8 reps · 19 kg" in the done card, "Correct the total",
  Finish exercise. Code: `saveAmrap`, `amrapValues` and `MethodRun.total`
  in `src/lib/methodRun.ts`; `stepCap`, `savesAs`, `CAP_MAX` and
  `FIRST_METHOD.amrap` in `src/lib/method.ts`; `clearMethodRun` in
  `src/screens/MethodRun.tsx`. Tests: 9 more in `src/lib/methodRun.test.ts`
  (the total saved as set 1, a correction replacing it, ended early, the
  attached timer's AMRAP written with it, the routine list ticking it, the
  cap's steps, the switch question). 314 tests and the build pass. Checked
  in the preview at 375 px, light and dark: AMRAP from the pill, the cap
  stepped down to 0:20, run with 7 taps and one undone, reloaded mid-run
  (count kept), cap ran out, total corrected 6 → 8 and logged (one set,
  8 × 19 kg, run record cleared), corrected again to 9 (still one set),
  cleared, run again and ended early with 3 taps, Discard, then Sets with
  a total logged ("Clear 1 logged set?"); EMOM's screen unchanged. Small
  decisions:
  - **The tap count is the shared timer's round counter** (`lap`,
    `undoLap`, the Timer tab's "Round done"), so it survives a reload or
    another screen as the timer does. Taps count only for exercises counted
    in reps or rounds; a time or distance AMRAP has no +, and its total is
    typed at the end.
  - **The total waits for Log**, as the plan says, rather than saving
    itself: when the cap runs out (the ticker sees it, on any screen) or on
    End early, the run record keeps the count as `total` and frees the
    timer. The screen shows it until Log or Discard (which asks first). With
    no taps, the large number starts from last time's total.
  - **One set:** choosing AMRAP sets `sets` to 1 (the routine list then
    ticks it once the total is logged), and back to Sets keeps that 1.
    Logging again corrects set 1; "Clear the total" offers Start again.
  - **The switch question** now follows how a format saves (`savesAs`: set
    by set, a round each, one total), so AMRAP ↔ EMOM or Intervals asks too
    ("Clear 3 logged rounds?"); EMOM ↔ Intervals and Sets ↔ Ladder still
    never ask.
  - **New AMRAP** is 5:00. The cap steps 5 s under a minute (so 0:20 can be
    set for a try), 15 s to 5:00, then a minute, from 0:05 to 30:00.
  - **The pill is not tappable** while an AMRAP runs or its total waits.
  - **Attached AMRAP timer** now becomes the format like EMOM's
    (`timerMethod`), so its header button goes; the format is written to
    the routine with the total.
  - No dots for an AMRAP (one set); the ring shows "Get ready" in grey
    first, then the cap in ink with no word.
  **Step 5 starts with:** Edit routine's exercise sheet in
  `src/screens/` (find where `parseLadder` and "Different reps each set"
  are used) to show `FormatSheet`; History, "Last time" and the Claude
  context to use `formatLabel` and `ladderLine` (an AMRAP's one set reads
  as today's line, "8 × 19 kg", which may want "AMRAP 5:00 · 8 reps");
  tick-off exercises with a method show its timer card.
- [x] **5. Everywhere else.** Edit routine's exercise sheet uses the same
  format sheet (replacing the Sets, Rest, "Different reps each set" and
  "left and right" fields there; the typed custom ladder stays as a field
  under Ladder); the wide routine table shows the label; History, "Last
  time" and the Claude context use `formatLabel` and `ladderLine`;
  tick-off exercises with a method show its timer card. Check: `npm test`,
  `npm run build`, preview of Edit routine and History.
  **Built 3 December 2026** on `further-development` (not published).
  Edit routine's exercise sheet opens with the five formats and the chosen
  one's numbers (the same fields as the pill's sheet), then Reps, Load, the
  superset tick and the note; Save keeps it all. The wide table has a
  Format column (the pill's label; a click opens the format sheet) in
  place of Sets and Rest. History on an exercise's page, "Last time" under
  ⓘ and the Claude context read "12 kg × 3-2-1 each side", "EMOM · 3 ×
  1:00 · 3 × 15 @ 24 kg", "AMRAP · 5:00 · 23 reps". A tick-off exercise
  with a format shows it as its tag and timer card. Code: `FormatFields`
  and `TypedLadder` in `src/screens/FormatSheet.tsx`; `itemLine` and
  `loggedLine` in `src/lib/method.ts`; `methodIn`, and `method` on
  `LastTime` and `ExerciseSession`, in `src/db/queries.ts`. Tests: 8 more
  in `method.test.ts` (an older ladder each side and plain sides read and
  edit as before; the list line; `loggedLine`; `methodIn`) and 1 in
  `db.test.ts` (Last time and History carry the EMOM). 323 tests and the
  build pass. Checked in the preview: Edit routine at 375 px, light and
  dark (an older 5→1 ladder each side opened as Ladder and saved untouched
  with nothing changed; a typed 3, 5, 7, 10 read "Custom" and the field
  followed the builder; closing without Save changed nothing; a plain
  each-side exercise switched to EMOM saved with sides dropped and sets
  10; AMRAP has no Reps field; a time exercise is not offered Ladder); the
  wide workspace at 1200 px, light and dark (Format column, two quick
  taps on High − both counted); History, "Last time" and the Claude text
  for a seeded session; a tick-off EMOM's card started its timer. No
  console errors. Small decisions:
  - **Fields, not a sheet on a sheet:** Edit routine's exercise sheet holds
    the format's fields itself (`FormatFields`); the exercise screen and
    the wide table keep `FormatSheet`, which wraps the same fields.
  - **Nothing saves until Save** in Edit routine, as before: the fields
    work on a copy, so an exercise opened and saved untouched is stored
    exactly as it was (checked).
  - **The typed ladder** ("Or type the reps of each set") sits under Ladder
    in Edit routine and the wide table only; it is kept once it reads as
    two rungs or more, and follows the builder when Low, High or the shape
    is tapped.
  - **Reps:** hidden for a Ladder (its rungs) and an AMRAP (its total is
    counted); called "Reps each round" for EMOM and Intervals.
  - **Supersets:** no superset tick for an exercise done as an EMOM, AMRAP
    or Intervals, nor with one above that is ("Not with an EMOM"); an
    existing link can still be unticked.
  - **The wide table** drops its Sets and Rest columns for Format (both are
    in the label and its sheet); a ladder or AMRAP shows "–" for reps; the
    ⌄ details keep only the note. Format changes there queue, so quick taps
    all count, as on the exercise screen.
  - **Routine rows** (Edit routine's list, the line under ⓘ) use `itemLine`:
    plain sets keep "3 × 8 · each side · 16 kg"; others read as the pill
    without the rest ("Ladder · 5→1 each side · 12 kg").
  - **History lines** (`loggedLine`): a session's format comes from its
    own copy of the exercise (the item the sets name), never today's
    routine. Plain sets now read "3 × 8 @ 16 kg" on an exercise's History
    and in the Claude context too (they used the longer "16 kg × 8, 8, 8").
    An AMRAP of reps or rounds with no weight says "23 reps".
  - **"Set up as last time"** (`lastItemFor`) now carries the method too,
    so an exercise added again comes back as the EMOM it was.
  - **Tick-off:** the method is the timer, named after the exercise; it
    wins over an attached timer, the card has no "Change timer" (the
    format is changed in Edit routine), and the header timer button is
    hidden for it. The target line reads "15 each round" for EMOM and
    Intervals, the ladder's label for a ladder.

After step 5: the full suite and build, STATUS updated, and the publish
question put to the owner (publishing is his say-so).

Done: on the exercise screen the pill picks any of the five formats and
the layout follows; a 5→1 ladder each side logs rung by rung and reads as
a ladder in History; an EMOM runs with the ring, ticks its rounds and shows
in History; tests and build pass.

## How it's checked

- **Automated** (saved data that fails silently): `formatOf` for an old
  item with a typed ladder, a plain item, an EMOM; `ladderReps` and
  `ladderShape` (down, up, up and down, low = high, a custom one kept);
  `roundsDone` at the edges (exactly on the minute, paused, caught up after
  sleep); the saved sets for an EMOM, an AMRAP and an Intervals run, ended
  early and corrected; a ladder each side saves L and R per rung; switching
  format writes back to the routine and never changes an older session's
  copy; `ladderLine` for a ladder each side and one with a missed rung;
  `formatFromTimer` for each timer kind.
- **Preview** at 375 px, light and dark (`training-log-alt`, port 5174;
  the app's addresses need `/#/`): each format from the pill; a 3→1 ladder
  each side logged through; an EMOM every 0:10 × 3 ticking its rounds, one
  corrected; an AMRAP with a 0:20 cap.
- **On the phone** (the owner):
  1. Set a one-arm exercise to Ladder 5→1, each side, from the pill. Log
     it through: does "Rung 3 of 5, right" and the half dot make sense?
     How does History read it?
  2. Set swings to EMOM 10 × 1:00 from the pill and run it with the phone
     on the floor: is the ring readable, did all 10 rounds save, can one be
     fixed?
  3. A short AMRAP: tap the reps as you go, correct the total, log it.
  4. The complex with its old EMOM timer: does it open on EMOM by itself?

## Overlap

- **`rest-timer.md` step 2** (`logLabel` says "Rest"): Sets and Ladder keep
  `logLabel`; EMOM, AMRAP and Intervals have no Log button while running.
  Either can go first.
- **`rest-timer.md` step 3** (locked-screen alarm): EMOM and Intervals
  sounds when locked depend on it; saved rounds do not.
- **`body-weight.md` step 3** (`LineStepper`'s words): the weight line is
  the same component in every format. Either can go first.
- **`design-review.md` step 3**: built and played; this plan changes the
  exercise screen it built. Step 4 (Week and Plan) does not touch it.

## Out of scope

- "For time" (later, if missed).
- A whole routine as one EMOM or circuit; timed formats inside a superset.
- Ladders inside an EMOM; alternating-side EMOMs.
- The running EMOM dial in tick-off sessions (`exercise-screen.md`, later
  pass).

## Ideas noticed

- **Later:** "For time" as a sixth format.
- **Later:** EMOM ladder (minute 1: 1 rep, minute 2: 2 reps …), using
  `repsBySet` with an EMOM.
- **Later:** a whole routine as one EMOM or circuit.
