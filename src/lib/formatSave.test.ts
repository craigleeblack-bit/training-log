/**
 * The format sheet's changes, saved (`docs/plans/exercise-methods.md`, step 2): switching Sets ↔
 * Ladder reaches the routine and the open session, never an older session, keeps anything logged,
 * and a ladder done each side saves left and right per rung.
 * Made-up examples only: this repository is public.
 */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, TABLES, type Exercise, type Routine, type RoutineItem, type Workout } from '../db/schema';
import { startWorkout } from '../actions';
import { changePlan, saveSet, setsDone, sidesOf } from './logging';
import { asLadder, asSets, asStraight, formatOf, isStraight, ladderLine, ladderReps } from './method';

const press: Exercise = { id: 'e-press', name: 'Practice press', measure: 'weight_reps', links: [] };

const routine: Routine = {
  id: 'r-test',
  spaceId: 's1',
  name: 'Test routine',
  logStyle: 'sets',
  order: 0,
  days: [],
  items: [{ id: 'i1', exerciseId: press.id, sets: 3, reps: '8', rest: 60 }],
};

/** A finished session of the same routine from an earlier day, with its own copy of the item. */
const older: Workout = {
  id: 'w-older',
  spaceId: 's1',
  routineId: routine.id,
  title: routine.name,
  date: '2026-11-20',
  startedAt: 1,
  status: 'done',
  logStyle: 'sets',
  items: [{ id: 'i1', exerciseId: press.id, sets: 3, reps: '8', rest: 60 }],
} as Workout;

beforeEach(async () => {
  for (const t of TABLES) await db.table(t).clear();
  await db.exercises.put(press);
  await db.routines.put(routine);
  await db.workouts.put(older);
});

const sessionItem = async (id: string) => (await db.workouts.get(id))!.items.find((i) => i.id === 'i1')!;
const routineItem = async () => (await db.routines.get(routine.id))!.items.find((i) => i.id === 'i1')!;

describe('switching format from the pill', () => {
  it('Sets to Ladder and back reaches the routine and the open session, never an older one', async () => {
    const id = await startWorkout({ spaceId: 's1', routine, date: '2026-12-02' });

    expect(await changePlan(id, 'i1', (i) => asLadder(i, ladderReps(1, 3, 'down')))).toBe(true);
    for (const item of [await sessionItem(id), await routineItem()]) {
      expect(formatOf(item)).toBe('ladder');
      expect(item).toMatchObject({ sets: 3, repsBySet: [3, 2, 1], rest: 60 });
    }

    await changePlan(id, 'i1', asSets);
    for (const item of [await sessionItem(id), await routineItem()]) {
      expect(formatOf(item)).toBe('sets');
      expect(item.repsBySet).toBeUndefined();
      expect(item).toMatchObject({ sets: 3, reps: '8' });
    }

    // The earlier session keeps the copy it was done with.
    expect((await db.workouts.get(older.id))!.items[0]).toEqual(older.items[0]);
  });

  it('two quick taps both count: each change starts from the stored item', async () => {
    const id = await startWorkout({ spaceId: 's1', routine, date: '2026-12-02' });
    await changePlan(id, 'i1', (i) => asLadder(i, [5, 4, 3, 2, 1]));
    // As the sheet's High −: drop the top rung of whatever is stored now.
    const lowerTop = (i: RoutineItem) => asLadder(i, i.repsBySet!.slice(1));
    await Promise.all([changePlan(id, 'i1', lowerTop), changePlan(id, 'i1', lowerTop)]);
    expect((await sessionItem(id)).repsBySet).toEqual([3, 2, 1]);
    expect((await routineItem()).repsBySet).toEqual([3, 2, 1]);
  });

  it('switching with sets logged keeps them as logged', async () => {
    const id = await startWorkout({ spaceId: 's1', routine, date: '2026-12-02' });
    const w = (await db.workouts.get(id))!;
    await saveSet(w, w.items[0], press, 1, { weight: 10, reps: 8 });
    await saveSet(w, w.items[0], press, 2, { weight: 10, reps: 8 });

    await changePlan(id, 'i1', (i) => asLadder(i, [5, 4, 3, 2, 1]));
    let item = await sessionItem(id);
    expect(item).toMatchObject({ sets: 5, repsBySet: [5, 4, 3, 2, 1] });
    let logged = await db.sets.where('workoutId').equals(id).sortBy('setNo');
    expect(logged.map((s) => [s.setNo, s.reps, s.weight])).toEqual([
      [1, 8, 10],
      [2, 8, 10],
    ]);
    expect(setsDone(item, logged)).toBe(2);

    await changePlan(id, 'i1', asSets);
    item = await sessionItem(id);
    expect(item.sets).toBe(5);
    logged = await db.sets.where('workoutId').equals(id).sortBy('setNo');
    expect(logged).toHaveLength(2);
    expect((await routineItem()).repsBySet).toBeUndefined();
  });
});

