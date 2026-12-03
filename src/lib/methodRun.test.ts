/**
 * EMOM and Intervals rounds that save themselves (`docs/plans/exercise-methods.md`, step 3): on
 * time, exactly on the interval, caught up after the phone slept, ended early, corrected, carried
 * on after ending early; the attached timer's format written with the first round; and switching
 * to or from a timed format with sets logged. AMRAP (step 4): its total saved as one set,
 * corrected, and written with the attached timer's format.
 * Made-up examples only: this repository is public.
 */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, TABLES, type Exercise, type ExerciseMethod, type Routine } from '../db/schema';
import { startWorkout } from '../actions';
import { changePlan, saveSet, setCount, setsDone } from './logging';
import { asSets, asTimed, formatOf, roundsDone, runLength, runPhases, savesAs, stepCap, timerMethod, workRoundsDone } from './method';
import { amrapValues, clearLogged, clearRound, roundsDue, saveAmrap, saveRounds, type MethodRun } from './methodRun';

const swing: Exercise = { id: 'e-swing', name: 'Practice swing', measure: 'weight_reps', links: [] };

const routine: Routine = {
  id: 'r-test',
  spaceId: 's1',
  name: 'Test routine',
  logStyle: 'sets',
  order: 0,
  days: [],
  items: [{ id: 'i1', exerciseId: swing.id, sets: 3, reps: '10', load: '16 kg', rest: 60 }],
};

const emom: ExerciseMethod = { kind: 'emom', every: 10, rounds: 3 };
const PREP = 5;

beforeEach(async () => {
  for (const t of TABLES) await db.table(t).clear();
  await db.exercises.put(swing);
  await db.routines.put(routine);
});

const rounds = async (workoutId: string) =>
  (await db.sets.where('workoutId').equals(workoutId).toArray()).sort((a, b) => a.setNo - b.setNo).map((s) => [s.setNo, s.reps, s.weight]);

const sessionItem = async (id: string) => (await db.workouts.get(id))!.items.find((i) => i.id === 'i1')!;
const routineItem = async () => (await db.routines.get(routine.id))!.items.find((i) => i.id === 'i1')!;

/** A run as the screen starts it, and a helper that does what the ticker does at a moment. */
async function begin(method = emom, firstRound = 1, pin = false) {
  const workoutId = await startWorkout({ spaceId: 's1', routine, date: '2026-12-02' });
  if (!pin) await changePlan(workoutId, 'i1', (i) => asTimed(i, method));
  const run: MethodRun = {
    id: 'run-1',
    workoutId,
    itemId: 'i1',
    method,
    firstRound,
    values: { reps: 10, weight: 16 },
    ticked: 0,
    pin: pin || undefined,
    startedAt: 0,
  };
  const phases = runPhases(method, firstRound - 1, PREP);
  /** Look at the clock `elapsed` seconds in (get-ready included) and save what is due. */
  const at = async (elapsed: number) => {
    const due = roundsDue(run, phases, elapsed);
    const before = { ...run };
    run.ticked += due.length;
    if (due.length) run.pin = undefined;
    await saveRounds(before, due);
    return due;
  };
  return { workoutId, run, phases, at };
}

