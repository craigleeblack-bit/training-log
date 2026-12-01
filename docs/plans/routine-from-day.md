# Plan: a routine changed by the day's session

Planned 1 December 2026, from the owner's idea in `design-review.md`
("Ideas noticed"). **Built 1 December 2026** on `further-development` (steps 1 to 3 below); not published.

**Priority.** There is no `docs/prd.md`, so this can't be checked against
tiers. It is logging behaviour (core), not content. It comes after the owner
tries the 28–30 November work on the phone. It must not be built at the same
time as the design review's routine-screen step, because both change
`src/screens/SessionFlow.tsx`.

## Goal and why

A routine should follow what you actually do. Small differences carry
forward on their own. A change to the routine's make-up asks first: "Make
this change to the routine?". At the moment, swapping, adding or removing
an exercise mid-session only ever changes that day, so a lasting change
means going back to Plan afterwards and doing it again.

## What happens to each kind of change (the owner's answers)

| Change on the day | What happens | Today (before this plan) |
|---|---|---|
| Reps, weight | Carry forward as "Last time": next session's sets start from them | Same (unchanged) |
| Number of sets, rest, the note | Saved to the routine on their own | Same (unchanged) |
| Swap an exercise | **Asks: "Today only" or "Routine too"** | Today only |
| Add an exercise | **Asks** | Today only |
| Remove an exercise | **Asks** | Today only |

The question comes **straight away**, in the same step as the swap, add or
remove on the routine screen's ⋯ sheet. Nothing is remembered for later, so
a session that closes itself overnight loses nothing.

**Stored behaviour people rely on:** none changes. "Today only" does exactly
what happens now. The automatic saving of sets, rest and note stays.

## Decisions made while planning (small; the owner can overturn them)

- **One sheet, three outcomes.** Title "Make this change to the routine?",
  a line saying what the change is ("Swap Goblet squat for Front squat"),
  and if sets are already logged, the line that they will be removed
  (replacing today's separate confirm). Buttons: **Today only** (first),
  **Routine too**. Closing the sheet cancels the change, for add as well.
- **When it isn't asked:** a session with no routine (a quick session, or a
  single exercise started from Today's "+") behaves as now. So does an
  exercise added only for today: it isn't in the routine, so swapping or
  removing it changes today only.
- **Remove, Routine too** is not offered if it would leave the routine with
  no exercises. It is never offered for a single exercise on the week (that
  is taken off from Plan).
- **Swap, Routine too:** the routine's exercise keeps its place, sets, reps,
  load, rest and superset. Its note is cleared, as a swap already does for
  the day. For a single exercise, the single is renamed after the new
  exercise.
- **Add, Routine too:** it goes into the routine after the exercise it
  follows in the session (at the end if none), not in a superset.
- **Programme days:** the session's routine is the programme's routine, so
  "Routine too" changes it for the programme's later weeks. That is what
  the words say.
- **Other open sessions** of the same routine (another device, or one left
  open) follow the change through `updateRoutine`. Finished sessions never
  change.
- **Reorder** on the routine screen is not part of this. It already saves
  the order to the routine, in an explicit Reorder mode.
- **No database version.** Nothing new is stored: the answer is applied at
  once to `routines.items`, which already exists.

## Steps

1. [x] **The logic, in `src/lib/logging.ts`, with tests.**
   - Pure helpers on a routine's items: `swapInRoutine(items, itemId,
     exerciseId)`, `addToRoutine(routineItems, sessionItems, newItem)`
     (places it after the nearest earlier session item that the routine
     has), `removeFromRoutine(items, itemId)` (gives back `undefined` if it
     would empty the routine). All three keep supersets tidy with
     `normaliseGroups`.
   - `routineChoice(workout, routine, itemId?, kind)`: whether to offer
     "Routine too", following the rules above.
   - One database function per change that does the day's change (the
     existing `swapItem`, `removeItem` and add) and, if asked, the
     routine's change through `updateRoutine` in the same transaction.
     For a single, the swap also renames it.
   - Done: `npm test` passes with the new tests below.
2. [x] **The sheet.** `confirm` in `src/ui.tsx` can take a second action
   (it gives back which button, or nothing for cancel). The routine
   screen's swap, add and remove in `SessionFlow.tsx` use it when
   `routineChoice` says so, and keep today's behaviour when not. After
   "Routine too", a toast: "Routine updated."
   Done: the checks in the preview below pass; `npm run build` is clean.
3. [x] **Words and status.** README's "Routines" line says a swap, add or
   remove can change the routine too. STATUS updated. Commit and push to
   `further-development`. Publishing waits for the owner's say-so.

## Decided while building (1 December 2026)

Small choices the build had to make; the owner can overturn them.

- **Only while the session is in progress.** A finished session's exercise list can
  still be changed from its ⋯ sheet, but that corrects history, so it changes that
  session only and never asks.
- **Add is not offered for a single exercise on the week** (as remove isn't): a single
  keeps its one exercise. "Make it a full routine" is the way to grow it.
- **The two buttons look alike** (neither is highlighted), so the sheet doesn't push
  either answer. Today only is on the left.
- **When it isn't asked, nothing changes from before:** the old "sets will be removed"
  warning still comes for a swap or removal with sets logged.
- **The database test** is `src/lib/routineFromDay.test.ts` (fake IndexedDB); the pure
  helpers' tests are in `src/lib/logging.test.ts`.

## How it's checked

**Automated (this is saved data, and gets it wrong silently):**
`src/lib/logging.test.ts` for the pure helpers; a database test beside it
(fake IndexedDB, as `close.test.ts`) for:

- swap / add / remove with "Routine too" changes the routine and this
  session; "Today only" leaves the routine exactly as it was;
- an add goes after the right exercise; a superset stays a superset when
  one of its pair is swapped, and dissolves cleanly when one is removed;
- removing the last exercise of a routine is refused; a single's swap
  renames it;
- another open session of the routine follows; a finished one doesn't;
- a session with no routine, and an item added only for today, never offer
  "Routine too";
- logged sets for a swapped or removed exercise are deleted, as now.

**In the preview** (`training-log-alt`, 375 px, a made-up routine): start
it, swap an exercise "Routine too" and check Edit routine shows the new
one; swap another "Today only" and check the routine hasn't changed; add
one "Routine too" and check where it lands; remove one "Routine too"; a
quick session's swap shows no question; closing the sheet changes nothing.

**On the phone (the owner):**

1. In a routine, swap an exercise and choose "Routine too". Next time the
   routine is opened, the new exercise is there.
2. Swap one "Today only": next time the old one is back.
3. Add an exercise mid-session "Routine too", and remove one.
4. Does the question feel right at that moment, or is it one tap too many?

## Failing checks

The work isn't done while any test or the build fails, unless the owner
accepts it in writing in `STATUS.md`.

## Out of scope

- Asking about sets, rest or the note (the owner chose to keep them
  automatic).
- A list of changes at Finish session.
- Changing the routine's written reps or load from what was done.
- Reorder asking first.

## Ideas noticed

- **Next:** the routine's written target ("8–12", "16 kg") never moves,
  while "Last time" drives the numbers. Somewhere to show "ready to go up"
  could live here later.
- **Later:** if the owner wants it consistent, reorder mid-session could ask
  "Today only" or "Routine too" as well.
- **Core (already listed):** a `docs/prd.md`, so plans like this can be
  checked against tiers.