describe('a ladder each side', () => {
  it('saves left and right per rung, and a rung is done only after the pair', async () => {
    const id = await startWorkout({ spaceId: 's1', routine, date: '2026-12-02' });
    await changePlan(id, 'i1', (i) => ({ ...asLadder(i, [3, 2, 1]), eachSide: true }));
    const w = (await db.workouts.get(id))!;
    const item = w.items[0];
    expect((await routineItem()).eachSide).toBe(true);

    const entries = () => db.sets.where('workoutId').equals(id).toArray();
    for (const [n, reps] of [[1, 3], [2, 2], [3, 1]] as const) {
      await saveSet(w, item, press, n, { weight: 12, reps }, 'L');
      // Left alone does not finish the rung: the rest waits for the right.
      expect(setsDone(item, await entries())).toBe(n - 1);
      await saveSet(w, item, press, n, { weight: 12, reps }, 'R');
      expect(setsDone(item, await entries())).toBe(n);
    }

    const all = await entries();
    expect(all.map((s) => s.id).sort()).toEqual([`${id}:i1:1:L`, `${id}:i1:1:R`, `${id}:i1:2:L`, `${id}:i1:2:R`, `${id}:i1:3:L`, `${id}:i1:3:R`]);
    expect(ladderLine(all, 'weight_reps')).toBe('12 kg × 3-2-1 each side');
  });
});

// docs/plans/continuous-ladder.md
describe('a ladder done straight through', () => {
  it('reaches the routine and the open session, never an older one, and comes back', async () => {
    const id = await startWorkout({ spaceId: 's1', routine, date: '2026-12-02' });
    await changePlan(id, 'i1', (i) => ({ ...asLadder(i, [3, 2, 1]), eachSide: true }));
    await changePlan(id, 'i1', (i) => asStraight(i));
    await changePlan(id, 'i1', (i) => ({ ...i, sets: 2 }));
    for (const item of [await sessionItem(id), await routineItem()]) {
      expect(isStraight(item)).toBe(true);
      expect(item).toMatchObject({ sets: 2, rungs: [3, 2, 1], eachSide: true, rest: 60 });
      expect(item.repsBySet).toBeUndefined();
    }
    expect((await db.workouts.get(older.id))!.items[0]).toEqual(older.items[0]);

    // Back to rest between rungs: one set per rung again, and the rungs gone from both.
    await changePlan(id, 'i1', (i) => asLadder(i, i.rungs!));
    for (const item of [await sessionItem(id), await routineItem()]) {
      expect(item).toMatchObject({ sets: 3, repsBySet: [3, 2, 1], eachSide: true, rest: 60 });
      expect('rungs' in item).toBe(false);
    }
  });

  it('logs one total a time through, even each side', async () => {
    const id = await startWorkout({ spaceId: 's1', routine, date: '2026-12-02' });
    await changePlan(id, 'i1', (i) => ({ ...asStraight(asLadder(i, [3, 2, 1])), eachSide: true, sets: 2 }));
    const w = (await db.workouts.get(id))!;
    const item = w.items[0];
    expect(sidesOf(item)).toEqual([undefined]);

    const entries = () => db.sets.where('workoutId').equals(id).toArray();
    await saveSet(w, item, press, 1, { weight: 12, reps: 12 });
    expect(setsDone(item, await entries())).toBe(1);
    await saveSet(w, item, press, 2, { weight: 12, reps: 10 });
    expect(setsDone(item, await entries())).toBe(2);
    expect((await entries()).map((s) => s.id).sort()).toEqual([`${id}:i1:1`, `${id}:i1:2`]);
  });
});