describe('rounds that save themselves', () => {
  it('saves a round as its interval ends, not before, at the target reps and weight', async () => {
    const { workoutId, at } = await begin();
    expect(await at(PREP + 9.9)).toEqual([]);
    expect(await at(PREP + 10.2)).toEqual([1]);
    expect(await at(PREP + 15)).toEqual([]);
    expect(await rounds(workoutId)).toEqual([[1, 10, 16]]);
  });

  it('counts a round exactly on the interval', async () => {
    const { at } = await begin();
    expect(await at(PREP + 10)).toEqual([1]);
    expect(await at(PREP + 20)).toEqual([2]);
  });

  it('catches up every round that passed while the phone slept, once each', async () => {
    const { workoutId, at } = await begin();
    expect(await at(PREP + 10)).toEqual([1]);
    // Asleep from here until long after the end.
    expect(await at(PREP + 3600)).toEqual([2, 3]);
    expect(await at(PREP + 7200)).toEqual([]);
    expect(await rounds(workoutId)).toEqual([
      [1, 10, 16],
      [2, 10, 16],
      [3, 10, 16],
    ]);
    // Every round saved: the routine list counts the exercise done.
    const item = await sessionItem(workoutId);
    expect(setsDone(item, await db.sets.toArray())).toBe(3);
  });

  it('ended early keeps the rounds done and leaves the rest unlogged', async () => {
    const { workoutId, at } = await begin();
    await at(PREP + 25); // ended 5 seconds into round 3
    expect(await rounds(workoutId)).toEqual([
      [1, 10, 16],
      [2, 10, 16],
    ]);
  });

  it('a corrected or removed round is never saved over or brought back', async () => {
    const { workoutId, at } = await begin();
    await at(PREP + 20);
    const w = (await db.workouts.get(workoutId))!;
    // Round 2 corrected to 8 reps; round 1 taken out.
    await saveSet(w, await sessionItem(workoutId), swing, 2, { reps: 8 });
    await clearRound(workoutId, 'i1', 1);
    await at(PREP + 30);
    expect(await rounds(workoutId)).toEqual([
      [2, 8, 16],
      [3, 10, 16],
    ]);
  });

  it('carrying on after ending early runs the rounds left, numbered from where it stopped', async () => {
    const { workoutId, at, phases } = await begin({ kind: 'emom', every: 60, rounds: 10 }, 5);
    expect(phases.filter((p) => p.kind === 'work')).toHaveLength(6);
    expect(phases[1].label).toBe('Round 5 of 10');
    expect(runLength({ kind: 'emom', every: 60, rounds: 10 }, 4)).toBe('6 min');
    expect(await at(PREP + 125)).toEqual([5, 6]);
    expect((await rounds(workoutId)).map((r) => r[0])).toEqual([5, 6]);
  });

  it('Intervals save a round as its work ends; its rest does not matter', async () => {
    const intervals: ExerciseMethod = { kind: 'intervals', work: 20, rest: 10, rounds: 3 };
    const { at, phases } = await begin(intervals);
    // No rest after the last round.
    expect(phases.map((p) => p.kind)).toEqual(['prep', 'work', 'rest', 'work', 'rest', 'work']);
    expect(await at(PREP + 19)).toEqual([]);
    expect(await at(PREP + 20)).toEqual([1]);
    expect(await at(PREP + 29)).toEqual([]);
    expect(await at(PREP + 50)).toEqual([2]);
    expect(await at(PREP + 80)).toEqual([3]);
  });

  it('counts the same rounds from the phases as from the method', () => {
    for (const m of [emom, { kind: 'intervals', work: 20, rest: 10, rounds: 4 } as ExerciseMethod]) {
      const phases = runPhases(m, 0, 0);
      for (let t = 0; t <= 200; t += 0.5) expect(workRoundsDone(phases, t)).toBe(roundsDone(m, t));
    }
  });
});

describe('the attached timer as the format', () => {
  it('an EMOM or AMRAP timer on a plain exercise is its format; not in a superset or a ladder', () => {
    const timer = { spec: { mode: 'emom' as const, every: 60, rounds: 10 } };
    expect(timerMethod({}, timer, false)).toEqual({ kind: 'emom', every: 60, rounds: 10 });
    expect(timerMethod({}, timer, true)).toBeUndefined();
    expect(timerMethod({ repsBySet: [3, 2, 1] }, timer, false)).toBeUndefined();
    expect(timerMethod({ method: { kind: 'emom', every: 30, rounds: 4 } }, timer, false)).toBeUndefined();
    expect(timerMethod({}, { spec: { mode: 'amrap', seconds: 300 } }, false)).toEqual({ kind: 'amrap', seconds: 300 });
    expect(timerMethod({}, { spec: { mode: 'amrap', seconds: 300 } }, true)).toBeUndefined();
    expect(timerMethod({}, { spec: { mode: 'countdown', seconds: 60 } }, false)).toBeUndefined();
  });

  it('is written to the session and the routine with the first round, not before', async () => {
    const { workoutId, at } = await begin(emom, 1, true);
    await at(PREP + 5);
    expect((await sessionItem(workoutId)).method).toBeUndefined();
    expect((await routineItem()).method).toBeUndefined();
    await at(PREP + 10);
    for (const item of [await sessionItem(workoutId), await routineItem()]) {
      expect(item.method).toEqual(emom);
      expect(item.sets).toBe(3);
    }
  });
});

describe('switching to or from a timed format', () => {
  it('clears what was logged, then the format reaches the session and the routine', async () => {
    const workoutId = await startWorkout({ spaceId: 's1', routine, date: '2026-12-02' });
    const w = (await db.workouts.get(workoutId))!;
    await saveSet(w, await sessionItem(workoutId), swing, 1, { reps: 10, weight: 16 });
    await saveSet(w, await sessionItem(workoutId), swing, 2, { reps: 9, weight: 16 });

    expect(await clearLogged(workoutId, 'i1')).toBe(2);
    await changePlan(workoutId, 'i1', (i) => asTimed(i, { kind: 'emom', every: 60, rounds: 10 }));
    expect(await rounds(workoutId)).toEqual([]);
    for (const item of [await sessionItem(workoutId), await routineItem()]) {
      expect(formatOf(item)).toBe('emom');
      expect(item).toMatchObject({ sets: 10, reps: '10', load: '16 kg' });
      expect(item.eachSide).toBeUndefined();
    }

    // And back to Sets: the method goes, the rounds stay as the number of sets.
    await changePlan(workoutId, 'i1', asSets);
    for (const item of [await sessionItem(workoutId), await routineItem()]) {
      expect(formatOf(item)).toBe('sets');
      expect(item.method).toBeUndefined();
    }
  });

  it('only clears this exercise in this session', async () => {
    const a = await startWorkout({ spaceId: 's1', routine, date: '2026-12-01' });
    const wa = (await db.workouts.get(a))!;
    await saveSet(wa, await sessionItem(a), swing, 1, { reps: 10 });
    await db.workouts.update(a, { status: 'done' });
    const b = await startWorkout({ spaceId: 's1', routine, date: '2026-12-02' });
    const wb = (await db.workouts.get(b))!;
    await saveSet(wb, await sessionItem(b), swing, 1, { reps: 10 });
    await clearLogged(b, 'i1');
    expect(await rounds(a)).toEqual([[1, 10, undefined]]);
    expect(await rounds(b)).toEqual([]);
  });
});

describe('AMRAP: the total saved as one set', () => {
  const amrap: ExerciseMethod = { kind: 'amrap', seconds: 20 };
  const entries = async (workoutId: string) => db.sets.where('workoutId').equals(workoutId).toArray();

  it('becomes one set to do, whatever the sets were, and has no rounds to tick', async () => {
    const item = asTimed({ id: 'x', exerciseId: swing.id, sets: 3, reps: '10', repsBySet: [5, 4, 3], eachSide: true }, amrap);
    expect(item).toMatchObject({ sets: 1, method: amrap });
    expect(item.repsBySet).toBeUndefined();
    expect(item.eachSide).toBeUndefined();
    // The ticker saves nothing for an AMRAP, however long it has run.
    const run = { firstRound: 1, ticked: 0, method: amrap };
    expect(roundsDue(run, runPhases(amrap, 0, PREP), 999)).toEqual([]);
    expect(runLength(amrap)).toBe('0:20');
  });

  it('offers the reps tapped as the total, keeping the weight; untapped, what was shown', () => {
    expect(amrapValues({ reps: 10, weight: 16 }, 23, true)).toEqual({ reps: 23, weight: 16 });
    expect(amrapValues({ reps: 10, weight: 16 }, 0, true)).toEqual({ reps: 10, weight: 16 });
    expect(amrapValues({ reps: 10, weight: 16 }, undefined, true)).toEqual({ reps: 10, weight: 16 });
    // A distance AMRAP: taps are not metres.
    expect(amrapValues({ metres: 900 }, 12, false)).toEqual({ metres: 900 });
  });

  it('saves the total as set 1, and a correction replaces it rather than adding a set', async () => {
    const workoutId = await startWorkout({ spaceId: 's1', routine, date: '2026-12-02' });
    await changePlan(workoutId, 'i1', (i) => asTimed(i, amrap));
    expect(await saveAmrap(workoutId, 'i1', amrapValues({ reps: 10, weight: 16 }, 23, true))).toBe(true);
    expect(await rounds(workoutId)).toEqual([[1, 23, 16]]);

    // Corrected on the screen afterwards: still one set.
    await saveAmrap(workoutId, 'i1', { reps: 25, weight: 16 });
    expect(await rounds(workoutId)).toEqual([[1, 25, 16]]);

    // The routine list counts the exercise as done: one set of one.
    const item = await sessionItem(workoutId);
    const logged = await entries(workoutId);
    expect(setsDone(item, logged)).toBe(setCount(item, logged));
  });

  it('ended early with a partial count saves just that', async () => {
    const workoutId = await startWorkout({ spaceId: 's1', routine, date: '2026-12-02' });
    await changePlan(workoutId, 'i1', (i) => asTimed(i, amrap));
    await saveAmrap(workoutId, 'i1', amrapValues({ reps: 10, weight: 16 }, 7, true));
    expect(await rounds(workoutId)).toEqual([[1, 7, 16]]);
  });

  it("writes the attached timer's AMRAP to the session and the routine with the total", async () => {
    const workoutId = await startWorkout({ spaceId: 's1', routine, date: '2026-12-02' });
    expect((await sessionItem(workoutId)).method).toBeUndefined();
    await saveAmrap(workoutId, 'i1', { reps: 30, weight: 16 }, amrap);
    for (const item of [await sessionItem(workoutId), await routineItem()]) {
      expect(item.method).toEqual(amrap);
      expect(item.sets).toBe(1);
    }
    expect(await rounds(workoutId)).toEqual([[1, 30, 16]]);
  });

  it('gives back false when the session is gone', async () => {
    expect(await saveAmrap('no-such-session', 'i1', { reps: 5 })).toBe(false);
  });

  it('asks before switching to or from AMRAP with something logged, as with the other formats', () => {
    expect(savesAs({ method: { kind: 'amrap', seconds: 60 } })).toBe('total');
    expect(savesAs({ method: emom })).toBe('rounds');
    expect(savesAs({ method: { kind: 'intervals', work: 30, rest: 30, rounds: 3 } })).toBe('rounds');
    expect(savesAs({})).toBe('sets');
    expect(savesAs({ repsBySet: [3, 2, 1] })).toBe('sets');
  });

  it('steps the cap by 5 s under a minute, 15 s to 5 min, then a minute, within 0:05 and 30:00', () => {
    expect(stepCap(300, -1)).toBe(285);
    expect(stepCap(60, -1)).toBe(55);
    expect(stepCap(25, -1)).toBe(20);
    expect(stepCap(5, -1)).toBe(5);
    expect(stepCap(55, 1)).toBe(60);
    expect(stepCap(60, 1)).toBe(75);
    expect(stepCap(300, 1)).toBe(360);
    expect(stepCap(360, -1)).toBe(300);
    expect(stepCap(1800, 1)).toBe(1800);
  });
});
